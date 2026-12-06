// v60shots.cjs —— v6.0 证据截图：两点距离 / 三点角度 / 公网 Pages 页（PUBLIC_URL 可选）
// 环境变量：VERIFY_URL（默认 5173）、CHROME_PATH（默认 Windows Edge）、PUBLIC_URL（公网 Pages 地址）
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
  await sleep(4000);
  const send = async (t) => {
    await page.$eval('#cmd-input', (el) => (el.value = ''));
    await page.type('#cmd-input', t);
    await page.click('#cmd-apply');
    await sleep(1800);
  };

  // 1 两点距离：躯干表面两点，毫米读数标签
  await send('测量距离');
  await page.mouse.click(800, 380);
  await sleep(500);
  await page.mouse.click(800, 560);
  await sleep(900);
  await page.screenshot({ path: path.join(OUT, 'v60_1_两点距离.png') });

  // 2 三点角度：上肢三点，顶点为第二点
  await send('清除测量');
  await send('测量角度');
  await page.mouse.click(755, 280);
  await sleep(400);
  await page.mouse.click(760, 400);
  await sleep(400);
  await page.mouse.click(750, 500);
  await sleep(900);
  await page.screenshot({ path: path.join(OUT, 'v60_2_三点角度.png') });
  await send('清除测量');
  await send('关闭测量');

  // 3 公网 Pages 页（部署完成后用 PUBLIC_URL 重跑本脚本补拍）
  if (process.env.PUBLIC_URL) {
    const p2 = await browser.newPage();
    await p2.setViewport({ width: 1600, height: 900 });
    await p2.goto(process.env.PUBLIC_URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await p2.waitForFunction(() => !document.getElementById('loading'), { timeout: 180000 });
    await sleep(5000);
    await p2.screenshot({ path: path.join(OUT, 'v60_3_公网页.png') });
    await p2.close();
  } else {
    await send('矢状剖切');
    await sleep(900);
    await page.screenshot({ path: path.join(OUT, 'v60_3_剖切兼容.png') });
    await send('关闭剖切');
  }

  await browser.close();
  console.log('v60 shots done');
})().catch((e) => { console.error('SHOTS FAILED:', e.message); process.exit(1); });
