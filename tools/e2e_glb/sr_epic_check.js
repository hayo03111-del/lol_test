// 255차: 에픽 몬스터 특수 능력 점검 - 유충(공허 진드기), 전령(돌진·눈), 드래곤(공격 효과), 바론(시선·부식·6번째 공격 능력). 오류 없이 도는지.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/sr_epic_check.js [출력 폴더]
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'sr_epic_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status|favicon/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  // 공격받게 만들기: 챔피언을 몬스터 옆에 두고 한 대 친다(몬스터가 반격). 체력은 계속 채워 죽지 않게.
  const fight = (kindPred, distLol, sec, name) => page.evaluate(async ([kindPred, distLol, sec]) => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller;
    const u = ev('jungleMonsters').find((m) => new Function('m', 'return ' + kindPred)(m));
    if (!u) return { missing: true };
    const p = u.mesh.position.clone().add(new E.THREE.Vector3(0, 0, -E.lolRangeToWorld(distLol)));
    c.root.position.copy(p); c.targetPos = null; c.currentTarget = null; E.cameraRig.distance = 16;
    ev('applyDamage')(u, { rawDamage: 1, damageType: 'PHYSICAL', source: c, isBasicAttack: true });
    const kinds = new Set(); let attacks = 0, maxMites = 0; const t0 = performance.now();
    while (performance.now() - t0 < sec * 1000) {
      c.hp = c.maxHp; if (c.state === 'DEAD') break;
      if (u._epic && u._epic.cast) kinds.add(u._epic.cast.kind + (u._epic.cast.form ? ':' + u._epic.cast.form : ''));
      attacks = u._epic ? u._epic.attacks : 0;
      maxMites = Math.max(maxMites, ev('jungleMonsters').filter((m) => m.kind === 'sru_horde_mini' && !m.isDead).length);
      await E.realWait(100);
    }
    return { kind: u.kind, state: u.state, attacks, casts: [...kinds], mites: maxMites, miteModel: ev('jungleMonsters').some((m) => m.kind === 'sru_horde_mini' && m.usingRealModel) || maxMites === 0 ? undefined : 'loading', corruption: ev('epicCorruptionStacks')(c), gaze: !!(u._epic && u._epic.gaze) };
  }, [kindPred, distLol, sec]).then(async (r) => { await page.screenshot({ path: path.join(OUT, `epic_${name}.png`) }); return r; });
  // 256차: 원작 이펙트가 실제로 나오는지 - lolVfx.spawn으로 낸 정의 이름을 모은다
  await page.evaluate(() => { const L = window.lolVfx, o = L.spawn.bind(L); window.__fx = new Set(); L.spawn = (d, opts) => { const s = o(d, opts); if (s) window.__fx.add(typeof d === 'string' ? d : (d.particleName || '?')); return s; }; });
  const r = {};
  await page.evaluate(async () => { window.__e2e.setGameTimeSec(482); await window.__e2e.realWait(2500); });
  r.grubs = await fight("m.epicKind === 'grub'", 300, 4, 'grubs');
  await page.evaluate(async () => { for (const m of window.__e2eEval('jungleMonsters').filter((m) => m.epicKind === 'grub' || m.kind === 'sru_horde_mini')) window.__e2eEval('killJungleMonster')(m); window.__e2e.setGameTimeSec(902); await window.__e2e.realWait(2500); });
  r.herald = await fight("m.epicKind === 'herald'", 300, 6, 'herald');
  await page.evaluate(async () => { window.__e2e.setGameTimeSec(1202); await window.__e2e.realWait(2500); });
  r.baron = await fight("m.epicKind === 'baron'", 500, 25, 'baron');
  r.dragon = await fight("m.epicKind === 'dragon'", 400, 6, 'dragon');
  // 257차: 장로 드래곤(원작 map11.bin 이펙트) - 용 둥지 몬스터를 장로로 바꿔 싸운다
  await page.evaluate(async () => { const ev = window.__e2eEval; for (const m of ev('jungleMonsters').filter((m) => m.epicKind === 'dragon')) ev('killJungleMonster')(m); ev('riftState').elderPhase = true; window.__e2e.setGameTimeSec(1700); await window.__e2e.realWait(3000); });
  r.elder = await fight("m.kind === 'sru_dragon_elder'", 400, 7, 'elder');
  r.vfx = await page.evaluate(() => [...window.__fx].filter((n) => /^(SRU|sru|SRX)_/.test(n)).sort());
  r.errors = errors.slice(0, 10);
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1));
  const ok = r.grubs.mites >= 4 && r.herald.casts.includes('charge') && r.baron.attacks >= 6 && r.baron.casts.length >= 1 && r.baron.corruption > 0 && r.dragon.attacks > 0 && !errors.length
    && r.elder && r.elder.attacks > 0 && ['SRX_Dragon_Elder_Cast1', 'SRX_Dragon_Elder_Tar1', 'SRX_Dragon_Elder_Model_VFX'].every((n) => r.vfx.includes(n))
    && ['SRU_Baron_Base_Attack_Mouth', 'SRU_Baron_Base_BA1_tar', 'SRU_Baron_Base_Gaze_Debuff', 'SRU_RiftHerald_Base_SRU_RiftHerald_Dash', 'SRU_Horde_Base_SpawnMinis_Cas'].every((n) => r.vfx.includes(n));
  console.log(ok ? 'ALL OK' : 'CHECK FAILED');
  await browser.close(); srv.close();
  process.exit(ok ? 0 : 1);
})();
