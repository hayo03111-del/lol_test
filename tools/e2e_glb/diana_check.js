// 260차: 다이애나 브라우저 점검 - 실제 index.html에서 다이애나를 불러와 패시브(평타 3번째 베기)·Q(곡선 검기·달빛)·W(구체)·
// E(달빛 대상에게 돌진 → 재사용 대기시간 초기화)·R(끌어당김·달빛)을 차례로 쓰고 판정 결과와 재생된 동작 이름, 콘솔 오류를 확인한다.
// 장면마다 스크린샷. Spell4 동작이 E 돌진 모습인지도 스크린샷으로 본다. 마지막에 다이애나 봇이 어떤 스킬을 쓰는지 본다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/diana_check.js <폴더>
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'diana_check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=diana&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'diana', null, { timeout: 90000 });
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
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c._dashState = null;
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
    const c = window.controller, b = window.__bot, L = window.__e2e.lolRangeToWorld, s = c._diana;
    const st = (u, id) => !!(u.statusEffects || []).find((e) => e.id === id && e.expiresAt > performance.now());
    return { botLost: Math.round(b.maxHp - b.hp), botZ: Math.round(b.root.position.z / L(1)), dianaZ: Math.round(c.root.position.z / L(1)),
      stacks: s.stacks, bolts: s.bolts.length, orbs: s.orbs ? s.orbs.filter((o) => o.alive).length : null, moonfall: !!s.moonfall,
      moon: st(b, 'dianaMoonlight'), slowR: st(b, 'dianaR_slow'), shieldW: Math.round(window.__e2eEval('(c) => getShieldById(c, "dianaW")')(c)),
      dash: !!c._dashState, clips: window.__clips.slice(), act: c.currentActionKey, cdE: +(c.cooldowns.E || 0).toFixed(2), cdW: +(c.cooldowns.W || 0).toFixed(1),
      bonusAs: +(c._dianaBonusAs()).toFixed(3) };
  });
  const out = {};
  await page.waitForTimeout(1500);
  out.idleClip = await page.evaluate(() => { const c = window.controller; return c.currentAction && c.currentAction.getClip ? c.currentAction.getClip().name : c.currentClipKey; });
  out.clipNames = await page.evaluate(() => (window.controller.mixerClips || window.controller.clips || window.controller.animations || []).map((a) => a.name || a).slice(0, 60));
  await shot('0_idle');
  // 패시브 - 붙어 있는 가렌을 평타 3번(세 번째가 베기)
  await reset(120);
  await page.evaluate(() => { const c = window.controller; c.currentTarget = window.__bot; if (c.issueAttack) c.issueAttack(window.__bot); else c.isChasing = true; });
  await page.waitForTimeout(4200); out.P = await info(); await shot('1_passive');
  // Q - 600 앞 가렌
  await reset(600);
  await page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld; window.controller.castAbility('Q', new E.THREE.Vector3(0, 0, L(600))); });
  await page.waitForTimeout(400); out.Q_fly = await info(); await shot('2_q');
  await page.waitForTimeout(700); out.Q_done = await info();
  // E - 달빛 붙은 가렌에게 돌진 → 재사용 대기시간 0.25
  await page.evaluate(() => { const c = window.controller; c.currentTarget = window.__bot; c.castAbility('E', window.__bot.root.position.clone()); });
  await page.waitForTimeout(110); out.E_fly = await info(); await shot('3_e_dash');
  await page.waitForTimeout(600); out.E_done = await info(); await shot('4_e_end');
  // W - 붙어 있는 가렌에게 구체
  await reset(200);
  await page.evaluate(() => window.controller.castAbility('W'));
  await page.waitForTimeout(150); out.W = await info(); await shot('5_w');
  await page.waitForTimeout(1500); out.W_late = await info();
  // R - 400 앞 가렌 끌어당김, 1초 뒤 달빛
  await reset(400);
  await page.evaluate(() => window.controller.castAbility('R'));
  await page.waitForTimeout(550); out.R_pull = await info(); await shot('6_r_pull');
  await page.waitForTimeout(900); out.R_fall = await info(); await shot('7_r_fall');
  out.modelHeightLol = await page.evaluate(() => { const T = window.__e2e.THREE, L = window.__e2e.lolRangeToWorld; const box = new T.Box3().setFromObject(window.controller.mesh || window.controller.root, true); return Math.round((box.max.y - box.min.y) / L(1)); });
  // 다이애나 봇이 플레이어에게 쓰는 스킬
  out.botCasts = await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    c.root.position.set(0, c.root.position.y, 0); c.hp = c.maxHp;
    const db = await E.spawnEnemyBot('diana', { position: new T.Vector3(0, 0, L(650)), difficulty: 'hard' });
    db.skillLevels = { Q: 5, W: 5, E: 5, R: 3 };
    const used = [];
    const orig = db.castAbility.bind(db);
    db.castAbility = (slot, p) => { used.push(slot); return orig(slot, p); };
    await new Promise((r) => setTimeout(r, 12000));
    return used;
  });
  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
