// 175차: 블리츠크랭크 브라우저 점검 - 실제 index.html에서 블리츠크랭크를 불러와 Q(로켓 손 - 맞힘·빗나감)·W·E 강화 평타·R(감전 표식·
// 정전기장)·패시브를 차례로 쓰고 판정 결과(피해·상태·끌려온 거리·손 뼈 크기)와 재생된 동작 이름, 콘솔 오류를 확인한다. 장면마다 스크린샷.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/blitzcrank_check.js <폴더>
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'blitzcrank_check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=blitzcrank&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'blitzcrank', null, { timeout: 90000 });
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
    const origAtk = c.crossFadeTo ? c.crossFadeTo.bind(c) : null;
    if (origAtk) c.crossFadeTo = (names, o) => { window.__clips.push('x:' + names[0]); return origAtk(names, o); };
  });
  const reset = (botZ) => page.evaluate((botZ) => {
    const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, b = window.__bot;
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null;
    c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
    c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp;
    b.root.position.set(0, 0, L(botZ)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; b.statusEffects = []; b._pullState = null;
    c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1));
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
    window.__clips.length = 0;
  }, botZ);
  const shot = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
  const info = () => page.evaluate(() => {
    const c = window.controller, b = window.__bot, L = window.__e2e.lolRangeToWorld, s = c._blitz;
    const st = (u, id) => !!(u.statusEffects || []).find((e) => e.id === id && e.expiresAt > performance.now());
    return { botLost: Math.round(b.maxHp - b.hp), botZ: Math.round(b.root.position.z / L(1)), blitzZ: Math.round(c.root.position.z / L(1)),
      hook: s.hook ? { phase: s.hook.phase, z: Math.round(s.hook.pos.z / L(1)) } : null, handScale: s.handBone ? +s.handBone.scale.x.toFixed(3) : null,
      airborne: st(b, 'displacementAirborne'), knockE: st(b, 'blitzE_knockup'), silenceR: st(b, 'blitzR_silence'),
      zaps: s.zaps.size, eArmed: c._blitzEArmed(), shield: Math.round(c.shield || 0),
      ms: Math.round(window.getFinalMoveSpeedForE2E(c.stats)), as: +window.getFinalAttackSpeed(c.stats).toFixed(3), slowW: st(c, 'blitzW_slow'),
      clips: window.__clips.slice(), act: c.currentActionKey, ov: (c.attackOverrides || []).map((o) => o.id) };
  });
  const out = {};
  await page.waitForTimeout(1500);
  await shot('0_idle');
  // Q 맞힘 - 700 앞의 가렌을 끌어온다
  await reset(700);
  await page.evaluate(() => { const L = window.__e2e.lolRangeToWorld, T = window.__e2e.THREE; window.controller.castAbility('Q', new T.Vector3(0, 0, L(1000))); });
  await page.waitForTimeout(450); out.Q_out = await info(); await shot('1_q_out');
  await page.waitForTimeout(250); out.Q_pull = await info(); await shot('2_q_pull');
  await page.waitForTimeout(1200); out.Q_done = await info(); await shot('3_q_done');
  // Q 빗나감 - 손이 끝까지 갔다가 돌아온다
  await reset(700);
  await page.evaluate(() => { const L = window.__e2e.lolRangeToWorld, T = window.__e2e.THREE, b = window.__bot; b.root.position.set(L(600), 0, L(700)); window.controller.castAbility('Q', new T.Vector3(L(-600), 0, L(700))); });
  await page.waitForTimeout(800); out.Qmiss_far = await info(); await shot('4_q_miss');
  await page.waitForTimeout(1200); out.Qmiss_back = await info();
  // W - 이동·공격 속도, 5초 뒤 둔화
  await reset(700);
  out.W_before = await info();
  await page.evaluate(() => window.controller.castAbility('W'));
  await page.waitForTimeout(200); out.W_0 = await info(); await shot('5_w');
  await page.waitForTimeout(3000); out.W_3 = await info();
  await page.waitForTimeout(2100); out.W_end = await info();
  // E - 강화 평타(공중에 뜸) + R 기본 지속 효과(1초 뒤 감전)
  await reset(1500); // 멀리서 E를 켠 뒤 가까이 두고 평타(켜기 전에 시작된 평타가 아닌 강화 평타 동작을 본다)
  await page.evaluate(() => { const c = window.controller, b = window.__bot, L = window.__e2e.lolRangeToWorld; c.castAbility('E'); b.root.position.set(0, 0, L(150)); c.selectTarget ? c.selectTarget(b) : (c.currentTarget = b); });
  await page.waitForTimeout(150); out.E_swing = await info();
  await page.waitForTimeout(550); out.E_hit = await info(); await shot('6_e');
  await page.waitForTimeout(1300); out.E_zap = await info();
  await page.evaluate(() => { const c = window.controller; c.currentTarget = null; c.attackOrderActive = false; if (c.stop) c.stop(); });
  // R - 정전기장(보호막 파괴·침묵)
  await reset(400);
  await page.evaluate(() => { const b = window.__bot; window.__e2eEval('(b) => addShield(b, "testShield", 500, 10)')(b); window.controller.castAbility('R'); });
  await page.waitForTimeout(450); out.R = await info(); out.R.botShield = await page.evaluate(() => Math.round(window.__bot.shield || 0)); await shot('7_r');
  // 패시브 - 체력 30% 아래
  await reset(2000);
  await page.evaluate(() => { const c = window.controller; c.hp = c.maxHp * 0.25; });
  await page.waitForTimeout(200); out.P = await info();
  out.modelHeightLol = await page.evaluate(() => { const T = window.__e2e.THREE, L = window.__e2e.lolRangeToWorld; const h = (u) => { const box = new T.Box3().setFromObject(u.mesh || u.root, true); return Math.round((box.max.y - box.min.y) / L(1)); }; return { blitzcrank: h(window.controller), garen: h(window.__bot) }; });
  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
