// 249차: 협곡 원작 바닥 그림·우물 소품 점검 - 바닥 텍스처 로딩, 소품 메시 부착, 화면(우물·상점·미드·용/바론 둥지·탑).
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/sr_ground_check.js [출력 폴더]   (E2E_HIDE_MAP 없이)
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'sr_ground_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForFunction(() => { const g = window.__e2eEval("srOriginalGeometry"); return g && g.loaded && g.brushLoaded; }, null, { timeout: 180000 }).catch(() => {}); await page.waitForTimeout(8000);
  const r = await page.evaluate(() => {
    const E = window.__e2e, ev = window.__e2eEval, out = {};
    let groundTex = null;
    E.howlingAbyssMap.group.traverse((o) => { if (o.material && o.material.map && o.material.map.image && /sr_ground/.test(o.material.map.image.currentSrc || o.material.map.image.src || '')) groundTex = o.material.map.image; });
    out.groundTexture = groundTex ? groundTex.width + 'x' + groundTex.height : null;
    out.props = ev('srFountainProps').map((p) => p.mesh + ':' + (p.attached ? 'ok' : 'none'));
    const mm = document.querySelector('#minimap img, #minimap canvas');
    out.minimap = !!mm;
    return out;
  });
  const views = process.env.E2E_VIEWS ? JSON.parse(process.env.E2E_VIEWS) : [['fountain_blue', [600, 700], 30], ['shop_blue', [208, 1297], 14], ['mid', [7400, 7400], 34], ['dragon', [9866, 4414], 30], ['baron', [5007, 10471], 30], ['top', [1500, 12500], 34], ['shop_red', [13744, 14822], 14]];
  for (const [name, lol, dist] of views) {
    await page.evaluate(([lol, dist]) => {
      const E = window.__e2e, c = window.controller, ev = window.__e2eEval;
      c.root.position.copy(ev('srLolToWorld')(lol)); c.targetPos = null; c.currentTarget = null;
      E.cameraRig.distance = dist; c.hp = c.maxHp;
    }, [lol, dist]);
    await page.waitForTimeout(1200);
    if (process.env.E2E_PRE) await page.evaluate(process.env.E2E_PRE);
    await page.screenshot({ path: path.join(OUT, `ground_${name}.png`) });
  }
  if (process.env.E2E_PROBE) r.probe = await page.evaluate(process.env.E2E_PROBE);
  r.errors = errors.slice(0, 10);
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
})();
