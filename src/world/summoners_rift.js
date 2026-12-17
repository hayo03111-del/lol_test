/* ============================================================
   247차: 소환사의 협곡(맵 11) - 사용자 요청 "Build Summoners Rift"
   ------------------------------------------------------------
   주소에 ?map=sr 이 붙으면(로비의 "맵" 선택) 칼바람 나락 대신 이 맵을 만든다. 맵 객체는 칼바람 맵과 같은 모양
   (group·clampPosition·spawnBlue/Red …)이라 이동·카메라·와드·스킬 경계 코드가 그대로 쓴다.

   원작 자료(CLAUDE.md 원작 재현 원칙)
   - 걸을 수 있는 곳·풀숲·강: 원작 이동 격자(257차: 지금 게임 Map11.wad aipath.aimesh_ngrid v7, 50유닛 칸) - SR_NAV,
     원소 협곡 덮어쓰기(.ngrid_overlay) - SR_NAV_OVERLAYS(applyRiftShift).
   - 포탑·억제기·넥서스·분수·병영 좌표, 미니언 라인 경로: LeagueSandbox GameServer Maps/Map11 LevelScriptObjects.cs ·
     LevelScript.cs(원작 게임 파일에서 옮긴 값). 출현 지점·상점: LeagueSandbox-Default Maps/Map11.
   - 웨이브 시각·간격·구성: CommunityDragon map11.bin BarracksConfig(SR_WAVE).
   근사(원작 자료가 공개되지 않은 부분): 지형 메시(.mapgeo)가 없어 이동 격자에서 벽 높이를 세우고(벽 = 걸을 수 없는 칸,
   가장자리에서 높아지는 언덕). 바닥은 원작 협곡 바닥 그림 전체(kitpieces/summoners_rift grnd_terrain_a..y 25장,
   tools/fetch_sr_ground.py, 249차)를 이동 격자에 맞춰 덮는다. 높낮이(강이 낮은 것)는 게임 판정에 넣지 않았다(전부 높이 0).

   좌표: 원작은 파랑 기지 왼쪽 아래(0,0) → 빨강 오른쪽 위(14,800). 이 월드는 칼바람과 같이 파랑 -z → 빨강 +z이고 미드가
   z축이다. 카메라를 225°(칼바람 45°의 반대)에서 보게 해 화면에서는 원작처럼 파랑 왼쪽 아래, 탑 라인이 왼쪽 위다.
   ============================================================ */
const SR_CENTER_LOL = [7358.65, 7412.48]; // 이동 격자 범위(-1.1~14,718.4 / 32.8~14,792.2)의 가운데
function srLolToWorld(xz) {
  const dx = xz[0] - SR_CENTER_LOL[0], dz = xz[1] - SR_CENTER_LOL[1];
  return new THREE.Vector3(lolRangeToWorld((dz - dx) / Math.SQRT2), 0, lolRangeToWorld((dx + dz) / Math.SQRT2));
}
function srWorldToLol(p) {
  const a = p.x / lolRangeToWorld(1), b = p.z / lolRangeToWorld(1);
  return [SR_CENTER_LOL[0] + (b - a) / Math.SQRT2, SR_CENTER_LOL[1] + (a + b) / Math.SQRT2];
}

// 원작 구조물(LeagueSandbox GameServer Maps/Map11/LevelScriptObjects.cs CreateBuildings). 라인 L = 탑, C = 미드, R = 봇.
const SR_STRUCTURES_LOL = {
  BLUE: {
    lanes: {
      L: { outer: [981.28345, 10441.454], inner: [1512.892, 6699.57], inhibTurret: [1169.9619, 4287.4434], inhibitor: [1171.8285, 3571.784] },
      C: { outer: [5846.0967, 6396.7505], inner: [5048.0703, 4812.8936], inhibTurret: [3651.9016, 3696.424], inhibitor: [3203.0286, 3208.784] },
      R: { outer: [10504.246, 1029.7169], inner: [6919.156, 1483.5986], inhibTurret: [4281.712, 1253.5687], inhibitor: [3452.5286, 1236.884] },
    },
    nexusTurrets: [[1748.2611, 2270.7068], [2177.64, 1807.6298]],
    nexus: [1551.3535, 1659.627],
    fountain: [105.92846, 134.49403],
    barracks: { L: [1109.416, 2091.567], C: [2008.126, 2079.599], R: [2034.091, 1171.083] },
  },
  RED: {
    lanes: {
      L: { outer: [4318.3037, 13875.8], inner: [7943.152, 13411.799], inhibTurret: [10481.091, 13650.535], inhibitor: [11261.665, 13676.563] },
      C: { outer: [8955.434, 8510.48], inner: [9767.701, 10113.608], inhibTurret: [11134.814, 11207.938], inhibitor: [11598.124, 11667.8125] },
      R: { outer: [13866.243, 4505.2236], inner: [13327.417, 8226.276], inhibTurret: [13624.748, 10572.771], inhibitor: [13604.601, 11316.011] },
    },
    nexusTurrets: [[13052.915, 12612.381], [12611.182, 13084.111]],
    nexus: [13142.73, 12964.941],
    fountain: [14576.36, 14693.827],
    barracks: { L: [12800.61, 13745.36], C: [12776.26, 12784.75], R: [13719.46, 12845.7] },
  },
};
// 원작 미니언 경로(LeagueSandbox GameServer Maps/Map11/LevelScript.cs MinionPaths, 파랑 기준 - 빨강은 거꾸로 걷는다).
const SR_MINION_PATHS_LOL = {
  L: [[1341, 2274], [1544, 3567], [1410, 4262], [1232, 6666], [1295, 10400], [1371, 11375], [2206, 12601], [3239, 13402], [4300, 13575], [7960, 13656], [10490, 13900], [11258, 14000], [12707, 13542]],
  C: [[2126, 2172], [2850, 2926], [3318.8, 2859], [3914, 3535], [4839, 5004], [7450, 7450], [10012, 9926], [11385, 10950], [11864, 11420], [11902, 11960], [12723, 12773]],
  R: [[2271, 1352], [2943, 1251], [3453, 1569], [4302, 1542], [4764, 1219], [6890, 1200], [10508, 1311], [11262, 1424], [11919, 1815], [12575, 2450], [13157, 3060], [13536, 3831], [13571, 4500], [13653, 8236], [13626, 10040], [13336, 10542], [13300, 11314], [13606, 11720], [13606, 12525]],
};
const SR_LANES = ['L', 'C', 'R'];
// 원작 충돌 반경(LoL): 포탑 88.4, 넥서스 353, 억제기 214(같은 LevelScriptObjects.cs CreateNexus/CreateInhibitor 인자).
const SR_STRUCTURE_RADIUS_LOL = { turret: 88.4, nexus: 353, inhibitor: 214 };

