// 247차: 소환사의 협곡(?map=sr) 점검 - 맵·구조물 개수와 원작 좌표, 길찾기·벽 통과 금지, 3라인 웨이브, 보호 순서, 화면.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/sr_map_check.js [출력 폴더]
//   맵을 보이게 찍으려면 E2E_HIDE_MAP을 주지 않는다.
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'sr_map_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.__e2e.nexusBuildings.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const E = window.__e2e, T = E.THREE, map = E.howlingAbyssMap, c = window.controller, out = {};
    out.mapId = map.id;
    out.turrets = { BLUE: E.turrets.filter((t) => t.team === 'BLUE').length, RED: E.turrets.filter((t) => t.team === 'RED').length };
    out.inhibitors = E.inhibitorBuildings.length; out.nexus = E.nexusBuildings.length;
    out.brushes = E.brushSystem ? E.brushSystem.brushes.length : 0;
    // 원작 좌표: 파랑 미드 외곽 포탑(5846,6397) ↔ 빨강 미드 외곽(8955,8510) 거리
    const L = E.lolRangeToWorld(1);
    const outerC = (team) => E.turrets.find((t) => t.team === team && t.type === 'outer1' && t.lane === 'C');
    out.midOuterDistLol = +(E.getWorldPosition(outerC('BLUE')).distanceTo(E.getWorldPosition(outerC('RED'))) / L).toFixed(1);
    out.midOuterDistWant = +Math.hypot(8955.434 - 5846.0967, 8510.48 - 6396.7505).toFixed(1);
    // 보호 순서
    const prot = (pred) => { const s = E.turrets.find(pred) || E.inhibitorBuildings.find(pred) || E.nexusBuildings.find(pred); return window.__e2eEval('isStructureProtected')(s); };
    out.protect = {
      outer: prot((t) => t.team === 'RED' && t.type === 'outer1' && t.lane === 'L'),
      inner: prot((t) => t.team === 'RED' && t.type === 'outer2' && t.lane === 'L'),
      inhib: prot((t) => t.team === 'RED' && t.isInhibitor && t.lane === 'L'),
      nexusTurret: prot((t) => t.team === 'RED' && t.type === 'nexusTwin'),
      nexus: prot((t) => t.team === 'RED' && t.isNexus),
    };
    // 길찾기: 파랑 출현 → 빨강 출현, 경유점 사이가 모두 걸을 수 있는 직선인지
    const a = E.getTeamSpawnPosition('BLUE'), b = E.getTeamSpawnPosition('RED');
    const t0 = performance.now(); const path = map.findPath(a, b); out.pathMs = +(performance.now() - t0).toFixed(1);
    let ok = !!path, prev = a, len = 0; if (path) for (const p of path) { if (!map.lineWalkable(prev, p)) ok = false; len += prev.distanceTo(p); prev = p; }
    out.path = { points: path ? path.length : 0, allWalkable: ok, lengthLol: Math.round(len / L) };
    // 벽 넘어 클릭: 파랑 우물 근처에서 정글 벽 너머(빨강 레드 버프 쪽) 지점으로 걷게 하고 2.5초 동안 벽 속에 들어가는지 본다
    const start = map.clampPosition(new T.Vector3().copy(E.getTeamSpawnPosition('BLUE')));
    c.root.position.copy(start);
    const tgtLol = [7800, 4000]; // 봇 정글 안쪽
    const tgt = window.__e2eEval('srLolToWorld')(tgtLol); map.clampPosition(tgt);
    c.moveTo(tgt);
    let inWall = 0, samples = 0;
    for (let i = 0; i < 25; i++) { await E.realWait(100); samples++; if (!map.isInsidePlayableArea(c.root.position)) inWall++; }
    out.walk = { inWallSamples: inWall, samples, movedLol: Math.round(c.root.position.distanceTo(start) / L), usedPath: !!(c._nav && c._nav.path !== undefined) };
    // 웨이브: 29초로 옮기고 첫 웨이브(0:30)가 3라인 모두에 나오는지
    E.setGameTimeSec(29.5);
    await E.realWait(5000);
    const lanes = {}; for (const m of E.minions) { const k = m.team + ':' + (m.lane || '?'); lanes[k] = (lanes[k] || 0) + 1; }
    out.wave = lanes;
    return out;
  });
  // 화면: 파랑 기지, 미드, 미니맵
  const shots = [['base', 'BLUE'], ['mid', null]];
  for (const [name, team] of shots) {
    await page.evaluate(([team]) => {
      const E = window.__e2e, T = E.THREE, c = window.controller;
      const p = team ? E.getTeamSpawnPosition(team) : new T.Vector3(0, 0, 0);
      c.root.position.copy(E.howlingAbyssMap.clampPosition(p)); c.targetPos = null;
      E.cameraRig.distance = 34;
    }, [team]);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, `sr_${name}.png`) });
  }
  const mm = await page.$('#minimap');
  if (mm) await mm.screenshot({ path: path.join(OUT, 'sr_minimap.png') });
  r.errors = errors.slice(0, 10);
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
})();
