// 163차: 아리 이펙트를 녹화(ezreal_vfx_video.js와 같은 방식) - 공식 스킬 영상(ability_0103_*.webm)과 같은 크기(1056×720).
// 아리는 가운데, 대상은 아래(+z 쪽)에 둔다.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/ahri_vfx_video.js <폴더> [BA,Q,W,E,R,P]
//   R은 돌진한 뒤 1.3초 뒤 한 번 더 돌진한다(재사용 대기 소용돌이 포함). P는 챔피언 처치 관여(정기 흡수·회복)를 직접 부른다.
//   결과: <폴더>/ahri.webm 과 <폴더>/marks.json(스킬마다 녹화 시작부터의 시전 시각, 초).
//   소프트웨어 렌더링은 프레임이 느려 게임 시계(performance.now)가 실제 시간보다 느리게 간다(00_game_clock.js) - 영상이 느린 화면이 된다.
//   그래서 <폴더>/timemap.json에 [녹화 시각(초), 게임 시각(초)]을 프레임마다 남기고 marks.json에 게임 시각(game)도 적는다.
//   공식 영상과 비교할 때는 게임 시각으로 같은 간격의 프레임을 뽑는다(tools/e2e_glb/vfx_game_time_sheet.py).
//   ZOOM=카메라 거리(기본 11.8), SOLO/BLOCK/NOLOL은 ornn_vfx_video.js와 같다.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'video';
const SKILLS = (process.argv[3] || 'BA,Q,W,E,R,P').split(',');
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
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=ahri&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'ahri', null, { timeout: 90000 });
  await page.evaluate(() => ahriLolVfxLoad());
  await page.waitForFunction(() => typeof ahriLolVfxActive === 'function' && ahriLolVfxActive(), null, { timeout: 60000 }).catch(() => {});
  await page.evaluate((z) => {
    const cv = document.querySelector('canvas');
    for (const el of document.querySelectorAll('body *')) if (el !== cv && !el.contains(cv)) el.style.visibility = 'hidden'; // 화면 UI를 모두 가린다
    window.__e2e.cameraRig.distance = z;
    const rig = window.__e2e.cameraRig, L = window.__e2e.lolRangeToWorld; rig.locked = false; const hold = () => { rig.freePos.set(0, 0, L(Number(window.__camZ || 150))); requestAnimationFrame(hold); }; hold();
  }, Number(process.env.ZOOM || 11.8));
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(600)), difficulty: 'easy' });
    window.__bot.brain = null; window.__bot.itemBonusMaxHp = 60000; window.__bot.recomputeStats(); window.__bot.hp = window.__bot.maxHp;
    const c = window.controller; c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp;
  });
  // GROUND=1: 지도를 숨긴 녹화(E2E_HIDE_MAP)에서 공식 영상과 비슷한 흙빛 바닥판을 깐다 - 어둡게 덮는(알파 섞기) 이펙트가 검은 배경에선 안 보여서
  if (process.env.GROUND) await page.evaluate(() => { const T = window.__e2e.THREE, sc = window.__e2e.scene || window.scene; const m = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshBasicMaterial({ color: 0x6e5a3c })); m.rotation.x = -Math.PI / 2; m.position.y = -0.02; m.renderOrder = -10; sc.add(m); });
  if (process.env.BLOCK) await page.evaluate((re) => { const r = new RegExp(re), v = window.lolVfx, sp = v.spawn.bind(v); v.spawn = (n, o) => (r.test(typeof n === 'string' ? n : (n && n.particleName) || '') ? null : sp(n, o)); }, process.env.BLOCK);
  if (process.env.NOLOL) await page.evaluate(() => { window.lolVfx.root.visible = false; });
  if (process.env.SOLO) await page.evaluate((re) => { const r = new RegExp(re); const f = () => { for (const s of window.lolVfx.systems) for (const e of s.emitters) e.material.visible = r.test(s.def.particleName || ''); requestAnimationFrame(f); }; f(); }, process.env.SOLO);
  await page.evaluate(() => { window.__tm = []; const f = () => { window.__tm.push([Date.now(), performance.now()]); requestAnimationFrame(f); }; f(); });
  const marks = {}, games = {};
  for (const sk of SKILLS) {
    await page.waitForFunction(() => { const c = window.controller; return !c.currentActionKey; }, null, { timeout: 3000 }).catch(() => {});
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld;
      c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c.attackTarget = null;
      c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
      c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp;
      const b = window.__bot; if (b) { b.root.position.set(0, 0, L(600)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; if (b.statusEffects) b.statusEffects.length = 0; }
      if (b) c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1));
      // 자동 공격을 끈다(스킬 사이에 저절로 나간 평타가 W 표식을 먼저 터뜨렸다) - 평타 장면에서만 켠다
      if (!c.__scanOrig) c.__scanOrig = c._scanAttackableInRange;
      c._scanAttackableInRange = sk === 'BA' ? c.__scanOrig : () => null;
      if (E.setGameTimeSec) E.setGameTimeSec(5); for (const m of [...(E.minions || [])]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } if (E.minions) E.minions.length = 0;
    }, sk);
    { const g = await page.evaluate(() => performance.now() / 1000); await page.waitForFunction((u) => performance.now() / 1000 >= u, g + 0.6, { timeout: 60000, polling: 100 }); }
    marks[sk] = (Date.now() - t0) / 1000;
    games[sk] = await page.evaluate(() => performance.now() / 1000);
    if (process.env.LOGSYS) console.log(sk, await page.evaluate(() => JSON.stringify({ now: performance.now(), sys: window.lolVfx.systems.map((s) => s.def.particleName), st: window.controller.state, hp: window.controller.hp }))); // 남아 있는 이펙트
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, T = E.THREE, d = window.__bot;
      const at = (dist) => new T.Vector3(0, 0, L(dist));
      const s = sk.replace(/F$/, '').replace(/^QQ$/, 'Q');
      if (s === 'BA') { d.root.position.set(0, 0, L(500)); c.selectTarget ? c.selectTarget(d) : (c.currentTarget = d); setTimeout(() => { c.currentTarget = null; c.attackTarget = null; c.targetPos = null; }, 2600); }
      else if (s === 'Q') { d.root.position.set(0, 0, L(500)); c.castAbility('Q', at(800)); } // QQ: 같은 장면을 한 번 더(처음 쓸 때 셰이더 만드느라 멈춘 화면 없이)
      else if (s === 'W') { d.root.position.set(L(100), 0, L(450)); c.castAbility('W', at(450)); }
      else if (s === 'E') { d.root.position.set(0, 0, L(650)); c.castAbility('E', at(650)); }
      else if (s === 'R') { d.root.position.set(0, 0, L(450)); /* 165차: 첫 돌진 뒤 사거리(600) 안 - 탄환도 녹화 */ c.castAbility('R', new T.Vector3(L(-300), 0, L(150))); setTimeout(() => c.castAbility('R', new T.Vector3(L(200), 0, L(350))), 1600); }
      else if (s === 'P') { d.root.position.set(0, 0, L(450)); c.hp = c.maxHp * 0.5; c._ahriOnChampionTakedown(d); }
    }, sk);
    const waitGame = (sec) => page.waitForFunction((until) => performance.now() / 1000 >= until, games[sk] + sec, { timeout: 120000, polling: 100 });
    await waitGame(/^R/.test(sk) ? 4.5 : /^W/.test(sk) ? 3.0 : 2.5); // 게임 시각으로 기다린다(느린 화면에서도 이펙트가 다 끝나게)
    if (sk === 'BA' || sk === 'E') await page.keyboard.press('s'); // 평타 멈춤(S)
  }
  const tm = await page.evaluate(() => window.__tm);
  const video = page.video();
  await ctx.close();
  const vp = await video.path();
  fs.renameSync(vp, path.join(OUT, 'ahri.webm'));
  fs.writeFileSync(path.join(OUT, 'marks.json'), JSON.stringify(marks, null, 1));
  fs.writeFileSync(path.join(OUT, 'games.json'), JSON.stringify(games, null, 1));
  fs.writeFileSync(path.join(OUT, 'timemap.json'), JSON.stringify(tm.map(([r, g]) => [(r - t0) / 1000, g / 1000])));
  console.log(JSON.stringify({ marks, errors }, null, 1));
  await browser.close(); srv.close();
})();
