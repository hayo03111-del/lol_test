// 241차: 야스오 원작 형식 이펙트 브라우저 점검 - 실제 index.html에서 야스오로 평타·Q1·Q2·Q3(회오리)·W(바람 장막)·E·EQ3·R을 차례로 쓰고
// 장면마다 스크린샷, 살아 있는 원작 이펙트 이름, 판정 결과(가렌 잃은 체력), 콘솔 오류를 확인한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/yasuo_vfx_check.js <폴더>
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'yasuo_vfx_check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' || /Yasuo VFX/.test(m.text())) errors.push(m.type() + ' ' + m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=yasuo&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'yasuo', null, { timeout: 90000 });
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    E.cameraRig.distance = 16;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(300)), difficulty: 'easy' });
    window.__bot.brain = null; window.__bot.itemBonusMaxHp = 60000; window.__bot.recomputeStats(); window.__bot.hp = window.__bot.maxHp;
    const c = window.controller; c.itemBonusMaxHp = 3000; c.recomputeStats(); c.hp = c.maxHp;
    if (E.setGameTimeSec) E.setGameTimeSec(5);
    await window.yasuoLolVfxLoad();
    window.__seen = new Set();
    const orig = window.lolVfx.spawn.bind(window.lolVfx);
    window.lolVfx.spawn = (n, o) => { window.__seen.add(n); return orig(n, o); };
  });
  const reset = (botZ) => page.evaluate((botZ) => {
    const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, b = window.__bot;
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c.statusEffects = [];
    c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
    c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.hp = c.maxHp; c._yasuo.eTargetCooldowns.clear();
    b.root.position.set(0, 0, L(botZ)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; b.statusEffects = [];
    c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1));
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
    window.__seen.clear();
  }, botZ);
  const shot = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
  const info = () => page.evaluate(() => {
    const c = window.controller, b = window.__bot, L = window.__e2e.lolRangeToWorld;
    return { botLost: Math.round(b.maxHp - b.hp), yZ: Math.round(c.root.position.z / L(1)), q: c._yasuo.qStacks, fx: [...window.__seen],
      live: (window.lolVfx.systems || window.lolVfx.active || []).length };
  });
  const out = {};
  const Q = () => page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld; window.controller.castAbility('Q', new E.THREE.Vector3(0, 0, L(400))); });
  await page.waitForTimeout(1500);
  // 평타
  await reset(150);
  await page.evaluate(() => { const c = window.controller; c.currentTarget = window.__bot; c.attackOrderActive = true; c._tryEngageTarget(); });
  await page.waitForTimeout(900); out.BA = await info(); await shot('0_attack');
  // Q1, Q2, Q3
  await reset(300); await Q(); await page.waitForTimeout(380); out.Q1 = await info(); await shot('1_q1');
  await page.waitForTimeout(900); await page.evaluate(() => { window.controller.cooldowns.Q = 0; });
  await Q(); await page.waitForTimeout(380); out.Q2 = await info(); await shot('2_q2');
  await page.waitForTimeout(600); out.Q3ready = await info(); await shot('3_q3_ready');
  await page.evaluate(() => { window.controller.cooldowns.Q = 0; window.__bot.root.position.z = window.__e2e.lolRangeToWorld(700); });
  await Q(); await page.waitForTimeout(650); out.Q3 = await info(); await shot('4_q3_tornado');
  await page.waitForTimeout(400); await shot('5_q3_hit');
  // W
  await reset(900);
  await page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld; window.controller.castAbility('W', new E.THREE.Vector3(0, 0, L(400))); });
  await page.waitForTimeout(250); out.W = await info(); await shot('6_w_start');
  await page.waitForTimeout(900); await shot('7_w_wall');
  // 적 화면 장막(보는 사람이 다른 팀)
  out.Wenemy = await page.evaluate(() => { const b = window.__bot; window.__seen.clear(); window.yasuoLolFx(b, '#wall3', 'wall', { position: window.controller.root.position.clone().setX(3), dir: new window.__e2e.THREE.Vector3(0, 0, 1) }); return [...window.__seen]; });
  await page.waitForTimeout(800); await shot('8_w_enemy_view');
  // 243차: 적 투사체를 장막이 막으면 원작 W_windwall_big_impact
  out.Wblock = await page.evaluate(async () => { const E = window.__e2e, c = window.controller, b = window.__bot, L = E.lolRangeToWorld;
    c.cooldowns.W = 0; c.castAbility('W', new E.THREE.Vector3(0, 0, L(400))); window.__seen.clear();
    let t1 = performance.now(); while (!c._yasuo.windwall && performance.now() - t1 < 2000) await new Promise((r) => setTimeout(r, 16));
    const w = c._yasuo.windwall; if (!w) return { wall: false, key: c.currentActionKey, cd: c.cooldowns.W };
    E.projectiles.spawn({ from: (w.origin || c.root.position).clone().addScaledVector(w.dir, L(700)).setY(1), target: c, speed: 40, damage: 1, team: b.team });
    const t0 = performance.now(); while (performance.now() - t0 < 3000 && !window.__seen.has('Yasuo_Base_W_windwall_big_impact')) await new Promise((r) => setTimeout(r, 16));
    return { wall: true, fx: [...window.__seen] }; });
  await shot('8b_w_block');
  // E + EQ3
  await reset(300);
  await page.evaluate(() => { const c = window.controller; 
    c._yasuo.qStacks = 2; c._yasuo.qStackExpiresAt = performance.now() + 6000; c.currentTarget = window.__bot; c.castAbility('E', window.__bot.root.position.clone()); });
  // 돌진 중 바로 Q(EQ3) - 소프트웨어 렌더러는 한 프레임이 길어 기다리면 돌진(0.4초)이 끝나 버린다
  out.EQcast = await page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld, c = window.controller; const key = c.currentActionKey;
    c.castAbility('Q', new E.THREE.Vector3(0, 0, L(800))); return { key, eqPending: !!c._yasuo.eqPending }; });
  await page.waitForTimeout(60); out.E = await info(); await shot('9_e_dash');
  // EQ3로 뜬 순간 바로 R
  out.Rcast = await page.evaluate(async () => { const c = window.controller, b = window.__bot; const t0 = performance.now();
    while (performance.now() - t0 < 3000 && !(b.statusEffects || []).some((e) => e.type === 'KNOCKUP' && e.expiresAt > performance.now())) await new Promise((r) => setTimeout(r, 16));
    const up = (b.statusEffects || []).some((e) => e.type === 'KNOCKUP'); c.cooldowns.R = 0; c.castAbility('R'); return { up, key: c.currentActionKey }; });
  out.EQ3 = await info(); await shot('10_eq3');
  await page.waitForTimeout(350); out.R = await info(); await shot('11_r');
  await page.waitForTimeout(900); out.R_end = await info(); await shot('12_r_land');
  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
