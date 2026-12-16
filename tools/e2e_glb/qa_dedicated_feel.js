// QA(232차): 전용 서버 체감 측정 - 실제 서버(기본: Render 배포 서버)에 두 플레이어가 방을 만들고 붙어, 두 화면을 프레임마다 기록한다.
//  - 둘 다 다리 가운데로 걸어가 서로 보이게 한 뒤, 한 사람씩 왕복하고 다른 사람이 지켜본다.
//  - 걷는 사람 화면: 내 챔피언 순간 이동(보정)·뒤로 밀림·보정 횟수, 멈춘 뒤 서버 자리와의 차이
//  - 지켜보는 사람 화면: 상대 챔피언 멈칫(속도 30% 미만)·튐(250% 초과) 프레임 비율, 동작 어긋남
//  - 두 화면: 왕복 지연(rtt), 스냅샷 도착 간격(평균·95%·최대), 보간 지연(delay), 화면 프레임
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 [DED_URL=wss://…/ws | LOCAL=1 [LAG=40]] [SHOT=<접두어>] node tools/e2e_glb/qa_dedicated_feel.js
//   LOCAL=1: 이 컴퓨터에 server/game_server.js를 띄워(진짜 시뮬레이션 실행기) 잰다. LAG = 한쪽 인공 지연(ms).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path');
const startServer = require('./server.js');
const LOCAL = process.env.LOCAL === '1';
const LAG = Number(process.env.LAG || 40);
const SHOT = process.env.SHOT || '';
const log = []; // 서버 기록(실패하면 같이 찍는다)
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  let game = null, wsUrl = process.env.DED_URL || 'wss://lol-test-oy9o.onrender.com/ws';
  if (LOCAL) {
    const { createGameServer } = require(path.resolve(__dirname, '../../server/game_server.js'));
    game = createGameServer({ lagMs: LAG, threeDir: process.env.THREE_DIR, log: (s) => log.push(s) });
    await new Promise((r) => game.listen(0, '127.0.0.1', r));
    wsUrl = `ws://127.0.0.1:${game.address().port}/ws`;
  }
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const errors = [];
  const open = async (champ, tag) => {
    const page = await (await browser.newContext({ viewport: { width: Number(process.env.VW || 640), height: Number(process.env.VH || 400) } })).newPage();
    page.on('pageerror', (e) => errors.push(tag + ': ' + e.message.slice(0, 200)));
    await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__e2e, null, { timeout: 90000 });
    await page.evaluate((id) => { const s = document.getElementById('libraryChampSelect'); s.value = id; s.dispatchEvent(new Event('change')); if (window.lobbyState) window.lobbyState.champ = id; }, champ);
    await page.waitForFunction((id) => window.controller && window.controller.championId === id, champ, { timeout: 90000 });
    return page;
  };
  const P = [await open('garen', 'p0'), await open('ashe', 'p1')];
  const r = { server: LOCAL ? `local(lag ${LAG})` : wsUrl }, fails = [];
  const check = (name, ok) => { r[name] = !!ok; if (!ok) fails.push(name); };
  const ev = (p, fn, arg) => p.evaluate(fn, arg);
  const realWait = (p, ms) => p.evaluate((ms) => window.__e2e.realWait(ms), ms);
  const t0 = Date.now();
  await ev(P[0], (u) => {
    window.openNetLobby();
    document.getElementById('netName').value = '하나';
    const cb = document.getElementById('netUseDed'); if (!cb.checked) cb.click();
    document.getElementById('netDedUrl').value = u;
    const sz = document.getElementById('netDedSize'); sz.value = '1'; sz.dispatchEvent(new Event('change'));
  }, wsUrl);
  await P[0].click('#netCreateBtn');
  await P[0].waitForFunction(() => window.netState && window.netState.pick && window.netState.code, null, { timeout: 180000 });
  r.createSec = Math.round((Date.now() - t0) / 100) / 10;
  const code = await ev(P[0], () => window.netState.code);
  await ev(P[1], ([u, c]) => window.netGuestJoin(u, c, '둘'), [wsUrl, code]);
  for (const p of P) await p.waitForFunction(() => window.netState && window.netState.pick && window.netState.pick.roster && window.netState.pick.roster.players.length === 2, null, { timeout: 60000 });
  for (const p of P) await ev(p, () => window.netPickLock());
  for (const p of P) await p.waitForFunction(() => window.netState && window.netState.ready, null, { timeout: 180000 });
  for (const p of P) await p.waitForFunction(() => !window.netState.locked, null, { timeout: 30000 });
  r.startSec = Math.round((Date.now() - t0) / 100) / 10;
  r.start = await Promise.all(P.map((p) => ev(p, () => { const c = window.controller; return { team: c.team, lv: c.champLevel, sk: { ...c.skillLevels }, pts: c.skillPoints }; })));

  // ---- 프레임 기록기(두 화면) ----
  for (const p of P) {
    await ev(p, () => {
      const st = window.netState, E = window.__e2e;
      window.__rec = []; window.__recOn = true;
      const tick = () => {
        if (!window.__recOn) return; requestAnimationFrame(tick);
        const c = window.controller, o = st.puppets ? [...st.puppets.values()][0] : null, P = st.pred;
        const ms = [];
        for (const m of (E.minions || []).slice(0, 6)) if (m && m.mesh && !m.isDead) ms.push([window.__e2eEntityId(m), m.mesh.position.x, m.mesh.position.z]);
        window.__rec.push({ t: performance.timeOrigin + window.__netRealNow(), ox: c.root.position.x, oz: c.root.position.z, oc: c.currentClipKey, mv: P ? !!P.moving : !!c.targetPos,
          corr: P ? P.corrections : 0, snaps: P ? P.snaps : 0, cm: P ? Math.hypot(P.corr.x, P.corr.z) : 0,
          hx: o ? o.root.position.x : null, hz: o ? o.root.position.z : null, hc: o ? o.currentClipKey : null, hv: o ? !!(o.mesh ? o.mesh.visible !== false : true) : false,
          sms: P && P.srv ? P.srv.ms : null, sx: st.own ? st.own.x : null, sz: st.own ? st.own.z : null, sat: st.own ? st.own.at : null, cx: P ? P.corr.x : 0, cz: P ? P.corr.z : 0,
          rtt: Math.round(st.rtt || 0), dl: Math.round(st.delay || 0), ga: Math.round(st.gapAvg || 0), jt: Math.round(st.jitter || 0), la: st.lastArrive || 0, ms });
      };
      requestAnimationFrame(tick);
    });
  }
  const L1 = await ev(P[0], () => window.__e2e.lolRangeToWorld(1));
  const pos = (p) => ev(p, () => ({ x: window.controller.root.position.x, z: window.controller.root.position.z }));
  const submit = (p, cmd) => ev(p, (cmd) => window.gameSession.submit(cmd), cmd);
  const marks = [];
  const mark = async (name) => marks.push([name, await ev(P[0], () => performance.timeOrigin + window.__netRealNow())]);
  // 1) 다리 가운데로(둘 다)
  const a = await pos(P[0]), b = await pos(P[1]);
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, dir = { x: b.x - a.x, z: b.z - a.z }; const dl = Math.hypot(dir.x, dir.z); dir.x /= dl; dir.z /= dl;
  const at = (k) => ({ x: mid.x + dir.x * k * L1, y: 0, z: mid.z + dir.z * k * L1 });
  await mark('walkMid');
  await submit(P[0], { type: 'move', point: at(-350) }); await submit(P[1], { type: 'move', point: at(350) });
  for (let i = 0; i < 120; i++) { await realWait(P[0], 500); const [pa, pb] = [await pos(P[0]), await pos(P[1])]; if (Math.hypot(pa.x - at(-350).x, pa.z - at(-350).z) < 30 * L1 && Math.hypot(pb.x - at(350).x, pb.z - at(350).z) < 30 * L1) break; }
  await realWait(P[0], 800);
  // 2) P0이 옆으로 왕복(P1이 본다), 3) P1이 왕복(P0이 본다)
  const side = { x: -dir.z, z: dir.x };
  const sidePt = (base, k) => ({ x: base.x + side.x * k * L1, y: 0, z: base.z + side.z * k * L1 });
  for (const [walker, name, base] of [[0, 'w0', at(-350)], [1, 'w1', at(350)]]) {
    await mark(name);
    for (let leg = 0; leg < 4; leg++) {
      await submit(P[walker], { type: 'move', point: sidePt(base, leg % 2 ? -450 : 450) });
      await realWait(P[walker], 2900);
    }
    await submit(P[walker], { type: 'move', point: base }); await realWait(P[walker], 1800);
  }
  await mark('end');
  for (const p of P) await ev(p, () => { window.__recOn = false; });
  if (SHOT) for (const [i, p] of P.entries()) await p.screenshot({ path: `${SHOT}_p${i}.png` });
  const R = await Promise.all(P.map((p) => ev(p, () => window.__rec)));
  const seg = (F, x, y) => { const ta = marks.find((m) => m[0] === x)[1], tb = marks.find((m) => m[0] === y)[1]; return F.filter((f) => f.t >= ta && f.t < tb); };
  const pct = (arr, q) => { if (!arr.length) return null; const s = arr.slice().sort((u, v) => u - v); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * q))]); };
  const ms = await ev(P[0], () => window.getFinalMoveSpeedForE2E(window.controller.stats)) / 1; // garen
  const msB = await ev(P[1], () => window.getFinalMoveSpeedForE2E(window.controller.stats)) / 1; // ashe
  // 걷는 사람: 순간 이동(한 프레임에 이동 속도의 2.5배·30 넘게), 뒤로 밀림
  const own = (F, msL) => {
    let jumps = 0, back = 0, maxJump = 0; const spd = msL * L1;
    for (let i = 2; i < F.length; i++) {
      const A = F[i - 2], B = F[i - 1], C = F[i], dt = (C.t - B.t) / 1000; if (dt <= 0) continue;
      const vx = (C.ox - B.ox) / dt, vz = (C.oz - B.oz) / dt, sp = Math.hypot(vx, vz), d = Math.hypot(C.ox - B.ox, C.oz - B.oz);
      if (sp > spd * 2.5 && d > 30 * L1) { jumps++; maxJump = Math.max(maxJump, d / L1); }
      const px = B.ox - A.ox, pz = B.oz - A.oz, pl = Math.hypot(px, pz);
      if (pl > 1e-6 && B.mv && C.mv && (vx * px + vz * pz) / pl < -0.2 * spd) back++;
    }
    return { frames: F.length, corrections: F.length ? F[F.length - 1].corr - F[0].corr : 0, snaps: F.length ? F[F.length - 1].snaps - F[0].snaps : 0, jumps, maxJump: Math.round(maxJump), back, maxCorr: Math.round(Math.max(0, ...F.map((f) => f.cm)) / L1) };
  };
  // 지켜보는 사람: 상대가 걷는 동안(걷는 사람 기록의 mv, 보간 지연만큼 뒤) 속도
  const watch = (F, W, msL) => {
    let stall = 0, jump = 0, moving = 0; const sp = [];
    for (let i = 1; i < F.length; i++) {
      const dt = (F[i].t - F[i - 1].t) / 1000; if (dt <= 0 || F[i].hx == null || Math.abs(F[i].hx) > 50000 || Math.abs(F[i - 1].hx) > 50000) continue;
      const tW = F[i].t - (F[i].dl || 100) - (F[i].rtt || 0) / 2;
      const wf = W.filter((f) => Math.abs(f.t - tW) < 150);
      if (!wf.length || !wf.every((f) => f.mv)) continue;
      moving++;
      const v = Math.hypot(F[i].hx - F[i - 1].hx, F[i].hz - F[i - 1].hz) / dt / L1; sp.push(v);
      if (v < msL * 0.3) stall++; else if (v > msL * 2.5) jump++;
    }
    return { movingFrames: moving, stall, jump, stallPct: moving ? Math.round(stall / moving * 100) : null, jumpPct: moving ? Math.round(jump / moving * 100) : null, p50: pct(sp, 0.5), p10: pct(sp, 0.1), p90: pct(sp, 0.9) };
  };
  const net = (F) => {
    const gaps = []; let last = 0;
    for (const f of F) { if (f.la && f.la !== last) { if (last) gaps.push(f.la - last); last = f.la; } }
    const ft = []; for (let i = 1; i < F.length; i++) ft.push(F[i].t - F[i - 1].t);
    return { rtt: pct(F.map((f) => f.rtt).filter((x) => x > 0), 0.5), rttP95: pct(F.map((f) => f.rtt).filter((x) => x > 0), 0.95), delay: pct(F.map((f) => f.dl), 0.5), delayMax: Math.max(...F.map((f) => f.dl)),
      snapGapMean: gaps.length ? Math.round(gaps.reduce((s, x) => s + x, 0) / gaps.length) : null, snapGapP95: pct(gaps, 0.95), snapGapMax: gaps.length ? Math.round(Math.max(...gaps)) : null, fps: Math.round(1000 / (ft.reduce((s, x) => s + x, 0) / ft.length) * 10) / 10 };
  };
  r.net = R.map((F) => net(seg(F, 'w0', 'end')));
  r.walker0 = own(seg(R[0], 'w0', 'w1'), ms); r.watch1 = watch(seg(R[1], 'w0', 'w1'), seg(R[0], 'w0', 'w1'), ms);
  r.walker1 = own(seg(R[1], 'w1', 'end'), msB); r.watch0 = watch(seg(R[0], 'w1', 'end'), seg(R[1], 'w1', 'end'), msB);
  r.diagWatch = [0, 1].map((k) => { const F = seg(R[k], k ? 'w0' : 'w1', k ? 'w1' : 'end'); return { n: F.length, hx: F.filter((f) => f.hx != null).length, far: F.filter((f) => f.hx != null && Math.abs(f.hx) > 50000).length, hv: F.filter((f) => f.hv).length, mvOther: seg(R[1 - k], k ? 'w0' : 'w1', k ? 'w1' : 'end').filter((f) => f.mv).length }; });
  r.walkMid = R.map((F) => own(seg(F, 'walkMid', 'w0'), F === R[0] ? ms : msB));
  const endErr = await Promise.all(P.map((p) => ev(p, () => { const st = window.netState, e = st.state.get(window.__e2eEntityId(window.controller)), c = window.controller.root.position; return e && e.x != null ? Math.hypot(e.x - c.x, e.z - c.z) : null; })));
  r.endErr = endErr.map((x) => (x == null ? null : Math.round(x / L1)));
  if (process.env.DIAG) { // 프레임: [시각, 서버 쪽 내 속도, 서버가 알려 준 이동 속도, 메울 차이, 누적 보정, 걷는 중]
    const F = seg(R[0], 'walkMid', 'w0'), out = []; let lastS = null;
    for (const f of F) {
      if (!f.sat || (lastS && f.sat === lastS.sat)) continue;
      if (lastS) { const dt = (f.sat - lastS.sat) / 1000; out.push([Math.round(f.t % 100000), dt > 0 ? Math.round(Math.hypot(f.sx - lastS.sx, f.sz - lastS.sz) / L1 / dt) : null, f.sms != null ? Math.round(f.sms / L1) : null, Math.round(Math.hypot(f.cx, f.cz) / L1), f.corr, f.mv ? 1 : 0]); }
      lastS = f;
    }
    r.diag = out.filter((_, i) => i % 3 === 0).slice(0, 90);
  }
  r.errors = errors; r.serverLog = log.slice(-8);
  check('own walk: no teleports, no rubber-banding', [r.walker0, r.walker1].every((w) => w.jumps === 0 && w.back <= 1));
  check('remote walk: smooth (stall < 10%, jumps 0)', [r.watch0, r.watch1].every((w) => w.movingFrames > 10 && w.stallPct < 10 && w.jump === 0));
  check('own position matches server after stop (< 30)', r.endErr.every((x) => x != null && x < 30));
  if (errors.length) fails.push('page errors');
  r.fails = fails;
  console.log(JSON.stringify(r, null, 1));
  for (const p of P) await ev(p, () => window.netLeave && window.netLeave(true)).catch(() => {});
  await browser.close(); srv.close(); if (game) game.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); console.error('서버 기록', log.slice(-15)); process.exit(2); });
