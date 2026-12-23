// 265차: 드래곤·내셔 남작 원작 동작 점검 - 등장(Spawn)·대기(Idle1)·싸움(Attack1·Spell)·죽음(Death)을 찍고, 재생한 원작 클립 이름을 모은다.
// 268차: herald(협곡의 전령 - 돌진·휘두르기·눈), grub(공허 유충 - 진드기 낳기, 진드기 등장·죽음)
// 270차: camps(파랑 팀 일반 캠프·바위게 - 다시 생기게 해 등장·대기·싸움·죽음, 돌거북은 나뉜 작은 돌거북까지), plants(식물 봉오리·다 자람·터짐)
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/epic_anim_shots.js [출력 폴더] [dragon,baron,gallery,herald,grub,camps,plants] [드래곤 종류=sru_dragon_fire | camps면 캠프 id 목록]
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'epic_anim_out');
const WHO = (process.argv[3] || 'dragon,baron').split(',');
const DRAKE = process.argv[4] || 'sru_dragon_fire';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); if (/EPIC ANIM/.test(m.text())) errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status|favicon/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  // 점검용: 시야(259차 원작 시야)를 끈다 - 챔피언이 멀리 가도 몬스터를 찍을 수 있게
  await page.evaluate(() => { const v = window.__e2eEval('visionSystem'); if (v) v.setEnabled(false); });
  const shot = async (name) => page.screenshot({ path: path.join(OUT, name + '.png'), clip: { x: 0, y: 40, width: 790, height: 520 } }); // 미니맵·아래 HUD 빼고
  // 챔피언을 몬스터 앞 distLol에 두고(카메라가 따라간다) 기다린다
  const place = (pred, distLol, camDist) => page.evaluate(([pred, distLol, camDist]) => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller;
    const u = ev('jungleMonsters').find((m) => new Function('m', 'return ' + pred)(m));
    if (!u) return null;
    const f = { x: Math.sin(u.body.rotation.y), z: Math.cos(u.body.rotation.y) };
    c.root.position.set(u.mesh.position.x + f.x * E.lolRangeToWorld(distLol), 0, u.mesh.position.z + f.z * E.lolRangeToWorld(distLol));
    c.targetPos = null; c.currentTarget = null; E.cameraRig.distance = camDist;
    E.cameraRig.minimapFocus = u.mesh.position; // 카메라는 몬스터를 본다
    return { kind: u.kind, ska: !!u._ska, playing: ev('epicAnimPlaying')(u) };
  }, [pred, distLol, camDist]);
  const status = (pred) => page.evaluate((pred) => { const ev = window.__e2eEval; const u = [...ev('jungleMonsters'), ...ev('_jungleDying')].find((m) => new Function('m', 'return ' + pred)(m)); return u && u._ska ? { base: u._ska.base && u._ska.base.req, overlay: u._ska.overlay && u._ska.overlay.req, flying: u._ska.flying, dead: u.isDead,
    cast: u._epic && u._epic.cast ? u._epic.cast.kind : null, hp: Math.round(u.hp / u.maxHp * 100), mites: ev('jungleMonsters').filter((m) => m.kind === 'sru_horde_mini').map((m) => m._ska ? m._ska.base && m._ska.base.req : 'static') } : null; }, pred);
  const r = { log: [] };
  const run = async (tag, pred, spawnSec, distLol, camDist, fightSec) => {
    await page.evaluate((t) => window.__e2e.setGameTimeSec(t), spawnSec);
    await page.waitForFunction((pred) => window.__e2eEval('jungleMonsters').some((m) => new Function('m', 'return ' + pred)(m) && m._ska), pred, { timeout: 90000 }).catch(() => {});
    r[tag] = { placed: await place(pred, distLol, camDist) };
    for (let i = 0; i < 6; i++) { r.log.push([tag, 'spawn', i, await status(pred)]); await shot(`${tag}_spawn_${i}`); await page.waitForTimeout(1500); }
    await page.waitForTimeout(6000);
    r.log.push([tag, 'idle', await status(pred)]); await shot(`${tag}_idle`);
    // 싸움: 한 대 치고 체력을 채우며 기다린다
    await page.evaluate((pred) => { const ev = window.__e2eEval, c = window.controller; const u = ev('jungleMonsters').find((m) => new Function('m', 'return ' + pred)(m)); ev('applyDamage')(u, { rawDamage: 1, damageType: 'PHYSICAL', source: c, isBasicAttack: true }); }, pred);
    const every = tag === 'herald' || tag === 'grub' ? 1 : 2;
    for (let i = 0; i < fightSec; i++) {
      await page.evaluate(() => { const c = window.controller; c.hp = c.maxHp; });
      // 전령: 체력 60%·30%로 깎아 휘두르기(SpinAttack), 눈을 맞힌 것처럼 닫아 본다
      if (tag === 'herald' && (i === 10 || i === 16)) await page.evaluate(([pred, k]) => { const ev = window.__e2eEval; const u = ev('jungleMonsters').find((m) => new Function('m', 'return ' + pred)(m)); if (u) u.hp = u.maxHp * k; }, [pred, i === 10 ? 0.6 : 0.3]);
      if (tag === 'herald' && i === 20) await page.evaluate((pred) => { const ev = window.__e2eEval; const u = ev('jungleMonsters').find((m) => new Function('m', 'return ' + pred)(m)); if (u && u._epic) u._epic.eyeClosedUntil = ev('_jungleSimTime') + 6; }, pred);
      if (i % every === 0) { r.log.push([tag, 'fight', i, await status(pred)]); await shot(`${tag}_fight_${String(i).padStart(2, '0')}`); }
      await page.waitForTimeout(1000);
    }
    if (tag === 'grub') {
      // 진드기를 죽여 본다(원작 Death 선택 + 12프레임 메시 숨기기·HEAD 뼈 죽음 이펙트)
      await page.evaluate(() => { const ev = window.__e2eEval; for (const m of ev('jungleMonsters').filter((m) => m.kind === 'sru_horde_mini')) ev('killJungleMonster')(m); });
      for (let i = 0; i < 3; i++) { r.log.push([tag, 'miteDeath', i, await page.evaluate(() => window.__e2eEval('_jungleDying').filter((m) => m.kind === 'sru_horde_mini').map((m) => m._ska && m._ska.base && m._ska.base.req))]); await shot(`${tag}_mitedeath_${i}`); await page.waitForTimeout(250); }
    }
    if (tag === 'dragon') {
      // 쫓아오게(사거리 500 밖 1000에 서기) → 날기(Run), 멈춰 공격하면 착지(Landing)
      await page.evaluate((pred) => { const E = window.__e2e, ev = window.__e2eEval, c = window.controller; const u = ev('jungleMonsters').find((m) => new Function('m', 'return ' + pred)(m)); c.root.position.set(u.mesh.position.x + E.lolRangeToWorld(1000), 0, u.mesh.position.z); c.targetPos = null; }, pred);
      for (let i = 0; i < 8; i++) { await page.evaluate(() => { const c = window.controller; c.hp = c.maxHp; }); r.log.push([tag, 'chase', i, await status(pred)]); if (i % 2 === 0) await shot(`${tag}_chase_${i}`); await page.waitForTimeout(700); }
      // 추적 범위 밖으로 달아나면 집으로 돌아간다: 이륙(Spell2) → 날기(Run) → 착지(Landing)
      await page.evaluate((pred) => { const E = window.__e2e, ev = window.__e2eEval, c = window.controller; const u = ev('jungleMonsters').find((m) => new Function('m', 'return ' + pred)(m)); c.root.position.set(u.home.x + E.lolRangeToWorld(3500), 0, u.home.z); c.targetPos = null; }, pred);
      for (let i = 0; i < 14; i++) { r.log.push([tag, 'reset', i, await status(pred)]); if (i % 3 === 0) await shot(`${tag}_reset_${String(i).padStart(2, '0')}`); await page.waitForTimeout(800); }
    }
    await page.evaluate((pred) => { const ev = window.__e2eEval; const u = ev('jungleMonsters').find((m) => new Function('m', 'return ' + pred)(m)); if (u) ev('killJungleMonster')(u); }, pred);
    for (let i = 0; i < 5; i++) { r.log.push([tag, 'death', i, await status(pred)]); await shot(`${tag}_death_${i}`); await page.waitForTimeout(1500); }
    await page.evaluate(() => { window.__e2e.cameraRig.minimapFocus = null; });
  };
  if (WHO.includes('dragon')) {
    await page.evaluate((k) => { const ev = window.__e2eEval; const rs = ev('riftState'); if (rs) { rs.forcedDrake = k; } }, DRAKE);
    await run('dragon', "m.epicKind === 'dragon'", 300, 700, 14, 12);
  }
  if (WHO.includes('gallery')) {
    // 드래곤 7종을 용 둥지에 한 마리씩 세워 등장이 끝난 대기 자세를 찍는다(뼈대가 다른 장로·마법공학·화학공학 포함)
    r.gallery = [];
    for (const k of ['sru_dragon_fire', 'sru_dragon_earth', 'sru_dragon_water', 'sru_dragon_air', 'sru_dragon_hextech', 'sru_dragon_chemtech', 'sru_dragon_elder']) {
      const info = await page.evaluate((k) => {
        const ev = window.__e2eEval, E = window.__e2e, c = window.controller;
        for (const m of ev('jungleMonsters').filter((m) => m.isEpicMonster)) ev('killJungleMonster')(m);
        const camp = ev('jungleCamps').find((cp) => /dragon/i.test(cp.id)) || ev('jungleCamps')[0];
        const lol = ev('srWorldToLol')(camp.alive[0] ? camp.alive[0].mesh.position : ev('srLolToWorld')(camp.def.units[0][1]));
        const u = ev('createJungleMonster')(k, camp.def.units[0][1], camp.def.units[0][2], camp, 6);
        camp.alive.push(u);
        c.root.position.set(u.mesh.position.x, 0, u.mesh.position.z - E.lolRangeToWorld(1300)); c.targetPos = null; E.cameraRig.distance = 15; E.cameraRig.minimapFocus = u.mesh.position;
        return { kind: k, lol };
      }, k);
      await page.waitForFunction((k) => window.__e2eEval('jungleMonsters').some((m) => m.kind === k && m._ska), k, { timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(14000);
      r.gallery.push([info.kind, await status(`m.kind === '${k}'`)]);
      await shot('gallery_' + k);
    }
  }
  if (WHO.includes('camps')) {
    // 첫 캠프가 생기게 한 뒤, 캠프마다 지우고 다시 생기게 해 원작 등장(Spawn)부터 찍는다
    await page.evaluate(() => window.__e2e.setGameTimeSec(200));
    await page.waitForFunction(() => window.__e2eEval('jungleCamps').length && window.__e2eEval('jungleMonsters').filter((m) => m._ska).length >= 10, null, { timeout: 120000 }).catch(() => {});
    const ids = (WHO.includes('camps') && process.argv[4] ? process.argv[4] : 'blueBlue,blueRed,blueGromp,blueWolves,blueRaptors,blueKrugs,crabBot').split(',');
    const campStatus = (id) => page.evaluate((id) => { const ev = window.__e2eEval; const camp = ev('jungleCamps').find((c) => c.id === id);
      const all = [...ev('jungleMonsters'), ...ev('_jungleDying')].filter((m) => m.camp === camp);
      return all.map((m) => [m.kind.replace('sru_', ''), m._ska ? (m._ska.base && m._ska.base.req) : 'static', m.isDead ? 'dead' : m.state]); }, id);
    r.camps = {};
    for (const id of ids) {
      const info = await page.evaluate((id) => {
        const ev = window.__e2eEval, E = window.__e2e, c = window.controller;
        const camp = ev('jungleCamps').find((cp) => cp.id === id);
        ev('despawnJungleCamp')(camp); camp.despawned = false;
        ev('spawnJungleCamp')(camp);
        const u = camp.alive[0], f = { x: Math.sin(u.body.rotation.y), z: Math.cos(u.body.rotation.y) };
        c.root.position.set(u.mesh.position.x + f.x * E.lolRangeToWorld(350), 0, u.mesh.position.z + f.z * E.lolRangeToWorld(350)); c.targetPos = null; c.currentTarget = null;
        E.cameraRig.distance = 11; E.cameraRig.minimapFocus = u.mesh.position.clone();
        return camp.alive.map((m) => [m.kind, !!m._ska]);
      }, id);
      const log = r.camps[id] = { info, steps: [] };
      for (let i = 0; i < 5; i++) { log.steps.push(['spawn', i, await campStatus(id)]); await shot(`camp_${id}_spawn_${i}`); await page.waitForTimeout(900); }
      await page.waitForTimeout(3000); log.steps.push(['idle', await campStatus(id)]); await shot(`camp_${id}_idle`);
      await page.evaluate((id) => { const ev = window.__e2eEval, c = window.controller; const camp = ev('jungleCamps').find((cp) => cp.id === id); ev('applyDamage')(camp.alive[0], { rawDamage: 1, damageType: 'PHYSICAL', source: c, isBasicAttack: true }); }, id);
      for (let i = 0; i < 8; i++) { await page.evaluate(() => { const c = window.controller; c.hp = c.maxHp; }); log.steps.push(['fight', i, await campStatus(id)]); if (i % 2 === 0) await shot(`camp_${id}_fight_${i}`); await page.waitForTimeout(700); }
      // 돌거북: 큰 것만 먼저 죽여 나뉜 작은 돌거북의 등장을 본다
      await page.evaluate((id) => { const ev = window.__e2eEval; const camp = ev('jungleCamps').find((cp) => cp.id === id); const ms = ev('jungleMonsters').filter((m) => m.camp === camp); (id.includes('Krug') ? ms.slice(0, 1) : ms).forEach((m) => ev('killJungleMonster')(m)); }, id);
      for (let i = 0; i < 6; i++) { await page.evaluate(() => { const c = window.controller; c.hp = c.maxHp; }); log.steps.push(['death', i, await campStatus(id)]); await shot(`camp_${id}_death_${i}`); await page.waitForTimeout(700); }
      await page.evaluate((id) => { const ev = window.__e2eEval; const camp = ev('jungleCamps').find((cp) => cp.id === id); for (const m of ev('jungleMonsters').filter((m) => m.camp === camp)) ev('killJungleMonster')(m); }, id);
      await page.waitForTimeout(3500);
    }
  }
  if (WHO.includes('plants')) {
    // 첫 폭발 꽃(1:15~1:25 봉오리, 60초 뒤 다 자람): 봉오리 → 다 자람 → 평타로 터짐
    await page.evaluate(() => window.__e2e.setGameTimeSec(70));
    await page.waitForFunction(() => window.__e2eEval('junglePlants').some((p) => p._ska), null, { timeout: 120000 }).catch(() => {});
    const pst = () => page.evaluate(() => [...window.__e2eEval('junglePlants'), ...window.__e2eEval('_jungleDying').filter((m) => m.isJunglePlant)].slice(0, 6).map((p) => [p.kind.replace('sru_plant_', ''), p._bud ? 'bud' : 'grown', p._ska ? (p._ska.base && p._ska.base.req) : 'static', p.isDead ? 'dead' : 'alive']));
    const focus = (grown) => page.evaluate((grown) => { const ev = window.__e2eEval, E = window.__e2e, c = window.controller; const p = ev('junglePlants').find((q) => q.kind === 'sru_plant_satchel' && !!q._bud !== !!grown) || ev('junglePlants')[0]; if (!p) return null; c.root.position.set(p.mesh.position.x + E.lolRangeToWorld(350), 0, p.mesh.position.z); c.targetPos = null; E.cameraRig.distance = 6; E.cameraRig.minimapFocus = p.mesh.position.clone(); return p.kind; }, grown);
    r.plants = [['bud', await focus(), await pst()]]; await page.waitForTimeout(2000); await shot('plant_bud');
    await page.evaluate(() => window.__e2e.setGameTimeSec(160)); await page.waitForTimeout(3000);
    r.plants.push(['grown', await focus(true), await pst()]); await page.waitForTimeout(1500); await shot('plant_grown');
    await page.evaluate(() => { const ev = window.__e2eEval; const p = ev('junglePlants').find((q) => q.kind === 'sru_plant_satchel' && !q._bud); if (p) ev('junglePlantHit')(p, window.controller); });
    for (let i = 0; i < 4; i++) { r.plants.push(['hit', i, await pst()]); await shot(`plant_hit_${i}`); await page.waitForTimeout(300); }
  }
  if (WHO.includes('grub')) await run('grub', "m.kind === 'sru_horde'", 480, 600, 12, 26);
  if (WHO.includes('herald')) await run('herald', "m.kind === 'sru_riftherald'", 900, 600, 13, 26);
  if (WHO.includes('baron')) await run('baron', "m.kind === 'sru_baron'", 1200, 750, 18, 24);
  r.errors = errors.slice(0, 10);
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