// ---------- 이동 격자 ----------
function srDecodeRle(b64, n) {
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const out = new Uint8Array(n);
  let i = 0, o = 0, v = 0;
  while (i < bin.length && o < n) {
    let run = 0, shift = 0, byte;
    do { byte = bin.charCodeAt(i++); run |= (byte & 0x7f) << shift; shift += 7; } while (byte & 0x80);
    if (v) out.fill(1, o, Math.min(n, o + run));
    o += run; v ^= 1;
  }
  return out;
}
// 257차: overlay = 원작 원소 협곡 이동 격자 덮어쓰기 블록(SR_NAV_OVERLAYS[원소], .ngrid_overlay) - 블록 안 칸의 플래그를 통째로 바꾼다.
function createSrNavGrid(nav = SR_NAV, overlay = null) {
  const cx = nav.cx, cy = nav.cy, n = cx * cy, cell = nav.cell;
  const walk = srDecodeRle(nav.walk, n), grass = srDecodeRle(nav.grass, n), river = srDecodeRle(nav.river, n);
  // 259차: 시야를 막는 칸(원작 플래그: 벽 2이면서 투명한 벽 64가 아닌 칸 - tools/fetch_sr_nav.js)
  const sight = nav.sight ? srDecodeRle(nav.sight, n) : Uint8Array.from(walk, (w) => (w ? 0 : 1));
  if (overlay) for (const b of overlay) {
    for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
      const x = b.x0 + i, z = b.z0 + j; if (x < 0 || z < 0 || x >= cx || z >= cy) continue;
      const f = b.f[j * b.w + i], k = z * cx + x;
      walk[k] = (f & 2) ? 0 : 1; grass[k] = (f & 1) ? 1 : 0; sight[k] = (f & 2) && !(f & 64) ? 1 : 0;
    }
  }
  for (let i = 0; i < n; i++) if (!walk[i]) grass[i] = 0; // 벽 속 풀숲 표시는 판정에 쓰지 않는다
  // 걸을 수 없는 칸 → 가장 가까운 걸을 수 있는 칸(다중 출발 BFS, 8방향) + 벽 깊이(칸 수, 벽 높이용)
  const nearest = new Int32Array(n).fill(-1), depth = new Uint16Array(n);
  const queue = new Int32Array(n); let qh = 0, qt = 0;
  for (let i = 0; i < n; i++) if (walk[i]) { nearest[i] = i; queue[qt++] = i; }
  while (qh < qt) {
    const i = queue[qh++], x = i % cx, z = (i - x) / cx;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= cx || nz >= cy) continue;
      const j = nz * cx + nx;
      if (nearest[j] !== -1) continue;
      nearest[j] = nearest[i]; depth[j] = depth[i] + 1; queue[qt++] = j;
    }
  }
  // 풀숲 덩어리(이어진 칸끼리 하나의 부쉬 - 원작도 이어진 풀숲 안끼리는 서로 보인다)
  const grassComp = new Int32Array(n).fill(-1); const comps = [];
  for (let s = 0; s < n; s++) {
    if (!grass[s] || grassComp[s] !== -1) continue;
    const id = comps.length, cells = []; grassComp[s] = id; let h = 0; const st = [s];
    while (h < st.length) {
      const i = st[h++]; cells.push(i); const x = i % cx, z = (i - x) / cx;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= cx || nz >= cy) continue;
        const j = nz * cx + nx; if (grass[j] && grassComp[j] === -1) { grassComp[j] = id; st.push(j); }
      }
    }
    comps.push(cells);
  }
  const g = {
    cx, cy, cell, minX: nav.minX, minZ: nav.minZ, walk, grass, river, sight, nearest, depth, grassComp, grassCells: comps,
    // 259차(원작 시야): 벽이 시야를 가린다. a에서 b까지 시야를 막는 칸을 지나지 않는가(출발 칸은 보지 않는다 - 벽 가장자리에 선 유닛).
    lineOfSightLol(ax, az, bx, bz) {
      const fx = (ax - nav.minX) / cell, fz = (az - nav.minZ) / cell, tx = (bx - nav.minX) / cell, tz = (bz - nav.minZ) / cell;
      let x = Math.floor(fx), z = Math.floor(fz); const ex = Math.floor(tx), ez = Math.floor(tz);
      const dx = tx - fx, dz = tz - fz, sx = Math.sign(dx), sz = Math.sign(dz);
      const tdx = sx ? Math.abs(1 / dx) : Infinity, tdz = sz ? Math.abs(1 / dz) : Infinity;
      let tmx = sx > 0 ? (x + 1 - fx) * tdx : sx < 0 ? (fx - x) * tdx : Infinity;
      let tmz = sz > 0 ? (z + 1 - fz) * tdz : sz < 0 ? (fz - z) * tdz : Infinity;
      for (let guard = 0; guard < 4000; guard++) {
        if (x === ex && z === ez) return true;
        if (tmx < tmz) { x += sx; tmx += tdx; } else { z += sz; tmz += tdz; }
        if (x < 0 || z < 0 || x >= cx || z >= cy) return false;
        if (sight[z * cx + x] && !(x === ex && z === ez)) return false;
      }
      return true;
    },
    // 한 시야 공급원이 보는 모양(광선 rays개, 벽에서 멈춤) - LoL 좌표 [x, z] 배열. 안개 그림용.
    sightPolygonLol(x, z, r, rays = 96) {
      const out = [], step = cell * 0.5;
      const c0 = g.cellOfLol(x, z);
      for (let k = 0; k < rays; k++) {
        const a = (k / rays) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a);
        let d = step;
        for (; d < r; d += step) {
          const i = g.cellOfLol(x + ux * d, z + uz * d);
          if (i < 0) break;
          if (sight[i] && i !== c0) break;
        }
        d = Math.min(r, d + step * 0.6); // 원작처럼 벽 가장자리는 조금 드러난다
        out.push([x + ux * d, z + uz * d]);
      }
      return out;
    },
    cellOfLol(x, z) { const c = Math.floor((x - nav.minX) / cell), r = Math.floor((z - nav.minZ) / cell); return (c < 0 || r < 0 || c >= cx || r >= cy) ? -1 : r * cx + c; },
    cellCenterLol(i) { const c = i % cx, r = (i - c) / cx; return [nav.minX + (c + 0.5) * cell, nav.minZ + (r + 0.5) * cell]; },
    isWalkableLol(x, z) { const i = g.cellOfLol(x, z); return i >= 0 && walk[i] === 1; },
    // LoL 좌표를 걸을 수 있는 곳으로(제자리 배열 반환). 벽 속이면 가장 가까운 걸을 수 있는 칸 안의 가장 가까운 점 - 벽을 따라 미끄러진다.
    clampLol(x, z) {
      const lo = 0.5, hiX = nav.minX + cx * cell - lo, hiZ = nav.minZ + cy * cell - lo;
      x = Math.min(hiX, Math.max(nav.minX + lo, x)); z = Math.min(hiZ, Math.max(nav.minZ + lo, z));
      const i = g.cellOfLol(x, z);
      if (i >= 0 && walk[i]) return [x, z];
      const j = i >= 0 ? nearest[i] : -1;
      if (j < 0) return [x, z];
      const c = j % cx, r = (j - c) / cx, x0 = nav.minX + c * cell, z0 = nav.minZ + r * cell;
      return [Math.min(x0 + cell - lo, Math.max(x0 + lo, x)), Math.min(z0 + cell - lo, Math.max(z0 + lo, z))];
    },
    // 두 점 사이 직선이 걸을 수 있는 칸만 지나는지(칸 단위 레이 - 모서리를 스치는 칸도 검사).
    lineWalkableLol(ax, az, bx, bz) {
      const fx = (ax - nav.minX) / cell, fz = (az - nav.minZ) / cell, tx = (bx - nav.minX) / cell, tz = (bz - nav.minZ) / cell;
      let x = Math.floor(fx), z = Math.floor(fz); const ex = Math.floor(tx), ez = Math.floor(tz);
      const dx = tx - fx, dz = tz - fz, sx = Math.sign(dx), sz = Math.sign(dz);
      const tdx = sx ? Math.abs(1 / dx) : Infinity, tdz = sz ? Math.abs(1 / dz) : Infinity;
      let tmx = sx > 0 ? (x + 1 - fx) * tdx : sx < 0 ? (fx - x) * tdx : Infinity;
      let tmz = sz > 0 ? (z + 1 - fz) * tdz : sz < 0 ? (fz - z) * tdz : Infinity;
      for (let guard = 0; guard < 2000; guard++) {
        if (x < 0 || z < 0 || x >= cx || z >= cy || !walk[z * cx + x]) return false;
        if (x === ex && z === ez) return true;
        if (Math.abs(tmx - tmz) < 1e-9) { // 정확히 모서리를 지나면 옆 두 칸도 막혔는지 본다
          if (!walk[z * cx + x + sx] && !walk[(z + sz) * cx + x]) return false;
          x += sx; z += sz; tmx += tdx; tmz += tdz;
        } else if (tmx < tmz) { x += sx; tmx += tdx; } else { z += sz; tmz += tdz; }
      }
      return false;
    },
    // A*(8방향, 벽 모서리 대각선 금지) + 줄 당기기. LoL 좌표 경로(출발점 제외, 도착점 포함). 길이 없으면 null.
    findPathLol(ax, az, bx, bz, maxExpand = 60000) {
      const [sx0, sz0] = g.clampLol(ax, az), [gx0, gz0] = g.clampLol(bx, bz);
      if (g.lineWalkableLol(sx0, sz0, gx0, gz0)) return [[gx0, gz0]];
      const s = g.cellOfLol(sx0, sz0), t = g.cellOfLol(gx0, gz0);
      if (s < 0 || t < 0) return null;
      const gScore = g._gs || (g._gs = new Float32Array(n)), came = g._came || (g._came = new Int32Array(n)), stamp = g._stamp || (g._stamp = new Uint32Array(n)), closed = g._closed || (g._closed = new Uint32Array(n));
      g._gen = (g._gen || 0) + 1; const gen = g._gen;
      const heap = [], hf = []; // 이진 힙(셀, f)
      const push = (i, f) => { heap.push(i); hf.push(f); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; [hf[p], hf[k]] = [hf[k], hf[p]]; k = p; } };
      const pop = () => { const top = heap[0], lastI = heap.pop(), lastF = hf.pop(); if (heap.length) { heap[0] = lastI; hf[0] = lastF; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && hf[l] < hf[m]) m = l; if (r < heap.length && hf[r] < hf[m]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; [hf[m], hf[k]] = [hf[k], hf[m]]; k = m; } } return top; };
      const tx = t % cx, tz = (t - tx) / cx;
      const hfun = (i) => { const x = i % cx, z = (i - x) / cx, ddx = Math.abs(x - tx), ddz = Math.abs(z - tz); return Math.max(ddx, ddz) + 0.4142 * Math.min(ddx, ddz); };
      stamp[s] = gen; gScore[s] = 0; came[s] = -1; push(s, hfun(s));
      let found = false, expand = 0;
      while (heap.length) {
        const i = pop();
        if (closed[i] === gen) continue; closed[i] = gen;
        if (i === t) { found = true; break; }
        if (++expand > maxExpand) break;
        const x = i % cx, z = (i - x) / cx;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= cx || nz >= cy) continue;
          const j = nz * cx + nx; if (!walk[j] || closed[j] === gen) continue;
          if (dx && dz && (!walk[z * cx + nx] || !walk[nz * cx + x])) continue;
          const ng = gScore[i] + (dx && dz ? 1.4142 : 1);
          if (stamp[j] === gen && ng >= gScore[j]) continue;
          stamp[j] = gen; gScore[j] = ng; came[j] = i; push(j, ng + hfun(j));
        }
      }
      if (!found) return null;
      const cells = []; for (let i = t; i !== -1; i = came[i]) cells.push(i); cells.reverse();
      const pts = cells.map((i) => g.cellCenterLol(i)); pts[0] = [sx0, sz0]; pts[pts.length - 1] = [gx0, gz0];
      // 줄 당기기: 보이는 가장 먼 점으로 건너뛴다
      const out = []; let a = 0;
      while (a < pts.length - 1) {
        let b = pts.length - 1;
        while (b > a + 1 && !g.lineWalkableLol(pts[a][0], pts[a][1], pts[b][0], pts[b][1])) b--;
        out.push(pts[b]); a = b;
      }
      return out;
    },
  };
  return g;
}

