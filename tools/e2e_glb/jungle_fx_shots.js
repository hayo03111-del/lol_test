// 273차: 정글 원작 이펙트 점검 - 신속의 성소(원작 Sru_CrabWard 동작·시야 고리·속도 버프·땅속으로)와 돌거북 나뉘기(던지기·떨어짐)를 찍는다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/jungle_fx_shots.js [출력 폴더]
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'jungle_fx_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); if (/EPIC ANIM|Epic VFX|LoL VFX/.test(m.text())) errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status|favicon/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const v = window.__e2eEval('visionSystem'); if (v) v.setEnabled(false); });
  const shot = async (name) => page.screenshot({ path: path.join(OUT, name + '.png'), clip: { x: 0, y: 40, width: 790, height: 520 } });
  const r = { shrine: [], krug: [] };
  // ---- 신속의 성소 ----
  await page.evaluate(() => window.__e2e.setGameTimeSec(174.5));
  await page.waitForFunction(() => window.__e2eEval('jungleMonsters').some((m) => m.kind === 'sru_crab' && m._ska), null, { timeout: 90000 });
  await page.waitForTimeout(3000);
  const crabAt = await page.evaluate(() => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller;
    const u = ev('jungleMonsters').find((m) => m.kind === 'sru_crab');
    c.root.position.set(u.mesh.position.x + E.lolRangeToWorld(700), 0, u.mesh.position.z);
    c.targetPos = null; E.cameraRig.distance = 9; E.cameraRig.minimapFocus = u.mesh.position.clone();
    u.hp = 1; ev('applyDamage')(u, { rawDamage: 999, damageType: 'PHYSICAL', source: c });
    return { x: u.mesh.position.x, z: u.mesh.position.z };
  });
  const st = () => page.evaluate(() => { const ev = window.__e2eEval, rs = ev('riftState'); const s = rs && rs.shrines[0]; const c = window.controller;
    return s ? { ward: !!s.ward, ska: !!(s.ward && s.ward._ska), clip: s.ward && s.ward._ska && s.ward._ska.base && s.ward._ska.base.req, ring: !!s.ring, fallback: !!s.mesh, ended: !!s.ended, speedFx: !!c._shrineSpeedFx,
      fx: s.ward && s.ward._epicFxKeyed ? Object.keys(s.ward._epicFxKeyed).filter((k) => s.ward._epicFxKeyed[k]) : [] } : null; });
  for (let i = 0; i < 5; i++) { r.shrine.push(['spawn', i, await st()]); await shot('shrine_spawn_' + i); await page.waitForTimeout(800); }
  await page.waitForTimeout(3000); r.shrine.push(['idle', await st()]); await shot('shrine_idle');
  // 챔피언을 성소 안으로(속도 버프)
  await page.evaluate((p) => { const c = window.controller, E = window.__e2e; c.root.position.set(p.x + E.lolRangeToWorld(150), 0, p.z); c._riftLastDealtAt = -1e12; c.targetPos = { x: p.x + E.lolRangeToWorld(400), z: p.z }; }, crabAt);
  await page.waitForTimeout(700); r.shrine.push(['speed', await st()]); await shot('shrine_speed');
  // 끝: 남은 시간을 줄인다
  await page.evaluate(() => { const rs = window.__e2eEval('riftState'); rs.shrines[0].until = window.__e2eEval('riftNow')() + 0.2; });
  for (let i = 0; i < 5; i++) { await page.waitForTimeout(500); r.shrine.push(['end', i, await st()]); await shot('shrine_end_' + i); }
  await page.waitForTimeout(3000); r.shrine.push(['gone', await page.evaluate(() => window.__e2eEval('riftState').shrines.length)]);
  // ---- 돌거북 나뉘기 ----
  await page.evaluate(() => window.__e2e.setGameTimeSec(400));
  await page.waitForFunction(() => window.__e2eEval('jungleMonsters').some((m) => m.kind === 'sru_krug' && m.camp.id === 'blueKrugs' && m._ska), null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const E = window.__e2e, ev = window.__e2eEval, c = window.controller;
    const u = ev('jungleMonsters').find((m) => m.kind === 'sru_krug' && m.camp.id === 'blueKrugs');
    c.root.position.set(u.mesh.position.x + E.lolRangeToWorld(500), 0, u.mesh.position.z); c.targetPos = null; E.cameraRig.distance = 9; E.cameraRig.minimapFocus = u.mesh.position.clone();
    u.hp = 1; ev('applyDamage')(u, { rawDamage: 999, damageType: 'PHYSICAL', source: c }); });
  const ks = () => page.evaluate(() => { const ev = window.__e2eEval; return { minis: ev('jungleMonsters').filter((m) => m.kind === 'sru_krugminimini' && m.camp.id === 'blueKrugs').length, pending: ev('_jungleSplits').length,
    camp: ev('jungleCamps').find((k) => k.id === 'blueKrugs')._splitPending }; });
  for (let i = 0; i < 8; i++) { r.krug.push([i, await ks()]); await shot('krug_' + i); await page.waitForTimeout(250); }
  await page.waitForTimeout(1000); r.krug.push(['after', await ks()]); await shot('krug_after');
  r.errors = errors;
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
