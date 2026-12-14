// 212차: 이즈리얼 버그 점검 - 실제 index.html에서
// Q(적중·쿨 1.5초 감소·패시브 중첩), W(표식 → Q로 터뜨림·마나 돌려받기), E(순간이동 거리·표식 대상 우선·시야 드러냄),
// R(피해·미니언 감소 없음 대상), 구조물(Q·E·R은 맞히지 않고 W 표식만 붙는다), 남는 이펙트, 봇 이즈리얼과 20초 교전을 확인한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/ezreal_bugs.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=ezreal&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'ezreal', null, { timeout: 90000 });
  const out = {};
  const ev = (src) => page.evaluate(src);
  await ev(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    if (E.setGameTimeSec) E.setGameTimeSec(5);
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(700)), difficulty: 'easy' });
    window.__bot2 = await E.spawnEnemyBot('garen', { position: new T.Vector3(L(3000), 0, L(3000)), difficulty: 'easy' });
    for (const b of [window.__bot, window.__bot2]) { b.brain = null; b.itemBonusMaxHp = 60000; b.recomputeStats(); b.hp = b.maxHp; b.stats.attackDamage = 0; b.stats.moveSpeed = 0; b.recomputeStats = () => {}; }
    const c = window.controller; c.itemBonusMaxHp = 3000; c.recomputeStats(); c.hp = c.maxHp;
    c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 }); c.champLevel = 11;
    // 가짜 구조물: 허수아비 하나에 포탑 표시를 붙인다(Q·E·R은 무시해야 하고 W 표식만 붙어야 한다)
    const st = E.dummies[0]; window.__struct = st; st.isStructure = true; // isTurret은 포탑 데이터가 필요해 W 표식 확인 때만 잠깐 붙인다
    window.__reset = (bz, sz) => {
      const b = window.__bot; c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c.statusEffects = [];
      c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.hp = c.maxHp; c._dashState = null;
      c._ezreal.markTarget = null; c._ezreal.markExpiresAt = 0;
      b.root.position.set(0, 0, L(bz)); if (b.mesh) b.mesh.position.copy(b.root.position); b.hp = b.maxHp; b.statusEffects = []; b.targetPos = null; b.currentTarget = null;
      st.mesh.position.set(sz == null ? L(4000) : 0, 0, sz == null ? L(4000) : L(sz)); st.hp = st.maxHp;
      c.faceDirectionInstant(new T.Vector3(0, 0, 1));
    };
    window.__e2eEval('() => { const o = applyDamage; window.__dmg = []; applyDamage = function(t, info) { const r = o.apply(this, arguments); window.__dmg.push({ to: t === window.__bot ? "b" : t === window.__bot2 ? "b2" : t === window.__struct ? "st" : t === window.controller ? "me" : "x", raw: +(+info.rawDamage).toFixed(1), type: info.damageType, at: performance.now() }); return r; }; }')();
    window.__dmgFrom = (t0) => window.__dmg.filter((d) => d.at >= t0).map((d) => d.to + ':' + d.raw + ':' + d.type);
    window.__fx = () => window.__e2eEval('() => (typeof lolVfx !== "undefined" && lolVfx.systems ? lolVfx.systems.map((s) => s.def.particleName + "@" + (+s.time).toFixed(1)) : [])')();
  });
  const wait = (ms) => new Promise((s) => setTimeout(s, ms));
  // 1) Q: 맞히면 다른 스킬 쿨 1.5초 감소 + 패시브 1중첩
  out.Q = await ev(async () => {
    const c = window.controller, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(700);
    c.cooldowns = { Q: 0, W: 5, E: 10, R: 20 };
    const t0 = performance.now();
    c.castAbility('Q', new E.THREE.Vector3(0, 0, L(700)));
    for (let i = 0; i < 30 && !window.__dmgFrom(t0).length; i++) await new Promise((s) => setTimeout(s, 50));
    const ps = (c.statusEffects || []).find((e) => e.id === 'ezrealRSF');
    return { dmg: window.__dmgFrom(t0), cds: [c.cooldowns.W, c.cooldowns.E, c.cooldowns.R].map((v) => +v.toFixed(1)), passive: ps && ps.stacks };
  });
  await wait(600);
  // 2) Q 앞에 구조물: 통과해 뒤의 챔피언을 맞힌다
  out.QStruct = await ev(async () => {
    const c = window.controller, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(800, 400);
    const t0 = performance.now();
    c.castAbility('Q', new E.THREE.Vector3(0, 0, L(800)));
    for (let i = 0; i < 30 && !window.__dmgFrom(t0).length; i++) await new Promise((s) => setTimeout(s, 50));
    await new Promise((s) => setTimeout(s, 200));
    return { dmg: window.__dmgFrom(t0) };
  });
  await wait(600);
  // 3) W 표식 → Q로 터뜨림 → 마나 돌려받기
  out.W = await ev(async () => {
    const c = window.controller, b = window.__bot, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(700);
    const t0 = performance.now();
    c.castAbility('W', new E.THREE.Vector3(0, 0, L(700)));
    for (let i = 0; i < 30 && c._ezreal.markTarget !== b; i++) await new Promise((s) => setTimeout(s, 50));
    const marked = c._ezreal.markTarget === b;
    await new Promise((s) => setTimeout(s, 300));
    const mp0 = c.mp; const pre = { state: c.state, act: c.currentActionKey, qcd: c.cooldowns.Q };
    c.castAbility('Q', new E.THREE.Vector3(0, 0, L(700)));
    pre.after = { state: c.state, act: c.currentActionKey, qcd: +c.cooldowns.Q.toFixed(1), pending: !!c.pendingCast };
    pre.bz = Math.round(b.root.position.z / L(1)); pre.bhp = Math.round(b.hp); pre.bdead = b.state;
    for (let i = 0; i < 30 && c._ezreal.markTarget; i++) await new Promise((s) => setTimeout(s, 50));
    await new Promise((s) => setTimeout(s, 100));
    return { pre, marked, dmg: window.__dmgFrom(t0), mpGain: Math.round(c.mp - mp0), markLeft: !!c._ezreal.markTarget, fx: window.__fx().filter((n) => /W_tar/.test(n)) };
  });
  await wait(600);
  // 3-1) W는 앞의 미니언(근접·원거리·공성·슈퍼)을 통과해 뒤의 챔피언에게 표식을 남긴다
  out.WMinion = await ev(async () => {
    const c = window.controller, b = window.__bot, E = window.__e2e, L = E.lolRangeToWorld; const res = {};
    for (const type of ['melee', 'caster', 'siege', 'super']) {
      window.__reset(900);
      const m = window.__e2eEval('(t, z) => { const m = createMinion(t, new THREE.Vector3(0, 0, z), 60, "RED"); minions.push(m); m.moveSpeed = 0; if (m.stats) m.stats.moveSpeed = 0; return m; }')(type, L(400));
      c.castAbility('W', new E.THREE.Vector3(0, 0, L(900)));
      for (let i = 0; i < 30 && !c._ezreal.markTarget; i++) await new Promise((s) => setTimeout(s, 50));
      const mt = c._ezreal.markTarget; res[type] = mt === b ? 'champ' : mt === m ? 'MINION' : String(!!mt);
      m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false;
      await new Promise((s) => setTimeout(s, 300));
    }
    return res;
  });
  await wait(600);
  // 4) W는 구조물에 표식을 붙인다
  out.WStruct = await ev(async () => {
    const c = window.controller, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(3000, 600);
    c.castAbility('W', new E.THREE.Vector3(0, 0, L(600)));
    window.__struct.isTurret = true; window.__struct.isStructure = false;
    for (let i = 0; i < 30 && !c._ezreal.markTarget; i++) await new Promise((s) => setTimeout(s, 50));
    const r = { markOnStruct: c._ezreal.markTarget === window.__struct };
    c._ezreal.markTarget = null; c._ezreal.markExpiresAt = 0; window.__struct.isTurret = false; window.__struct.isStructure = true;
    return r;
  });
  await wait(600);
  // 5) E: 475 이동, 가까운 구조물 대신 챔피언에게 유도탄, 표식 대상 우선
  out.E = await ev(async () => {
    const c = window.controller, b = window.__bot, b2 = window.__bot2, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(1000, 600);
    b2.root.position.set(L(900), 0, L(475)); if (b2.mesh) b2.mesh.position.copy(b2.root.position);
    c._ezreal.markTarget = b; c._ezreal.markExpiresAt = performance.now() + 4000; // 멀리 있는 bot에 표식 - 가까운 b2보다 우선
    const t0 = performance.now();
    c.castAbility('E', new E.THREE.Vector3(0, 0, L(2000)));
    for (let i = 0; i < 40 && !window.__dmgFrom(t0).length; i++) await new Promise((s) => setTimeout(s, 50));
    await new Promise((s) => setTimeout(s, 200));
    const moved = Math.round(E.worldToLolRange ? E.worldToLolRange(c.root.position.z) : c.root.position.z / L(1));
    const res = { moved, dmg: window.__dmgFrom(t0), cd: +c.cooldowns.E.toFixed(1) };
    b2.root.position.set(L(3000), 0, L(3000)); if (b2.mesh) b2.mesh.position.copy(b2.root.position);
    return res;
  });
  await wait(600);
  // 6) R: 1초 뒤 발사, 구조물 통과, 챔피언 피해
  out.R = await ev(async () => {
    const c = window.controller, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(2500, 1000);
    const t0 = performance.now();
    c.castAbility('R', new E.THREE.Vector3(0, 0, L(2500)));
    for (let i = 0; i < 80 && !window.__dmgFrom(t0).length; i++) await new Promise((s) => setTimeout(s, 50));
    const firstAt = Math.round((window.__dmg.find((d) => d.at >= t0) || { at: t0 }).at - t0);
    await new Promise((s) => setTimeout(s, 1500));
    const b = window.__bot; const tr = c._ezreal.rTravel;
    return { dmg: window.__dmgFrom(t0), firstHitMs: firstAt, rcd: +c.cooldowns.R.toFixed(1), travel: !!tr, trPos: tr && [Math.round(tr.pos.x / L(1)), Math.round(tr.pos.z / L(1))], b: [Math.round(b.root.position.x / L(1)), Math.round(b.root.position.z / L(1)), Math.round(b.hp), b.state, b.isUntargetable], me: [Math.round(c.root.position.x / L(1)), Math.round(c.root.position.z / L(1))] };
  });
  // 7) 남는 이펙트(4초 뒤 살아 있는 이즈리얼 시스템)
  await wait(4500);
  out.leftoverFx = await ev(async () => ({ fx: window.__fx().filter((n) => /Ezreal/.test(n)), travel: !!window.controller._ezreal.rTravel }));
  // 8) 봇 이즈리얼과 20초 교전
  out.duel = await ev(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    for (const b of [window.__bot, window.__bot2]) E.removeEnemyBot(b);
    window.__struct.isTurret = false; window.__struct.isStructure = false;
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.hp = c.maxHp;
    const ob = await E.spawnEnemyBot('ezreal', { position: new T.Vector3(L(700), 0, L(700)), difficulty: 'hard' });
    ob.skillLevels = { Q: 5, W: 5, E: 5, R: 3 };
    const used = []; const orig = ob.castAbility.bind(ob);
    ob.castAbility = (slot, p) => { used.push(slot); return orig(slot, p); };
    const samples = [];
    for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 1000)); samples.push([Math.round(c.hp), Math.round(ob.hp), ob.currentActionKey, c.state]); }
    return { used, samples };
  });
  out.errors = errors;
  console.log(JSON.stringify(out));
  await browser.close(); srv.close();
})();