// 249차: 원작 협곡 바닥 그림(kitpieces/summoners_rift grnd_terrain_a~y, 5×5 타일)을 이어 붙인 텍스처가 덮는 LoL 범위.
// tools/fetch_sr_ground.py - 원작 이동 격자의 걸을 수 있는 칸과 그림 밝기의 상관이 가장 큰 배율·위치(상관 0.48).
const SR_GROUND_IMAGE_LOL = { x0: 340, x1: 14565, z0: 210, z1: 14410 };
const SR_GROUND_TEXTURE_URL = 'assets/maps/summoners_rift/sr_ground.webp';
const SR_GROUND_SMALL_URL = 'assets/maps/summoners_rift/sr_ground_small.webp';
const SR_CLIFF_TEXTURE_URL = 'assets/maps/summoners_rift/sr_cliff.webp'; // 250차: 원작 벽 섬 텍스처의 바위 면(tools/fetch_sr_ground.py)
// ---------- 바닥 텍스처(격자로 칠한 뒤 원작 바닥 무늬를 겹친다) ----------
function srPaintGround(g, pxPerCell) {
  if (typeof document === 'undefined') return null;
  const { cx, cy } = g;
  const small = document.createElement('canvas'); small.width = cx; small.height = cy;
  const sctx = small.getContext('2d'); const img = sctx.createImageData(cx, cy);
  // 라인(미니언 경로에서 LoL 330 안) - 흙길
  const segs = [];
  for (const k of SR_LANES) { const p = SR_MINION_PATHS_LOL[k]; for (let i = 0; i + 1 < p.length; i++) segs.push([p[i], p[i + 1]]); }
  const segDist = (x, z) => { let best = Infinity; for (const [a, b] of segs) { const vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz; let t = ((x - a[0]) * vx + (z - a[1]) * vz) / l2; t = Math.max(0, Math.min(1, t)); const ex = a[0] + vx * t - x, ez = a[1] + vz * t - z; best = Math.min(best, ex * ex + ez * ez); } return Math.sqrt(best); };
  const fb = SR_STRUCTURES_LOL.BLUE.fountain, fr = SR_STRUCTURES_LOL.RED.fountain;
  let seed = 12345; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let r = 0; r < cy; r++) for (let c = 0; c < cx; c++) {
    const i = r * cx + c, [x, z] = g.cellCenterLol(i), o = ((cy - 1 - r) * cx + c) * 4; // 캔버스 위 = 원작 +z(빨강 쪽)
    const nz = 0.9 + rnd() * 0.2;
    let col;
    if (!g.walk[i]) {
      const d = g.depth[i];
      col = d <= 1 ? [92, 84, 66] : d <= 2 ? [58, 66, 44] : [30, 50, 30]; // 벽 가장자리 바위 → 안쪽 숲
    } else if (g.river[i]) col = [46, 104, 128];
    else {
      const base = Math.min(Math.hypot(x - fb[0], z - fb[1]), Math.hypot(x - fr[0], z - fr[1]));
      if (base < 3900) col = [112, 120, 118]; // 기지 돌바닥
      else if (segDist(x, z) < 330) col = [128, 112, 78]; // 라인 흙길
      else col = [72, 104, 52]; // 정글 풀밭
    }
    img.data[o] = col[0] * nz; img.data[o + 1] = col[1] * nz; img.data[o + 2] = col[2] * nz; img.data[o + 3] = 255;
  }
  sctx.putImageData(img, 0, 0);
  const canvas = document.createElement('canvas'); canvas.width = cx * pxPerCell; canvas.height = cy * pxPerCell;
  const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx, small };
}

