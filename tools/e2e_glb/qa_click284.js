// (284차 qa_click284.js의 준비 부분은 minion_click_check.js와 같다) 64차 미니언 때리기 점검(헤드리스 Chromium, 실제 마우스): 미니언 몸통 좌클릭·우클릭 = 공격(예전엔 우클릭이 이동만 했고
// 몸통 클릭은 판정이 빗나갔다), 선택 반경 가장자리 클릭, 빈 땅 우클릭 = 이동, A + 좌클릭 공격 이동(미니언 옆 땅을 눌러도
// 공격), 겹친 미니언 중 커서에 가까운 쪽 선택, 미니언 공격 동작 속도 맞춤, 콘솔 오류.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/minion_click_check.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push((e.stack || e.message).slice(0, 300)));
  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 30000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'garen' && window.__e2e.turrets.length, null, { timeout: 90000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const E = window.__e2e;
    for (const id of ['debugPanel', 'helpBox', 'championPanel']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
    window.__setup = (types) => {
      const c = window.controller, V = (x, z) => new E.THREE.Vector3(x, 0, z);
      for (const m of [...E.minions]) { m.isDead = true; E.scene.remove(m.mesh); } E.minions.length = 0;
      c._clearActionTimers && c._clearActionTimers(); c.currentTarget = null; c.attackOrderActive = false; c.setState('IDLE'); c.targetPos = null; c.hp = c.maxHp;
      c.root.position.set(0, 0, -4);
      for (const d of E.dummies) d.mesh.position.set(40, 0, 40);
      const out = types.map(([t, x, z]) => { const m = E.createMinion(t, V(x, z), E.getTurretGameTimeSec(), 'RED'); m.hp = m.maxHp = 5000; m._frozen = true; m.moveSpeedWorld = 0; m.attackDamage = 0; E.minions.push(m); return m; });
      return out.length;
    };
    window.__screen = (i, frac = 0.5, side = 0) => {
      const m = E.minions[i]; const p = m.mesh.position.clone(); p.y += (m.modelHeight || 0.8) * frac;
      if (side) { const r = new E.THREE.Vector3().setFromMatrixColumn(E.camera.matrixWorld, 0).normalize(); p.addScaledVector(r, side * m.selectionRadius); }
      const v = p.project(E.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
    };
  });
  const r = {}, fails = [];
  const settle = () => page.waitForTimeout(700);
  // 1) 선택 반경 바로 밖(1.25배) 우클릭 = 이동(원작은 클릭 여유가 없다). 예전엔 최소 12픽셀 여유 때문에 공격이 됐다.
  await page.evaluate(() => window.__setup([['melee', 0, 0]])); await settle();
  let s = await page.evaluate(() => window.__screen(0, 0.05, 1.25));
  r.besideIsMove = await page.evaluate((s) => !window.getEnemyHit(s.x, s.y, { includeWards: true }), s);
  s = await page.evaluate(() => window.__screen(0, 0.05, 0.85));
  r.insideIsHit = await page.evaluate((s) => window.getEnemyHit(s.x, s.y, { includeWards: true }) === window.__e2e.minions[0], s);
  // 2) 카메라에서 본 같은 줄에 앞뒤로 선 두 미니언: 광선에 먼저 닿는 앞쪽(뒤쪽이 더 큰 대포 미니언이어도)
  await page.evaluate(() => window.__setup([['melee', 0, 0], ['siege', 0, 0]])); await settle();
  r.front = await page.evaluate(() => {
    const E = window.__e2e, d = new E.THREE.Vector3(); E.camera.getWorldDirection(d); d.y = 0; d.normalize();
    E.minions[1].mesh.position.addScaledVector(d, 1.2); // 뒤쪽(카메라에서 멀어지는 쪽)
    E.minions[0].mesh.updateMatrixWorld(true); E.minions[1].mesh.updateMatrixWorld(true);
    const s = window.__screen(0, 0.5);
    const u = window.getEnemyHit(s.x, s.y, {}); return { ok: u === E.minions[0], picked: E.minions.indexOf(u) };
  });
  // 3) 챔피언만(`): 미니언이 앞을 가려도 뒤의 챔피언을 고른다 - 허수아비(챔피언 취급) 대신 상대 봇 하나
  // 4) 판정 비용: 미니언 20마리에서 커서 판정 1번
  await page.evaluate(() => window.__setup(Array.from({ length: 20 }, (_, i) => ['melee', (i % 5) - 2, Math.floor(i / 5) - 2]))); await settle();
  r.msPerPick = await page.evaluate(() => { const t = performance.now(); for (let i = 0; i < 50; i++) window.getEnemyHit(500 + i * 4, 400, { includeWards: true }); return +((performance.now() - t) / 50).toFixed(2); });
  // 5) 285차: 적을 우클릭한 채 빈 땅으로 끌기 - 끄는 동안은 그 적 공격 유지, 뗀 자리(땅)로 이동
  await page.evaluate(() => window.__setup([['melee', 0, 0]])); await settle();
  let m0 = await page.evaluate(() => window.__screen(0, 0.5)), g0 = await page.evaluate(() => window.__screen(0, 0, 8));
  await page.mouse.move(m0.x, m0.y); await page.mouse.down({ button: 'right' });
  await page.mouse.move(g0.x, g0.y, { steps: 6 }); await page.waitForTimeout(400);
  r.dragKeepsAttack = await page.evaluate(() => window.controller.currentTarget === window.__e2e.minions[0]);
  await page.evaluate(() => window.addEventListener('pointerup', (e) => { window.__upGround = window.getGroundPoint(e.clientX, e.clientY); }, { once: true }));
  await page.mouse.up({ button: 'right' }); await page.waitForTimeout(150);
  r.releaseMoves = await page.evaluate((g0) => { const c = window.controller, gp = window.__upGround, mk = window.__e2eEval('activeMarkers'); const last = mk[mk.length - 1];
    return { target: !!c.currentTarget, state: c.state, toRelease: !!(last && gp && Math.hypot(last.mesh.position.x - gp.x, last.mesh.position.z - gp.z) < 0.05) }; }, g0);
  // 6) 빈 땅을 우클릭한 채 미니언 위로 끌어 떼기 - 뗀 자리의 미니언 공격
  await page.evaluate(() => window.__setup([['melee', 0, 0]])); await settle();
  m0 = await page.evaluate(() => window.__screen(0, 0.5)); g0 = await page.evaluate(() => window.__screen(0, 0, -8));
  await page.mouse.move(g0.x, g0.y); await page.mouse.down({ button: 'right' });
  await page.mouse.move(m0.x, m0.y, { steps: 6 }); await page.mouse.up({ button: 'right' }); await page.waitForTimeout(150);
  r.releaseOnEnemyAttacks = await page.evaluate(() => window.controller.currentTarget === window.__e2e.minions[0]);
  // 7) 적을 누르고 제자리에서 떼기 - 그대로 공격
  await page.evaluate(() => window.__setup([['melee', 0, 0]])); await settle();
  m0 = await page.evaluate(() => window.__screen(0, 0.5));
  await page.mouse.click(m0.x, m0.y, { button: 'right' }); await page.waitForTimeout(150);
  r.clickStillAttacks = await page.evaluate(() => window.controller.currentTarget === window.__e2e.minions[0]);
  if (!r.dragKeepsAttack) fails.push('drag from enemy: keep attacking while held');
  if (!(r.releaseMoves.toRelease && !r.releaseMoves.target && r.releaseMoves.state === 'MOVE')) fails.push('release on ground: move there');
  if (!r.releaseOnEnemyAttacks) fails.push('release on enemy: attack');
  if (!r.clickStillAttacks) fails.push('plain click attack');
  if (!r.besideIsMove) fails.push('beside the selection radius should be a ground click');
  if (!r.insideIsHit) fails.push('inside selection radius should pick');
  if (!r.front.ok) fails.push('overlap: front unit first');
  if (!(r.msPerPick < 8)) fails.push('pick too slow');
  r.errors = errors; if (errors.length) fails.push('page errors');
  console.log(JSON.stringify({ r, fails }, null, 1));
  await browser.close(); srv.close(); process.exit(fails.length ? 1 : 0);
})();
