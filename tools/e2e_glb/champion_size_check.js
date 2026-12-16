// 244차: 챔피언마다 실제 게임에 불러온 모델 배율로 "바인드 자세 키(LoL 단위)"를 계산해 원작(.skn 키 × skinScale)과 비교한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/champion_size_check.js
//   champion_size_ref.json: glbBindHeight = GLB 바인드 자세 정점 키(GLB 단위, 0.5~99.5%), sknHeight = CommunityDragon 원작 .skn 키
//   (initialSubmeshToHide 부속 제외, 0.5~99.5%), skinScale 등 = 원작 <챔피언>.bin·skin0.bin 값. 아트록스는 GLB에 원작이 숨기는 날개가 있고
//   깃발이 없어 이 키 비교만 2.6% 크다(부속별로는 몸통 -0.2~255.3으로 원작과 같다).
const fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const ref = JSON.parse(fs.readFileSync(require('path').join(__dirname, 'champion_size_ref.json'), 'utf8'));
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  const ids = await page.evaluate(() => [...document.getElementById('libraryChampSelect').options].map((o) => o.value));
  const rows = []; let bad = 0;
  for (const id of ids) {
    if (!ref[id]) { rows.push({ id, skip: true }); continue; }
    const prev = await page.evaluate(() => window.controller ? (window.controller.__q = Math.random()) : 0);
    await page.evaluate((id) => { const s = document.getElementById('libraryChampSelect'); s.value = id; s.dispatchEvent(new Event('change')); }, id);
    await page.waitForFunction(([id, prev]) => window.controller && window.controller.championId === id && window.controller.__q !== prev, [id, prev], { timeout: 60000 });
    const s = await page.evaluate(() => { const c = window.controller, L = window.__e2e.lolRangeToWorld; const w = c.root.children[0]; const v = new window.__e2e.THREE.Vector3(); w.getWorldScale(v); return v.y / L(1); });
    const got = ref[id].glbBindHeight * s, want = ref[id].sknHeight * ref[id].skinScale, r = got / want;
    if (Math.abs(r - 1) > (id === 'aatrox' ? 0.03 : 0.01)) bad++;
    rows.push({ id, gameHeight: +got.toFixed(1), originalHeight: +want.toFixed(1), ratio: +r.toFixed(3) });
  }
  console.log(JSON.stringify({ rows, bad }, null, 1));
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