// 251차: 원작 협곡 지형 메시(tools/fetch_sr_mapgeo.js가 만든 assets/maps/summoners_rift/geo/sr_geo.bin + 텍스처).
// 원작 좌표(LoL x, 높이 y(바닥 = 0으로 맞춤), z)를 행렬 하나로 월드에 놓는다. 원작 셰이더(DefaultEnv_Flat)처럼 빛을 받지 않고 텍스처 색 그대로 그린다.
const SR_GEO_DIR = 'assets/maps/summoners_rift/geo/';
function srGeoMatrix() {
  const s = lolRangeToWorld(1), r = Math.SQRT1_2, cx = SR_CENTER_LOL[0], cz = SR_CENTER_LOL[1];
  // srLolToWorld: wx = s·((z-cz) - (x-cx))/√2, wz = s·((x-cx) + (z-cz))/√2
  return new THREE.Matrix4().set(
    -s * r, 0, s * r, s * r * (cx - cz),
    0, s, 0, 0,
    s * r, 0, s * r, -s * r * (cx + cz),
    0, 0, 0, 1);
}
// 252차: 원작 안개(map11.bin FogOfWarProperties.Base = fogofwaroverlay.tex)와 풀(VertexDeform_inst) 값.
//   안개 덮개 그림은 미니맵 배경과 같은 범위(MinimapBackground mSize 14850)에 깔린다.
const SR_INFO_SIZE_LOL = 14850;
// 256차: 원작 map11.bin FogOfWarProperties FadeStart·FadeFinish(높이, LoL). 덮개 그림 평균색(5,5,23)은 맵 바깥 빈 하늘(지우기 색)로 쓴다.
const SR_FOW_FADE = { start: -100, finish: -15000, voidColor: 0x050517 };
const SR_BRUSH_PARAMS = { waveFrequency: 1, waveAmplitude: 8, minDistance: 150, distControl: 200, seeThroughMin: 0.25, seeThroughMax: 1, alphaTest: 0.3 };
const srGeoShared = { overlay: null, grassTint: null, time: { value: 0 }, player: { value: null }, seeThrough: { value: 0 },
  overlayU: { value: null }, grassTintU: { value: null }, riftNoise: { value: null } };
