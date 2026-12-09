// 185차: 올라프 브라우저 점검 - 실제 index.html에서 올라프를 불러와 Q(도끼·꽂힘·줍기)·W(보호막·공속)·E(고정 피해·체력 소모)·
// R(정화·면역·공격력)·패시브(잃은 체력 비례 공속)를 차례로 쓰고 판정 결과와 재생된 동작 이름, 콘솔 오류를 확인한다. 장면마다 스크린샷.
// 마지막에 올라프 봇을 하나 더 불러 플레이어에게 어떤 스킬을 쓰는지 본다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/olaf_check.js <폴더>
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'olaf_check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=olaf&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'olaf', null, { timeout: 90000 });
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    E.cameraRig.distance = 16;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(700)), difficulty: 'easy' });
    window.__bot.brain = null; window.__bot.itemBonusMaxHp = 60000; window.__bot.recomputeStats(); window.__bot.hp = window.__bot.maxHp;
    const c = window.controller; c.itemBonusMaxHp = 3000; c.recomputeStats(); c.hp = c.maxHp;
    if (E.setGameTimeSec) E.setGameTimeSec(5);
    window.__clips = [];
    const orig = c.playFirstAvailable.bind(c);
    c.playFirstAvailable = (names, o) => { window.__clips.push(names[0]); return orig(names, o); };
  });
  const reset = (botZ) => page.evaluate((botZ) => {
    const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, b = window.__bot;
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c.statusEffects = [];
    c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
    c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.hp = c.maxHp;
    b.root.position.set(0, 0, L(botZ)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; b.statusEffects = [];
    c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1));
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
    window.__clips.length = 0;
  }, botZ);
  const shot = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
  const info = () => page.evaluate(() => {
    const c = window.controller, b = window.__bot, L = window.__e2e.lolRangeToWorld, s = c._olaf;
    const st = (u, id) => !!(u.statusEffects || []).find((e) => e.id === id && e.expiresAt > performance.now());
    return { botLost: Math.round(b.maxHp - b.hp), olafZ: Math.round(c.root.position.z / L(1)), hp: Math.round(c.hp), maxHp: Math.round(c.maxHp),
      missile: s.missile ? Math.round(s.missile.traveled / L(1)) : null, axeZ: s.axe ? Math.round(s.axe.pos.z / L(1)) : null,
      slowQ: st(b, 'olafQ_slow'), shredQ: st(b, 'olafQ_shred'), shield: Math.round(c.shield || 0), as: +c.stats.bonusAttackSpeedPercent.toFixed(3),
      ad: Math.round(c.stats.attackDamage), armor: Math.round(c.stats.armor), rActive: c._olafRActive(), stunned: (c.statusEffects || []).some((e) => e.type === 'STUN' && e.expiresAt > performance.now()),
      clips: window.__clips.slice(), act: c.currentActionKey, cdQ: +(c.cooldowns.Q || 0).toFixed(2), cdE: +(c.cooldowns.E || 0).toFixed(2) };
  });
  const out = {};
  await page.waitForTimeout(1500);
  out.idleClip = await page.evaluate(() => { const c = window.controller; return c.currentAction && c.currentAction.getClip ? c.currentAction.getClip().name : c.currentClipKey; });
  await shot('0_idle');
  // Q - 가렌(500)을 지나 1000에 꽂힌다
  await reset(500);
  await page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld; window.controller.castAbility('Q', new E.THREE.Vector3(0, 0, L(1200))); });
  await page.waitForTimeout(450); out.Q_fly = await info(); await shot('1_q');
  await page.waitForTimeout(700); out.Q_land = await info(); await shot('2_q_axe');
  // 줍기 - 도끼 자리로 걸어간다
  await page.evaluate(() => { const c = window.controller; c.moveTo(c._olaf.axe.pos.clone()); });
  await page.waitForTimeout(3200); out.Q_pick = await info();
  // W - 체력 40%
  await reset(300);
  await page.evaluate(() => { const c = window.controller; c.hp = c.maxHp * 0.4; c.castAbility('W'); });
  await page.waitForTimeout(150); out.W = await info(); await shot('3_w');
  // E - 250 앞 가렌
  await reset(250);
  await page.evaluate(() => { const c = window.controller, b = window.__bot; c.currentTarget = b; c.castAbility('E', b.root.position.clone()); });
  await page.waitForTimeout(450); out.E = await info(); await shot('4_e');
  // R - 기절 중에 사용
  await reset(400);
  out.R_before = await info();
  await page.evaluate(() => { const c = window.controller; window.__e2eEval('(c, b) => applyStatus(c, { id: "t", type: "STUN", duration: 2, value: 1, source: b })')(c, window.__bot); c.castAbility('R'); });
  await page.waitForTimeout(300); out.R = await info(); await shot('5_r');
  out.R.rootBlocked = await page.evaluate(() => window.__e2eEval('(c, b) => applyStatus(c, { id: "t2", type: "ROOT", duration: 1, value: 1, source: b }) === null')(window.controller, window.__bot));
  // 패시브 - 체력 30%
  await reset(400);
  await page.evaluate(() => { const c = window.controller; c.hp = c.maxHp * 0.3; });
  await page.waitForTimeout(200); out.P = await info();
  out.modelHeightLol = await page.evaluate(() => { const T = window.__e2e.THREE, L = window.__e2e.lolRangeToWorld; const box = new T.Box3().setFromObject(window.controller.mesh || window.controller.root, true); return Math.round((box.max.y - box.min.y) / L(1)); });
  out.botCasts = await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    c.root.position.set(0, c.root.position.y, 0); c.hp = c.maxHp;
    const ob = await E.spawnEnemyBot('olaf', { position: new T.Vector3(0, 0, L(650)), difficulty: 'hard' });
    ob.skillLevels = { Q: 5, W: 5, E: 5, R: 3 };
    const used = [];
    const orig = ob.castAbility.bind(ob);
    ob.castAbility = (slot, p) => { used.push(slot); return orig(slot, p); };
    await new Promise((r) => setTimeout(r, 12000));
    return used;
  });
  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
