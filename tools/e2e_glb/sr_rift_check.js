// 253차: 협곡 시스템 점검 - 에픽 몬스터 생성 시각·원작 메시, 강타(충전·피해), 문장 버프, 드래곤 중첩, 바론 버프, 유충·전령 사라짐, 바위게 성소.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/sr_rift_check.js [출력 폴더]   (맵을 보려면 E2E_HIDE_MAP 없이)
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'sr_rift_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status|favicon/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const shot = async (name, campId, distLol = 600) => {
    await page.evaluate(([campId, distLol]) => {
      const E = window.__e2e, c = window.controller, ev = window.__e2eEval, camp = ev('jungleCamps').find((k) => k.id === campId);
      const u = camp.alive.find((x) => !x.isDead) || camp.alive[0];
      if (!u) return;
      const lol = ev('srWorldToLol')(u.mesh.position); c.root.position.copy(ev('srLolToWorld')([lol[0] + 150, lol[1] - distLol])); c.targetPos = null; c.currentTarget = null;
      E.cameraRig.distance = 16;
    }, [campId, distLol]);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(OUT, `rift_${name}.png`) });
  };
  const r = {};
  // 1. 드래곤(5:00)
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, out = {};
    const J = () => ev('jungleMonsters');
    E.setGameTimeSec(299); await E.realWait(1200);
    out.dragonBefore = J().filter((u) => u.epicKind === 'dragon').length;
    E.setGameTimeSec(300.2); await E.realWait(2500);
    const d = J().find((u) => u.epicKind === 'dragon');
    out.dragon = d ? { kind: d.kind, hp: d.maxHp, level: d.level, model: d.usingRealModel, epic: d.isEpicMonster } : null;
    return out;
  }));
  await shot('dragon', 'dragon', 350);
  // 2. 강타 + 처치 → 드래곤 중첩
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller, out = {};
    const d = ev('jungleMonsters').find((u) => u.epicKind === 'dragon');
    ev('setSummonerSpell')(c, 'F', 'smite');
    c.root.position.copy(d.mesh.position).add(new E.THREE.Vector3(E.lolRangeToWorld(350), 0, 0)); c.targetPos = null;
    const hp0 = d.hp;
    out.smiteCast = ev('castSummonerSpell')(c, 'F', null, null, { target: d });
    out.smiteDamage = Math.round(hp0 - d.hp);
    out.smiteCharges = c.summoners.F.charges;
    out.smiteAgain = ev('castSummonerSpell')(c, 'F', null, null, { target: d }); // 재사용 15초 → 실패
    d.hp = 1; ev('applyDamage')(d, { rawDamage: 999, damageType: 'PHYSICAL', source: c, isBasicAttack: true });
    await E.realWait(300);
    const st = ev('riftState');
    out.drakes = st.teams.BLUE ? st.teams.BLUE.drakes.slice() : [];
    const camp = ev('jungleCamps').find((k) => k.id === 'dragon');
    out.dragonRespawnIn = Math.round(camp.nextSpawnAt - E.getTurretGameTimeSec());
    out.objectivesUi = (document.getElementById('riftObjectives') || {}).textContent || null;
    out.buffBar = [...document.querySelectorAll('#buffBar .buff')].map((b) => b.textContent).join(',');
    return out;
  }));
  // 3. 문장(파랑 팀 푸른 파수꾼·붉은 덩굴정령)
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller, out = {};
    const ah0 = c.itemBonusAbilityHaste || 0;
    for (const id of ['blueBlue', 'blueRed']) {
      const u = ev('jungleCamps').find((k) => k.id === id).alive.find((x) => !x.isDead);
      if (!u) continue;
      u.hp = 1; ev('applyDamage')(u, { rawDamage: 999, damageType: 'PHYSICAL', source: c, isBasicAttack: true });
    }
    await E.realWait(300);
    out.crest = { blue: c._rift && c._rift.blueUntil > E.getTurretGameTimeSec(), red: c._rift && c._rift.redUntil > E.getTurretGameTimeSec(), ahGain: (c.itemBonusAbilityHaste || 0) - ah0 };
    out.buffBar2 = [...document.querySelectorAll('#buffBar .buff')].map((b) => b.textContent).join(',');
    return out;
  }));
  await page.screenshot({ path: path.join(OUT, 'rift_buffbar.png') });
  // 4. 공허 유충(8:00) → 화면 → 14:45 사라짐 / 전령(15:00) / 바론(20:00)
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval;
    E.setGameTimeSec(480.2); await E.realWait(2500);
    const g = ev('jungleMonsters').filter((u) => u.epicKind === 'grub');
    return { grubs: g.length, grubModel: g.every((u) => u.usingRealModel), grubHp: g[0] && g[0].maxHp };
  }));
  await shot('grubs', 'grubs', 350);
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller;
    c.root.position.copy(E.getTeamSpawnPosition('BLUE')); c.targetPos = null;
    E.setGameTimeSec(885.5); await E.realWait(1500);
    const grubsAfter = ev('jungleMonsters').filter((u) => u.epicKind === 'grub').length;
    E.setGameTimeSec(900.2); await E.realWait(2500);
    const h = ev('jungleMonsters').find((u) => u.epicKind === 'herald');
    return { grubsAfterDespawn: grubsAfter, herald: h ? { hp: h.maxHp, level: h.level, model: h.usingRealModel } : null };
  }));
  await shot('herald', 'herald', 400);
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller;
    c.root.position.copy(E.getTeamSpawnPosition('BLUE')); c.targetPos = null;
    E.setGameTimeSec(1185.5); await E.realWait(1500);
    const heraldAfter = ev('jungleMonsters').filter((u) => u.epicKind === 'herald').length;
    E.setGameTimeSec(1800.2); await E.realWait(2500);
    const b = ev('jungleMonsters').find((u) => u.epicKind === 'baron');
    return { heraldAfterDespawn: heraldAfter, baron: b ? { hp: b.maxHp, level: b.level, model: b.usingRealModel, range: b.attackRange } : null };
  }));
  await shot('baron', 'baron', 450);
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller, out = {};
    const b = ev('jungleMonsters').find((u) => u.epicKind === 'baron');
    const ad0 = c.itemBonusAD || 0, ap0 = c.itemBonusAP || 0;
    b.hp = 1; ev('applyDamage')(b, { rawDamage: 999, damageType: 'PHYSICAL', source: c, isBasicAttack: true });
    await E.realWait(300);
    out.baronBuff = c._rift && c._rift.baron ? { ad: c._rift.baron.ad, ap: c._rift.baron.ap, adGain: Math.round((c.itemBonusAD || 0) - ad0), apGain: Math.round((c.itemBonusAP || 0) - ap0) } : null;
    // 바위게 → 신속의 성소
    const crab = ev('jungleMonsters').find((u) => u.kind === 'sru_crab');
    if (crab) { crab.hp = 1; ev('applyDamage')(crab, { rawDamage: 999, damageType: 'PHYSICAL', source: c, isBasicAttack: true }); }
    out.shrines = ev('riftState').shrines.length;
    out.objectivesUi2 = (document.getElementById('riftObjectives') || {}).textContent || null;
    return out;
  }));
  await shot('dragon2', 'dragon', 350);
  r.errors = errors.slice(0, 10);
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
})();