// 257차: 원소 협곡 전환(원작 SRX_Blend_* 셰이더의 ENV_TRANSITION) - 원작 노이즈 그림 값이 진행도보다 작은 곳부터 나타난다(사라질 때는 거꾸로).
//   rift = { t: { value 0~1 }, dir: { value 0 꺼짐 | 1 나타남 | -1 사라짐 } } (재질마다)
function srGeoFogShader(fogU, brush, rift) {
  return (sh) => {
    if (!srGeoShared.player.value) srGeoShared.player.value = new THREE.Vector2(-1e6, -1e6);
    if (!srGeoShared.overlayU.value) srGeoShared.overlayU.value = srGeoShared.overlay;
    if (!srGeoShared.grassTintU.value) srGeoShared.grassTintU.value = srGeoShared.grassTint;
    Object.assign(sh.uniforms, { uFogMap: fogU.uFogMap, uFogHalf: fogU.uFogHalf, uFogOn: fogU.uFogOn, uFowOverlay: srGeoShared.overlayU, uGrassTint: srGeoShared.grassTintU,
      uInfoSize: { value: SR_INFO_SIZE_LOL }, uTime: srGeoShared.time, uPlayerLol: srGeoShared.player, uSeeThrough: srGeoShared.seeThrough,
      uRiftNoise: srGeoShared.riftNoise, uRiftT: rift ? rift.t : { value: 0 }, uRiftDir: rift ? rift.dir : { value: 0 } });
    const P = SR_BRUSH_PARAMS, f = (v) => v.toFixed(3);
    let vs = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSrFogXZ; varying vec2 vSrLol; varying float vSrY;\nuniform float uTime;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSrFogXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    // 지형 메시의 꼭짓점은 원작 LoL 좌표(x, 높이, z) 그대로다.
    vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSrLol = transformed.xz; vSrY = transformed.y;' + (brush
      ? `\n{ float k = clamp(transformed.y / 60.0, 0.0, 1.0); float ph = dot(transformed.xz, vec2(0.013, 0.017)); transformed.x += sin(uTime * ${f(P.waveFrequency)} * 6.2832 + ph) * ${f(P.waveAmplitude)} * k; transformed.z += cos(uTime * ${f(P.waveFrequency)} * 6.2832 + ph * 1.3) * ${f(P.waveAmplitude)} * k; }`
      : ''));
    sh.vertexShader = vs;
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSrFogXZ; varying vec2 vSrLol; varying float vSrY;\nuniform sampler2D uFogMap; uniform float uFogHalf; uniform float uFogOn; uniform sampler2D uFowOverlay; uniform sampler2D uGrassTint; uniform float uInfoSize; uniform vec2 uPlayerLol; uniform float uSeeThrough; uniform sampler2D uRiftNoise; uniform float uRiftT; uniform float uRiftDir;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (uRiftDir != 0.0) { float rn = texture2D(uRiftNoise, vSrLol / 1024.0).r; if (uRiftDir > 0.0 ? rn > uRiftT : rn < uRiftT) discard; }');
    const infoUv = 'vec2(vSrLol.x / uInfoSize, 1.0 - vSrLol.y / uInfoSize)';
    if (brush) {
      // 원작 VertexDeform: 텍스처 × 풀 색 지도(USE_GRASS_TINT_MAP), 내 챔피언 둘레는 비쳐 보인다(SeeThroughAlphaMin~Max, MinDistance~+DistControlFactor).
      fs = fs.replace('#include <map_fragment>', `#include <map_fragment>\n{ vec3 c = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2)) * texture2D(uGrassTint, ${infoUv}).rgb * 2.0; diffuseColor.rgb = pow(c, vec3(2.2)); }\n`
        + `if (diffuseColor.a < ${f(P.alphaTest)}) discard;\n`
        + `diffuseColor.a = mix(1.0, mix(${f(P.seeThroughMin)}, ${f(P.seeThroughMax)}, smoothstep(${f(P.minDistance)}, ${f(P.minDistance + P.distControl)}, distance(vSrLol, uPlayerLol))), uSeeThrough);`);
    }
    fs = fs.replace('#include <dithering_fragment>', `#include <dithering_fragment>\nif (uFogOn > 0.5) { vec2 fuv = vec2((vSrFogXZ.x + uFogHalf) / (2.0 * uFogHalf), 1.0 - (vSrFogXZ.y + uFogHalf) / (2.0 * uFogHalf)); float fog = clamp(texture2D(uFogMap, fuv).a / ${f(typeof VISION_CONFIG !== 'undefined' ? VISION_CONFIG.fogOverlay.darkness : 0.75)}, 0.0, 1.0); vec4 ov = texture2D(uFowOverlay, ${infoUv}); gl_FragColor.rgb = mix(gl_FragColor.rgb, ov.rgb, ov.a * fog); }`);
    // 256차: 원작 FogOfWarProperties FadeStart -100 → FadeFinish -15000 - 바닥보다 아래로 내려간 맵 바깥(절벽 아래·먼 배경)은
    // 깊을수록 안개 덮개 색으로 덮인다(낭떠러지 아래가 남색 심연으로 사라지는 원작 모습).
    if (!brush) fs = fs.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n{ float dk = clamp((vSrY - (${f(SR_FOW_FADE.start)})) / (${f(SR_FOW_FADE.finish - SR_FOW_FADE.start)}), 0.0, 1.0); if (dk > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, texture2D(uFowOverlay, clamp(${infoUv}, 0.0, 1.0)).rgb, dk); }`);
    sh.fragmentShader = fs;
  };
}
function parseSrGeo(buf) {
  const dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'SRG2') throw new Error('SRG2 아님');
  const jl = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl)));
  const base = 8 + jl;
  const deq = (q, dim, min, step) => { const f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) { const d = i % dim; f[i] = min[d] + q[i] * step[d]; } return f; };
  return meta.groups.map((g) => ({ ...g,
    pos: deq(new Uint16Array(buf, base + g.posOff, g.nv * 3), 3, g.pMin, g.pStep),
    uv: deq(new Uint16Array(buf, base + g.uvOff, g.nv * 2), 2, g.uMin, g.uStep),
    idx: g.idx32 ? new Uint32Array(buf, base + g.idxOff, g.ni) : new Uint16Array(buf, base + g.idxOff, g.ni) }));
}
let srOriginalGeometry = null; // { group, meshes, loaded }
function loadSrOriginalGeometry(mapGroup, fogU, fogHook, onLoaded, onBrushLoaded) {
  if (typeof fetch !== 'function' || typeof document === 'undefined') return;
  const holder = new THREE.Group(); holder.name = 'srOriginalGeometry';
  holder.matrixAutoUpdate = false; holder.matrix.copy(srGeoMatrix());
  srOriginalGeometry = { group: holder, meshes: [], loaded: false, brushLoaded: false, riftLoaded: false, addGroups: null };
  const loader = new THREE.TextureLoader();
  const addGroups = srOriginalGeometry.addGroups = (groups) => {
    for (const g of groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
      geo.computeBoundingSphere();
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, alphaTest: g.brush ? 0 : (g.alpha ? (g.alphaTest || 0.3) : 0), transparent: !!g.brush });
      const rift = { t: { value: 0 }, dir: { value: 0 } };
      mat.onBeforeCompile = srGeoFogShader(fogU, !!g.brush, rift); mat.customProgramCacheKey = () => (g.brush ? 'srGeoBrush' : 'srGeoFog');
      // 257차: 원소 협곡 바닥(SRX_Blend_*_Ground)은 기본 바닥과 같은 높이에 겹쳐 그린다 - 깊이를 조금 당겨 위에 보이게
      if (g.blend) { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -4; }
      const tex = loader.load(SR_GEO_DIR + g.tex + '.webp', () => { mat.needsUpdate = true; });
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      if (typeof renderer !== 'undefined' && renderer && renderer.capabilities) tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      mat.map = tex;
      const mesh = new THREE.Mesh(geo, mat); mesh.name = 'srGeo:' + g.tex; mesh.userData.srGeoGround = !!g.ground;
      mesh.renderOrder = g.ground ? -1 : (g.brush ? 2 : 0); mesh.onBeforeRender = fogHook; mesh.userData.srGeoBrush = !!g.brush;
      // 257차: 원작 레이어 비트(base.mapgeo) - (layers & 지금 마스크)가 0이면 안 보인다
      mesh.userData.srLayers = g.layers == null ? 255 : g.layers; mesh.userData.srRift = rift;
      mesh.visible = (mesh.userData.srLayers & srRiftShift.mask) !== 0;
      holder.add(mesh); srOriginalGeometry.meshes.push(mesh);
    }
  };
  if (!srGeoShared.overlay) {
    const tl = new THREE.TextureLoader();
    // 원작 셰이더처럼 감마 공간 값 그대로 곱하고 섞는다(색 공간 변환 없이 읽는다)
    srGeoShared.overlay = tl.load(SR_GEO_DIR + 'fogofwaroverlay.png'); srGeoShared.grassTint = tl.load(SR_GEO_DIR + 'grasstint_srx.png');
    srGeoShared.overlay.flipY = false; srGeoShared.grassTint.flipY = false; // 그림 맨 위 줄 = 북쪽(v = 1 - z/14850)
  }
  const get = (f) => fetch(SR_GEO_DIR + f).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
  get('sr_geo.bin').then((buf) => {
    addGroups(parseSrGeo(buf));
    mapGroup.add(holder); srOriginalGeometry.loaded = true;
    if (onLoaded) onLoaded();
    // 풀(원작 sru_brush 메시)은 뒤이어 받는다. 받으면 247차 근사 풀숲(원뿔)을 숨긴다.
    return get('sr_geo_brush.bin').then((b) => { addGroups(parseSrGeo(b)); srOriginalGeometry.brushLoaded = true; if (onBrushLoaded) onBrushLoaded(); });
  }).then(() => { if (srRiftShift.element) srRiftShiftLoadGeo(); })
    .catch((e) => console.warn('[SR] 원작 지형 메시를 받지 못했다 - 근사 지형을 쓴다', e && e.message));
}

// ---------- 257차: 원소 협곡(Rift Shift) 화면 ----------
// 원작 map11.bin VisibilityFlagDefines: 비트 1 Fire(Infernal) 8초 · 2 earth(Mountain) 8초 · 3 Ocean 9초 · 4 CLOUD 4.5초 · 5 Hextech · 6 Chemtech.
// 원소 협곡이 되면 가시성 마스크가 1 << 비트가 되고(기본 비트 0은 빠진다), 지형 메시(base.mapgeo 레이어)·맵 배치 이펙트(vis)·
// 풀 색 지도(grasstint_srx_<원소>)·안개 덮개(fogofwaroverlay_srx_<원소>)가 바뀐다(MapSkins/Default mAlternateAssets).
const SR_RIFT_FLAGS = {
  fire: { bit: 1, sec: 8, art: 'infernal', noise: 'srx_firetest' },
  earth: { bit: 2, sec: 8, art: 'mountain', noise: 'srx_mountain_noise' },
  water: { bit: 3, sec: 9, art: 'ocean', noise: null },
  air: { bit: 4, sec: 4.5, art: 'cloud', noise: null },
  hextech: { bit: 5, sec: 0, art: 'hextech', noise: null },
  chemtech: { bit: 6, sec: 0, art: 'chemtech', noise: null },
};
const srRiftShift = { element: null, mask: 1, t: 0, sec: 0, active: [], pendingTex: null };
function srRiftShiftLoadGeo() {
  const o = srOriginalGeometry;
  if (!o || !o.addGroups || o.riftLoaded || o.riftLoading || typeof fetch !== 'function') return;
  o.riftLoading = true;
  fetch(SR_GEO_DIR + 'sr_geo_rift.bin').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((b) => { const before = o.meshes.length; o.addGroups(parseSrGeo(b)); o.riftLoaded = true; srRiftShiftApplyMeshes(o.meshes.slice(before)); })
    .catch((e) => console.warn('[SR] 원소 협곡 지형을 받지 못했다', e && e.message));
}
// 메시들을 지금 마스크에 맞춘다(전환 중이면 원작 노이즈로 나타나고/사라진다).
function srRiftShiftApplyMeshes(meshes) {
  const R = srRiftShift, F = R.element ? SR_RIFT_FLAGS[R.element] : null;
  const animate = F && F.noise && R.sec > 0 && R.t < R.sec;
  for (const m of meshes) {
    const want = (m.userData.srLayers & R.mask) !== 0, rf = m.userData.srRift;
    if (m.visible === want && !(rf && rf.dir.value)) continue;
    if (animate && rf) { m.visible = true; rf.dir.value = want ? 1 : -1; rf.t.value = R.sec ? R.t / R.sec : 1; m.userData.srWant = want; R.active.push(m); }
    else if (!F || !R.sec || R.t >= R.sec) { m.visible = want; if (rf) rf.dir.value = 0; }
    else { m.userData.srWant = want; R.active.push(m); } // 노이즈가 없는 원소: 전환 시간이 끝날 때 바꾼다
  }
}
function srRiftShiftVisuals(element) {
  const R = srRiftShift, F = element ? SR_RIFT_FLAGS[element] : null;
  R.element = F ? element : null; R.mask = F ? (1 << F.bit) : 1; R.sec = F ? F.sec : 0; R.t = 0;
  for (const m of R.active) { const rf = m.userData.srRift; if (rf) rf.dir.value = 0; m.visible = (m.userData.srLayers & R.mask) !== 0; }
  R.active = [];
  if (typeof srMapVfxSetMask === 'function') srMapVfxSetMask(R.mask);
  if (typeof THREE === 'undefined' || typeof document === 'undefined') return;
  const tl = new THREE.TextureLoader();
  if (F && F.noise) { const nt = tl.load(SR_GEO_DIR + F.noise + '.webp'); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; srGeoShared.riftNoise.value = nt; }
  // 풀 색 지도·안개 덮개: 원소 그림을 받아 두고 전환이 끝나면 바꾼다(원작 전환 시간)
  const art = F ? '_srx_' + F.art : '';
  const ov = tl.load(SR_GEO_DIR + 'fogofwaroverlay' + art + '.png'), gt = tl.load(SR_GEO_DIR + (F ? 'grasstint' + art : 'grasstint_srx') + '.png');
  ov.flipY = false; gt.flipY = false;
  R.pendingTex = { ov, gt };
  if (!R.sec) srRiftShiftFinishTex();
  if (srOriginalGeometry) {
    srRiftShiftApplyMeshes(srOriginalGeometry.meshes);
    if (F) srRiftShiftLoadGeo();
  }
}
function srRiftShiftFinishTex() {
  const R = srRiftShift; if (!R.pendingTex) return;
  srGeoShared.overlay = srGeoShared.overlayU.value = R.pendingTex.ov; srGeoShared.grassTint = srGeoShared.grassTintU.value = R.pendingTex.gt;
  R.pendingTex = null;
}
function srRiftShiftTick(dt) {
  const R = srRiftShift; if (!R.element || R.t >= R.sec) return;
  R.t = Math.min(R.sec, R.t + dt); const k = R.sec ? R.t / R.sec : 1;
  for (const m of R.active) { const rf = m.userData.srRift; if (rf && rf.dir.value) rf.t.value = k; }
  if (R.t >= R.sec) {
    for (const m of R.active) { const rf = m.userData.srRift; if (rf) rf.dir.value = 0; m.visible = !!m.userData.srWant; }
    R.active = []; srRiftShiftFinishTex();
  }
}

function createSummonersRiftMap(scene) {
  let g = createSrNavGrid(SR_NAV);
  const L = lolRangeToWorld(1);
  const group = new THREE.Group(); group.name = 'summonersRift';
  // 지형: 격자 꼭짓점마다 높이(걸을 수 있는 칸에 닿으면 0, 벽 안쪽으로 갈수록 높아진다). 평면 UV로 바닥 텍스처를 입힌다.
  const WALL_H = lolRangeToWorld(260); // 250차: 옆면에 원작 절벽 그림을 입히므로 원작처럼 높고 가파르게
  const { cx, cy, cell } = g;
  // 250차: 높이 격자는 이동 격자의 2배로 촘촘하게(25 LoL) 하고, 걸을 수 없는 정도를 넓게 흐려 매끈한 비탈로 세운다.
  // 예전(50 LoL 칸마다 0 → 240 한 번에)은 벽 가장자리가 계단처럼 각지고, 위에서 본 바닥 그림이 가파른 옆면에 늘어나 붙었다.
  const SUB = 2, fc = cell / SUB, gx = cx * SUB, gz = cy * SUB;
  const vx = gx + 1, vz = gz + 1;
  const pos = new Float32Array(vx * vz * 3), uv = new Float32Array(vx * vz * 2);
  const cellWall = (c, r) => {
    if (c < 0 || r < 0 || c >= cx || r >= cy) return 1;
    const i = r * cx + c; return g.walk[i] ? 0 : Math.min(1, 0.6 + 0.2 * g.depth[i]);
  };
  let fWall = new Float32Array(vx * vz);
  for (let r = 0; r < vz; r++) for (let c = 0; c < vx; c++) {
    // 꼭짓점 위치의 칸 값(칸 가운데 기준 쌍선형)
    const u = c / SUB - 0.5, v = r / SUB - 0.5, c0 = Math.floor(u), r0 = Math.floor(v), tu = u - c0, tv = v - r0;
    fWall[r * vx + c] = (cellWall(c0, r0) * (1 - tu) + cellWall(c0 + 1, r0) * tu) * (1 - tv) + (cellWall(c0, r0 + 1) * (1 - tu) + cellWall(c0 + 1, r0 + 1) * tu) * tv;
  }
  { const tmp = new Float32Array(fWall.length);
    for (let pass = 0; pass < 3; pass++) {
      for (let r = 0; r < vz; r++) for (let c = 0; c < vx; c++) { // 가로
        const k = r * vx + c; tmp[k] = (fWall[k] * 2 + fWall[k - (c > 0 ? 1 : 0)] + fWall[k + (c < vx - 1 ? 1 : 0)]) / 4;
      }
      for (let r = 0; r < vz; r++) for (let c = 0; c < vx; c++) { // 세로
        const k = r * vx + c; fWall[k] = (tmp[k] * 2 + tmp[k - (r > 0 ? vx : 0)] + tmp[k + (r < vz - 1 ? vx : 0)]) / 4;
      }
    } }
  const GI = SR_GROUND_IMAGE_LOL; // 249차: 원작 바닥 그림 좌표(그림 위 = LoL +z)
  for (let r = 0; r < vz; r++) for (let c = 0; c < vx; c++) {
    const k = r * vx + c, lx = g.minX + c * fc, lz = g.minZ + r * fc;
    const t = Math.max(0, Math.min(1, (fWall[k] - 0.42) / 0.3));
    const h = WALL_H * t * t * (3 - 2 * t);
    const w = srLolToWorld([lx, lz]);
    pos[k * 3] = w.x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = w.z;
    uv[k * 2] = (lx - GI.x0) / (GI.x1 - GI.x0); uv[k * 2 + 1] = (lz - GI.z0) / (GI.z1 - GI.z0);
  }
  const idx = new Uint32Array(gx * gz * 6); let ii = 0;
  for (let r = 0; r < gz; r++) for (let c = 0; c < gx; c++) {
    const a = r * vx + c, b = a + 1, d2 = a + vx, e = d2 + 1;
    idx[ii++] = a; idx[ii++] = e; idx[ii++] = b; idx[ii++] = a; idx[ii++] = d2; idx[ii++] = e;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  // 삼각형 감기 방향이 좌표 변환(거울)에 따라 뒤집힐 수 있다 - 법선이 아래를 보면 뒤집는다.
  { const nrm = geo.attributes.normal; let up = 0; for (let i = 0; i < nrm.count; i += 97) up += nrm.getY(i); if (up < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } geo.index.needsUpdate = true; geo.computeVertexNormals(); } }
  // 250차: 벽 옆면 그늘 - 기울기만큼 어둡게(바닥 그림이 옆면에 늘어나 보이는 것을 가린다)
  { const nrm = geo.attributes.normal, col = new Float32Array(nrm.count * 3);
    for (let i = 0; i < nrm.count; i++) { const s2 = Math.max(0, Math.min(1, (1 - Math.abs(nrm.getY(i))) * 1.6)); const v = 1 - 0.3 * s2; col[i * 3] = v; col[i * 3 + 1] = v; col[i * 3 + 2] = v * 1.02; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  const painted = srPaintGround(g, 4); // 미니맵 예비 그림(원작 바닥 그림을 받기 전)
  // 249차: 지형은 원작 협곡 바닥 그림 한 장(4095px)을 입힌다 - 예전엔 격자로 칠한 색 + 무늬 겹치기라 원작과 이질감이 컸다.
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x3a4f2c, roughness: 0.95, metalness: 0, vertexColors: true });
  if (typeof document !== 'undefined' && THREE.TextureLoader) {
    const onTex = (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      if (typeof renderer !== 'undefined' && renderer && renderer.capabilities) tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      groundMat.map = tex; groundMat.color.setHex(0xffffff); groundMat.needsUpdate = true; groundMat.userData.textureSource = tex.image && tex.image.src;
    };
    new THREE.TextureLoader().load(SR_GROUND_TEXTURE_URL, onTex, undefined, () => console.warn('[SR] 바닥 그림을 받지 못했다 - 단색 바닥'));
  }
  // 250차: 시야 안개를 지형 셰이더에서 칠한다 - 안개 평면(높이 0)은 솟은 벽에 가려 벽 밑동을 따라 각진 경계가 생기고 벽은 안개를 안 받았다.
  // 250차: 가파른 면(벽 옆면)은 원작 절벽 그림(sr_cliff)을 가로는 벽을 따라, 세로는 높이로 붙인다(위에서 찍은 바닥 그림이 옆면에 늘어나지 않게).
  const fogU = { uFogMap: { value: null }, uFogHalf: { value: 1 }, uFogOn: { value: 0 }, uCliff: { value: null }, uCliffOn: { value: 0 }, uCliffU: { value: lolRangeToWorld(520) }, uWallH: { value: WALL_H } };
  if (typeof document !== 'undefined' && THREE.TextureLoader) new THREE.TextureLoader().load(SR_CLIFF_TEXTURE_URL, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping; fogU.uCliff.value = tex; fogU.uCliffOn.value = 1;
  });
  groundMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fogU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSrFogXZ; varying vec3 vSrWP; varying vec3 vSrWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSrWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vSrFogXZ = vSrWP.xz; vSrWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSrFogXZ; varying vec3 vSrWP; varying vec3 vSrWN;\nuniform sampler2D uFogMap; uniform float uFogHalf; uniform float uFogOn;\nuniform sampler2D uCliff; uniform float uCliffOn; uniform float uCliffU; uniform float uWallH;')
      .replace('#include <map_fragment>', `#include <map_fragment>
