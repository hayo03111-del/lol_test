// 262차: 꼬리(Trail) 폭 비교 사진 - 원작 형식 이펙트 하나를 직선으로 움직이며 찍는다. 꼬리 폭 해석 두 가지(원작 문서: 반폭 = 크기 / trailFullWidth: 전체 폭 = 크기)를 나란히 찍어
// 공식 스킬 영상(ability_*.webm, 1056×720)과 비교한다. 카메라 거리 11.8은 공식 영상과 같은 챔피언 크기다(ornn_vfx_video.js).
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/trail_width_shots.js <폴더> <데이터 json(assets/lolvfx/data/...)> <시스템 이름> [속도=1500] [단계 수=12] [방향 각도=0]
//   결과: <폴더>/<시스템>_half.png(지금 규칙: 반폭 = 크기), <폴더>/<시스템>_full.png(전체 폭 = 크기). 흙빛 바닥판을 깐다. SOLO=에미터 이름(쉼표).
//   다이애나를 이펙트 옆(+z 200)에 세워 크기 기준으로 삼는다. ZOOM=카메라 거리(기본 11.8).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const [OUT, DATA, NAME] = process.argv.slice(2, 5);
const SPEED = +(process.argv[5] || 1500), STEPS = +(process.argv[6] || 12), ANG = +(process.argv[7] || 0);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=diana&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.lolVfx, null, { timeout: 90000 });
  await page.evaluate(async ({ data, zoom }) => {
    const E = window.__e2e, T = E.THREE, L = E.lolRangeToWorld, c = window.controller;
    const d = await (await fetch('/' + data)).json();
    window.lolVfx.register(JSON.stringify(d.vfx || d));
    if (window.lolVfx.preloadTextures) window.lolVfx.preloadTextures(Object.keys(d.vfx || d));
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    E.cameraRig.distance = zoom;
    for (const dm of E.dummies) dm.mesh.position.set(L(4000), 0, L(4000));
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
    c.root.position.set(0, c.root.position.y, L(200));
    const m = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshBasicMaterial({ color: 0x6e5a3c })); m.rotation.x = -Math.PI / 2; m.position.y = -0.02; m.renderOrder = -10; E.scene.add(m);
  }, { data: DATA, zoom: +(process.env.ZOOM || 11.8) });
  await page.waitForTimeout(2500); // 텍스처
  for (const mode of ['half', 'full']) {
    await page.evaluate(({ name, speed, steps, ang, full, solo }) => {
      const E = window.__e2e, T = E.THREE, L = E.lolRangeToWorld, v = window.lolVfx;
            for (const s of v.systems) s.stop(true);
      v.update(1 / 30, E.camera);
      if (!E.paused) E.togglePause(true);
      const a = ang * Math.PI / 180, dir = new T.Vector3(Math.sin(a), 0, Math.cos(a));
      const len = speed * steps / 30, pos = dir.clone().multiplyScalar(L(-len / 2));
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir);
      const s = v.spawn(name, { attach: () => ({ position: pos, quaternion: q }), groundY: 0, trailFullWidth: full });
      window.__trailSys = s;
      for (let i = 0; i < steps; i++) { pos.addScaledVector(dir, L(speed / 30)); v.update(1 / 30 * 1.0005, E.camera); }
      if (solo) for (const e of s.emitters) e.material.visible = solo.split(',').includes(e.def.emitterName);
    }, { name: NAME, speed: SPEED, steps: STEPS, ang: ANG, full: mode === 'full', solo: process.env.SOLO || '' });
    await page.evaluate(() => { const o = document.getElementById('pauseOverlay'); if (o) o.style.display = 'none'; });
    await page.screenshot({ path: path.join(OUT, `${NAME}_${mode}.png`) });
  }
  const info = await page.evaluate(() => (window.__trailSys ? window.__trailSys.emitters.map((e) => [e.def.emitterName, e.primType, e.particles.length]) : null));
  console.log(JSON.stringify({ info, errors }, null, 1));
  await browser.close(); srv.close();
})();
