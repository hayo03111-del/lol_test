// QA(232차): 전용 서버 긴 판 측정 - 이 컴퓨터에 server/game_server.js(진짜 시뮬레이션 실행기)를 띄우고 두 플레이어가 DURATION초 동안 대전한다.
// 5초마다 기록: 두 플레이어의 왕복 지연(게임 핑)·보간 지연·대기열 지연·받은 바이트/초·스냅샷 간격, 시뮬레이션 페이지의 초당 프레임·
// 이벤트 지연(타이머가 늦게 온 정도)·미니언 수·스냅샷 크기·혼잡 제한. 끝 무렵에는 시뮬레이션 CPU 프로필(상위 함수)을 남긴다.
//  PROFILE=1: 마지막 25초 CPU 프로필(프로필 자체가 느린 CPU에선 지연을 만든다)
//  THROTTLE=N: 시뮬레이션 페이지 CPU를 N배 느리게(무료 서버 흉내 - Render 무료는 CPU 0.1개)
//  미니언 움직임: 플레이어 0 화면에서 보이는 미니언의 속도 멈칫(30% 미만)·튐 비율
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 [DURATION=180] [THROTTLE=1] [LAG=40] node tools/e2e_glb/qa_dedicated_long.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
// 233차: 시뮬레이션 Chromium 전체 메모리(PSS, MB) - 리눅스 전용
const simPss = () => { try { // 시뮬레이션 Chromium(--disable-software-rasterizer로 뜬 것)과 그 하위 프로세스 전체
  const all = execSync('ps -eo pid,ppid,args --no-headers').toString().split('\n').filter(Boolean).map((l) => l.trim().split(/\s+/));
  const tree = new Set(all.filter((a) => a.join(' ').includes('--disable-software-rasterizer') && !a.join(' ').includes('--type=')).map((a) => +a[0]));
  let grew = true; while (grew) { grew = false; for (const [p, pp] of all) if (tree.has(+pp) && !tree.has(+p)) { tree.add(+p); grew = true; } }
  let kb = 0; for (const p of tree) { try { kb += +execSync(`grep -E '^Pss:' /proc/${p}/smaps_rollup`).toString().match(/(\d+)/)[1]; } catch (e) {} } return Math.round(kb / 1024); } catch (e) { return null; } };
