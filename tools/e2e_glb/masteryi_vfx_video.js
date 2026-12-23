// 271차: 마스터 이 이펙트 녹화(renekton_vfx_video.js와 같은 방식) - 공식 스킬 영상(ability_0011_*.webm)과 같은 크기(1056×720).
// 마스터 이는 화면 가운데 위, 대상 둘은 아래(이 카메라에서 +z 쪽)에 둔다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/masteryi_vfx_video.js <폴더> [Q,W,E,R,BA,P]
//   Q: 대상 둘 사이를 오가는 일격필살. W: 명상. E: 켠 뒤 평타. R: 켠 뒤 평타. BA: 치명타 한 번 + 보통 평타. P: 세 번째 평타 뒤 이중 타격.
//   결과: <폴더>/masteryi.webm, marks.json, games.json, timemap.json(tools/e2e_glb/vfx_game_time_sheet.py로 게임 시각 타일).
//   ZOOM=카메라 거리(기본 11.8), CAMZ=카메라 중심(LoL 단위 +z), SOLO/BLOCK/NOLOL/GROUND는 lux_vfx_video.js와 같다.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'video';
const SKILLS = (process.argv[3] || 'Q,W,E,R,BA,P').split(',');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const W = 1056, H = 720;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: OUT, size: { width: W, height: H } } });
  const page = await ctx.newPage();
  const t0 = Date.now();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=masteryi&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'masteryi', null, { timeout: 90000 });
  await page.evaluate(() => yiLolVfxLoad());
  await page.waitForFunction(() => typeof yiLolVfxActive === 'function' && yiLolVfxActive(), null, { timeout: 60000 }).catch(() => {});
  await page.evaluate((z) => {
    const cv = document.querySelector('canvas');
    for (const el of document.querySelectorAll('body *')) if (el !== cv && !el.contains(cv)) el.style.visibility = 'hidden';
    window.__e2e.cameraRig.distance = z;
    const rig = window.__e2e.cameraRig, L = window.__e2e.lolRangeToWorld; rig.locked = false; const hold = () => { rig.freePos.set(0, 0, L(Number(window.__camZ || 150))); requestAnimationFrame(hold); }; hold();
  }, Number(process.env.ZOOM || 11.8));
  await page.evaluate((z) => { window.__camZ = z; }, Number(process.env.CAMZ || 150));
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(600)), difficulty: 'easy' });
    window.__bot.brain = null; window.__bot.itemBonusMaxHp = 60000; window.__bot.recomputeStats(); window.__bot.hp = window.__bot.maxHp;
    window.__bot2 = await E.spawnEnemyBot('garen', { position: new T.Vector3(L(250), 0, L(400)), difficulty: 'easy' });
    window.__bot2.brain = null; window.__bot2.itemBonusMaxHp = 60000; window.__bot2.recomputeStats(); window.__bot2.hp = window.__bot2.maxHp;
    const c = window.controller; c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp;
  });
  if (process.env.GROUND) await page.evaluate(() => { const T = window.__e2e.THREE, sc = window.__e2e.scene || window.scene; const m = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshBasicMaterial({ color: 0x6e5a3c })); m.rotation.x = -Math.PI / 2; m.position.y = -0.02; m.renderOrder = -10; sc.add(m); });
  if (process.env.BLOCK) await page.evaluate((re) => { const r = new RegExp(re), v = window.lolVfx, sp = v.spawn.bind(v); v.spawn = (n, o) => (r.test(typeof n === 'string' ? n : (n && n.particleName) || '') ? null : sp(n, o)); }, process.env.BLOCK);
  if (process.env.NOLOL) await page.evaluate(() => { window.lolVfx.root.visible = false; });
  if (process.env.SOLO) await page.evaluate((re) => { const r = new RegExp(re); const f = () => { for (const s of window.lolVfx.systems) for (const e of s.emitters) e.material.visible = r.test(s.def.particleName || ''); requestAnimationFrame(f); }; f(); }, process.env.SOLO);
  await page.evaluate(() => { window.__tm = []; const f = () => { window.__tm.push([Date.now(), performance.now()]); requestAnimationFrame(f); }; f(); });
  const marks = {}, games = {};
  for (const sk of SKILLS) {
    await page.waitForFunction(() => !window.controller.currentActionKey, null, { timeout: 3000 }).catch(() => {});
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld;
      c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c.attackTarget = null;
      c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 }); c.champLevel = 18;
      c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.hp = c.maxHp; window.__e2eEval('(c) => clearShields(c)')(c);
      const b = window.__bot; if (b) { b.root.position.set(0, 0, L(600)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; b._pullState = null; if (b.statusEffects) b.statusEffects.length = 0; }
      const b2 = window.__bot2; if (b2) { b2.root.position.set(L(150), 0, L(420)); b2.hp = b2.maxHp; b2.targetPos = null; b2.currentTarget = null; if (b2.statusEffects) b2.statusEffects.length = 0; }
      c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1));
      c.statusEffects = (c.statusEffects || []).filter((e) => !/^masteryi/.test(e.id || '')); if (c._masteryi) { c._masteryi.rActiveUntil = 0; c._masteryi.attackCount = sk === 'P' ? 2 : 0; }
      if (!c.__scanOrig) c.__scanOrig = c._scanAttackableInRange;
      c._scanAttackableInRange = /^(BA|E|R|P)$/.test(sk) ? c.__scanOrig : () => null; c.itemBonusCritChance = sk === 'BA' ? 1 : 0; c.recomputeStats();
      if (E.setGameTimeSec) E.setGameTimeSec(5); for (const m of [...(E.minions || [])]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } if (E.minions) E.minions.length = 0;
    }, sk);
    { const g = await page.evaluate(() => performance.now() / 1000); await page.waitForFunction((u) => performance.now() / 1000 >= u, g + 0.6, { timeout: 60000, polling: 100 }); }
    marks[sk] = (Date.now() - t0) / 1000;
    games[sk] = await page.evaluate(() => performance.now() / 1000);
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, T = E.THREE, d = window.__bot;
      const at = (dist) => new T.Vector3(0, 0, L(dist));
      const hit = (ms, off) => { setTimeout(() => { c.selectTarget ? c.selectTarget(d) : (c.currentTarget = d); }, ms); setTimeout(() => { c.currentTarget = null; c.attackTarget = null; }, off); };
      const side = (z) => new T.Vector3(L(-170), 0, L(z));
      if (sk === 'Q') { d.root.position.set(L(-200), 0, L(300)); c.selectTarget ? c.selectTarget(d) : (c.currentTarget = d); c.castAbility('Q', side(300)); setTimeout(() => { c.currentTarget = null; c.attackTarget = null; }, 200); }
      else if (sk === 'W') { d.root.position.copy(side(400)); c.castAbility('W', at(160)); }
      else if (sk === 'E') { d.root.position.copy(side(90)); c.castAbility('E', at(160)); hit(300, 3300); }
      else if (sk === 'R') { d.root.position.copy(side(90)); c.castAbility('R', at(190)); hit(1200, 3300); }
      else if (sk === 'BA') { d.root.position.copy(side(90)); hit(0, 1600); setTimeout(() => { c.itemBonusCritChance = 0; c.recomputeStats(); }, 700); }
      else if (sk === 'P') { d.root.position.copy(side(90)); hit(0, 2400); }
    }, sk);
    const waitGame = (sec) => page.waitForFunction((until) => performance.now() / 1000 >= until, games[sk] + sec, { timeout: 120000, polling: 100 });
    await waitGame(/^[WREP]$/.test(sk) ? 3.8 : 2.6);
    await page.keyboard.press('s');
  }
  const tm = await page.evaluate(() => window.__tm);
  const video = page.video();
  await ctx.close();
  const vp = await video.path();
  fs.renameSync(vp, path.join(OUT, 'masteryi.webm'));
  fs.writeFileSync(path.join(OUT, 'marks.json'), JSON.stringify(marks, null, 1));
  fs.writeFileSync(path.join(OUT, 'games.json'), JSON.stringify(games, null, 1));
  fs.writeFileSync(path.join(OUT, 'timemap.json'), JSON.stringify(tm.map(([r, g]) => [(r - t0) / 1000, g / 1000])));
  console.log(JSON.stringify({ marks, errors }, null, 1));
  await browser.close(); srv.close();
})();