if (uCliffOn > 0.5) {
  vec3 n = normalize(vSrWN);
  float steep = smoothstep(0.18, 0.5, 1.0 - n.y);
  if (steep > 0.0) {
    float v = 1.0 - clamp(vSrWP.y / uWallH, 0.0, 1.0);
    vec3 cx = texture2D(uCliff, vec2(vSrWP.z / uCliffU, v)).rgb;
    vec3 cz = texture2D(uCliff, vec2(vSrWP.x / uCliffU, v)).rgb;
    float bx = abs(n.x), bz = abs(n.z); vec3 cliff = (cx * bx + cz * bz) / max(1e-3, bx + bz);
    diffuseColor.rgb = mix(diffuseColor.rgb, cliff, steep);
  }
}`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (uFogOn > 0.5) { vec2 fuv = vec2((vSrFogXZ.x + uFogHalf) / (2.0 * uFogHalf), 1.0 - (vSrFogXZ.y + uFogHalf) / (2.0 * uFogHalf)); gl_FragColor.rgb *= 1.0 - texture2D(uFogMap, fuv).a; }');
  };
  groundMat.customProgramCacheKey = () => 'srTerrainFogCliff';
  const ground = new THREE.Mesh(geo, groundMat); ground.receiveShadow = true; ground.name = 'srTerrain';
  const srFogHook = () => {
    const vs = typeof visionSystem !== 'undefined' ? visionSystem : null;
    const fm = vs && vs._fogMesh;
    if (!fm || !vs._fogTexture) { fogU.uFogOn.value = 0; return; }
    fm.material.visible = false; // 협곡에서는 평면 대신 지형이 안개를 칠한다
    fogU.uFogMap.value = vs._fogTexture; fogU.uFogHalf.value = vs._worldHalf;
    fogU.uFogOn.value = fm.visible ? 1 : 0;
  };
  ground.onBeforeRender = srFogHook;
  group.add(ground);
  // 251차: 원작 지형 메시(base.mapgeo의 바닥·벽·절벽·맵 바깥 배경)를 받으면 근사 지형 대신 그린다.
  loadSrOriginalGeometry(group, fogU, srFogHook, () => {
    ground.visible = false; outer.visible = false;
    // 256차: 맵 바깥 원작 배경(periph·bk_distant_horizon, 최대 약 4만 LoL 밖·1.2만 아래)이 거리 안개(기본 90~250)와 카메라 끝(300)에
    // 잘려 어둡게 묻혔다. 원작에는 거리 안개가 없으므로 협곡 원작 지형을 받으면 끄고, 카메라 끝을 배경 끝까지 늘린다.
    scene.fog = null; scene.background = new THREE.Color(SR_FOW_FADE.voidColor);
    if (typeof camera !== 'undefined' && camera && camera.far < 700) { camera.far = 700; camera.updateProjectionMatrix(); }
  },
    () => { if (typeof brushSystem !== 'undefined' && brushSystem) for (const b of brushSystem.brushes) if (b.group && b.cellComp != null) b.group.visible = false; });
  // 격자 밖(맵 바깥) 어두운 바닥
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(lolRangeToWorld(60000), lolRangeToWorld(60000)), new THREE.MeshStandardMaterial({ color: 0x1d2a17, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; group.add(outer);
  // 250차: 강물 반투명 판(강 칸 50 LoL 네모)을 뺐다 - 원작 바닥 그림에 강이 이미 그려져 있고, 칸 모양 가장자리가 계단처럼 보였다.
  // 252차: 분수 자리에 그리던 팀 색 원(지어낸 표시)을 뺐다 - 원작 우물 단상 메시가 그대로 나온다.
  scene.add(group);

  const toLol = (p) => srWorldToLol(p);
  function clampPosition(p) {
    const [x, z] = toLol(p); const [cxl, czl] = g.clampLol(x, z);
    if (cxl !== x || czl !== z) { const w = srLolToWorld([cxl, czl]); p.x = w.x; p.z = w.z; }
    return p;
  }
  function isInsidePlayableArea(p) { const [x, z] = toLol(p); return g.isWalkableLol(x, z); }
  function lineWalkable(a, b) { const [ax, az] = toLol(a), [bx, bz] = toLol(b); return g.lineWalkableLol(ax, az, bx, bz); }
  // 길찾기: 월드 좌표 경유점 목록(도착점 포함). 직선으로 갈 수 있으면 [도착점].
  function findPath(a, b) {
    const [ax, az] = toLol(a), [bx, bz] = toLol(b);
    const lp = g.findPathLol(ax, az, bx, bz);
    return lp ? lp.map((q) => srLolToWorld(q)) : null;
  }
  function grassComponentAt(p) { const [x, z] = toLol(p); const i = g.cellOfLol(x, z); return i >= 0 ? g.grassComp[i] : -1; }
  // 미니맵: 격자를 원작 축 그대로 그린 작은 그림 + 그 네 귀퉁이의 월드 위치
  const minimap = painted ? { canvas: painted.small, cornerTL: srLolToWorld([g.minX, g.minZ + cy * cell]), cornerBR: srLolToWorld([g.minX + cx * cell, g.minZ]) } : null;
  // 원작 미니맵은 LoL 0~14850 전체를 그린다 - 축척을 그 범위에 맞춘다(그림을 받기 전 격자 그림은 같은 범위로 늘려 그린다)
  if (minimap) { minimap.cornerTL = srLolToWorld([0, SR_INFO_SIZE_LOL]); minimap.cornerBR = srLolToWorld([SR_INFO_SIZE_LOL, 0]); }
  // 257차: 미니맵 바탕 = 원작 미니맵 그림(map11.bin MinimapBackgroundConfig 2dlevelminimap_base_baron1, mSize 14850 - LoL (0,0)~(14850,14850),
  // 그림 위쪽 = 북쪽). 원소 협곡이 되면 원소 그림(2dlevelminimap_<원소>_baron1)으로 바꾼다.
  function setMinimapArt(name) {
    if (!minimap || typeof Image === 'undefined') return;
    const img = new Image();
    img.onload = () => { minimap.canvas = img; minimap.cornerTL = srLolToWorld([0, SR_INFO_SIZE_LOL]); minimap.cornerBR = srLolToWorld([SR_INFO_SIZE_LOL, 0]); };
    img.src = SR_GEO_DIR + '2dlevelminimap_' + name + '_baron1.png';
  }
  setMinimapArt('base');
  const ext = lolRangeToWorld(cx * cell) * 0.75;
  // 257차: 원소 협곡(Rift Shift) - 원작 map11.bin MapNavGridOverlays의 원소별 .ngrid_overlay를 이동 격자에 덮어쓴다.
  // 판정 함수들은 g를 그때그때 읽으므로 g만 바꾸면 이동·길찾기·풀숲이 바뀐다. 풀숲은 brushSystem이 다시 만든다.
  function applyRiftShift(element) {
    const ov = element && typeof SR_NAV_OVERLAYS !== 'undefined' ? SR_NAV_OVERLAYS[element] || null : null;
    if ((map.riftShiftElement || null) === (element || null)) return false;
    g = createSrNavGrid(SR_NAV, ov); map.nav = g; map.riftShiftElement = element || null;
    if (typeof brushSystem !== 'undefined' && brushSystem && brushSystem._cellBrushMap === map) { brushSystem.clear(); brushSystem.addCellBrushes(map); }
    if (typeof srRiftShiftVisuals === 'function') srRiftShiftVisuals(element || null);
    const F = element ? SR_RIFT_FLAGS[element] : null;
    setMinimapArt(F && F.art !== 'chemtech' ? F.art : 'base');
    return true;
  }
  const map = {
    id: 'sr', group, scale: 1, lengthScale: 1, texturedMaterials: { groundMat }, nav: g,
    laneMinX: -ext, laneMaxX: ext, laneMinZ: -ext, laneMaxZ: ext,
    spawnBlue: srLolToWorld(SR_SPAWN_LOL.BLUE), spawnRed: srLolToWorld(SR_SPAWN_LOL.RED),
    cameraBoundsLol: { minX: 300, maxX: 14400, minY: 520, maxY: 14765 }, // 250차: 원작 map11.bin mGroups/Camera 상수
    blueNexus: null, redNexus: null, blueTurret: null, redTurret: null,
    pathBlueToRed: SR_MINION_PATHS_LOL.C.map((q) => srLolToWorld(q)), pathRedToBlue: SR_MINION_PATHS_LOL.C.slice().reverse().map((q) => srLolToWorld(q)),
    clampPosition, isInsidePlayableArea, lineWalkable, findPath, grassComponentAt, minimap, cameraYaw: Math.PI * 1.25,
    updateSnow(dt, focus) { srRiftShiftTick(dt); if (typeof srMapVfxUpdate === 'function') srMapVfxUpdate(dt, focus); if (typeof sr26FaeHgUpdate === 'function') sr26FaeHgUpdate(dt, focus); }, // 258차: 페이라이트·귀환 신속 // 252차: 맵 배치 원작 이펙트
    applyRiftShift, riftShiftElement: null,
  };
  return map;
}

// 라인별 미니언 경로(월드). 빨강은 파랑 경로를 거꾸로 걷는다.
let _srLanePathCache = null;
function getSrMinionLanePath(team, lane) {
  if (!_srLanePathCache) {
    _srLanePathCache = { BLUE: {}, RED: {} };
    for (const k of SR_LANES) {
      const pts = SR_MINION_PATHS_LOL[k].map((q) => srLolToWorld(q));
      _srLanePathCache.BLUE[k] = pts;
      _srLanePathCache.RED[k] = pts.slice().reverse().map((v) => v.clone());
    }
  }
  return _srLanePathCache[team === 'RED' ? 'RED' : 'BLUE'][lane || 'C'];
}

// 구조물 배치(칼바람 spawnHowlingAbyssStructures와 같은 시점 - 첫 챔피언 로드 때 한 번).
// 포탑 종류: 외곽 OUTER1, 내부 OUTER2(원작 "Inner turret"), 억제기 포탑 INHIBITOR, 넥서스 포탑 NEXUS_TWIN, 분수 NEXUS_WELL.
// 협곡 능력치는 turret_system.js의 SR_TURRET_DATA(PC 위키 Turret - Summoner's Rift)를 쓴다. 각 구조물에 lane을 달아 보호
// 순서를 라인별로 판정한다(isStructureProtected).
function spawnSummonersRiftStructures() {
  const R = SR_STRUCTURE_RADIUS_LOL;
  const asTurret = (t, lane) => { t.radius = t.collisionRadius = lolRangeToWorld(R.turret); t.selectionRadius = t.radius * 1.3; t.lane = lane; return t; };
  for (const team of ['BLUE', 'RED']) {
    const s = SR_STRUCTURES_LOL[team];
    for (const lane of SR_LANES) {
      const l = s.lanes[lane];
      turrets.push(asTurret(createTurret(TURRET_TYPE.OUTER1, srLolToWorld(l.outer), team), lane));
      turrets.push(asTurret(createTurret(TURRET_TYPE.OUTER2, srLolToWorld(l.inner), team), lane));
      turrets.push(asTurret(createTurret(TURRET_TYPE.INHIBITOR, srLolToWorld(l.inhibTurret), team), lane));
      const inh = createInhibitorBuilding(srLolToWorld(l.inhibitor), team, lolRangeToWorld(R.inhibitor)); inh.lane = lane;
      inhibitorBuildings.push(inh);
    }
    for (const nt of s.nexusTurrets) turrets.push(asTurret(createTurret(TURRET_TYPE.NEXUS_TWIN, srLolToWorld(nt), team), null));
    turrets.push(createTurret(TURRET_TYPE.NEXUS_WELL, srLolToWorld(s.fountain), team));
    nexusBuildings.push(createNexusBuilding(srLolToWorld(s.nexus), team, lolRangeToWorld(R.nexus)));
  }
  if (typeof spawnSrFountainProps === 'function') spawnSrFountainProps(); // 249차
  return true;
}