const startServer = require('./server.js');
const { createGameServer } = require(path.resolve(__dirname, '../../server/game_server.js'));
const DURATION = Number(process.env.DURATION || 180), THROTTLE = Number(process.env.THROTTLE || 1), LAG = Number(process.env.LAG || 40);
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const log = [];
  const game = createGameServer({ lagMs: LAG, threeDir: process.env.THREE_DIR, simBase: `http://127.0.0.1:${port}`, maxRooms: 1, log: (s) => log.push(s) });
  await new Promise((r) => game.listen(0, '127.0.0.1', r));
  const wsUrl = `ws://127.0.0.1:${game.address().port}/ws`;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const errors = [];
  const open = async (champ, tag) => {
    const page = await (await browser.newContext({ viewport: { width: 480, height: 300 } })).newPage();
    page.on('pageerror', (e) => errors.push(tag + ': ' + e.message.slice(0, 200)));
    await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__e2e, null, { timeout: 90000 });
    await page.evaluate((id) => { const s = document.getElementById('libraryChampSelect'); s.value = id; s.dispatchEvent(new Event('change')); if (window.lobbyState) window.lobbyState.champ = id; }, champ);
    await page.waitForFunction((id) => window.controller && window.controller.championId === id, champ, { timeout: 90000 });
    return page;
  };
  const P = [await open('garen', 'p0'), await open('ashe', 'p1')];
  const ev = (p, fn, arg) => p.evaluate(fn, arg);
  const realWait = (p, ms) => p.evaluate((ms) => window.__e2e.realWait(ms), ms);
  await ev(P[0], (u) => {
    window.openNetLobby(); document.getElementById('netName').value = '하나';
    const cb = document.getElementById('netUseDed'); if (!cb.checked) cb.click();
    document.getElementById('netDedUrl').value = u;
    const sz = document.getElementById('netDedSize'); sz.value = '1'; sz.dispatchEvent(new Event('change'));
  }, wsUrl);
  await P[0].click('#netCreateBtn');
  await P[0].waitForFunction(() => window.netState && window.netState.pick && window.netState.code, null, { timeout: 180000 });
  const code = await ev(P[0], () => window.netState.code);
  await ev(P[1], ([u, c]) => window.netGuestJoin(u, c, '둘'), [wsUrl, code]);
  for (const p of P) await p.waitForFunction(() => window.netState && window.netState.pick && window.netState.pick.roster && window.netState.pick.roster.players.length === 2, null, { timeout: 60000 });
  const room = [...game.rooms.values()][0];
  const sim = room && room.handle && room.handle.page;
  if (!sim) throw new Error('시뮬레이션 페이지를 찾지 못함');
  const cdp = await sim.context().newCDPSession(sim);
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  for (const p of P) await ev(p, () => window.netPickLock());
  for (const p of P) await p.waitForFunction(() => window.netState && window.netState.ready, null, { timeout: 300000 });
  for (const p of P) await p.waitForFunction(() => !window.netState.locked, null, { timeout: 60000 });
  // 시뮬레이션: 이벤트 지연 측정기(100ms 타이머가 얼마나 늦게 오나)
  await sim.evaluate(() => {
    window.__lag = []; let last = performance.now();
    setInterval(() => { const n = performance.now(); window.__lag.push(n - last - 100); last = n; }, 100);
  });
  // 플레이어 0: 미니언 속도 기록(보이는 미니언)
  await ev(P[0], () => {
    window.__mrec = []; window.__mon = true;
    const prev = new Map();
    const tick = () => {
      if (!window.__mon) return; requestAnimationFrame(tick);
      const now = performance.now(), E = window.__e2e;
      for (const m of E.minions || []) {
        if (!m || m.isDead || !m.mesh || m.mesh.visible === false || Math.abs(m.mesh.position.x) > 50000) continue;
        const id = window.__e2eEntityId(m), p = m.mesh.position, q = prev.get(id);
        if (q) { const dt = (now - q.t) / 1000; if (dt > 0) window.__mrec.push([now, id, Math.hypot(p.x - q.x, p.z - q.z) / dt, m.currentClipName || '']); }
        prev.set(id, { t: now, x: p.x, z: p.z });
      }
      if (window.__mrec.length > 200000) window.__mrec.splice(0, 100000);
    };
    requestAnimationFrame(tick);
  });
  // 둘 다 자기 첫 포탑 앞쪽(미니언이 지나가는 길)으로
  const L1 = await ev(P[0], () => window.__e2e.lolRangeToWorld(1));
  const a = await ev(P[0], () => ({ x: window.controller.root.position.x, z: window.controller.root.position.z }));
  const b = await ev(P[1], () => ({ x: window.controller.root.position.x, z: window.controller.root.position.z }));
  const lerp = (t) => ({ x: a.x + (b.x - a.x) * t, y: 0, z: a.z + (b.z - a.z) * t });
  await ev(P[0], (pt) => window.gameSession.submit({ type: 'move', point: pt }), lerp(0.42));
  await ev(P[1], (pt) => window.gameSession.submit({ type: 'move', point: pt }), lerp(0.58));
  for (const p of P) for (const slot of ['Q', 'W', 'E']) await ev(p, (sl) => window.gameSession.submit({ type: 'levelUpSkill', slot: sl }), slot);
  // 5초마다 번갈아 스킬 사용(챔피언 이펙트도 쌓이는지 보려고) - 상대 쪽 지점으로
  const castRound = async (i) => { for (const [k, p] of P.entries()) { const slot = ['Q', 'W', 'E'][i % 3]; const tgt = k ? lerp(0.45) : lerp(0.55); await ev(p, ([sl, pt]) => window.gameSession.submit({ type: 'cast', slot: sl, point: pt }), [slot, tgt]).catch(() => {}); } };
  let round = 0;
  const samples = [];
  const t0 = Date.now();
  let profile = null;
  // HEAPDIFF=1: 60초 무렵과 끝에 시뮬레이션 힙 스냅샷을 떠서 종류별 개수 차이(늘어난 것 상위)
  const heapCounts = async () => {
    const chunks = []; const on = (e) => chunks.push(e.chunk); cdp.on('HeapProfiler.addHeapSnapshotChunk', on);
    await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); cdp.off('HeapProfiler.addHeapSnapshotChunk', on);
    const snap = JSON.parse(chunks.join('')); const m = snap.snapshot.meta, F = m.node_fields.length, ti = m.node_fields.indexOf('type'), ni = m.node_fields.indexOf('name'), si = m.node_fields.indexOf('self_size');
    const types = m.node_types[0]; const cnt = new Map();
    for (let i = 0; i < snap.nodes.length; i += F) { const k = types[snap.nodes[i + ti]] + ':' + String(snap.strings[snap.nodes[i + ni]]).slice(0, 60); const e = cnt.get(k) || [0, 0]; e[0]++; e[1] += snap.nodes[i + si]; cnt.set(k, e); }
    return cnt;
  };
  let heapA = null;
  while ((Date.now() - t0) / 1000 < DURATION) {
    await realWait(P[0], 2500); await castRound(round++); await realWait(P[0], 2500);
    const el = Math.round((Date.now() - t0) / 1000);
    const pl = await Promise.all(P.map((p) => ev(p, () => { const st = window.netState; return { rtt: Math.round(st.rtt || 0), dl: Math.round(st.delay || 0), q: Math.round(st.queueDelay || 0), gap: Math.round(st.gapAvg || 0), rb: st.recvBps || 0, mins: (window.__e2e.minions || []).filter((m) => m && !m.isDead).length, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null }; })));
    await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
    const s = await sim.evaluate(() => {
      const st = window.netState, lag = window.__lag.splice(0); lag.sort((x, y) => x - y);
      const vs = [...st.players.values()].filter((p) => p.remote);
      const r = { frames: st.headlessFrames || 0, cost: st.headlessCost, lagP50: Math.round(lag[Math.floor(lag.length / 2)] || 0), lagMax: Math.round(lag[lag.length - 1] || 0), mins: (window.__e2e.minions || []).filter((m) => m && !m.isDead).length,
        snapAvg: vs.map((v) => (v.snapCount ? Math.round(v.snapBytes / v.snapCount) : 0)), hz: vs.map((v) => v.sendHz || 0), budget: vs.map((v) => v.budget || 0), cong: vs.map((v) => v.congestions || 0), skip: vs.map((v) => v.snapSkipped || 0),
        sent: st.sent ? st.sent.size : null, proj: st.projIds && st.projIds.size != null ? st.projIds.size : null, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null,
        scene: (() => { let n = 0; window.__e2e.scene.traverse(() => n++); return n; })(), dom: document.getElementsByTagName('*').length };
      for (const v of vs) { v.snapBytes = 0; v.snapCount = 0; }
      return r;
    });
    if (process.env.HEAPDIFF && !heapA && (Date.now() - t0) / 1000 > 60) heapA = await heapCounts();
    const prevFrames = samples.length ? samples[samples.length - 1].simFramesTotal : 0;
    s.pss = simPss();
    samples.push({ t: el, p0: pl[0], p1: pl[1], simFps: Math.round((s.frames - prevFrames) / 5), simFramesTotal: s.frames, sim: s });
    console.error(`[${el}s] ping ${pl[0].rtt}/${pl[1].rtt} q ${pl[0].q}/${pl[1].q} simFps ${Math.round((s.frames - prevFrames) / 5)} lag ${s.lagP50}/${s.lagMax} mins ${s.mins} snap ${s.snapAvg} hz ${s.hz} cost ${s.cost} pss ${s.pss} heap ${s.heap} (p0 ${pl[0].heap}) scene ${s.scene} dom ${s.dom}`);
    if (process.env.PROFILE && !profile && (Date.now() - t0) / 1000 > DURATION - 25) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); profile = 'on'; }
  }
  if (process.env.SCENE_DUMP) {
    const dump = async (pg) => pg.evaluate(() => {
      const by = new Map(); const S = window.__e2e.scene;
      for (const c of S.children) { const k = `${c.type}:${c.name || ''}:${c.userData && Object.keys(c.userData).slice(0, 4).join(',')}:${c.visible ? 'v' : 'h'}`; const e = by.get(k) || { n: 0, sub: 0 }; e.n++; let m = 0; c.traverse(() => m++); e.sub += m; by.set(k, e); }
      return [...by.entries()].sort((a, b) => b[1].sub - a[1].sub).slice(0, 15);
    });
    console.error('SIM', JSON.stringify(await dump(sim), null, 0));
    console.error('P0', JSON.stringify(await dump(P[0]), null, 0));
  }
  if (heapA) {
    const b = await heapCounts(); const d = [];
    for (const [k, v] of b) { const a = heapA.get(k) || [0, 0]; d.push([k, v[0] - a[0], Math.round((v[1] - a[1]) / 1e3)]); }
    d.sort((x, y) => y[2] - x[2]); console.error('HEAPDIFF(kB)', JSON.stringify(d.slice(0, 25)));
    d.sort((x, y) => y[1] - x[1]); console.error('HEAPDIFF(n)', JSON.stringify(d.slice(0, 25)));
  }
  let top = null;
  if (profile) {
    const { profile: prof } = await cdp.send('Profiler.stop');
    const self = new Map(), byId = new Map(prof.nodes.map((n) => [n.id, n]));
    const dts = prof.timeDeltas; const cnt = new Map();
    for (let i = 0; i < prof.samples.length; i++) cnt.set(prof.samples[i], (cnt.get(prof.samples[i]) || 0) + (dts[i] || 0));
    let total = 0;
    for (const [id, us] of cnt) { const n = byId.get(id); const f = n.callFrame; const k = `${f.functionName || '(anon)'} ${(f.url || '').split('/').pop()}:${f.lineNumber}`; self.set(k, (self.get(k) || 0) + us); total += us; }
    top = [...self.entries()].sort((x, y) => y[1] - x[1]).slice(0, 30).map(([k, us]) => [k, Math.round(us / total * 1000) / 10]);
  }
  // 미니언 멈칫·튐(플레이어 0 화면): 걷는 동작(run/walk)인 프레임에서 속도 분포
  const M = await ev(P[0], () => { window.__mon = false; return window.__mrec; });
  const ms = 325 * L1; let walk = 0, stall = 0, jump = 0;
  for (const [, , v, clip] of M) { if (!/run|walk|move/i.test(clip)) continue; walk++; if (v < ms * 0.3) stall++; else if (v > ms * 2.5) jump++; }
  const out = { duration: DURATION, throttle: THROTTLE, lag: LAG, samples, minionWalkFrames: walk, minionStallPct: walk ? Math.round(stall / walk * 100) : null, minionJumpPct: walk ? Math.round(jump / walk * 100) : null, simProfileTop: top, errors, serverLog: log.slice(-10) };
  fs.writeFileSync(process.env.OUT || 'qa_dedicated_long.json', JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ ...out, samples: samples.map((x) => [x.t, x.p0.rtt, x.p1.rtt, x.p0.q, x.simFps, x.sim.lagP50, x.sim.lagMax, x.sim.mins, x.sim.snapAvg[0], x.sim.hz[0], x.sim.budget[0], x.sim.heap]) }, null, 1));
  await browser.close(); srv.close(); game.close();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(2); });
