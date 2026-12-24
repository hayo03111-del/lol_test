// 248차: 협곡 정글 몬스터 점검 - 첫 생성 시각, 캠프·몬스터 수, 원작 크기·메시, 공격·피해·추적 범위 초기화, 처치 골드·경험치·CS,
// 돌거북 분열, 재생성 시각, 화면(캠프 몇 곳).
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/sr_jungle_check.js [출력 폴더]   (맵을 보려면 E2E_HIDE_MAP 없이)
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'sr_jungle_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller, out = {};
    const L = E.lolRangeToWorld(1), J = () => ev('jungleMonsters');
    E.setGameTimeSec(50); await E.realWait(1500);
    out.before55 = J().length;
    E.setGameTimeSec(54.5); await E.realWait(1500);
    const at55 = {}; for (const u of J()) at55[u.kind] = (at55[u.kind] || 0) + 1;
    out.at55 = at55;
    E.setGameTimeSec(66.5); await E.realWait(1500);
    const at67 = {}; for (const u of J()) at67[u.kind] = (at67[u.kind] || 0) + 1;
    out.at67 = at67;
    out.camps = ev('jungleCamps').map((k) => k.id + ':' + k.alive.filter((u) => !u.isDead).length).join(' ');
    out.meshesLoaded = J().filter((u) => u.usingRealModel).length + '/' + J().length;
    // 크기: 붉은 덩굴정령 메시 높이(LoL) = 원작 .skn 높이 × skinScale
    const red = J().find((u) => u.kind === 'sru_red' && u.camp.id === 'blueRed');
    if (red && red.modelMesh) { const b = new E.THREE.Box3().setFromObject(red.modelMesh); out.redHeightLol = Math.round((b.max.y - b.min.y) / L); }
    // 걸을 수 있는 자리인지(원작 좌표 + 근사 칼날부리 두 마리)
    const map = E.howlingAbyssMap;
    out.unitsInWall = J().filter((u) => !map.isInsidePlayableArea(u.mesh.position)).map((u) => u.kind + '@' + u.camp.id);
    // 전투: 가렌을 붉은 덩굴정령 옆에 두고 때리게 한다
    const rp = red.mesh.position.clone();
    c.root.position.set(rp.x + E.lolRangeToWorld(200), 0, rp.z); c.targetPos = null;
    c.champLevel = 1; const hp0 = c.hp, redHp0 = red.hp, gold0 = c.gold || 0;
    out.redStats = { hp: red.maxHp, ad: +red.attackDamage.toFixed(1), armor: red.armor, level: red.level };
    c.attackOrderActive = true; c.selectTarget(red);
    await E.realWait(5000);
    out.combat = { redState: red.state, redHpLost: Math.round(redHp0 - red.hp), garenHpLost: Math.round(hp0 - c.hp), aggro: red.aggroTarget === c };
    // 추적 범위 밖으로 도망 → 초기화(집으로, 체력 가득)
    c.currentTarget = null; c.attackOrderActive = false;
    c.root.position.copy(E.getTeamSpawnPosition('BLUE')); c.targetPos = null;
    await E.realWait(6000);
    out.reset = { state: red.state, full: red.hp === red.maxHp, distHomeLol: Math.round(red.mesh.position.distanceTo(red.home) / L) };
    // 처치 보상: 체력을 1로 두고 한 대
    c.root.position.set(rp.x + E.lolRangeToWorld(200), 0, rp.z);
    red.hp = 1; const exp0 = (c.currentExp || 0) + (c.champLevel || 1) * 1e5, cs0 = (ev('ensureScore')(c).cs || 0);
    ev('applyDamage')(red, { rawDamage: 999, damageType: 'PHYSICAL', source: c, isBasicAttack: true });
    out.kill = { dead: red.isDead, gold: Math.round((c.gold || 0) - gold0), csGain: (ev('ensureScore')(c).cs || 0) - cs0, expOrLevelUp: ((c.currentExp || 0) + (c.champLevel || 1) * 1e5) > exp0 };
    const redCamp = ev('jungleCamps').find((k) => k.id === 'blueRed');
    out.redRespawnAt = Math.round(redCamp.nextSpawnAt - E.getTurretGameTimeSec());
    // 돌거북 분열: 고대 돌거북 처치 → 작은 돌거북 4
    const ak = J().find((u) => u.kind === 'sru_krug' && u.camp.id === 'blueKrugs');
    ak.hp = 1; ev('applyDamage')(ak, { rawDamage: 999, damageType: 'PHYSICAL', source: c });
    await E.realWait(2000); // 273차: 원작처럼 던져서 1.25초 뒤에 떨어진다
    out.krugSplit = J().filter((u) => u.kind === 'sru_krugminimini' && u.camp.id === 'blueKrugs').length;
    // 바위게(2:55)
    E.setGameTimeSec(174.5); await E.realWait(1500);
    out.crabs = J().filter((u) => u.kind === 'sru_crab').length;
    return out;
  });
  // 화면: 붉은 덩굴정령(파랑 팀 캠프는 방금 잡았으니 빨강 팀 쪽), 칼날부리, 늑대, 돌거북, 심술두꺼비
  const views = [['red', 'redRed'], ['raptors', 'blueRaptors'], ['wolves', 'blueWolves'], ['gromp', 'blueGromp'], ['blue', 'blueBlue'], ['krugs', 'redKrugs'], ['crab', 'crabBot']];
  for (const [name, campId] of views) {
    await page.evaluate(([campId]) => {
      const E = window.__e2e, c = window.controller, camp = window.__e2eEval('jungleCamps').find((k) => k.id === campId);
      const u = camp.alive.find((x) => !x.isDead) || camp.alive[0];
      const ev = window.__e2eEval, lol = ev('srWorldToLol')(u.mesh.position); c.root.position.copy(ev('srLolToWorld')([lol[0] + 120, lol[1] - 260])); c.targetPos = null; c.currentTarget = null;
      E.cameraRig.distance = 14;
    }, [campId]);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, `jungle_${name}.png`) });
  }
  r.errors = errors.slice(0, 10);
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
})();
