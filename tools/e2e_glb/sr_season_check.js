// 258차: 2026 시즌 협곡 점검 - 귀환 신속(우물을 나서면 +80%, 끝 지점 표식), 페이라이트 슈퍼 와드(시야 +25%·원작 영역),
//   포탑 플레이팅·수정 과성장, 시작 골드, 아타칸 없음.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/sr_season_check.js [출력 폴더]
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'sr_season_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status|favicon/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__e2eEval('sr26Fx').state === 'ready', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const r = {};
  // 1. 시작: 골드 500, 우물 안, 아타칸 없음
  Object.assign(r, await page.evaluate(() => {
    const c = window.controller, ev = window.__e2eEval;
    return { gold: Math.round(c.gold || 0), inBase: !!c._sr26InBase, atakhan: /atakhan/i.test(Object.keys(window).join(' ')) };
  }));
  // 2. 귀환 신속: 위 라인으로 나서면 +80%, 끝 지점 표식
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, c = window.controller, ev = window.__e2eEval, out = {};
    c.root.position.copy(ev('srLolToWorld')([700, 700])); c.targetPos = null; // 우물
    await E.realWait(500);
    out.inBaseAtFountain = !!c._sr26InBase;
    const ms0 = ev('getMoveSpeedBuffPercent')(c);
    c.root.position.copy(ev('srLolToWorld')([1250, 4400])); c.targetPos = null;
    E.cameraRig.distance = 22;
    await E.realWait(600);
    out.hg = !!c._sr26Hg; out.hgMs = +(ev('getMoveSpeedBuffPercent')(c) - ms0).toFixed(3);
    out.hgMarkers = (ev('sr26Fx').hgShown || []).length;
    out.endpointTop = Math.round(ev('sr26HomeguardEndpoint')('BLUE', 'L', 0));
    return out;
  }));
  await page.screenshot({ path: path.join(OUT, 'season_homeguard.png') });
  // 3. 페이라이트: 본진 위 패드에 와드 → 슈퍼 와드
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, c = window.controller, ev = window.__e2eEval, out = {};
    const pad = ev('sr26Fx').pads.find((p) => p.name === 'OrderBaseTop');
    const pos = ev('srLolToWorld')([pad.x, pad.z]);
    c.root.position.copy(ev('srLolToWorld')([pad.x - 200, pad.z - 200])); c.targetPos = null; c._sr26Hg = null;
    await E.realWait(900);
    out.padFx = !!pad.sys;
    const w = ev('wardSystem').place(c, 'stealth', pos);
    out.wardRadius = w.visionRadius; out.region = !!w._sr26Region; out.regionMesh = !!(w._sr26RegionMesh && w._sr26RegionMesh.visible !== false);
    await E.realWait(800);
    // 영역 안·와드 원(1125) 밖인 점이 시야 안인가
    const poly = w._sr26Region.poly, vs = ev('visionSystem');
    let probe = null;
    for (const q of pad.region) {
      const t = ev('srLolToWorld')(q), cx = w._sr26Region.position;
      const p = new E.THREE.Vector3(t.x + (cx.x - t.x) * 0.1, 0, t.z + (cx.z - t.z) * 0.1);
      if (ev('visionPolyContains')(poly, p.x, p.z) && Math.hypot(p.x - pos.x, p.z - pos.z) > E.lolRangeToWorld(1200)) { probe = p; break; }
    }
    out.regionProbe = probe ? vs.isPointVisibleTo('BLUE', probe) : 'no-probe';
    out.regionMeshVisible = !!(w._sr26RegionMesh && w._sr26RegionMesh.visible);
    E.cameraRig.distance = 30;
    return out;
  }));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'season_faelight.png') });
  // 4. 포탑 플레이팅·수정 과성장(1:40 뒤)
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, c = window.controller, ev = window.__e2eEval, out = {};
    const T = E.turrets.find((t) => t.team === 'RED' && t.lane === 'C' && t.type === ev('TURRET_TYPE').OUTER1);
    out.plates = T._sr26Plates;
    E.setGameTimeSec(160); await E.realWait(1500);
    out.overgrowth = !!(T._sr26Og && T._sr26Og.shownAt != null); out.ogVisual = !!(T._sr26Og && T._sr26Og.visual);
    c.root.position.copy(T.mesh.position).add(new E.THREE.Vector3(E.lolRangeToWorld(900), 0, 0)); c.targetPos = null;
    E.cameraRig.distance = 18;
    return out;
  }));
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(OUT, 'season_overgrowth.png') });
  r.errors = errors.slice(0, 10);
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
})();
