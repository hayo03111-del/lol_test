// 152차: 온라인 대전 참가자 화면의 미니언 움직임 점검 - 방장에서 실제 웨이브가 나오게 두고(포탑까지 밀고 들어감), 참가자 화면에서
// 프레임마다 미니언 위치를 기록해 "멈칫"(방장 쪽은 걷는데 참가자 화면에서 0.25초 넘게 안 움직임)과 "뒤로 튐"(직전 이동 방향과 반대로
// 한 프레임에 0.15 넘게 움직임)을 센다. 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 [LAG=60] [JITTER=20] node tools/e2e_glb/qa_online_minions.js [관찰 초]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path');
const startServer = require('./server.js');
const { createRelayServer } = require(path.resolve(__dirname, '../../server/relay.js'));
const LAG = Number(process.env.LAG || 60), WATCH = Number(process.argv[2] || 60);
const JITTER = Number(process.env.JITTER || 20); // 105차: 흔들리는 와이파이(relay.js jitterMs)
const LOSS = Number(process.env.LOSS || 0); // 236차: 패킷 손실 %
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
  const r = { lag: LAG, jitter: JITTER }, fails = [];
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

  await host.evaluate(() => { const E = window.__e2e, c = window.controller; c.root.position.set(14, 0, 0); c.targetPos = null; for (const b of E.enemyBots) { b.root.position.set(-14, 0, 30); b.targetPos = null; if (b.brain) { b.brain._lane = () => null; b.brain._fight = () => null; } } E.setGameTimeSec(64.5); });
  const recScript = () => {
    const E = window.__e2e; window.__mrec = new Map(); window.__mOn = true;
    const tick = () => { if (!window.__mOn) return; requestAnimationFrame(tick); const t = performance.now();
      for (const m of E.minions) { if (!m || !m.mesh || m.isDead) continue; const id = window.__e2eEntityId ? window.__e2eEntityId(m) : m.mesh.uuid; let a = window.__mrec.get(id); if (!a) window.__mrec.set(id, a = []); a.push([t, m.mesh.position.x, m.mesh.position.z]); } };
    requestAnimationFrame(tick);
  };
  await guest.evaluate(recScript); await host.evaluate(recScript);
  await realWait(guest, WATCH * 1000);
  const grab = (p) => p.evaluate(() => { window.__mOn = false; return [...window.__mrec.entries()].map(([k, a]) => [k, a]); });
  const recs = await grab(guest), hrecs = await grab(host);
  const statsOf = (rs) => { let h = 0, hm = 0, hsum = 0; for (const [, a] of rs) { let still = null, moved = false; for (let i = 1; i < a.length; i++) { const d = Math.hypot(a[i][1] - a[i - 1][1], a[i][2] - a[i - 1][2]); if (d < 1e-4) still = still ?? a[i - 1][0]; else { if (still != null && moved) { const dur = a[i][0] - still; if (dur > 250) { h++; hm = Math.max(hm, dur); hsum += dur; } } still = null; moved = true; } } } return { holds: h, holdMax: Math.round(hm), holdSumSec: +(hsum / 1000).toFixed(1) }; };
  console.log('HOST', JSON.stringify(statsOf(hrecs)), 'GUEST', JSON.stringify(statsOf(recs)));
  let holds = 0, backs = 0, frames = 0, holdMax = 0; const holdList = [], backList = [];
  for (const [id, a] of recs) {
    let still = null, lastDir = null;
    for (let i = 1; i < a.length; i++) {
      const [t0, x0, z0] = a[i - 1], [t1, x1, z1] = a[i], d = Math.hypot(x1 - x0, z1 - z0); frames++;
      if (d < 1e-4) { still = still ?? t0; } else {
        if (still != null) { const dur = t1 - still; if (dur > 250 && lastDir) { holds++; holdMax = Math.max(holdMax, dur); if (holdList.length < 10) holdList.push({ id, ms: Math.round(dur) }); } still = null; }
        const dir = [(x1 - x0) / d, (z1 - z0) / d];
        if (lastDir && dir[0] * lastDir[0] + dir[1] * lastDir[1] < -0.5 && d > 0.15) { backs++; if (backList.length < 10) backList.push({ id, d: +d.toFixed(2) }); }
        if (d > 0.01) lastDir = dir;
      }
    }
  }
  console.log(JSON.stringify({ lag: LAG, jitter: JITTER, minions: recs.length, frames, holds, holdMax: Math.round(holdMax), backs, holdList, backList, errors: errors.slice(0, 5) }, null, 1));
  await browser.close(); srv.close(); relay.close();
})();
