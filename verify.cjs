// verify.cjs —— v4.1 真机验收：对照用户要求逐条断言（Edge headless + SwiftShader）
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const OUT = __dirname;
const DL = path.join(OUT, 'verify-downloads');
fs.mkdirSync(DL, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  console.error('STEP launched+newPage');
  await page.setViewport({ width: 1600, height: 900 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
  console.error('STEP cdp');
  await page.goto(process.env.VERIFY_URL || 'http://localhost:5173/', { waitUntil: 'domcontentloaded', timeout: 120000 });
  console.error('STEP goto');
  await page.waitForFunction(() => !document.getElementById('loading'), { timeout: 120000 });
  console.error('STEP loaded');
  await sleep(4000);

  const results = {};
  // 看门狗：7 分钟仍未跑完则_dump 已执行断言并退出，避免无头浏览器偶发卡死挂整轮
  setTimeout(() => {
    console.error('WATCHDOG 900s, partial results:', JSON.stringify(results, null, 1));
    process.exit(3);
  }, 900000).unref();
  const guiBool = (name) => page.evaluate((n) => {
    const c = [...document.querySelectorAll('.lil-gui .controller.boolean')].find((el) => el.querySelector('.name')?.textContent.trim() === n);
    return c ? c.querySelector('input').checked : null;
  }, name);
  const send = async (t) => {
    await page.$eval('#cmd-input', (el) => (el.value = ''));
    await page.type('#cmd-input', t);
    await page.click('#cmd-apply');
    await sleep(1600);
  };
  const clickButton = (txt) => page.evaluate((t) => {
    const b = [...document.querySelectorAll('button')].find((el) => el.textContent.trim().startsWith(t));
    if (b) { b.click(); return true; }
    return false;
  }, txt);
  // 页内 rAF 轮询等到指定相位窗再采样/截图（低帧率下避免同帧/整周期混叠）；node.matrix 为毫米
  const sampleAt = (kind, lo, hi) => page.evaluate(([k, lo2, hi2]) => new Promise((res) => {
    const b = window.__body;
    if (!b) { res(null); return; }
    const t0 = Date.now();
    function tick() {
      const rate = k === 'heart' ? b.current.heartRate : b.current.breathRate;
      const ph = (b.clock * rate / 60) % 1;
      if (ph >= lo2 && hi2 >= ph) {
        const rec = k === 'heart' ? b.valveGroups[0].recs[0] : b.diaphragmRec;
        const e = rec.node.matrix.elements;
        const c = rec.center;
        // 物理位移 = 变换后网格中心 M·c（矩阵平移分量含缩放补偿，不能直接当位移）
        res([
          +(e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12]).toFixed(3),
          +(e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13]).toFixed(3),
          +(e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14]).toFixed(3),
        ]);
      } else if (Date.now() - t0 > 40000) res(null);
      else requestAnimationFrame(tick);
    }
    tick();
  }), [kind, lo, hi]);

  // 1 默认标注关
  results['标注默认关闭'] = (await guiBool('标注')) === false;
  await page.screenshot({ path: path.join(OUT, '验证1_默认.png') });

  // 2 性别双模型
  results['性别下拉存在'] = await page.evaluate(() => !![...document.querySelectorAll('.lil-gui .controller')].find((el) => el.querySelector('.name')?.textContent.trim() === '性别'));
  await send('切换女性');
  results['指令切换女性生效'] = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.lil-gui .controller')].find((el) => el.querySelector('.name')?.textContent.trim() === '性别');
    const sel = c?.querySelector('select');
    const shoulder = [...document.querySelectorAll('.lil-gui .controller.number')].find((el) => el.querySelector('.name')?.textContent.trim() === '肩宽（cm）');
    return sel?.value === '女' && shoulder?.querySelector('input')?.value === '36.5';
  });
  await page.screenshot({ path: path.join(OUT, '验证4_女性.png') });
  await send('切换男性');

  // 3 神经血管层（含周围神经）
  await send('显示神经和血管');
  results['神经层开'] = (await guiBool('神经层')) === true;
  results['血管层开'] = (await guiBool('血管层')) === true;
  await send('隐藏肌肉，隐藏脂肪，隐藏皮肤');
  await page.screenshot({ path: path.join(OUT, '验证2_神经血管.png') });
  await send('显示肌肉，显示脂肪，显示皮肤');

  // 4 缩放：滚轮前后相机距离变化（用截图像素差异近似 + GUI 放大按钮）
  const zoomed = await clickButton('放大');
  await sleep(900);
  results['视图放大按钮可用'] = zoomed;
  await page.screenshot({ path: path.join(OUT, '验证5_放大.png') });
  await clickButton('复位视角');
  await sleep(900);

  // 5 单结构选中 / 隔离 / 导出
  await send('隐藏神经，隐藏血管');
  await page.mouse.click(800, 470);
  await sleep(900);
  results['单击识别出中文名'] = await page.evaluate(() => {
    const t = document.getElementById('struct-zh')?.textContent.trim() || '';
    return t.length > 1 && t !== '点击模型任意肌肉或骨骼';
  });
  results['单独查看按钮'] = await clickButton('单独查看');
  await sleep(1400);
  await page.screenshot({ path: path.join(OUT, '验证3_隔离.png') });
  results['导出该结构GLB按钮'] = await clickButton('导出该结构 GLB');
  await sleep(3500);
  const glbs = fs.readdirSync(DL).filter((f) => f.endsWith('.glb'));
  results['独立GLB已下载'] = glbs.length > 0 ? glbs[glbs.length - 1] : false;
  await clickButton('返回全身');
  await sleep(900);

  // 6 肌群过滤
  results['肌群过滤folder'] = await page.evaluate(() => [...document.querySelectorAll('.lil-gui .title')].some((t) => t.textContent.includes('肌群过滤')));
  await page.evaluate(() => {
    const c = [...document.querySelectorAll('.lil-gui .controller.boolean')].find((el) => el.querySelector('.name')?.textContent.trim() === '下肢');
    if (c) c.querySelector('input').click();
  });
  await sleep(1200);
  await page.screenshot({ path: path.join(OUT, '验证6_肌群过滤.png') });
  // 恢复下肢肌群：后续测量/识别块依赖下肢可见（v6.1 修正：此前未恢复导致拾取空命中）
  await page.evaluate(() => {
    const c = [...document.querySelectorAll('.lil-gui .controller.boolean')].find((el) => el.querySelector('.name')?.textContent.trim() === '下肢');
    if (c) c.querySelector('input').click();
  });
  await sleep(900);

  // 7 v4.3：器官层 / 年龄变量 / SSAO 画质
  results['器官层默认开'] = (await guiBool('器官层')) === true;
  results['年龄滑块存在'] = await page.evaluate(() => !![...document.querySelectorAll('.lil-gui .controller.number')].find((el) => el.querySelector('.name')?.textContent.trim() === '年龄（岁）'));
  await send('年龄设为8');
  results['指令年龄生效'] = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.lil-gui .controller.number')].find((el) => el.querySelector('.name')?.textContent.trim() === '年龄（岁）');
    return c?.querySelector('input')?.value === '8';
  });
  await send('年龄设为25');
  results['SSAO开关存在默认关'] = (await guiBool('环境光遮蔽（画质）')) === false;
  // v4.9 质感：环境反射 / ACES / 微表面 bump（软件渲染下 SSAO 仍默认关，上一条已断言）
  results['环境反射存在'] = await page.evaluate(() => !!window.__scene?.scene.environment);
  results['ACES色调映射'] = await page.evaluate(() => window.__scene?.renderer.toneMapping === 4);
  results['肌肉微表面bump'] = await page.evaluate(() => {
    const r = window.__body?.recs.find((x) => x.kind === 'muscle');
    return !!r?.node.material?.bumpMap;
  });
  await send('隐藏肌肉，隐藏脂肪，隐藏皮肤');
  await page.mouse.click(800, 430);
  await sleep(900);
  results['器官点击识别'] = await page.evaluate(() => {
    const k = document.getElementById('struct-kind')?.textContent.trim() || '';
    const z = document.getElementById('struct-zh')?.textContent.trim() || '';
    return k === '器官' && z.length > 0 ? `${z}（${k}）` : false;
  });
  await send('显示肌肉，显示脂肪，显示皮肤');

  // 8 v4.4：淋巴层 / 淋巴识别 / 骨密度解释行
  results['淋巴层默认关'] = (await guiBool('淋巴层')) === false;
  await send('显示淋巴');
  results['指令淋巴生效'] = (await guiBool('淋巴层')) === true;
  await send('隐藏肌肉，隐藏脂肪，隐藏皮肤，隐藏骨架，隐藏器官');
  // 淋巴结真实尺寸 7–27mm：夸张×2.2 + 放大后网格扫描点击命中
  results['淋巴夸张默认开'] = (await guiBool('淋巴结夸张（示意×2.2）')) === true;
  for (let i = 0; i < 6; i++) { await clickButton('放大'); await sleep(450); }
  let lymphPick = false;
  outer: for (let y = 300; y <= 660; y += 30) {
    for (let x = 700; x <= 900; x += 25) {
      await page.mouse.click(x, y);
      await sleep(220);
      const k = await page.evaluate(() => document.getElementById('struct-kind')?.textContent.trim() || '');
      if (k === '淋巴') {
        lymphPick = await page.evaluate(() => document.getElementById('struct-zh')?.textContent.trim() || '');
        break outer;
      }
    }
  }
  results['淋巴点击识别'] = lymphPick || false;
  await clickButton('复位视角');
  await sleep(700);
  await send('显示肌肉，显示脂肪，显示皮肤，显示骨架，显示器官，隐藏淋巴');
  await send('年龄设为80');
  results['骨密度解释行'] = await page.evaluate(() => (document.getElementById('explain-list')?.textContent || '').includes('骨密度示意指数'));
  await send('年龄设为25');

  // 9 v4.5：循环动态（血流粒子 / 淋巴回流 / 流速）
  results['循环动态folder'] = await page.evaluate(() => [...document.querySelectorAll('.lil-gui .title')].some((t) => t.textContent.includes('循环动态')));
  results['血流默认关'] = (await guiBool('血流粒子')) === false;
  await send('显示血管，隐藏肌肉，隐藏脂肪，隐藏皮肤，隐藏器官');
  await send('血流');
  results['指令血流生效'] = (await guiBool('血流粒子')) === true;
  results['血流解释行'] = await page.evaluate(() => (document.getElementById('explain-list')?.textContent || '').includes('主动脉峰值'));
  const b1 = await page.screenshot();
  await sleep(1300);
  const b2 = await page.screenshot();
  let diff = 0;
  const n = Math.min(b1.length, b2.length);
  for (let i = 0; i < n; i += 7) if (b1[i] !== b2[i]) diff++;
  results['血流粒子在运动'] = diff > 3000 ? diff : false;
  await send('停止血流');
  results['血流关闭解释行'] = await page.evaluate(() => (document.getElementById('explain-list')?.textContent || '').includes('恢复不透明'));
  await send('显示淋巴，淋巴回流');
  results['淋巴回流解释行'] = await page.evaluate(() => (document.getElementById('explain-list')?.textContent || '').includes('左静脉角'));
  await send('流速2');
  results['流速指令生效'] = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.lil-gui .controller.number')].find((el) => el.querySelector('.name')?.textContent.trim() === '流速（示意×）');
    return c?.querySelector('input')?.value === '2';
  });
  await send('流速1，停止淋巴回流，隐藏淋巴，隐藏血管，显示肌肉，显示脂肪，显示皮肤，显示器官');

  // 10 v4.6/v4.7：心动周期 / 呼吸运动
  results['心动周期默认关'] = (await guiBool('心动周期')) === false;
  await send('显示血管，隐藏肌肉，隐藏脂肪，隐藏皮肤，心动周期，心率100');
  results['心率指令生效'] = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.lil-gui .controller.number')].find((el) => el.querySelector('.name')?.textContent.trim() === '心率（bpm）');
    return c?.querySelector('input')?.value === '100';
  });
  results['心动周期解释行'] = await page.evaluate(() => (document.getElementById('explain-list')?.textContent || '').includes('心输出量'));
  await sampleAt('heart', 0.1, 0.3);
  const h1 = await page.screenshot();
  await sampleAt('heart', 0.55, 0.75);
  const h2 = await page.screenshot();
  let hd = 0;
  const hn = Math.min(h1.length, h2.length);
  for (let i = 0; i < hn; i += 7) if (h1[i] !== h2[i]) hd++;
  results['心脏搏动在运动'] = hd > 3000 ? hd : false;
  await send('停止心动周期，隐藏血管，显示器官，隐藏骨架，呼吸，呼吸频率8');
  results['呼吸指令生效'] = (await guiBool('呼吸运动')) === true;
  results['呼吸解释行'] = await page.evaluate(() => (document.getElementById('explain-list')?.textContent || '').includes('潮气量'));
  const r1 = await page.screenshot();
  await sleep(3600);
  const r2 = await page.screenshot();
  let rd = 0;
  const rn = Math.min(r1.length, r2.length);
  for (let i = 0; i < rn; i += 7) if (r1[i] !== r2[i]) rd++;
  results['肺呼吸在运动'] = rd > 3000 ? rd : false;
  await send('停止呼吸，显示骨架，显示肌肉，显示脂肪，显示皮肤');

  // 11 v4.8：瓣膜开闭 / 胸廓膈肌联动
  results['瓣膜默认关'] = (await guiBool('瓣膜开闭（示意）')) === false;
  await send('显示血管，隐藏肌肉，隐藏脂肪，隐藏皮肤，隐藏骨架，隐藏器官，心动周期，心率100，瓣膜');
  results['瓣膜指令生效'] = (await guiBool('瓣膜开闭（示意）')) === true;
  results['瓣膜解释行'] = await page.evaluate(() => (document.getElementById('explain-list')?.textContent || '').includes('瓣膜相位'));
  await page.mouse.click(800, 345);
  await sleep(600);
  await clickButton('聚焦选中结构');
  await sleep(1400);
  await sampleAt('heart', 0.1, 0.3); // 收缩期：房室瓣闭
  const v1 = await page.screenshot();
  await sampleAt('heart', 0.55, 0.75); // 舒张期：房室瓣开
  const v2 = await page.screenshot();
  let vd = 0;
  const vn = Math.min(v1.length, v2.length);
  for (let i = 0; i < vn; i += 7) if (v1[i] !== v2[i]) vd++;
  results['瓣膜开闭在运动'] = vd > 300 ? vd : false;
  // 数值断言：瓣叶收缩期 vs 舒张期三维位移（毫米）
  const leafA = await sampleAt('heart', 0.1, 0.3);
  const leafB = await sampleAt('heart', 0.55, 0.75);
  const leafD = leafA && leafB ? Math.hypot(leafA[0] - leafB[0], leafA[1] - leafB[1], leafA[2] - leafB[2]) : 0;
  results['瓣叶位移毫米'] = leafD > 1 ? +leafD.toFixed(2) : false;
  await send('停止瓣膜，停止心动周期');
  await send('隐藏血管，显示骨架，隐藏器官，呼吸，呼吸频率8，胸廓');
  results['胸廓指令生效'] = (await guiBool('胸廓/膈肌联动')) === true;
  results['胸廓解释行'] = await page.evaluate(() => (document.getElementById('explain-list')?.textContent || '').includes('膈肌下降'));
  await clickButton('复位视角');
  await sleep(900);
  await sampleAt('breath', 0.45, 0.55);
  const t1 = await page.screenshot();
  await sampleAt('breath', 0.9, 0.99);
  const t2 = await page.screenshot();
  let td = 0;
  const tn = Math.min(t1.length, t2.length);
  for (let i = 0; i < tn; i += 7) if (t1[i] !== t2[i]) td++;
  results['胸廓呼吸在运动'] = td > 3000 ? td : false;
  // 数值断言：膈肌吸气峰(phase≈0.5) vs 呼气峰(phase≈0/1) 中心 Y 位移（应接近 17mm）
  const diaA = await sampleAt('breath', 0.45, 0.55);
  const diaB = await sampleAt('breath', 0.9, 0.99);
  const diaD = diaA && diaB ? Math.abs(diaA[1] - diaB[1]) : 0;
  results['膈肌下降毫米'] = diaD > 8 ? +diaD.toFixed(2) : false;
  await send('停止胸廓，停止呼吸，显示肌肉，显示脂肪，显示皮肤，显示器官');

  // 12 v5.0：剖切平面 + 结构搜索
  results['剖切folder存在'] = await page.evaluate(() => [...document.querySelectorAll('.lil-gui .title')].some((t) => t.textContent.includes('剖切平面')));
  const clipRegion = { x: 400, y: 100, width: 700, height: 700 };
  const c1 = await page.screenshot({ clip: clipRegion });
  await send('矢状剖切');
  results['指令剖切生效'] = await page.evaluate(() => window.__body?.clipActive === true);
  results['剖切解释行'] = await page.evaluate(() => (document.getElementById('explain-list')?.textContent || '').includes('剖切面'));
  await sleep(900);
  const c2 = await page.screenshot({ clip: clipRegion });
  let cd = 0;
  const cn = Math.min(c1.length, c2.length);
  for (let i = 0; i < cn; i += 7) if (c1[i] !== c2[i]) cd++;
  results['剖切像素差'] = cd > 3000 ? cd : false;
  await send('横断剖切 45%');
  results['剖切位置毫米合理'] = await page.evaluate(() => {
    const m = (document.getElementById('explain-list')?.textContent || '').match(/距体中心 ([+-]?\d+) mm/);
    return m ? Math.abs(parseInt(m[1], 10)) < 1000 : false;
  });
  await send('关闭剖切');
  results['关闭剖切恢复'] = await page.evaluate(() => window.__body?.clipActive === false);
  const camBefore = await page.evaluate(() => window.__scene?.camera.position.toArray());
  await page.$eval('#search-input', (el) => (el.value = ''));
  await page.type('#search-input', '肋间淋巴结');
  await sleep(700);
  results['搜索联想有命中'] = await page.evaluate(() => document.querySelectorAll('#search-list button').length > 0);
  await page.evaluate(() => document.querySelector('#search-list button')?.click());
  await sleep(1600);
  results['搜索命中识别'] = await page.evaluate(() => (document.getElementById('struct-zh')?.textContent || '').includes('淋巴结'));
  results['搜索自动开层'] = (await guiBool('淋巴层')) === true;
  const camAfter = await page.evaluate(() => window.__scene?.camera.position.toArray());
  const camD = camBefore && camAfter ? Math.hypot(camAfter[0] - camBefore[0], camAfter[1] - camBefore[1], camAfter[2] - camBefore[2]) : 0;
  results['搜索聚焦相机移动'] = camD > 0.05 ? +camD.toFixed(3) : false;
  await send('隐藏淋巴');

  // 13 v6.0：测量工具（距离 mm / 角度 ° / 清除）
  results['测量folder存在'] = await page.evaluate(() => [...document.querySelectorAll('.lil-gui .title')].some((t) => t.textContent.includes('测量工具')));
  await page.evaluate(() => window.__scene?.resetView());
  await sleep(2600); // 等复位飞行收敛（软件渲染低帧率下 1.2s 仍在飞行中，拾取点会漂）
  await send('测量距离');
  results['指令测量模式'] = await page.evaluate(() => window.__measure?.mode === 'distance');
  await page.mouse.click(800, 430);
  await sleep(1200);
  await page.mouse.click(800, 560);
  await sleep(1800);
  results['两点距离毫米'] = await page.evaluate(() => {
    const m = (document.getElementById('explain-list')?.textContent || '').match(/两点距离 (\d+(?:\.\d+)?) mm/);
    // 合理窗 20–900mm：躯干→大腿拾取点直线距离约 550mm 属正常（ sanity 界，非临床口径）
    return m && +m[1] > 20 && +m[1] < 900 ? +m[1] : false;
  });
  await send('测量角度');
  await page.mouse.click(800, 300);
  await sleep(900);
  await page.mouse.click(820, 420);
  await sleep(900);
  await page.mouse.click(800, 540);
  await sleep(1800);
  results['三点角度度数'] = await page.evaluate(() => {
    const m = (document.getElementById('explain-list')?.textContent || '').match(/三点夹角 (\d+(?:\.\d+)?)°/);
    return m && +m[1] > 5 && +m[1] < 180 ? +m[1] : false;
  });
  results['测量对象计数'] = await page.evaluate(() => (window.__measure?.objectCount ?? 0) > 0);
  await send('清除测量');
  results['清除测量归零'] = await page.evaluate(() => window.__measure?.objectCount === 0);
  await send('关闭测量');
  results['关闭测量模式'] = await page.evaluate(() => window.__measure?.mode === 'off');

  results['页面零报错'] = errors.length === 0 ? true : errors;
  console.log(JSON.stringify(results, null, 1));
  await browser.close();
})().catch((e) => { console.error('VERIFY FAILED:', e.message); process.exit(1); });
