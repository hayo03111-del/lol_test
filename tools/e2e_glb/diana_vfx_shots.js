// 261차: 다이애나 원작 이펙트 장면 사진 - 스킬마다 시전 뒤 일정 간격으로 찍는다(공식 스킬 영상 ability_0131_*.webm과 나란히 비교용).
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 [GROUND=1] node tools/e2e_glb/diana_vfx_shots.js <폴더> [P,Q,W,E,R] [간격 ms] [장 수]
//   스킬 뒤에 :이펙트 이름 끝(예: R:R_explosion)을 붙이면 그 이펙트가 만들어지는 순간 게임을 멈추고 이펙트만 STEPN/30초씩 진행하며 찍는다(nilah_vfx_shots.js와 같은 방식).
//   다이애나는 가운데, 가렌 봇(체력 많음)은 +z(이 카메라에서 왼쪽 아래)에 둔다. ZOOM=카메라 거리(기본 13).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'diana_vfx';
const SKILLS = (process.argv[3] || 'P,Q,W,E,R').split(',');
const STEP = +(process.argv[4] || 150), N = +(process.argv[5] || 12);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' || /Diana VFX/.test(m.text())) errors.push(m.type() + ' ' + m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=diana&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'diana', null, { timeout: 90000 });
  await page.evaluate(() => dianaLolVfxLoad());
  await page.waitForFunction(() => dianaLolVfxActive(), null, { timeout: 60000 });
  await page.evaluate(async (zoom) => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    E.cameraRig.distance = zoom;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(400)), difficulty: 'easy' });
    window.__bot.brain = null; window.__bot.itemBonusMaxHp = 60000; window.__bot.recomputeStats(); window.__bot.hp = window.__bot.maxHp;
    const c = window.controller; c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp;
    if (E.setGameTimeSec) E.setGameTimeSec(200);
  }, +(process.env.ZOOM || 13));
  // GROUND=1: 지도를 숨긴 사진에 공식 영상과 비슷한 흙빛 바닥판을 깐다(ahri_vfx_video.js와 같다) - 더하기 섞기 이펙트는 밝은 바닥 위에서 하얗게 보여 검은 배경과 색이 다르다
  if (process.env.GROUND) await page.evaluate(() => { const T = window.__e2e.THREE, sc = window.__e2e.scene; const m = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshBasicMaterial({ color: 0x6e5a3c })); m.rotation.x = -Math.PI / 2; m.position.y = -0.02; m.renderOrder = -10; sc.add(m); });
  const reset = (botZ) => page.evaluate((botZ) => {
    const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, b = window.__bot;
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c._dashState = null;
    c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
    c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.hp = c.maxHp;
    b.root.position.set(0, 0, L(botZ)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; b.statusEffects = [];
    c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1));
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
  }, botZ);
  let freeze = null;
  const arm = (key) => page.evaluate((key) => {
    const v = window.lolVfx; if (!v.__origSpawn) v.__origSpawn = v.spawn;
    window.__freezeKey = key;
    v.spawn = function (n, o) { const s = v.__origSpawn.call(v, n, o); if (window.__freezeKey && s && (s.def.particleName || '').endsWith(window.__freezeKey)) { window.__freezeKey = null; window.__justFroze = true; v.timeScale = 0; const E = window.__e2e; if (!E.paused) E.togglePause(true); } return s; };
    // 멈춘 그 프레임 안에서 게임이 검기·구체를 한 번 더 움직이는 몫은 60fps 한 프레임(1/60초)으로 줄인다(느린 시험 브라우저의 긴 프레임이 꼬리 첫머리를 직선으로 잘라 그리지 않게)
    const c = window.controller;
    for (const k of ['_dianaTickBolts', '_dianaTickOrbs']) { if (!c['__orig' + k]) { c['__orig' + k] = c[k]; c[k] = function (dt) { if (window.__justFroze) { window.__justFroze = false; dt = Math.min(dt, 1 / 60); } return c['__orig' + k].call(this, dt); }; } }
  }, key);
  const burst = async (name) => {
    if (freeze) {
      await page.waitForFunction(() => !window.__freezeKey, null, { timeout: 15000 }).catch(() => {});
      await page.evaluate(() => { const o = document.getElementById('pauseOverlay'); if (o) o.style.display = 'none'; });
      const per = Number(process.env.STEPN || 3);
      for (let i = 0; i < N; i++) {
        // SOLO=에미터 이름(쉼표로 여럿): 그 에미터만 보이게(nilah_vfx_shots.js와 같다)
        if (process.env.SOLO) await page.evaluate((solo) => { const keep = solo.split(','); for (const s of window.lolVfx.systems) for (const e of s.emitters) e.material.visible = keep.includes(e.def.emitterName); }, process.env.SOLO);
        await page.screenshot({ path: path.join(OUT, `${name}_${String(i).padStart(2, '0')}.png`) });
        await page.evaluate((per) => {
          const v = window.lolVfx, c = window.controller, s = c._diana; v.timeScale = 1;
          for (let k = 0; k < per; k++) {
            if (s && s.bolts.length) c._dianaTickBolts(1 / 30); // 멈춘 동안에도 검기·구체 위치는 같은 1/30초씩 움직인다(이펙트가 따라가는 위치)
            if (s && s.orbs) c._dianaTickOrbs(1 / 30);
            v.update(1 / 30 * 1.0005, window.__e2e.camera); // 1/30보다 아주 조금 길게: 부동소수 오차로 0단계·2단계가 번갈아 생기지 않게
          }
          v.timeScale = 0;
        }, per);
      }
      await page.evaluate(() => { const E = window.__e2e; window.lolVfx.timeScale = 1; if (E.paused) E.togglePause(true); window.__freezeKey = null; });
      return;
    }
    for (let i = 0; i < N; i++) { await page.screenshot({ path: path.join(OUT, `${name}_${String(i).padStart(2, '0')}.png`) }); await page.waitForTimeout(STEP); } };
  for (const spec of SKILLS) {
    const [s, key] = spec.split(':'); freeze = key || null;
    if (freeze && s !== 'E') await arm(freeze);
    if (s === 'P') { // 스킬을 한 번 쓴 뒤(칼 빛) 붙어서 평타 3번(세 번째 베기)
      await reset(130); await page.evaluate(() => { const c = window.controller; c.castAbility('W'); c.currentTarget = window.__bot; c.isChasing = true; });
      await burst(spec.replace(':', '_'));
    } else if (s === 'Q') { await reset(600); await page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld; window.controller.castAbility('Q', new E.THREE.Vector3(0, 0, L(600))); }); await burst(spec.replace(':', '_')); }
    else if (s === 'W') { await reset(260); await page.evaluate(() => window.controller.castAbility('W')); await burst(spec.replace(':', '_')); }
    else if (s === 'E') {
      await reset(600); await page.evaluate(() => { const E = window.__e2e, L = E.lolRangeToWorld; window.controller.castAbility('Q', new E.THREE.Vector3(0, 0, L(600))); });
      await page.waitForTimeout(900);
      if (freeze) await arm(freeze); // Q의 이펙트에서 멈추지 않게 E 직전에 다시 건다
      await page.evaluate(() => { const c = window.controller; c.currentTarget = window.__bot; c.castAbility('E', window.__bot.root.position.clone()); }); await burst(spec.replace(':', '_'));
    } else if (s === 'R') { await reset(380); await page.evaluate(() => window.controller.castAbility('R')); await burst(spec.replace(':', '_')); }
    await page.waitForTimeout(1500);
  }
  console.log(JSON.stringify({ errors }, null, 1));
  await browser.close(); srv.close();
})();
