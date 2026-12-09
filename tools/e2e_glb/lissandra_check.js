// 181차: 리산드라 브라우저 점검 - 실제 index.html에서 리산드라를 불러와 Q(얼음창·파편)·W(서릿발)·E(갈퀴·순간이동)·R(적·자신)·
// 패시브(얼음 노예)를 차례로 쓰고 판정 결과(피해·상태·위치)와 재생된 동작 이름, 콘솔 오류를 확인한다. 장면마다 스크린샷.
// 마지막에 리산드라 봇을 하나 더 불러 플레이어에게 어떤 스킬을 쓰는지 본다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/lissandra_check.js <폴더>
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'lissandra_check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=lissandra&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'lissandra', null, { timeout: 90000 });
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    E.cameraRig.distance = 16;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(700)), difficulty: 'easy' });
    window.__bot.brain = null; window.__bot.itemBonusMaxHp = 60000; window.__bot.recomputeStats(); window.__bot.hp = window.__bot.maxHp;
    const c = window.controller; c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp;
    if (E.setGameTimeSec) E.setGameTimeSec(5);
    window.__clips = [];
    const orig = c.playFirstAvailable.bind(c);
    c.playFirstAvailable = (names, o) => { window.__clips.push(names[0]); return orig(names, o); };
    const origX = c.crossFadeTo ? c.crossFadeTo.bind(c) : null;
    if (origX) c.crossFadeTo = (names, o) => { window.__clips.push('x:' + names[0]); return origX(names, o); };
  });
  const reset = (botZ) => page.evaluate((botZ) => {
    const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, b = window.__bot;
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null;
    c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
    c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.hp = c.maxHp;
    b.root.position.set(0, 0, L(botZ)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; b.statusEffects = [];
    c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1));
    for (const d of E.dummies) { d.mesh.position.set(L(4000), 0, L(4000)); d.hp = d.maxHp; d.statusEffects = []; }
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
    window.__clips.length = 0;
  }, botZ);
  const shot = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
  const info = () => page.evaluate(() => {
    const c = window.controller, b = window.__bot, L = window.__e2e.lolRangeToWorld, s = c._liss;
    const st = (u, id) => !!(u.statusEffects || []).find((e) => e.id === id && e.expiresAt > performance.now());
    const d0 = window.__e2e.dummies[0];
    return { botLost: Math.round(b.maxHp - b.hp), dummyLost: d0 ? Math.round(d0.maxHp - d0.hp) : null, botZ: Math.round(b.root.position.z / L(1)),
      lissZ: Math.round(c.root.position.z / L(1)), hp: Math.round(c.hp), maxHp: Math.round(c.maxHp),
      missiles: s.missiles.map((m) => m.kind + '@' + Math.round(m.traveled / L(1))), claw: !!s.claw, fields: s.fields.map((f) => f.kind), tombs: s.tombs.length, thralls: s.thralls.length,
      slowQ: st(b, 'lissQ_slow'), rootW: st(b, 'lissW_root'), stunR: st(b, 'lissR_stun'), slowR: st(b, 'lissR_slow'), slowP: st(b, 'lissP_slow'), dummySlowQ: d0 ? st(d0, 'lissQ_slow') : null,
      untargetable: !!c.isUntargetable, stasis: st(c, 'lissR_stasis'), clips: window.__clips.slice(), act: c.currentActionKey, cdE: +(c.cooldowns.E || 0).toFixed(1) };
  });
  const out = {};
  await page.waitForTimeout(1500);
  out.idleClip = await page.evaluate(() => { const c = window.controller; return c.currentAction && c.currentAction.getClip ? c.currentAction.getClip().name : c.currentClipKey; });
  await shot('0_idle');
  // Q - 가렌(400)에 맞고 파편이 뒤쪽 허수아비(850)도 맞힌다
  await reset(400);
  await page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld; E.dummies[0].mesh.position.set(0, 0, L(850)); window.controller.castAbility('Q', new E.THREE.Vector3(0, 0, L(1000))); });
  await page.waitForTimeout(330); out.Q_fly = await info(); await shot('1_q');
  await page.waitForTimeout(700); out.Q_done = await info();
  // W - 300 앞 가렌 속박
  await reset(300);
  await page.evaluate(() => window.controller.castAbility('W'));
  await page.waitForTimeout(120); out.W = await info(); await shot('2_w');
  // E - 600 앞 가렌을 지나며 피해, 0.6초 뒤 재사용으로 순간이동
  await reset(600);
  await page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld; window.controller.castAbility('E', new E.THREE.Vector3(L(80), 0, L(1000))); });
  await page.waitForTimeout(700); out.E_fly = await info(); await shot('3_e');
  await page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld; window.controller.castAbility('E', new E.THREE.Vector3(0, 0, L(1000))); });
  await page.waitForTimeout(150); out.E_port = await info(); await shot('4_e_port');
  // R(적) - 400 앞 가렌
  await reset(400);
  await page.evaluate(() => { const c = window.controller, b = window.__bot; c.currentTarget = b; c.castAbility('R', b.root.position.clone()); });
  await page.waitForTimeout(500); out.R_enemy = await info(); await shot('5_r_enemy');
  await page.waitForTimeout(1800); out.R_enemy_late = await info();
  // R(자신) - 체력 절반, 커서는 빈 곳
  await reset(400);
  await page.evaluate(() => { const c = window.controller, L = window.__e2e.lolRangeToWorld; c.hp = c.maxHp * 0.5; window.__hpBefore = c.hp; c.currentTarget = window.__bot; c.castAbility('R', new window.__e2e.THREE.Vector3(L(-600), 0, L(-600))); });
  await page.waitForTimeout(600); out.R_self = await info(); out.R_self.healed = await page.evaluate(() => Math.round(window.controller.hp - window.__hpBefore)); await shot('6_r_self');
  await page.waitForTimeout(2400); out.R_self_end = await info();
  // 패시브 - 리산드라 근처에서 가렌이 죽으면 얼음 노예, 허수아비(300 옆)를 쫓아가다 4초 뒤 폭발
  await reset(500);
  await page.evaluate(() => {
    const E = window.__e2e, L = E.lolRangeToWorld, b = window.__bot;
    E.dummies[0].mesh.position.set(L(400), 0, L(500));
    window.__e2eEval('(b, c) => applyDamage(b, { rawDamage: 1e9, damageType: "TRUE", source: c })')(b, window.controller);
  });
  await page.waitForTimeout(800); out.P_spawn = await info(); await shot('7_thrall');
  await page.waitForTimeout(3800); out.P_boom = await info();
  out.modelHeightLol = await page.evaluate(() => { const T = window.__e2e.THREE, L = window.__e2e.lolRangeToWorld; const box = new T.Box3().setFromObject(window.controller.mesh || window.controller.root, true); return Math.round((box.max.y - box.min.y) / L(1)); });
  // 리산드라 봇이 플레이어(리산드라)에게 쓰는 스킬
  out.botCasts = await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    c.root.position.set(0, c.root.position.y, 0); c.hp = c.maxHp;
    const lb = await E.spawnEnemyBot('lissandra', { position: new T.Vector3(0, 0, L(650)), difficulty: 'hard' });
    lb.skillLevels = { Q: 5, W: 5, E: 5, R: 3 };
    const used = [];
    const orig = lb.castAbility.bind(lb);
    lb.castAbility = (slot, p) => { used.push(slot); return orig(slot, p); };
    await new Promise((r) => setTimeout(r, 12000));
    return used;
  });
  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
