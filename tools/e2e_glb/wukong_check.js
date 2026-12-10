// 186차(192차 갱신): 오공 브라우저 점검 - 실제 index.html에서 오공을 불러와 Q(강화 평타)·W(돌진·투명·분신)·E(돌진·분신)·R(회전, 두 번)을
// 차례로 쓰고 판정 결과(피해·상태·위치)와 재생된 동작, 시야(적 팀에서 투명), 콘솔 오류를 확인한다. 장면마다 스크린샷.
// 192차: 원작 형식 이펙트가 실제로 나오는지, 분신이 적 봇·포탑의 대상이 되는지(포탑 한 방에 죽는지), R 다시 눌러 끝내기·두 번째 사용.
// 마지막에 오공 봇을 하나 더 불러 플레이어에게 어떤 스킬을 쓰는지 본다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/wukong_check.js <폴더>
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'wukong_check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200) + ' @' + ((m.location() && m.location().url) || '').replace(/^https?:\/\/[^/]+/, '')); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=wukong&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'wukong', null, { timeout: 90000 });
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
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c.isChasing = false;
    c._clearActionTimers(); c.currentActionKey = null; c.currentPhase = null; c._dashState = null; c.setState('IDLE');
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
    const c = window.controller, b = window.__bot, L = window.__e2e.lolRangeToWorld, s = c._wukong;
    const st = (u, type) => !!(u.statusEffects || []).find((e) => e.type === type && e.expiresAt > performance.now());
    const vs = window.__e2eEval('() => visionSystem')();
    return { botLost: Math.round(b.maxHp - b.hp), botZ: Math.round(b.root.position.z / L(1)), wkX: Math.round(c.root.position.x / L(1)), wkZ: Math.round(c.root.position.z / L(1)),
      stacks: s.stacks, qArmed: c._wukongQArmed(), range: Math.round(c.stats.attackRange ? c.stats.attackRange / L(1) : 0), invisible: window.__e2eEval('(c) => unitIsInvisible(c)')(c),
      visibleToRed: vs && vs.isVisibleTo ? vs.isVisibleTo('RED', c) : null, clone: !!s.clone, cloneOnScene: !!(s.clone && s.clone.body && s.clone.body.parent), ghosts: s.ghosts.length,
      spin: c._wukongSpinning(), recastOpen: s.rCdSec > 0 && s.rWindowUntil > performance.now(),
      cloneHp: s.clone && s.clone.unit ? Math.round(s.clone.unit.hp) : null, cloneAnim: s.clone && s.clone.unit ? s.clone.unit.actionName : null,
      lolVfx: window.__e2eEval('() => wukongLolVfxActive()')(), fxLive: (() => { const m = window.__lolVfxE2E.mgr; const a = m && (m.systems || m.active || m._systems); return a ? (a.size != null ? a.size : a.length) : null; })(),
      ghost: st(c, 'GHOST'), cdR: +(c.cooldowns.R || 0).toFixed(1), cdQ: +(c.cooldowns.Q || 0).toFixed(2),
      shred: st(b, 'ARMOR_SHRED'), knockup: st(b, 'KNOCKUP'), asBuff: st(c, 'AS_BUFF'), msBuff: st(c, 'MS_BUFF'), armor: Math.round(c.stats.armor),
      clips: window.__clips.slice(), act: c.currentActionKey, cur: c.currentAction && c.currentAction.getClip ? c.currentAction.getClip().name : c.currentClipKey };
  });
  const out = {};
  await page.waitForTimeout(1500);
  out.idleClip = await page.evaluate(() => { const c = window.controller; return c.currentAction && c.currentAction.getClip ? c.currentAction.getClip().name : c.currentClipKey; });
  await shot('0_idle');
  // Q - 가렌(300 앞, 기본 사거리 175 밖)을 강화 평타로
  await reset(300);
  await page.evaluate(() => { const c = window.controller, b = window.__bot; c.castAbility('Q'); c.selectTarget ? c.selectTarget(b) : (c.currentTarget = b); });
  await page.waitForTimeout(150); out.Q_armed = await info(); await shot('1_q');
  await page.waitForTimeout(1200); out.Q_hit = await info();
  // W - 오른쪽으로 돌진, 투명, 분신(가렌 150 앞을 쳐 둔 뒤)
  await reset(150);
  await page.evaluate(() => { const c = window.controller; c._wukong.lastHit = window.__bot; c.castAbility('W', new window.__e2e.THREE.Vector3(window.__e2e.lolRangeToWorld(600), 0, 0)); });
  await page.waitForTimeout(250); out.W = await info(); await shot('2_w');
  await page.waitForTimeout(1500); out.W_late = await info(); await shot('3_w_clone');
  await page.waitForTimeout(3000); out.W_end = await info();
  // E - 500 앞 가렌
  await reset(500);
  await page.evaluate(() => { const c = window.controller; c.currentTarget = window.__bot; c.castAbility('E', window.__bot.root.position.clone()); });
  await page.waitForTimeout(200); out.E_fly = await info(); await shot('4_e');
  await page.waitForTimeout(700); out.E_done = await info();
  // R - 200 앞 가렌, 1.2초 뒤 두 번째
  await reset(200);
  await page.evaluate(() => window.controller.castAbility('R'));
  await page.waitForTimeout(400); out.R1 = await info(); await shot('5_r');
  await page.waitForTimeout(400); await page.evaluate(() => window.controller.castAbility('R')); // 0.8초 - 다시 눌러 끝내기
  await page.waitForTimeout(100); out.R1_ended = await info();
  await page.waitForTimeout(1100); await page.evaluate(() => window.controller.castAbility('R')); // 끝나고 1초 뒤 - 두 번째
  await page.waitForTimeout(300); out.R2 = await info(); await shot('6_r2');
  await page.waitForTimeout(2200); out.R_end = await info();
  // W 분신이 R을 따라 한다
  await reset(200);
  await page.evaluate(() => { const c = window.controller; c.cooldowns.R = 0; c._wukong.rWindowUntil = 0; c._wukong.rCdSec = 0; c.castAbility('W', new window.__e2e.THREE.Vector3(window.__e2e.lolRangeToWorld(-600), 0, 0)); });
  await page.waitForTimeout(400); await page.evaluate(() => window.controller.castAbility('R'));
  await page.waitForTimeout(500); out.R_clone = await info(); out.R_clone.cloneSpin = await page.evaluate(() => !!(window.controller._wukong.clone && window.controller._wukong.clone.spin)); await shot('7_r_clone');
  await page.waitForTimeout(2000);
  // 분신이 적에게 속임수가 되는가: 오공은 멀리(투명) 두고, 생각하는 가렌 봇을 분신 옆에 둔다
  await reset(2500);
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    c.castAbility('W', new T.Vector3(L(300), 0, 0));
    window.__fool = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(450)), difficulty: 'normal' });
    window.__fool.itemBonusMaxHp = 60000; window.__fool.recomputeStats(); window.__fool.hp = window.__fool.maxHp;
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const c = window.controller; c.root.position.set(window.__e2e.lolRangeToWorld(2600), c.root.position.y, 0); c.targetPos = null; });
  await page.waitForTimeout(2600);
  out.fooled = await page.evaluate(() => {
    const c = window.controller, f = window.__fool, cl = c._wukong.clone;
    return { botTargetsClone: !!(cl && f.currentTarget === cl.unit), botMode: f.brain && f.brain.mode, cloneHp: cl && cl.unit ? Math.round(cl.unit.hp) : 'dead', cloneMax: cl && cl.unit ? Math.round(cl.unit.maxHp) : null,
      wkHpLost: Math.round(c.maxHp - c.hp), inBotEnemies: window.__e2eEval('(b) => botEnemyChampions(b).map((u) => u.isWukongClone ? "clone" : u.championId)')(f) };
  });
  await shot('8_fooled');
  await page.evaluate(() => { window.__e2e.removeEnemyBot && window.__e2e.removeEnemyBot(window.__fool); });
  // 포탑: 적 포탑 사거리 안 분신은 포탑이 노리고, 한 방에 죽는다
  out.turret = await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    const t = E.turrets.find((x) => x.team === 'RED' && !x.destroyed && !E.TURRET_DATA[x.type].indestructible);
    if (!t) return 'no turret';
    const tp = E.getWorldPosition(t);
    c._wukongRemoveClone(); c.cooldowns.W = 0; c.mp = c.maxMp; c.hp = c.maxHp;
    c.root.position.set(tp.x + L(500), c.root.position.y, tp.z); c.targetPos = null;
    c.castAbility('W', new T.Vector3(tp.x + L(900), 0, tp.z));
    await E.realWait(300);
    c.root.position.set(tp.x + L(1500), c.root.position.y, tp.z);
    const cl = c._wukong.clone; if (!cl) return 'no clone';
    const u = cl.unit;
    let aimed = false;
    for (let i = 0; i < 40 && c._wukong.clone; i++) { await E.realWait(100); if (t.attackTarget === u) aimed = true; }
    return { aimed, cloneDead: !c._wukong.clone || u.hp <= 0, hpLeft: Math.round(u.hp), cloneMaxHp: Math.round(u.maxHp) };
  });
  out.modelHeightLol = await page.evaluate(() => { const T = window.__e2e.THREE, L = window.__e2e.lolRangeToWorld; const box = new T.Box3().setFromObject(window.controller.mesh || window.controller.root, true); return Math.round((box.max.y - box.min.y) / L(1)); });
  // 오공 봇이 플레이어(오공)에게 쓰는 스킬
  out.botCasts = await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    c.root.position.set(0, c.root.position.y, 0); c.hp = c.maxHp;
    const lb = await E.spawnEnemyBot('wukong', { position: new T.Vector3(0, 0, L(650)), difficulty: 'hard' });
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
