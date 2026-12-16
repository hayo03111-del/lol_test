// 254차: 정글 식물 점검 - 봉오리·성장·원작 메시, 평타로 폭발 꽃(밀쳐냄)·꿀열매(열매 먹기)·정찰 식물(드러냄), 스킬 피해 무시.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/sr_plants_check.js [출력 폴더]   (맵을 보려면 E2E_HIDE_MAP 없이)
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'sr_plants_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); }); // 자원 실패는 아래 response에서 주소와 함께 센다
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status|favicon/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const near = async (type, offLol, name) => {
    await page.evaluate(([type, offLol]) => {
      const E = window.__e2e, c = window.controller, ev = window.__e2eEval;
      const u = ev('junglePlants').find((p) => p.plantType === type && !p._bud);
      c.root.position.copy(u.mesh.position).add(new E.THREE.Vector3(E.lolRangeToWorld(offLol), 0, 0)); c.targetPos = null; c.currentTarget = null;
      E.cameraRig.distance = 12;
    }, [type, offLol]);
    await page.waitForTimeout(2000);
    if (name) await page.screenshot({ path: path.join(OUT, `plant_${name}.png`) });
  };
  const attack = (type) => page.evaluate(async (type) => {
    const E = window.__e2e, ev = window.__e2eEval;
    const u = ev('junglePlants').find((p) => p.plantType === type && !p._bud);
    window.gameSession.submit({ type: 'attack', targetId: ev('entityId')(u) });
    for (let i = 0; i < 40 && !u.isDead; i++) await E.realWait(100);
    return u.isDead;
  }, type);
  const r = {};
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, out = {};
    E.setGameTimeSec(70); await E.realWait(800);
    out.before = ev('junglePlants').length;
    E.setGameTimeSec(86); await E.realWait(1200);
    out.buds = ev('junglePlants').filter((p) => p._bud).length;
    E.setGameTimeSec(400); await E.realWait(1500);
    E.setGameTimeSec(470); await E.realWait(2500);
    const P = ev('junglePlants');
    out.grown = { blast: P.filter((p) => p.plantType === 'blast' && !p._bud).length, scryer: P.filter((p) => p.plantType === 'scryer' && !p._bud).length, honey: P.filter((p) => p.plantType === 'honey' && !p._bud).length };
    out.models = P.filter((p) => !p._bud).every((p) => p.usingRealModel);
    out.inEnemyList = ev('getAllEnemyUnits')().some((u) => u.isJunglePlant);
    const b = P.find((p) => p.plantType === 'blast' && !p._bud);
    out.spellDamage = ev('applyDamage')(b, { rawDamage: 999, damageType: 'MAGICAL', source: window.controller });
    out.blastAliveAfterSpell = !b.isDead;
    return out;
  }));
  await near('blast', 150, 'blast');
  r.indicator = await page.evaluate(() => { const i = window.__e2eEval('_plantIndicator'); return !!(i && i.visible); });
  await page.screenshot({ path: path.join(OUT, 'plant_blast_indicator.png') });
  const p0 = await page.evaluate(() => ({ x: window.controller.root.position.x, z: window.controller.root.position.z }));
  r.blastHit = await attack('blast');
  await page.waitForTimeout(1600);
  r.blastMovedLol = await page.evaluate((p0) => { const p = window.controller.root.position; return Math.round(window.__e2e.lolRangeToWorld ? Math.hypot(p.x - p0.x, p.z - p0.z) / window.__e2e.lolRangeToWorld(1) : 0); }, p0);
  await near('honey', 150, 'honey');
  r.honeyHit = await attack('honey');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, 'plant_honey_fruits.png') });
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller, out = {};
    const fr = ev('junglePlantsState')().fruits;
    out.fruits = fr.length;
    c.hp = c.maxHp * 0.5; const hp0 = c.hp;
    c.root.position.set(fr[0].pos.x, c.root.position.y, fr[0].pos.z);
    await E.realWait(400);
    out.fruitsAfter = ev('junglePlantsState')().fruits.length;
    out.healed = Math.round(c.hp - hp0);
    return out;
  }));
  await near('scryer', 150, 'scryer');
  r.scryerHit = await attack('scryer');
  r.scryerNext = await page.evaluate(() => { const s = window.__e2eEval('junglePlantsState')().slots.filter((x) => x.type === 'scryer' && !x.plant); return s.length; });
  r.errors = errors.slice(0, 10);
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1));
  const ok = r.before === 0 && r.buds === 4 && r.grown.blast >= 4 && r.grown.scryer === 4 && r.grown.honey >= 1 && r.models && !r.inEnemyList && r.blastAliveAfterSpell
    && r.blastHit && r.blastMovedLol > 500 && r.honeyHit && r.fruits >= 4 && r.fruitsAfter === r.fruits - 1 && r.healed > 0 && r.scryerHit && r.scryerNext >= 1 && !errors.length;
  console.log(ok ? 'ALL OK' : 'CHECK FAILED');
  await browser.close(); srv.close();
  process.exit(ok ? 0 : 1);
})();
