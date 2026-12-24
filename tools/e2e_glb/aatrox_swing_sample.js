// 275차: 아트록스 원작 애니메이션(GLB 클립)에서 검(Weapon → Weapon_Tip) 자취를 뽑는다(LoL 단위, 아트록스 발밑 기준, +Z 앞, 120fps).
// 결과를 tools/aatrox_swing_cols.py가 휘두름 자국 메시 열(src/vfx/lol_vfx_meshes.js _AATROX_SWING)로 바꾼다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/aatrox_swing_sample.js <out.json> Attack3,Q1_Ult,Q2_Ult,Q3_Ult
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const startServer = require('./server.js');
const CLIPS = process.argv[3].split(',');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=aatrox&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'aatrox' && window.controller.clips && window.controller.clips.length > 10, null, { timeout: 90000 });
  const res = await page.evaluate((clips) => {
    const E = window.__e2e, T = E.THREE, c = window.controller, L1 = E.lolRangeToWorld(1);
    if (!E.paused) E.togglePause(true);
    const out = {}, bones = ['Weapon', 'Weapon_Tip', 'Weapon_Heart', 'C_Buffbone_Glb_Layout_Loc', 'R_Hand'];
    const find = (n) => { let h = null; c.model.traverse((o) => { if (!h && o.name === n) h = o; }); return h; };
    const B = Object.fromEntries(bones.map((n) => [n, find(n)]));
    c.root.position.set(0, 0, 0); c.root.quaternion.identity(); c.root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(c.root.matrixWorld).invert();
    for (const nm of clips) {
      const clip = c.findAnimation(nm); if (!clip) { out[nm] = null; continue; }
      c.mixer.stopAllAction();
      const a = c.mixer.clipAction(clip); a.reset(); a.setEffectiveWeight(1); a.play();
      const fr = [];
      for (let t = 0; t <= clip.duration + 1e-6; t += 1 / 120) {
        a.time = t; c.mixer.update(0); c.root.updateMatrixWorld(true);
        const row = { t: +t.toFixed(3) };
        for (const [n, b] of Object.entries(B)) { if (!b) continue; const p = new T.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv).divideScalar(L1); row[n] = [p.x, p.y, p.z].map((v) => +v.toFixed(1)); }
        fr.push(row);
      }
      out[nm] = { dur: clip.duration, fr };
      a.stop();
    }
    return out;
  }, CLIPS);
  fs.writeFileSync(process.argv[2], JSON.stringify(res));
  await browser.close(); srv.close();
})();
