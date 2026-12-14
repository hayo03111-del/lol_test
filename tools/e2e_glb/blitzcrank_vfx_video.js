// 178차: 블리츠크랭크 이펙트 녹화(lux_vfx_video.js와 같은 방식) - 공식 스킬 영상(ability_0053_*.webm)과 같은 크기(1056×720).
// 블리츠크랭크는 화면 가운데 위, 대상은 아래(이 카메라에서 +z 쪽)에 둔다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/blitzcrank_vfx_video.js <폴더> [Q,W,E,R,P,BA]
//   P: 체력을 25%로 내려 마나 보호막을 켜고 1.5초 뒤 대상이 때린다. BA: R 기본 지속 효과(감전 표식 → 번개)가 보이게 R 1랭크로 평타.
//   결과: <폴더>/blitzcrank.webm, marks.json, games.json, timemap.json(tools/e2e_glb/vfx_game_time_sheet.py로 게임 시각 타일).
//   ZOOM=카메라 거리(기본 11.8), CAMZ=카메라 중심(LoL 단위 +z), SOLO/BLOCK/NOLOL/GROUND는 lux_vfx_video.js와 같다.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'video';
const SKILLS = (process.argv[3] || 'Q,W,E,R,P,BA').split(',');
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
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=blitzcrank&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'blitzcrank', null, { timeout: 90000 });
  await page.evaluate(() => blitzLolVfxLoad());
  await page.waitForFunction(() => typeof blitzLolVfxActive === 'function' && blitzLolVfxActive(), null, { timeout: 60000 }).catch(() => {});
  await page.evaluate((z) => {
    const cv = document.querySelector('canvas');
    for (const el of document.querySelectorAll('body *')) if (el !== cv && !el.contains(cv)) el.style.visibility = 'hidden';
    window.__e2e.cameraRig.distance = z;
    const rig = window.__e2e.cameraRig, L = window.__e2e.lolRangeToWorld; rig.locked = false; const hold = () => { rig.freePos.set(0, 0, L(Number(window.__camZ || 150))); requestAnimationFrame(hold); }; hold();
  }, Number(process.env.ZOOM || 11.8));
  await page.evaluate((z) => { window.__camZ = z; }, Number(process.env.CAMZ || 330));
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(600)), difficulty: 'easy' });
    window.__bot.brain = null; window.__bot.itemBonusMaxHp = 60000; window.__bot.recomputeStats(); window.__bot.hp = window.__bot.maxHp;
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
      c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.hp = c.maxHp; window.__e2eEval('(c) => clearShields(c)')(c); if (c._blitz) c._blitz.zaps.clear();
      const b = window.__bot; if (b) { b.root.position.set(0, 0, L(600)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; b._pullState = null; if (b.statusEffects) b.statusEffects.length = 0; }
      c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1));
      if (!c.__scanOrig) c.__scanOrig = c._scanAttackableInRange;
      c._scanAttackableInRange = sk === 'BA' || sk === 'E' ? c.__scanOrig : () => null;
      if (E.setGameTimeSec) E.setGameTimeSec(5); for (const m of [...(E.minions || [])]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } if (E.minions) E.minions.length = 0;
    }, sk);
    { const g = await page.evaluate(() => performance.now() / 1000); await page.waitForFunction((u) => performance.now() / 1000 >= u, g + 0.6, { timeout: 60000, polling: 100 }); }
    marks[sk] = (Date.now() - t0) / 1000;
    games[sk] = await page.evaluate(() => performance.now() / 1000);
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, T = E.THREE, d = window.__bot;
      const at = (dist) => new T.Vector3(0, 0, L(dist));
      if (sk === 'Q') { d.root.position.set(0, 0, L(700)); c.castAbility('Q', at(700)); }
      else if (sk === 'W') { c.castAbility('W', at(600)); setTimeout(() => { c.targetPos = new T.Vector3(L(-500), 0, L(350)); }, 300); }
      else if (sk === 'E') { d.root.position.set(0, 0, L(420)); c.castAbility('E', at(420)); setTimeout(() => { c.selectTarget ? c.selectTarget(d) : (c.currentTarget = d); }, 1200); setTimeout(() => { c.currentTarget = null; c.attackTarget = null; }, 2000); }
      else if (sk === 'R') { d.root.position.set(0, 0, L(400)); c.castAbility('R', at(400)); }
      else if (sk === 'P') { d.root.position.set(0, 0, L(250)); c.hp = c.maxHp * 0.25; setTimeout(() => { window.__e2eEval('(b, c) => applyDamage(c, { rawDamage: 150, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, source: b })')(d, c); }, 1500); }
      else if (sk === 'BA') { d.root.position.set(0, 0, L(190)); c.selectTarget ? c.selectTarget(d) : (c.currentTarget = d); setTimeout(() => { c.currentTarget = null; c.attackTarget = null; }, 1000); }
    }, sk);
    const waitGame = (sec) => page.waitForFunction((until) => performance.now() / 1000 >= until, games[sk] + sec, { timeout: 120000, polling: 100 });
    await waitGame(/^W/.test(sk) ? 4 : /^P/.test(sk) ? 3.2 : 2.8);
    if (sk === 'BA' || sk === 'E') await page.keyboard.press('s');
  }
  const tm = await page.evaluate(() => window.__tm);
  const video = page.video();
  await ctx.close();
  const vp = await video.path();
  fs.renameSync(vp, path.join(OUT, 'blitzcrank.webm'));
  fs.writeFileSync(path.join(OUT, 'marks.json'), JSON.stringify(marks, null, 1));
  fs.writeFileSync(path.join(OUT, 'games.json'), JSON.stringify(games, null, 1));
  fs.writeFileSync(path.join(OUT, 'timemap.json'), JSON.stringify(tm.map(([r, g]) => [(r - t0) / 1000, g / 1000])));
  console.log(JSON.stringify({ marks, errors }, null, 1));
  await browser.close(); srv.close();
})();
