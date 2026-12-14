// QA(209차): 온라인 1:1 대전 - 부쉬·안개 속 상대의 머리 위 표시(체력 바·이름)가 화면에 남지 않는지.
// 버그: 상대가 부쉬에 숨으면 몸은 사라지는데 머리 위 체력 바가 보였다.
//   - 시야(vision_system.js)가 몸(root)과 체력 바(CSS2D)를 숨겨도, 죽음 화면 처리(death_screen_ui.js)가 매 프레임 "살아 있으면 체력 바 보이기"로 되돌렸다.
//   - three.js CSS2DRenderer는 부모가 숨겨져도 자식 CSS2D(체력 바)를 그린다.
//   - 같은 종류: 미니언 갱신(updateMinionCombat)이 매 프레임 몸을 보이게 해서 안개 속 적 미니언이 몸·체력 바째 보였다.
// 확인: 방장 화면(시야로 숨김)과 참가자 화면(안개 속 유닛은 위치를 받지 못함) 둘 다, 그리고 상대가 부쉬에서 나오면 다시 보이는지.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 [LAG=80] node tools/e2e_glb/qa_online_fog_check.js  (실패 항목이 있으면 종료 코드 1)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path');
const startServer = require('./server.js');
const { createRelayServer } = require(path.resolve(__dirname, '../../server/relay.js'));
const LAG = Number(process.env.LAG || 80);
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const relay = createRelayServer({ lagMs: LAG }); await new Promise((r) => relay.listen(0, '127.0.0.1', r));
  const wsUrl = `ws://127.0.0.1:${relay.address().port}/ws`;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async (champ, tag) => {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(tag + ': ' + e.message.slice(0, 200)));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
    await page.evaluate((id) => { const s = document.getElementById('libraryChampSelect'); s.value = id; s.dispatchEvent(new Event('change')); }, champ);
    await page.waitForFunction((id) => window.controller && window.controller.championId === id, champ, { timeout: 60000 });
    await page.waitForTimeout(800);
    return page;
  };
  const host = await open('garen', 'host'), guest = await open('ashe', 'guest');
  const r = { lag: LAG }, fails = [];
  const check = (name, ok) => { r[name] = !!ok; if (!ok) fails.push(name); };
  const realWait = (p, ms) => p.evaluate((ms) => window.__e2e.realWait(ms), ms);
  // 방 만들기 → 참가 → 둘 다 확정 → 시작
  const ui = (p, name, code) => p.evaluate(([url, name, code]) => {
    window.openNetLobby();
    document.getElementById('netServerUrl').value = url; document.getElementById('netName').value = name;
    if (code) { document.getElementById('netJoinCode').value = code; document.getElementById('netJoinBtn').click(); } else document.getElementById('netCreateBtn').click();
  }, [wsUrl, name, code]);
  await ui(host, '방장', null);
  await host.waitForFunction(() => window.netState && window.netState.code && document.getElementById('nlCode').textContent === window.netState.code, null, { timeout: 10000 });
  await ui(guest, '참가자', await host.evaluate(() => document.getElementById('nlCode').textContent));
  await guest.waitForFunction(() => window.netState && window.netState.pick && document.getElementById('netPickBar').classList.contains('show'), null, { timeout: 15000 });
  await realWait(guest, 3 * LAG + 400);
  await guest.evaluate(() => document.getElementById('lobbyStartBtn').click());
  await realWait(guest, 3 * LAG + 400);
  await host.evaluate(() => document.getElementById('lobbyStartBtn').click());
  await guest.waitForFunction(() => window.netState && window.netState.ready, null, { timeout: 90000 });
  await host.waitForFunction(() => window.netState && !window.netState.locked && window.netState.guestReady, null, { timeout: 30000 });
  await guest.waitForFunction(() => !window.netState.locked, null, { timeout: 30000 });
  await realWait(guest, 800);

  // 화면에 실제로 그려지는 체력 바인가(CSS2DRenderer가 정한 display + 문서에 붙어 있음 + 화면 안)
  const BAR = `(u) => { const el = u && u.healthBarLabelDiv; if (!el || !el.isConnected) return false; for (let n = el; n; n = n.parentElement) if (getComputedStyle(n).display === 'none') return false; const b = el.getBoundingClientRect(); return b.width > 0 && b.right > 0 && b.bottom > 0 && b.left < innerWidth && b.top < innerHeight; }`;
  // 방장(가렌·파랑)이 오른쪽 부쉬 바로 밖, 참가자 챔피언(애쉬·빨강)을 그 부쉬 안에 둔다(방장이 시뮬레이션하므로 방장 쪽에서 옮긴다).
  // 카메라는 두 화면 모두 부쉬를 본다. 미니언·포탑이 끼어들지 않게 둘 다 미니언이 없는 곳(부쉬 근처)에 두고 바로 잰다.
  const place = (inBrush) => host.evaluate(([inBrush]) => {
    const E = window.__e2e, B = E.brushSystem, c = window.controller, opp = E.enemyBots[0], bc = B.brushes[2].center;
    // 방장은 부쉬에서 900 떨어진 곳(시야 1350 안, 애쉬 평타 사거리 600 밖 - 부쉬 안에서 평타하면 원작처럼 드러나므로)
    c.root.position.set(bc.x - E.lolRangeToWorld(900), 0, bc.z); c.stop && c.stop();
    opp.root.position.set(inBrush ? bc.x : bc.x - E.lolRangeToWorld(500), 0, bc.z);
    if (opp.stop) opp.stop();
    return { oppInBrush: !!B.brushAt(opp.root.position), hostInBrush: !!B.brushAt(c.root.position) };
  }, [inBrush]);
  const lockCam = (p) => p.evaluate(() => { const E = window.__e2e, rig = E.cameraRig, bc = E.brushSystem.brushes[2].center; rig.locked = false; const hold = () => { rig.freePos.set(bc.x - 2, 0, bc.z); requestAnimationFrame(hold); }; hold(); });
  await lockCam(host); await lockCam(guest);
  r.placeHidden = await place(true);
  await realWait(host, 3 * LAG + 700);
  r.hostView = await host.evaluate((BAR) => { const f = eval(BAR), E = window.__e2e, opp = E.enemyBots[0];
    return { visibleToBlue: E.visionSystem.isVisibleTo('BLUE', opp), rootVisible: opp.root.visible, barDrawn: f(opp), revealed: E.visionSystem.reveals.filter((x) => x.unit === opp).length, distLol: Math.round(window.controller.root.position.distanceTo(opp.root.position) / E.lolRangeToWorld(1)) }; }, BAR);
  r.guestView = await guest.evaluate((BAR) => { const f = eval(BAR), E = window.__e2e, me = window.controller;
    return { myBarDrawn: f(me), oppBarDrawn: f(E.enemyBots[0]) }; }, BAR);
  check('host: opponent in the bush is hidden (vision)', !r.hostView.visibleToBlue && !r.hostView.rootVisible);
  check('host: opponent health bar is not drawn while hidden in the bush', !r.hostView.barDrawn);
  check('guest: own health bar still drawn inside the bush', r.guestView.myBarDrawn);
  // 참가자가 부쉬에 숨은 방장을 볼 때(반대 방향): 방장 챔피언을 부쉬에, 참가자 챔피언을 밖에
  r.placeReverse = await host.evaluate(() => {
    const E = window.__e2e, B = E.brushSystem, c = window.controller, opp = E.enemyBots[0], bc = B.brushes[2].center;
    c.root.position.set(bc.x, 0, bc.z); opp.root.position.set(bc.x - E.lolRangeToWorld(900), 0, bc.z);
    return { hostInBrush: !!B.brushAt(c.root.position), oppInBrush: !!B.brushAt(opp.root.position) };
  });
  await realWait(guest, 3 * LAG + 900);
  r.guestSeesHidden = await guest.evaluate((BAR) => { const f = eval(BAR), E = window.__e2e, opp = E.enemyBots[0];
    return { barDrawn: f(opp), rootVisible: opp.root.visible }; }, BAR);
  check('guest: host champion hidden in the bush has no health bar drawn', !r.guestSeesHidden.barDrawn);
  // 부쉬에서 나오면 다시 보인다
  r.placeOut = await place(false);
  await realWait(host, 3 * LAG + 900);
  r.hostAfter = await host.evaluate((BAR) => { const f = eval(BAR), E = window.__e2e, opp = E.enemyBots[0]; return { rootVisible: opp.root.visible, barDrawn: f(opp) }; }, BAR);
  r.guestAfter = await guest.evaluate((BAR) => { const f = eval(BAR), E = window.__e2e, opp = E.enemyBots[0]; return { rootVisible: opp.root.visible, barDrawn: f(opp) }; }, BAR);
  check('host: opponent and health bar come back after leaving the bush', r.hostAfter.rootVisible && r.hostAfter.barDrawn);
  check('guest: host champion and health bar come back after leaving the bush', r.guestAfter.rootVisible && r.guestAfter.barDrawn);

  // 같은 종류의 오류: 안개 속 적 미니언(방장 화면). 미니언이 나올 때까지 기다린 뒤, 파랑 시야 밖 빨강 미니언의 몸·체력 바.
  await host.waitForFunction(() => (window.__e2e.minions || []).some((m) => m.team === 'RED' && !m.isDead), null, { timeout: 90000 }).catch(() => {});
  // 방장 챔피언을 파랑 우물 쪽 맨 끝으로 보내 빨강 미니언이 안개 속에 있게 한다
  await host.evaluate(() => { const c = window.controller, E = window.__e2e; const n = E.nexusBuildings.find((x) => x.team === 'BLUE'); const p = E.getWorldPosition(n); c.root.position.set(p.x, 0, p.z); });
  await realWait(host, 1200);
  r.minions = await host.evaluate(() => {
    const E = window.__e2e, out = { hiddenRed: 0, shownBody: 0, shownBar: 0, visibleRed: 0 };
    for (const m of E.minions) {
      if (m.team !== 'RED' || m.isDead || !m.mesh) continue;
      if (E.visionSystem.isVisibleTo('BLUE', m)) { out.visibleRed++; continue; }
      out.hiddenRed++;
      if (m.mesh.visible) out.shownBody++;
      const el = m.healthBar && m.healthBar.el; if (el && el.isConnected && el.style.display !== 'none') out.shownBar++;
    }
    return out;
  });
  if (r.minions.hiddenRed) {
    check('host: enemy minions in the fog are not drawn (body)', r.minions.shownBody === 0);
    check('host: enemy minions in the fog have no health bar drawn', r.minions.shownBar === 0);
  } else r.minionsNote = 'no red minion in fog during the check';
  r.errors = errors.slice(0, 5);
  console.log(JSON.stringify(r, null, 1));
  console.log(fails.length ? `FAIL ${fails.length}: ${fails.join(' | ')}` : 'ALL OK');
  await browser.close(); relay.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
