// 197차: 챔피언 이펙트 녹화(여러 챔피언 공용, wukong_vfx_video.js와 같은 방식) - 공식 스킬 영상(ability_*.webm)과 같은 크기(1056×720).
// 챔피언은 화면 가운데 위, 대상은 아래(이 카메라에서 +z 쪽)에 둔다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/champ_vfx_video.js <챔피언> <폴더> [스킬,스킬,...]
//   스킬별 장면은 아래 SCENES(대상 거리·대상 고르기·기다릴 시간). 결과: <폴더>/<챔피언>.webm, marks.json, games.json, timemap.json.
//   ZOOM=카메라 거리(기본 11.8), CAMZ=카메라 중심(LoL 단위 +z), SOLO/BLOCK/NOLOL/GROUND는 lux_vfx_video.js와 같다.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const CHAMP = process.argv[2] || 'darius';
const OUT = process.argv[3] || 'video';
// 스킬별 장면: d 대상 거리, cast 시전(없으면 평타만), target 대상을 골라 두기, hit 평타로 때리기(ms 시작, ms 끝), wait 기다릴 게임 시간(초), lowHp 대상 체력 낮게, pre 먼저 쓸 스킬
const SCENES = {
  darius: { Q: { d: 300, cast: 'Q', wait: 2.4 }, W: { d: 160, cast: 'W', hit: [0, 1200], wait: 2.2 }, E: { d: 420, cast: 'E', wait: 2.2 },
    R: { d: 300, cast: 'R', target: true, lowHp: true, wait: 2.6 }, BA: { d: 160, hit: [0, 2400], wait: 2.6 } },
  garen: { Q: { d: 160, cast: 'Q', hit: [100, 2000], wait: 2.4 }, W: { d: 400, cast: 'W', wait: 2.4 }, E: { d: 150, cast: 'E', wait: 3.4 },
    R: { d: 300, cast: 'R', target: true, lowHp: true, wait: 2.6 }, BA: { d: 160, hit: [0, 2400], wait: 2.6 } },
  yone: { Q: { d: 300, cast: 'Q', wait: 1.8 }, Q3: { d: 300, cast: 'Q', stacks: 2, wait: 2.2 }, W: { d: 300, cast: 'W', wait: 2.0 },
    E: { d: 300, cast: 'E', recast: 2200, wait: 3.6 }, R: { d: 500, cast: 'R', wait: 2.6 }, BA: { d: 160, hit: [0, 2400], wait: 2.6 } },
  // 227차: 바루스 - Q는 1.3초 충전 뒤 다시 눌러 쏜다, W는 사용 뒤 평타로 오한을 쌓는다
  varus: { BA: { d: 500, hit: [0, 2400], wait: 2.8 }, Q: { d: 700, cast: 'Q', recast: 1300, wait: 2.8 }, W: { d: 500, cast: 'W', hit: [100, 2400], wait: 3.0 },
    E: { d: 600, cast: 'E', wait: 3.2 }, R: { d: 600, cast: 'R', wait: 3.0 } },
};
const SKILLS = (process.argv[4] || Object.keys(SCENES[CHAMP]).join(',')).split(',');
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
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=${CHAMP}&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction((c) => window.__e2e && window.controller && window.controller.championId === c, CHAMP, { timeout: 90000 });
  await page.evaluate(() => { if (typeof yoneVfxEnsureLoaded === 'function') yoneVfxEnsureLoaded(); });
  await page.waitForTimeout(3000);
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
      c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.hp = c.maxHp; window.__e2eEval('(c) => clearShields(c)')(c);
      const b = window.__bot; if (b) { b.root.position.set(0, 0, L(600)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; b._pullState = null; if (b.statusEffects) b.statusEffects.length = 0; }
      c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1)); for (const k in c) if (/^_\w+Reset$/.test(k) && typeof c[k] === 'function') c[k]();
      if (!c.__scanOrig) c.__scanOrig = c._scanAttackableInRange;
      c._scanAttackableInRange = sk === 'BA' ? c.__scanOrig : () => null; c.itemBonusCritChance = 0; c.recomputeStats();
      if (E.setGameTimeSec) E.setGameTimeSec(5); for (const m of [...(E.minions || [])]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } if (E.minions) E.minions.length = 0;
    }, sk);
    { const g = await page.evaluate(() => performance.now() / 1000); await page.waitForFunction((u) => performance.now() / 1000 >= u, g + 0.6, { timeout: 60000, polling: 100 }); }
    marks[sk] = (Date.now() - t0) / 1000;
    games[sk] = await page.evaluate(() => performance.now() / 1000);
    await page.evaluate((sc) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, T = E.THREE, d = window.__bot;
      d.root.position.set(0, 0, L(sc.d)); if (sc.lowHp) d.hp = d.maxHp * 0.12;
      const at = new T.Vector3(0, 0, L(sc.d));
      const hit = (ms, off) => { setTimeout(() => { c.selectTarget ? c.selectTarget(d) : (c.currentTarget = d); }, ms); setTimeout(() => { c.currentTarget = null; c.attackTarget = null; }, off); };
      if (sc.stacks && c._yone) { c._yone.qStacks = sc.stacks; c._yone.qStackExpiresAt = performance.now() + 6000; }
      if (sc.target) c.currentTarget = d;
      if (sc.cast) c.castAbility(sc.cast, at);
      if (sc.target) setTimeout(() => { c.currentTarget = null; c.attackTarget = null; }, 50);
      if (sc.recast) setTimeout(() => { c.cooldowns[sc.cast] = 0; c.castAbility(sc.cast, at); }, sc.recast);
      if (sc.hit) hit(sc.hit[0], sc.hit[1]);
    }, SCENES[CHAMP][sk]);
    const waitGame = (sec) => page.waitForFunction((until) => performance.now() / 1000 >= until, games[sk] + sec, { timeout: 120000, polling: 100 });
    await waitGame(SCENES[CHAMP][sk].wait);
    await page.keyboard.press('s');
  }
  const tm = await page.evaluate(() => window.__tm);
  const video = page.video();
  await ctx.close();
  const vp = await video.path();
  fs.renameSync(vp, path.join(OUT, CHAMP + '.webm'));
  fs.writeFileSync(path.join(OUT, 'marks.json'), JSON.stringify(marks, null, 1));
  fs.writeFileSync(path.join(OUT, 'games.json'), JSON.stringify(games, null, 1));
  fs.writeFileSync(path.join(OUT, 'timemap.json'), JSON.stringify(tm.map(([r, g]) => [(r - t0) / 1000, g / 1000])));
  console.log(JSON.stringify({ marks, errors }, null, 1));
  await browser.close(); srv.close();
})();
