// QA(239차): 그냥 연결 클릭·타격 판정 - 참가자가 실제 마우스로 상대 챔피언을 누른다(발밑·가운데·머리 끝·선택 원 가장자리 안/밖).
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 [LAG=60] [JITTER=0] [LOSS=0] node tools/e2e_glb/qa_online_feel.js
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 [LAG=40] [JITTER=0] node tools/e2e_glb/qa_online_click.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path');
const startServer = require('./server.js');
const { createRelayServer } = require(path.resolve(__dirname, '../../server/relay.js'));
const LAG = Number(process.env.LAG || 60);
const JITTER = Number(process.env.JITTER || 0); // 105차: 흔들리는 와이파이(relay.js jitterMs)
const LOSS = Number(process.env.LOSS || 0); // 236차: 패킷 손실 %(relay.js lossPct - 다시 보내는 동안 뒤 메시지도 기다림)
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const relay = createRelayServer({ lagMs: LAG, jitterMs: JITTER, lossPct: LOSS }); await new Promise((r) => relay.listen(0, '127.0.0.1', r));
  const wsUrl = `ws://127.0.0.1:${relay.address().port}/ws`;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async (champ, tag) => {
    const page = await (await browser.newContext({ viewport: { width: Number(process.env.VW || 640), height: Number(process.env.VH || 400) } })).newPage();
    page.on('pageerror', (e) => errors.push(tag + ': ' + e.message.slice(0, 200)));
    await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
    await page.evaluate((id) => { const s = document.getElementById('libraryChampSelect'); s.value = id; s.dispatchEvent(new Event('change')); }, champ);
    await page.waitForFunction((id) => window.controller && window.controller.championId === id, champ, { timeout: 60000 });
    await page.waitForTimeout(800);
    return page;
  };
  const host = await open('garen', 'host'), guest = await open('ashe', 'guest');
  const r = { lag: LAG, jitter: JITTER, loss: LOSS }, fails = [];
  const check = (name, ok) => { r[name] = !!ok; if (!ok) fails.push(name); };
  const realWait = (p, ms) => p.evaluate((ms) => window.__e2e.realWait(ms), ms);
  await host.evaluate((u) => window.netHostCreateRoom(u, '방장'), wsUrl);
  await host.waitForFunction(() => window.netState && window.netState.code, null, { timeout: 10000 });
  const code = await host.evaluate(() => window.netState.code);
  await guest.evaluate(([u, c]) => window.netGuestJoin(u, c, '참가자'), [wsUrl, code]);
  await host.waitForFunction(() => window.netState.pick, null, { timeout: 15000 });
  await guest.waitForFunction(() => window.netState && window.netState.pick, null, { timeout: 15000 });
  await realWait(guest, 3 * LAG + 300);
  await guest.evaluate(() => window.netPickLock()); await host.evaluate(() => window.netPickLock());
  await guest.waitForFunction(() => window.netState && window.netState.ready, null, { timeout: 90000 });
  await host.waitForFunction(() => window.netState && window.netState.guestReady && !window.netState.locked, null, { timeout: 30000 });
  await guest.waitForFunction(() => !window.netState.locked, null, { timeout: 15000 });
  for (const p of [host, guest]) await p.evaluate(() => { const b = window.__e2e.brushSystem; if (b && b.brushes) b.brushes.length = 0; });
  // 무대: 미니언 없음. 방장(가렌)은 서 있고, 참가자(애쉬)는 평타 사거리 안(가장자리 거리 500)
  await host.evaluate(() => {
    const E = window.__e2e, L = E.lolRangeToWorld, c = window.controller, b = E.enemyBots[0];
    E.setGameTimeSec(5); for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } E.minions.length = 0;
    c.itemBonusMaxHp = 60000; c.recomputeStats(); c.hp = c.maxHp; b.itemBonusMaxHp = 60000; b.recomputeStats(); b.hp = b.maxHp;
    c.root.position.set(L(300), 0, 0); c.targetPos = null; b.root.position.set(L(300 - 630), 0, 0); b.targetPos = null;
  });
  await realWait(guest, 2000);
  // 양쪽에서 같은 챔피언의 판정 크기가 같은가(선택 반경·높이·판정 반경)
  const sizes = (p) => p.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld(1), o = {}; for (const u of [window.controller, ...E.enemyBots]) o[u.championId] = { sel: Math.round(u.selectionRadius / L), selH: Math.round((u.selectionHeight || 0) / L), col: Math.round(u.collisionRadius / L) }; return o; });
  r.hostSizes = await sizes(host); r.guestSizes = await sizes(guest);
  check('unit sizes: same selection radius/height and hitbox on host and guest', JSON.stringify(r.hostSizes.garen) === JSON.stringify(r.guestSizes.garen) && JSON.stringify(r.hostSizes.ashe) === JSON.stringify(r.guestSizes.ashe));
  check('unit sizes: original game data (Garen selection 120 / height 189, hitbox 65)', r.guestSizes.garen.sel === 120 && r.guestSizes.garen.selH === 189 && r.guestSizes.garen.col === 65);
  // 참가자 화면에서 누를 점(화면 픽셀): 발밑, 가운데, 머리 끝(선택 높이), 옆 가장자리 안(0.85)·밖(1.6)
  await guest.evaluate(() => { window.__sent = []; const gs = window.gameSession, orig = gs.submit.bind(gs); gs.submit = (cmd) => { window.__sent.push(cmd); return orig(cmd); }; });
  const pts = await guest.evaluate(() => {
    const E = window.__e2e, T = E.THREE, cam = E.camera, h = E.enemyBots[0], feet = h.root.position.clone(), H = h.selectionHeight || h.modelHeight;
    const px = (v) => { const p = v.clone().project(cam); return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight }; };
    const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
    const a = px(feet), edge = px(feet.clone().addScaledVector(right, h.selectionRadius)), rpx = Math.hypot(edge.x - a.x, edge.y - a.y);
    const mid = px(feet.clone().add(new T.Vector3(0, H / 2, 0)));
    return { id: window.__e2eEntityId(h), feet: a, mid, top: px(feet.clone().add(new T.Vector3(0, H * 0.97, 0))), sideIn: { x: mid.x + rpx * 0.85, y: mid.y }, sideOut: { x: mid.x + rpx * 1.6, y: mid.y }, rpx: Math.round(rpx) };
  });
  r.pts = pts;
  const clickAt = async (p) => {
    await guest.evaluate(() => { window.__sent.length = 0; });
    await guest.mouse.move(p.x, p.y); await guest.mouse.down({ button: 'right' }); await guest.mouse.up({ button: 'right' });
    await realWait(guest, 150);
    const s = await guest.evaluate(() => window.__sent.slice());
    await guest.evaluate(() => window.gameSession.submit({ type: 'stop' }));
    await realWait(guest, 200);
    return s.length ? (s[0].type === 'attack' ? 'attack:' + s[0].targetId : s[0].type) : 'none';
  };
  r.clicks = {};
  for (const k of ['feet', 'mid', 'top', 'sideIn', 'sideOut']) r.clicks[k] = await clickAt(pts[k]);
  const want = 'attack:' + pts.id;
  check('click: feet / middle / head (selection height) / inside the selection radius target the opponent', ['feet', 'mid', 'top', 'sideIn'].every((k) => r.clicks[k] === want));
  check('click: outside the selection radius is a move, not an attack', r.clicks.sideOut !== want);
  // 타격: 상대를 누르면 방장 쪽에서 평타가 실제로 들어간다(사거리 안이라 걷지 않고)
  const hp0 = await host.evaluate(() => window.controller.hp);
  await guest.mouse.move(pts.mid.x, pts.mid.y); await guest.mouse.down({ button: 'right' }); await guest.mouse.up({ button: 'right' });
  await realWait(host, 2500 + 2 * LAG);
  r.hit = await host.evaluate((hp0) => { const b = window.__e2e.enemyBots[0]; return { dmg: Math.round(hp0 - window.controller.hp), tgt: b.currentTarget === window.controller }; }, hp0);
  check('hit: the clicked opponent takes basic attacks on the host', r.hit.dmg > 0);
  r.errors = errors; if (errors.length) fails.push('page errors');
  r.fails = fails;
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close(); relay.close();
  process.exit(fails.length ? 1 : 0);
})();
