// 204차: 노틸러스 버그 점검 - 실제 index.html에서 평타·패시브(속박·같은 대상 6초), Q(끌기·기절), W(보호막·강화 평타),
// E(시전 자리 고정), R(대상이 죽어도 계속·경로 기절), Q 비행 중 죽음, 봇 노틸러스와 20초 교전(오류·멈춤)을 확인한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/nautilus_bugs.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=nautilus&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'nautilus', null, { timeout: 90000 });
  const out = {};
  const ev = (src) => page.evaluate(src);
  await ev(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    if (E.setGameTimeSec) E.setGameTimeSec(5);
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(150)), difficulty: 'easy' });
    window.__bot2 = await E.spawnEnemyBot('garen', { position: new T.Vector3(L(3000), 0, L(3000)), difficulty: 'easy' });
    for (const b of [window.__bot, window.__bot2]) { b.brain = null; b.itemBonusMaxHp = 60000; b.recomputeStats(); b.hp = b.maxHp; b.stats.attackDamage = 0; b.recomputeStats = () => {}; }
    const c = window.controller; c.itemBonusMaxHp = 3000; c.recomputeStats(); c.hp = c.maxHp;
    c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
    window.__reset = (bz) => {
      const b = window.__bot; c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c.statusEffects = [];
      c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.hp = c.maxHp; c._dashState = null;
      b.root.position.set(0, 0, L(bz)); if (b.mesh) b.mesh.position.copy(b.root.position); b.hp = b.maxHp; b.statusEffects = []; b._pullState = null;
      c.faceDirectionInstant(new T.Vector3(0, 0, 1));
    };
    window.__e2eEval('() => { const o = applyDamage; window.__dmg = []; applyDamage = function(t, info) { const r = o.apply(this, arguments); window.__dmg.push({ to: t === window.__bot ? "b" : t === window.__bot2 ? "b2" : t === window.controller ? "me" : "x", raw: +(+info.rawDamage).toFixed(1), type: info.damageType, at: performance.now() }); return r; }; }')();
    // window.__dmgFrom: 스킬 피해(전역 applyDamage를 거치는 것)만 잡힌다 - 평타는 다른 경로라 hp로 본다
    window.__dmgFrom = (t0) => window.__dmg.filter((d) => d.at >= t0).map((d) => d.to + ':' + d.raw + ':' + d.type);
    window.__st = (u, type) => (u.statusEffects || []).filter((e) => (!type || e.type === type) && e.expiresAt > performance.now()).map((e) => e.id + ':' + e.type + ':' + (+e.duration).toFixed(2));
  });
  // 1) 평타·패시브: 첫 평타 속박 + 추가 피해, 6초 안의 두 번째 평타는 속박 없음
  out.basic = await ev(async () => {
    const c = window.controller, b = window.__bot; window.__reset(150);
    const L = window.__e2e.lolRangeToWorld;
    const r = { roots: [] };
    c.selectTarget(b);
    const t0 = performance.now();
    while (performance.now() - t0 < 3500) { await new Promise((s) => setTimeout(s, 50)); const rr = window.__st(b, 'ROOT'); if (rr.length && !r.roots.includes(rr[0])) r.roots.push(rr[0]); }
    r.dmg = window.__dmgFrom(t0);
    c.currentTarget = null; c.isChasing = false;
    r.as = +window.__e2eEval('(c) => getFinalAttackSpeed(c.stats)')(c).toFixed(3); r.ad = Math.round(c.stats.attackDamage); r.armor = Math.round(b.stats.armor);
    return r;
  });
  // 2) Q: 끌기 + 1초 기절, 사이가 좁혀진다
  out.Q = await ev(async () => {
    const c = window.controller, b = window.__bot, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(800);
    const hp0 = b.hp;
    c.castAbility('Q', new E.THREE.Vector3(0, 0, L(800)));
    await new Promise((s) => setTimeout(s, 700));
    const mid = { stun: window.__st(b, 'STUN'), lost: Math.round(hp0 - b.hp) };
    await new Promise((s) => setTimeout(s, 1200));
    const bp = window.__e2eEval('(u) => getWorldPosition(u)')(b);
    return { mid, gapAfter: Math.round((bp.z - c.root.position.z) / L(1)), garenZ: Math.round(bp.z / L(1)), naut: Math.round(c.root.position.z / L(1)), act: c.currentActionKey, cd: +c.cooldowns.Q.toFixed(1) };
  });
  // 3) W: 보호막 + 강화 평타(대상 즉시 피해 + 1.25초 뒤 나머지)
  out.W = await ev(async () => {
    const c = window.controller, b = window.__bot; window.__reset(150);
    c.castAbility('W');
    const sh = Math.round(c.shield || 0); const t0 = performance.now();
    c.selectTarget(b);
    await new Promise((s) => setTimeout(s, 2500));
    c.currentTarget = null; c.isChasing = false;
    return { shield: sh, dmg: window.__dmgFrom(t0), keyed: Object.keys(c._nautLolKeyed || {}).filter((k) => c._nautLolKeyed[k]) };
  });
  // 4) E 시전 직후 이동해도 파동은 시전 자리
  out.E = await ev(async () => {
    const c = window.controller, b = window.__bot, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(-300);
    const t0 = performance.now();
    c.castAbility('E');
    await new Promise((s) => setTimeout(s, 350));
    c.moveTo(new E.THREE.Vector3(L(1500), 0, L(1500)));
    await new Promise((s) => setTimeout(s, 900));
    return { dmg: window.__dmgFrom(t0), slowed: window.__st(b, 'SLOW').length > 0 };
  });
  // 5) R: 대상이 가는 도중 죽어도 쫓아가 터진다, 경로 위 적은 기절
  out.R = await ev(async () => {
    const c = window.controller, b = window.__bot, b2 = window.__bot2, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(800);
    b2.root.position.set(0, 0, L(400)); if (b2.mesh) b2.mesh.position.copy(b2.root.position); b2.hp = b2.maxHp; b2.statusEffects = [];
    c.selectTarget(b); c.isChasing = false; c.targetPos = null;
    c.castAbility('R'); c.currentTarget = b;
    let pathSt = [];
    for (let i = 0; i < 20; i++) { await new Promise((s) => setTimeout(s, 50)); const st = window.__st(b2); if (st.length) { pathSt = st; break; } }
    b.hp = 1; window.__e2eEval('(c, b) => applyDamage(b, { rawDamage: 999999, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1, source: c })')(c, b);
    const travelAfterDeath = !!c._nautilus.rTravel;
    await new Promise((s) => setTimeout(s, 2500));
    return { pathSt, b2lost: Math.round(b2.maxHp - b2.hp), travelAfterDeath, travelEnd: c._nautilus.rTravel, keyed: Object.keys(c._nautLolKeyed || {}).filter((k) => c._nautLolKeyed[k]) };
  });
  // 6) Q 비행 중 노틸러스 죽음 → 닻이 멈추고 끌기·기절은 안 된다, 이펙트가 남지 않는다
  out.QDeath = await ev(async () => {
    const c = window.controller, E = window.__e2e, L = E.lolRangeToWorld, b2 = window.__bot2;
    if (window.__bot.hp <= 0 || window.__bot.state === 'DEAD') { /* 가렌 1은 R 시험에서 죽었다 - 가렌 2를 쓴다 */ }
    window.__reset(3000);
    b2.root.position.set(0, 0, L(1000)); if (b2.mesh) b2.mesh.position.copy(b2.root.position); b2.hp = b2.maxHp; b2.statusEffects = [];
    c.castAbility('Q', new E.THREE.Vector3(0, 0, L(1000)));
    await new Promise((s) => setTimeout(s, 330));
    const flying = !!c._nautilus.qTravel;
    window.__e2eEval('(c, b) => applyDamage(c, { rawDamage: 999999, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1, source: b })')(c, b2);
    await new Promise((s) => setTimeout(s, 900));
    return { flying, state: c.state, qTravel: !!c._nautilus.qTravel, qPull: !!c._nautilus.qPull, b2stun: window.__st(b2, 'STUN'), b2pulled: !!b2._pullState, keyed: Object.keys(c._nautLolKeyed || {}).filter((k) => c._nautLolKeyed[k]), anchorHidden: c._nautAnchorHidden };
  });
  // 7) 봇 노틸러스와 20초 교전
  out.duel = await ev(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    c._respawn();
    for (let i = 0; i < 400 && c.state !== 'IDLE'; i++) await new Promise((r) => setTimeout(r, 100));
    for (const b of [window.__bot, window.__bot2]) E.removeEnemyBot(b);
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.hp = c.maxHp;
    const ob = await E.spawnEnemyBot('nautilus', { position: new T.Vector3(L(400), 0, L(400)), difficulty: 'hard' });
    ob.skillLevels = { Q: 5, W: 5, E: 5, R: 3 };
    const used = []; const orig = ob.castAbility.bind(ob);
    ob.castAbility = (slot, p) => { used.push(slot); return orig(slot, p); };
    const samples = [];
    for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 1000)); samples.push([Math.round(c.hp), Math.round(ob.hp), Math.round(ob.root.position.x / L(1)), Math.round(ob.root.position.z / L(1)), ob.currentActionKey, c.state]); }
    return { used, samples };
  });
  out.errors = errors;
  console.log(JSON.stringify(out));
  await browser.close(); srv.close();
})();
