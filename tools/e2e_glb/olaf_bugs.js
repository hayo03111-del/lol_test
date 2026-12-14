// 203차: 올라프 버그 점검 - 실제 index.html에서 평타(피해·공격 속도·흡혈), 패시브, R 중 죽음(크기·이펙트 정리),
// 땅에 도끼가 있을 때 죽음·부활, 봇 올라프와 20초 교전(오류·멈춤)을 확인한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/olaf_bugs.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=olaf&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'olaf', null, { timeout: 90000 });
  await page.waitForFunction(() => window.olafLolVfxActive && (window.olafLolVfxLoad(), window.olafLolVfxActive()), null, { timeout: 60000 });
  const out = {};
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    if (E.setGameTimeSec) E.setGameTimeSec(5);
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(150)), difficulty: 'easy' });
    const b = window.__bot; b.brain = null; b.itemBonusMaxHp = 60000; b.recomputeStats(); b.hp = b.maxHp;
  });
  // 1) 평타: 피해 = 공격력 × 100/(100+방어력), 3초 동안 공격 횟수 ≈ 공격 속도 × 3
  out.basic = await page.evaluate(async () => {
    const c = window.controller, b = window.__bot, E = window.__e2e;
    c.root.position.set(0, c.root.position.y, 0); c.hp = c.maxHp; c.statusEffects = [];
    b.root.position.set(0, 0, E.lolRangeToWorld(150)); b.hp = b.maxHp;
    const hits = []; const origHit = c._olafOnBasicAttackHit.bind(c);
    c._olafOnBasicAttackHit = (t, crit) => { hits.push({ t: performance.now(), lost: b.maxHp - b.hp, crit }); return origHit(t, crit); };
    c.recomputeStats();
    const ad = c.stats.attackDamage, armor = b.stats.armor, as = window.__e2eEval('(c) => getFinalAttackSpeed(c.stats)')(c);
    c.selectTarget(b);
    await new Promise((r) => setTimeout(r, 3300));
    c.currentTarget = null; c.isChasing = false;
    c._olafOnBasicAttackHit = origHit;
    const per = hits.length ? hits[0].lost : 0;
    const gaps = hits.slice(1).map((h, i) => +((h.t - hits[i].t) / 1000).toFixed(3));
    return { ad: +ad.toFixed(1), botArmor: +armor.toFixed(1), attackSpeed: +as.toFixed(3), expectPerHit: +(ad * 100 / (100 + armor)).toFixed(1), firstHit: +per.toFixed(1), hits: hits.length, gaps };
  });
  // 2) 패시브: 체력 30% → 공속·흡혈 최대, 평타 한 번에 회복
  out.passive = await page.evaluate(async () => {
    const c = window.controller, b = window.__bot;
    b.baseAttackDamageOverride = 0; b.stats.attackDamage = 0; b.recomputeStats = () => {}; c.hp = c.maxHp * 0.3; c.recomputeStats();
    const lv = c.champLevel, asBonus = c._olafPassiveAsBonus(), ls = window.__e2eEval('(c) => olafPassiveLifeSteal(c)')(c);
    const hpBefore = c.hp; c.selectTarget(b);
    await new Promise((r) => setTimeout(r, 1500));
    c.currentTarget = null; c.isChasing = false;
    return { level: lv, asBonus: +asBonus.toFixed(3), lifeSteal: +ls.toFixed(3), healed: +(c.hp - hpBefore).toFixed(1) };
  });
  // 3) R 켠 채로 죽음 → 크기·몸 이펙트·R 상태가 남지 않는지, 부활 후 상태
  out.rDeath = await page.evaluate(async () => {
    const c = window.controller, b = window.__bot;
    c.hp = c.maxHp; c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 }); c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp;
    c.castAbility('R'); c.castAbility('W');
    const E = window.__e2e, L = E.lolRangeToWorld;
    c.castAbility('Q', new E.THREE.Vector3(0, 0, L(-800)));
    await new Promise((r) => setTimeout(r, 900));
    const before = { size: window.__e2eEval('(c) => getUnitSizeTotal(c)')(c), keyed: Object.keys(c._olafLolKeyed || {}), axes: c._olaf.axes.length };
    window.__e2eEval('(c, b) => applyDamage(c, { rawDamage: 99999, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1, source: b })')(c, b);
    await new Promise((r) => setTimeout(r, 600));
    const dead = { state: c.state, hp: c.hp, size: window.__e2eEval('(c) => getUnitSizeTotal(c)')(c), rActive: c._olafRActive(), keyed: Object.keys(c._olafLolKeyed || {}).filter((k) => c._olafLolKeyed[k]), axes: c._olaf.axes.length };
    return { before, dead };
  });
  out.errors = errors.slice();
  // 4) 봇 올라프와 20초 교전 - 오류·멈춤
  out.duel = await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    if (c.hp <= 0) c._respawn(); await new Promise((r) => setTimeout(r, 1500)); window.__e2e.removeEnemyBot(window.__bot); c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 }); c.itemBonusMaxHp = 3000; c.recomputeStats(); c.hp = c.maxHp;
    const ob = await E.spawnEnemyBot('olaf', { position: new T.Vector3(L(300), 0, L(300)), difficulty: 'hard' });
    ob.skillLevels = { Q: 5, W: 5, E: 5, R: 3 };
    const used = []; const orig = ob.castAbility.bind(ob);
    ob.castAbility = (slot, p) => { used.push(slot); return orig(slot, p); };
    const samples = [];
    for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 1000)); samples.push({ me: Math.round(c.hp), hp: Math.round(ob.hp), x: Math.round(ob.root.position.x / L(1)), z: Math.round(ob.root.position.z / L(1)), act: ob.currentActionKey, axes: ob._olaf.axes.length, size: +window.__e2eEval('(c) => getUnitSizeTotal(c)')(ob).toFixed(2) }); }
    return { used, samples, playerHp: Math.round(c.hp), playerState: c.state };
  });
  out.errors = errors;
  console.log(JSON.stringify(out));
  await browser.close(); srv.close();
})();
