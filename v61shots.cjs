// v61shots.cjs —— v6.1 产品级 UI 证据截图（Edge headless + SwiftShader）
const puppeteer = require('puppeteer-core');
const path = require('path');
const OUT = __dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  await page.goto(process.env.VERIFY_URL || 'http://localhost:5173/', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => !document.getElementById('loading'), { timeout: 120000 });
  await sleep(4500);

  // 1 默认全身 + 产品级控制台全貌
  await page.screenshot({ path: path.join(OUT, 'v61_1_默认全身.png') });

  // 2 右侧参数控制台特写（开关/滑条/分组树）
  await page.screenshot({ path: path.join(OUT, 'v61_2_右侧控制台.png'), clip: { x: 1240, y: 56, width: 360, height: 620 } });

  // 3 顶栏 HUD + 左侧控制台栈特写
  await page.screenshot({ path: path.join(OUT, 'v61_3_顶栏左栈.png'), clip: { x: 0, y: 0, width: 620, height: 620 } });

  // 4 测量模式：HUD DIST + 标注牌
  const send = async (t) => {
    await page.$eval('#cmd-input', (el) => (el.value = ''));
    await page.type('#cmd-input', t);
    await page.click('#cmd-apply');
    await sleep(1500);
  };
  await send('测量距离');
  await page.mouse.click(800, 380);
  await sleep(1200);
  await page.mouse.click(800, 560);
  await sleep(1800);
  await page.screenshot({ path: path.join(OUT, 'v61_4_测量HUD.png') });
  await send('清除测量，关闭测量');

  // 5 纸白主题适配
  await page.evaluate(() => {
    const c = [...document.querySelectorAll('.lil-gui .controller')].find((el) => el.querySelector('.name')?.textContent.trim() === '背景风格');
    const sel = c?.querySelector('select');
    if (sel) {
      sel.value = 'paper';
      sel.dispatchEvent(new Event('change'));
    }
  });
  await sleep(1500);
  await page.screenshot({ path: path.join(OUT, 'v61_5_纸白主题.png') });

  console.log('v61 shots done');
  await browser.close();
})().catch((e) => { console.error('SHOTS FAILED:', e.message); process.exit(1); });
