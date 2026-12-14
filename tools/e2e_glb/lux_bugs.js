// 207차: 럭스 버그 점검 - 실제 index.html에서 Q(속박·표식)→평타(표식 터뜨림), W(던질 때·돌아올 때 2중첩·지속시간 갱신),
// E(재사용 터뜨리기), R(시전 중 Q 입력 버림·표식 갱신·피해), W 던진 뒤 죽음(끝까지 가서 사라짐), 봇 럭스와 20초 교전을 확인한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/lux_bugs.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=lux&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'lux', null, { timeout: 90000 });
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
    c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 }); c.champLevel = 11;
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
  const wait = (ms) => new Promise((s) => setTimeout(s, ms));
  // 1) Q 속박·표식 → 평타가 표식을 터뜨린다
  out.QBA = await ev(async () => {
    const c = window.controller, b = window.__bot, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(500);
    const t0 = performance.now();
    c.castAbility('Q', new E.THREE.Vector3(0, 0, L(500)));
    let root = null, marked = false;
    for (let i = 0; i < 30; i++) { await new Promise((s) => setTimeout(s, 50)); const r = window.__st(b, 'ROOT'); if (r.length) root = r[0]; if (c._lux.marks.has(b)) marked = true; if (root && marked) break; }
    const dmgQ = window.__dmgFrom(t0);
    const t1 = performance.now(); c.selectTarget(b);
    for (let i = 0; i < 60 && c._lux.marks.has(b); i++) await new Promise((s) => setTimeout(s, 50));
    const res = { root, marked, dmgQ, markAfterBA: c._lux.marks.has(b), dmgBA: window.__dmgFrom(t1) };
    c.currentTarget = null; c.isChasing = false;
    return res;
  });
  await wait(500);
  // 2) W: 던질 때 1중첩, 돌아오면 2중첩(합), 지팡이가 사라진다
  out.W = await ev(async () => {
    const c = window.controller, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(3000);
    c.castAbility('W', new E.THREE.Vector3(L(800), 0, 0));
    await new Promise((s) => setTimeout(s, 150));
    const first = Math.round(c.shield), wands = c._lux.wands.length;
    let back = 0, maxShield = first;
    for (let i = 0; i < 60; i++) { await new Promise((s) => setTimeout(s, 50)); maxShield = Math.max(maxShield, Math.round(c.shield)); if (!c._lux.wands.length) { back = i * 50; break; } }
    const st = c._lux.wStacks.get(c);
    return { first, maxShield, wands, backMs: back, stacks: st && st.count, left: c._lux.wands.length, fx: Object.keys(c._luxLolKeyed || {}).filter((k) => /^w(Mis|Ret)/.test(k) && c._luxLolKeyed[k]) };
  });
  await wait(2800);
  // 3) E: 날린 뒤 다시 눌러 터뜨린다
  out.E = await ev(async () => {
    const c = window.controller, b = window.__bot, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(600);
    const t0 = performance.now();
    c.castAbility('E', new E.THREE.Vector3(0, 0, L(600)));
    await new Promise((s) => setTimeout(s, 900));
    const slowIn = window.__st(b, 'SLOW'), zone = !!c._lux.zone;
    c.castAbility('E', null);
    await new Promise((s) => setTimeout(s, 200));
    return { zone, slowIn, zoneAfter: !!c._lux.zone, dmg: window.__dmgFrom(t0), cd: +c.cooldowns.E.toFixed(1) };
  });
  await wait(500);
  // 4) R: 시전 중 Q 입력은 버린다, 곧 끝날 표식은 1.25초로, 피해
  out.R = await ev(async () => {
    const c = window.controller, b = window.__bot, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(1500);
    c._luxMark(b); c._lux.marks.set(b, performance.now() + 400);
    const t0 = performance.now();
    c.castAbility('R', new E.THREE.Vector3(0, 0, L(1500)));
    const markLeft = Math.round(c._lux.marks.get(b) - performance.now());
    await new Promise((s) => setTimeout(s, 200));
    c.castAbility('Q', new E.THREE.Vector3(0, 0, L(1500)));
    c.castAbility('W', new E.THREE.Vector3(0, 0, L(1500)));
    await new Promise((s) => setTimeout(s, 2200));
    return { markLeftAfterCast: markLeft, dmg: window.__dmgFrom(t0), qcd: +c.cooldowns.Q.toFixed(1), wcd: +c.cooldowns.W.toFixed(1), rcd: +c.cooldowns.R.toFixed(1), act: c.currentActionKey, pending: !!c.pendingCast };
  });
  // 5) W 던진 직후 죽음: 지팡이는 끝까지 가서 사라진다(돌아오지 않는다)
  out.WDeath = await ev(async () => {
    const c = window.controller, E = window.__e2e, L = E.lolRangeToWorld; window.__reset(3000);
    c.castAbility('W', new E.THREE.Vector3(L(800), 0, 0));
    await new Promise((s) => setTimeout(s, 120));
    window.__e2eEval('(c) => applyDamage(c, { rawDamage: 1e7, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1, source: window.__bot })')(c);
    const dead = c.state, w0 = c._lux.wands.map((w) => w.leg);
    const legs = [];
    for (let i = 0; i < 20; i++) { await new Promise((s) => setTimeout(s, 60)); legs.push(c._lux.wands.map((w) => w.leg).join('')); }
    return { dead, w0, legs, fx: Object.keys(c._luxLolKeyed || {}).filter((k) => /^w(Mis|Ret)/.test(k) && c._luxLolKeyed[k]) };
  });
  // 6) 봇 럭스와 20초 교전
  out.duel = await ev(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    c._respawn();
    for (let i = 0; i < 400 && c.state !== 'IDLE'; i++) await new Promise((r) => setTimeout(r, 100));
    for (const b of [window.__bot, window.__bot2]) E.removeEnemyBot(b);
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.hp = c.maxHp;
    const ob = await E.spawnEnemyBot('lux', { position: new T.Vector3(L(700), 0, L(700)), difficulty: 'hard' });
    ob.skillLevels = { Q: 5, W: 5, E: 5, R: 3 };
    const used = []; const orig = ob.castAbility.bind(ob);
    ob.castAbility = (slot, p) => { used.push(slot); return orig(slot, p); };
    const samples = [];
    for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 1000)); samples.push([Math.round(c.hp), Math.round(ob.hp), ob.currentActionKey, c.state, ob._lux ? ob._lux.wands.length : -1]); }
    return { used, samples };
  });
  out.errors = errors;
  console.log(JSON.stringify(out));
  await browser.close(); srv.close();
})();
