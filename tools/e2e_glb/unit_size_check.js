// 245차: 미니언 8종·포탑·억제기·넥서스가 게임에서 원작 크기(원작 .skn 키 × 원작 skinScale)로 그려지는지 잰다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/unit_size_check.js
//   unit_size_ref.json: glbBindHeight = GLB 바인드 자세 정점 키(GLB 단위, 0.5~99.5%), sknHeight = CommunityDragon 원작 .skn 키
//   (숨김 부속 제외, 0.5~99.5%), skinScale = 원작 skin0.bin 값. 게임 배율은 첫 뼈의 월드 배율을 원본 에셋과 비교해 구한다.
//   파랑 근접·포탑은 GLB와 원작의 정점 수가 달라 이 백분위 키만 3.4%·1.7% 다르다(부속별 최고·최저 높이는 원작과 같다).
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'unit_size_ref.json'), 'utf8'));
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); }); // 챔피언을 불러야 맵·구조물이 생긴다
  await page.waitForFunction(() => window.__e2e.turrets.length && window.__e2e.nexusBuildings.length && Object.keys(window.__e2e.minionBuildingAssets || {}).length >= 14, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const scales = await page.evaluate(() => {
    const E = window.__e2e, T = E.THREE, L = E.lolRangeToWorld(1), out = {};
    const firstBone = (o) => { let b = null; o.traverse((x) => { if (!b && x.isBone) b = x; }); return b; };
    const ws = (o) => { o.updateWorldMatrix(true, false); const v = new T.Vector3(); o.getWorldScale(v); return v.y; };
    const nativeScale = (key) => { const s = E.minionBuildingAssets[key].gltf.scene; s.updateMatrixWorld(true); return ws(firstBone(s)); };
    const measure = (key, obj) => { const b = firstBone(obj); if (!b) return null; return ws(b) / nativeScale(key) / L; };
    for (const team of ['BLUE', 'RED']) for (const type of ['melee', 'caster', 'siege', 'super']) {
      const m = E.createMinion(type, new T.Vector3(0, 0, 0), 0, team); const key = team.toLowerCase() + type[0].toUpperCase() + type.slice(1);
      out[key] = measure(key, m.mesh); if (m.mesh.parent) m.mesh.parent.remove(m.mesh);
    }
    const tt = (team) => E.turrets.find((t) => t.team === team && t.usingRealModel && t.mesh);
    for (const team of ['BLUE', 'RED']) {
      const k = team.toLowerCase(); const t = tt(team); if (t) out[k + 'Turret'] = measure(k + 'Turret', t.mesh);
      const n = E.nexusBuildings.find((x) => x.team === team); if (n) out[k + 'Nexus'] = measure(k + 'Nexus', n.mesh);
      const i = E.inhibitorBuildings.find((x) => x.team === team); if (i) out[k + 'Inhibitor'] = measure(k + 'Inhibitor', i.mesh);
    }
    return out;
  });
  const rows = []; let bad = 0;
  for (const [k, r] of Object.entries(ref)) {
    const s = scales[k]; if (s == null) { rows.push({ k, missing: true }); bad++; continue; }
    const got = r.glbBindHeight * s, want = r.sknHeight * r.skinScale, ratio = got / want;
    if (Math.abs(ratio - 1) > 0.04) bad++;
    rows.push({ k, gameHeight: +got.toFixed(1), originalHeight: +want.toFixed(1), ratio: +ratio.toFixed(3) });
  }
  console.log(JSON.stringify({ rows, bad }, null, 1));
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
