// 259차: 원작 시야(벽이 가린다)·원작 머리 위 체력바 점검.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/sr_vision_hpbar_check.js [출력 폴더]
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const OUT = process.argv[2] || path.join(process.cwd(), 'sr_vision_out');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (res) => { if (res.status() >= 400 && !/\/status|favicon/.test(res.url())) errors.push(res.status() + ' ' + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.root, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const r = {};
  // 1. 벽 가림: 벽 너머 점은 보이지 않고, 같은 거리 트인 점은 보인다
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, c = window.controller, ev = window.__e2eEval, out = {};
    const grid = ev('visionSightGrid')(); out.grid = !!grid;
    if (!grid) return out;
    // 블루 정글 칼날부리 쪽: 트인 곳을 찾아 그 둘레 600에서 벽 너머 점·트인 점을 하나씩 고른다
    const lol = [7000, 5600]; // 칼날부리 근처
    c.root.position.copy(ev('srLolToWorld')(grid.clampLol(lol[0], lol[1]))); c.targetPos = null;
    E.cameraRig.distance = 26;
    await E.realWait(1200);
    const me = ev('srWorldToLol')(c.root.position);
    let blocked = null, open = null;
    for (let a = 0; a < 64 && (!blocked || !open); a++) {
      const ang = a / 64 * Math.PI * 2, x = me[0] + Math.cos(ang) * 900, z = me[1] + Math.sin(ang) * 900;
      if (!grid.isWalkableLol(x, z)) continue;
      const los = grid.lineOfSightLol(me[0], me[1], x, z);
      if (!los && !blocked) blocked = [x, z]; if (los && !open) open = [x, z];
    }
    const vs = ev('visionSystem');
    out.blockedSeen = blocked ? vs.isPointVisibleTo(c.team, ev('srLolToWorld')(blocked)) : 'none';
    out.openSeen = open ? vs.isPointVisibleTo(c.team, ev('srLolToWorld')(open)) : 'none';
    return out;
  }));
  await page.screenshot({ path: path.join(OUT, 'vision_walls.png') });
  // 2. 체력바: 챔피언 바·미니언 바·포탑 바·몬스터 바 크기(원작 픽셀)
  Object.assign(r, await page.evaluate(async () => {
    const E = window.__e2e, c = window.controller, ev = window.__e2eEval, out = {};
    const rect = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
    out.champRow = rect(document.querySelector('.champBar .cb-row'));
    out.champHp = rect(document.querySelector('.champBar .cb-hp'));
    out.champBg = getComputedStyle(document.querySelector('.champBar .cb-fill')).backgroundImage.slice(0, 60);
    out.ticks = (document.querySelector('.champBar .cb-ticks') || {}).style && document.querySelector('.champBar .cb-ticks').style.getPropertyValue('--tm');
    // 미니언이 나올 때까지
    E.setGameTimeSec(64); await E.realWait(3000);
    const m = ev('minions').find((u) => u && !u.isDead && u.healthBar);
    out.minionBar = m ? rect(m.healthBar.el) : null;
    if (m) { m.hp = m.maxHp * 0.5; ev('drawMinionHealthBar')(m); await E.realWait(300); out.minionFill = rect(m.healthBar.fill); }
    const T = E.turrets.find((t) => t.team === 'RED' && t.lane === 'C' && t.type === ev('TURRET_TYPE').OUTER1);
    out.turretBar = rect(T.labelDiv && T.labelDiv.querySelector('.structBar'));
    const big = ev('jungleMonsters').find((u) => u && !u.isDead && u.healthBar && u.healthBar.el.classList.contains('fhb-obj'));
    out.monsterBar = big ? rect(big.healthBar.el) : null; out.monsterVal = big && big.healthBar.val ? big.healthBar.val.textContent : null;
    if (m) { c.root.position.copy(m.mesh.position).add(new E.THREE.Vector3(E.lolRangeToWorld(300), 0, 0)); c.targetPos = null; }
    E.cameraRig.distance = 14;
    return out;
  }));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'hpbars_minions.png') });
  await page.evaluate(() => { const E = window.__e2e, c = window.controller, ev = window.__e2eEval; const big = ev('jungleMonsters').find((u) => u && !u.isDead && u.healthBar && u.healthBar.el.classList.contains('fhb-obj')); if (big) { c.root.position.copy(big.mesh.position).add(new E.THREE.Vector3(E.lolRangeToWorld(350), 0, 0)); c.targetPos = null; } });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(OUT, 'hpbars_monster.png') });
  r.errors = errors.slice(0, 10);
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
})();
