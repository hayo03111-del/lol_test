// 257차: 원소 협곡(Rift Shift) 점검 - 원작 원소 지형 메시(레이어)·이동 격자 덮어쓰기·맵 이펙트 마스크·풀 색/안개/미니맵 그림 전환.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/sr_shift_check.js [출력 폴더]
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'sr_shift_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status|favicon/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root && window.__e2eEval('srOriginalGeometry') && window.__e2eEval('srOriginalGeometry').brushLoaded, null, { timeout: 180000 });
  const look = (lol, name) => page.evaluate(async ([lol]) => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller;
    c.root.position.copy(ev('srLolToWorld')(lol)); c.targetPos = null; E.cameraRig.distance = 20;
    await E.realWait(1500);
  }, [lol]).then(() => page.screenshot({ path: path.join(OUT, name + '.png') }));
  const state = () => page.evaluate(() => {
    const ev = window.__e2eEval, m = ev('howlingAbyssMap'), o = ev('srOriginalGeometry'), R = ev('srRiftShift'), V = ev('srMapVfx');
    const vis = o.meshes.filter((x) => x.visible), sum = (a) => a.reduce((s, v) => s + v, 0);
    return { element: m.riftShiftElement, mask: R.mask, riftLoaded: o.riftLoaded, meshes: o.meshes.length, visible: vis.length, riftVisible: vis.filter((x) => !(x.userData.srLayers & 1)).length,
      brushVisible: vis.filter((x) => x.userData.srGeoBrush).length, walk: sum(m.nav.walk), grass: sum(m.nav.grass), vfxMask: V.mask, vfxOn: V.placements.filter((p) => p.sys).map((p) => p.system).slice(0, 400),
      grassTint: (ev('srGeoShared').grassTintU.value || {}).image ? ev('srGeoShared').grassTintU.value.image.src.split('/').pop() : null, minimap: m.minimap && m.minimap.canvas.src ? m.minimap.canvas.src.split('/').pop() : null };
  });
  const r = {};
  const PIT = [9866, 4414];
  await look(PIT, 'base_pit'); r.base = await state();
  for (const [el, sec] of [['fire', 9], ['earth', 9], ['water', 10]]) {
    await page.evaluate((el) => window.__e2eEval('riftApplyShift')(el), el);
    await page.waitForTimeout(3000); await look(PIT, el + '_pit_mid');
    await page.waitForTimeout(sec * 1000); await look(PIT, el + '_pit');
    if (el === 'earth') await look([7000, 12000], 'earth_topjungle');
    if (el === 'water') await look([3400, 8300], 'water_bluecamp');
    const s = await state(); s.vfxOn = s.vfxOn.filter((n) => /SRX_|Braziers/i.test(n)).slice(0, 12); r[el] = s;
  }
  await page.evaluate(() => window.__e2eEval('riftApplyShift')(null)); await page.waitForTimeout(500); r.back = await state(); delete r.back.vfxOn; delete r.base.vfxOn;
  r.errors = errors.slice(0, 10);
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1));
  const ok = r.fire.riftVisible > 0 && r.earth.riftVisible > r.fire.riftVisible && r.fire.brushVisible < r.base.brushVisible && r.fire.walk === 53305 && r.water.grass > r.base.grass
    && r.back.walk === r.base.walk && r.back.riftVisible === 0 && /infernal/.test(r.fire.minimap || '') && /grasstint_srx_mountain/.test(r.earth.grassTint || '') && !errors.length;
  console.log(ok ? 'ALL OK' : 'CHECK FAILED');
  await browser.close(); srv.close();
  process.exit(ok ? 0 : 1);
})();
