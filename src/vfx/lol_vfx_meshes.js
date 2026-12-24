/* lol_vfx_meshes.js — 107차: 메시 입자(VfxPrimitiveMesh)의 근사 모양
 * 원작 메시(.scb)는 CommunityDragon 등 공개 자료에 없다(텍스처·정의만 공개). 그래서 메시 이름마다 모양을 만들어 둔다.
 * 크기는 원작 정의의 birthScale0·scale0와 공식 스킬 영상에서 보이는 크기를 맞춰 정했다(LoL 단위, Y 위, +Z 앞).
 * 모양 = 격자(rows × cols 칸): pos·uv는 (rows+1)×(cols+1)개, 칸마다 쿼드 하나로 그린다.
 * 원작과 같은 것: 텍스처·색·UV 흐름·침식·크기 변화(정의 그대로). 다른 것: 메시의 실제 굴곡.
 */
// o.a(선택): 꼭짓점 알파 - 원작 .scb에 있는 꼭짓점 색의 알파를 흉내 낸다(가장자리를 부드럽게 사라지게)
function _lolMeshGrid(rows, cols, fn) {
  const pos = [], uv = [], alpha = [];
  let hasA = false;
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const o = fn(c / cols, r / rows); pos.push(o.p); uv.push(o.uv); alpha.push(o.a ?? 1); if (o.a != null) hasA = true; }
  return { rows, cols, pos, uv, alpha: hasA ? alpha : null };
}
const _lolDeg = Math.PI / 180;
// 바닥 판(XZ), u = x, v = z(앞이 v 0)
const lolMeshPlane = (hx, hz, z0 = -hz) => _lolMeshGrid(1, 1, (a, b) => ({ p: [-hx + 2 * hx * a, 0, z0 + (hz - z0) * (1 - b)], uv: [a, b] }));
// 부채꼴 띠(XZ): 각도 a0→a1(0 = +Z 앞, 도), 반지름 rIn→rOut, u = 각도 방향, v = 바깥 0 → 안 1
const lolMeshBand = (rIn, rOut, a0, a1, segs = 24, y = 0) => _lolMeshGrid(1, segs, (a, b) => {
  const ang = (a0 + (a1 - a0) * a) * _lolDeg, r = rOut + (rIn - rOut) * b;
  return { p: [Math.sin(ang) * r, y, Math.cos(ang) * r], uv: [a, b] };
});
// 원판(XZ): planar면 u·v = 평면 좌표, polar면 u = 각도, v = 중심 0 → 가장자리 1, twist는 나선(바깥으로 갈수록 각도 이동, 바퀴 수)
const lolMeshDisc = (R, segs = 32, rings = 6, mode = 'planar', bump = 0, twist = 0) => _lolMeshGrid(rings, segs, (a, b) => {
  const ang = a * Math.PI * 2, r = R * b, y = bump ? bump * Math.sin(ang * 6) * Math.sin(b * Math.PI) : 0;
  const x = Math.sin(ang) * r, z = Math.cos(ang) * r;
  return { p: [x, y, z], uv: mode === 'polar' ? [a + twist * b, b] : [0.5 + x / (2 * R), 0.5 - z / (2 * R)] };
});
// 가장자리가 사라지는 원판(XZ): u = 둘레, v = 중심 0 → 가장자리 1(세로로 긴 물결 텍스처를 중심에서 바깥으로), 알파 1 → 가장자리 0
const lolMeshSoftDisc = (R, segs = 40, rings = 8) => _lolMeshGrid(rings, segs, (a, b) => {
  const ang = a * Math.PI * 2, r = R * b;
  return { p: [Math.sin(ang) * r, 0, Math.cos(ang) * r], uv: [a, b], a: Math.max(0, 1 - b * b) };
});
// 원뿔대 벽: 아래 반지름 r0(y = 0) → 위 r1(y = h), u = 둘레, v = 위 0 → 아래 1
const lolMeshFrustum = (r0, r1, h, segs = 32) => _lolMeshGrid(1, segs, (a, b) => {
  const ang = a * Math.PI * 2, r = r1 + (r0 - r1) * b, y = h * (1 - b);
  return { p: [Math.sin(ang) * r, y, Math.cos(ang) * r], uv: [a, b] };
});
// 반구 껍질(+Z를 향함): u = 가로, v = 세로
const lolMeshShell = (R, segs = 16) => _lolMeshGrid(segs, segs, (a, b) => {
  const th = (a - 0.5) * Math.PI, ph = (b - 0.5) * Math.PI;
  return { p: [Math.sin(th) * Math.cos(ph) * R, Math.sin(-ph) * R * 0.6 + R * 0.5, Math.cos(th) * Math.cos(ph) * R], uv: [a, b] };
});
// 구(UV 구): 반지름 R, 중심 높이 y0 - u = 둘레, v = 위 0 → 아래 1
const lolMeshSphere = (R, segs = 24, rings = 12, y0 = 0) => _lolMeshGrid(rings, segs, (a, b) => {
  const th = a * Math.PI * 2, ph = b * Math.PI;
  return { p: [Math.sin(th) * Math.sin(ph) * R, y0 + Math.cos(ph) * R, Math.cos(th) * Math.sin(ph) * R], uv: [a, b] };
});
// 고리 판(XZ): 안 반지름 rIn → 바깥 rOut, 물결 bump, u = 둘레, v = 바깥 0 → 안 1
const lolMeshRing = (rIn, rOut, segs = 48, bump = 0) => _lolMeshGrid(4, segs, (a, b) => {
  const ang = a * Math.PI * 2, r = rOut + (rIn - rOut) * b, y = bump ? bump * Math.sin(ang * 8) * Math.sin(b * Math.PI) : 0;
  return { p: [Math.sin(ang) * r, y, Math.cos(ang) * r], uv: [a, b], a: Math.sin(b * Math.PI) }; // 안·바깥 가장자리는 투명
});
// 도넛(토러스): 큰 반지름 R, 관 반지름 r
const lolMeshTorus = (R, r, segs = 32, tube = 8) => _lolMeshGrid(tube, segs, (a, b) => {
  const u = a * Math.PI * 2, v = b * Math.PI * 2, k = R + r * Math.cos(v);
  return { p: [Math.sin(u) * k, r * Math.sin(v), Math.cos(u) * k], uv: [a, b] };
});

// 111차: 단면을 따라 늘인 기둥(검 날·손잡이처럼 위아래로 긴 조각). secs = [[y, 반폭 x, 반두께 z], ...](위 → 아래),
// 단면은 마름모(양 날 + 앞뒤 등줄기) - u는 왼날 u0 → 등줄기 (u0+u1)/2 → 오른날 u1(앞), 뒤는 거울. v는 v0(첫 단면) → v1(끝 단면).
// box면 단면이 직사각형(손잡이·코등이). axis 'x'면 Y 대신 X 방향으로 늘인다(가로로 누운 검).
// 둥근 창 고리(노틸러스 W): 반지름 R 둘레에 바깥을 보는 세운 정사각 판 n장(반폭 h), 가운데 높이 0. 판마다 uv 0~1.
function lolMeshPortholes(n, R, h) {
  const pos = [], uv = [];
  for (let k = 0; k < n; k++) {
    const ang = (k / n) * Math.PI * 2, cx = Math.sin(ang) * R, cz = Math.cos(ang) * R, tx = Math.cos(ang), tz = -Math.sin(ang);
    const L = [cx - tx * h, cz - tz * h], Rr = [cx + tx * h, cz + tz * h];
    const cols = k === 0 ? [[L, 0], [Rr, 1]] : [[L, 1], [L, 0], [Rr, 1]];
    for (const [[x, z], u] of cols) { pos.push([x, -h, z]); uv.push([u, 1]); }
  }
  const top = pos.map(([x, , z]) => [x, h, z]), utop = uv.map(([u]) => [u, 0]);
  return { rows: 1, cols: pos.length - 1, pos: pos.concat(top), uv: uv.concat(utop), alpha: null };
}
function lolMeshPrism(secs, u0, u1, v0, v1, box = false, axis = 'y', flip = false) {
  const rows = secs.length - 1, cols = 4, pos = [], uv = [], um = (u0 + u1) / 2;
  const y0 = secs[0][0], y1 = secs[rows][0];
  for (const [y, hx, hz] of secs) {
    const ring = box ? [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz], [-hx, hz]] : [[-hx, 0], [0, hz], [hx, 0], [0, -hz], [-hx, 0]];
    const us = box ? [u0, u1, u0, u1, u0] : [u0, um, u1, um, u0];
    const v = v0 + (v1 - v0) * (y1 === y0 ? 0 : (y - y0) / (y1 - y0));
    if (!flip) { ring.reverse(); us.reverse(); } // 면이 바깥을 보게(뒷면 가리기를 쓸 때 앞면 = 바깥). 뒤집힌 배치(flip)는 이미 반대
    ring.forEach(([x, z], k) => { pos.push(axis === 'x' ? [y, x, z] : [x, y, z]); uv.push([us[k], v]); });
  }
  return { rows, cols, pos, uv, alpha: null };
}
// 쉔 영혼의 검(원작 Shen_base_P_sword.scb 근사): 원점 = 장식부 아래, 날은 아래(-Y)로 83, 손잡이·머리는 위로 35.
// 크기(공식 영상 R1·Q1에서 잼): 원작 정의대로 190 높이에 ×1.445로 그리면 머리 끝 ≈ 240(원작 손잡이 빛 pointglow 230~240),
// 칼끝 ≈ 70(영상에서 바닥 고리 위로 떠 있다). 길이 : 날 폭 ≈ 6, 검 길이 ≈ 옆 챔피언 키의 0.85.
// 공식 영상에서 위에서부터 왕관 모양 머리 → 짧은 손잡이 → 소용돌이 무늬가 있는 넓은 장식부 → 날(끝 가까이 둥근 문양)이다.
// UV는 원작 텍스처 Shen_base_P_swords(512²)의 조각 자리: 머리 구슬 u 0.53~0.625·v 0.03~0.125, 손잡이 u 0.445~0.555·v 0.125~0.47,
// 소용돌이 장식 u 0.2~0.46·v 0.01~0.2, 날 u 0.555~0.79·v 0.11(밑동)~0.99(끝).
// sign = -1이면 날이 위로(쥔 칼), axis 'x'면 날이 +X로.
function lolMeshShenSword(sign = 1, axis = 'y', hiltOnly = false, k = 1) {
  const f = (secs) => secs.map(([y, a, b]) => [y * sign * k, a * k, b * k]);
  const flip = (sign < 0) !== (axis === 'x'); // 거울 배치(y 뒤집기·x↔y 바꾸기)가 홀수 번이면 면 방향이 뒤집힌다
  const parts = [
    lolMeshPrism(f([[35, 0.4, 0.4], [31, 4, 2.5], [27, 5, 3]]), 0.45, 0.55, 0.14, 0.2, false, axis, flip), // 머리(왕관) - 손잡이 조각 윗부분(파란 고리 무늬)
    lolMeshPrism(f([[27, 3, 3], [21, 3, 3]]), 0.445, 0.555, 0.125, 0.47, true, axis, flip), // 손잡이
    lolMeshPrism(f([[21, 11, 3.2], [12, 12, 3.2], [0, 10, 3]]), 0.2, 0.46, 0.01, 0.2, true, axis, flip), // 소용돌이 장식부
  ];
  if (!hiltOnly) parts.push(lolMeshPrism(f([[-1, 9.5, 2.2], [-55, 10, 2.2], [-71, 9, 2], [-78, 5.5, 1.6], [-83, 0.4, 0.4]]), 0.555, 0.79, 0.11, 0.99, false, axis, flip)); // 날
  return { parts, closed: true };
}


// 113차: 원작 메시(CommunityDragon OBJ → lol_vfx_mesh_data.js)를 삼각형 모양으로. k=[x,y,z] 배율, rotY=Y축 회전(도)
// 220차: 모데카이저 E 손(공식 E1 0.4~0.7초). 손바닥은 원작 손 메시(원래 Y 10~24), 손가락 넷과 엄지는 끝이 가늘어지는 띠로 붙인다.
//   원작 메시의 손가락은 물갈퀴처럼 붙어 있어 장갑처럼 보였고, 손가락을 길게 늘인 것은 기괴했다 - 길이는 손바닥과 비슷하게(보통 손 비율).
//   curl(0~1): 손가락이 위(+Y)로 들려 손바닥 쪽(+Z)으로 감긴다 - 0 바닥에 편 손(0.4초), 0.55 대상을 움켜쥐는 손(0.6초), 1 쥔 주먹(0.7초, 끌어옴)
// 222차: lift(0~1) - 손목(손바닥 모데카이저 쪽 끝)을 축으로 손 전체를 일으켜 세운다(최대 55°). 솟아오르는 손(0.18~0.31초)과
//   움켜쥐는 손(0.31~0.45초)을 여러 단계 메시로 이어 붙여 손이 한 동작으로 솟고 말린다(우리 방식). 조금만 세운다(≤ 11° - 더 세우면 손이 떠 보였다) - 솟음은 높이(웅덩이 아래 → 위)로.
function _mordeEHand(name, inner, curl = 0, lift = 0) {
  const KN = 10, m = lolMeshFromData(name, [9, 12, 12], 90, 0, 90, 24, KN); if (!m) return null;
  const d = LOL_VFX_MESH_DATA[name], n = d[0];
  let x0 = Infinity, x1 = -Infinity, zs = 0, zc = 0;
  for (let i = 0; i < n; i++) { const ry = d[2 + i * 3] / 10; if (ry >= KN && ry <= KN + 2) { const p = m.pos[i]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); zs += p[2]; zc++; } }
  const kz = zc ? zs / zc : 0, sh = inner ? 0.7 : 1; // 손가락 뿌리 줄(Z) / 속(inner)은 가늘게
  const fingers = [ // [뿌리 위치 0~1(x0→x1), 각도(도, -Z 기준 +는 +X 쪽), 길이, 뿌리 폭] - 손바닥 길이(≈170)와 비슷한 보통 손
    [0.12, -9, 150, 40], [0.38, -3, 180, 42], [0.62, 3, 172, 42], [0.86, 9, 140, 38],
  ];
  const pos = m.pos.slice(), uv = m.uv.slice(), idx = Array.from(m.idx);
  // 223차: 손가락이 한 줄로 고르게 휘어 촉수처럼 보였다 - 마디(뿌리·가운데·끝)에서 꺾이고, 마디가 살짝 도톰하고, 손끝은 둥글다.
  //   joints: [[위치 0~1, curl 1일 때 꺾임(도)], ...] - 꺾임은 마디 앞뒤 짧은 구간(±0.05)에서 부드럽게 나눠 접는다.
  const FINGER_JOINTS = [[0.02, 55], [0.5, 95], [0.78, 60]], THUMB_JOINTS = [[0.05, 30], [0.55, 70]];
  const tube = (bx, bz, ang, len, w, joints = FINGER_JOINTS) => {
    const N = 18, R = 8, a = ang * _lolDeg, step = len / N, hx = Math.sin(a), hz = -Math.cos(a), sx = -hz, sz = hx, base = pos.length;
    const bend = (t) => { let th = 0; for (const [jp, jd] of joints) { const k = Math.max(0, Math.min(1, (t - jp + 0.05) / 0.1)); th += curl * jd * _lolDeg * k * k * (3 - 2 * k); } return th; };
    let cx = bx, cy = 0, cz = bz, fx = hx, fy = 0, fz = hz, ux = 0, uy = 1, uz = 0, rEnd = 0;
    const ring = (r, ox, oy, oz) => { for (let k = 0; k < R; k++) { const ph = k / R * Math.PI * 2, c = Math.cos(ph) * r, v = Math.sin(ph) * r * 0.85; pos.push([ox + sx * c + ux * v, oy + uy * v, oz + sz * c + uz * v]); uv.push([0.5, 0.5]); } };
    const link = (i) => { for (let k = 0; k < R; k++) { const a0 = base + (i - 1) * R + k, a1 = base + (i - 1) * R + (k + 1) % R, b0 = a0 + R, b1 = a1 + R; idx.push(a0, b0, a1, a1, b0, b1); } };
    for (let s = 0; s <= N; s++) {
      const t = s / N, th = bend(t);
      fx = hx * Math.cos(th); fz = hz * Math.cos(th); fy = Math.sin(th);
      if (s) { cx += fx * step; cy += fy * step; cz += fz * step; }
      ux = -sz * fy; uy = sz * fx - sx * fz; uz = sx * fy; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul; // U = S × T(손가락 위쪽)
      let knob = 0; for (const [jp] of joints) knob += 0.1 * Math.exp(-(((t - jp) / 0.045) ** 2)); // 마디가 살짝 도톰하게
      rEnd = w * (1 - 0.35 * t) * 0.5 * sh * (1 + knob);
      ring(rEnd, cx, cy, cz); if (s) link(s);
    }
    // 둥근 손끝: 반지름을 줄이며 두 고리 더, 끝점
    const caps = [[0.45, 0.8], [0.8, 0.45]]; let n = N;
    for (const [adv, rk] of caps) { ring(rEnd * rk, cx + fx * rEnd * adv, cy + fy * rEnd * adv, cz + fz * rEnd * adv); link(++n); }
    const tip = pos.length; pos.push([cx + fx * rEnd, cy + fy * rEnd, cz + fz * rEnd]); uv.push([0.5, 0.5]);
    for (let k = 0; k < R; k++) idx.push(base + n * R + k, tip, base + n * R + (k + 1) % R);
  };
  for (const [u, ang, len, w] of fingers) tube(x0 + (x1 - x0) * u, kz + 20, ang, len, w);
  tube(x1 - 15, kz + 85, 55 - 70 * curl, 120, 46, THUMB_JOINTS); // 엄지: 손바닥 +X 쪽에서 옆으로, 쥘수록 손바닥을 가로질러 안으로
  // 입체감: 꼭짓점 법선으로 가짜 빛(위·앞에서)을 계산해 UV에 굽는다 - 텍스처는 가운데가 밝고 바깥이 어두운 Mordekaiser_Z_SoftSphere라
  //   u = 0.5(밝음) ~ 0.82(어두움). 손 메시는 조명을 받지 않는(unlit) 파티클이라 그대로면 납작한 단색 판처럼 보였다.
  const nrm = pos.map(() => [0, 0, 0]);
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const A = pos[idx[t]], B = pos[idx[t + 1]], C = pos[idx[t + 2]], e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const fn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const j of [idx[t], idx[t + 1], idx[t + 2]]) { nrm[j][0] += fn[0]; nrm[j][1] += fn[1]; nrm[j][2] += fn[2]; }
  }
  { // 222차: 손 전체를 손바닥 가운데 기준으로 0.72배 - 구덩이 폭(260)에 꼭 맞게(전엔 손이 구덩이 폭을 다 덮었다)
    let cx = 0, cy = 0, cz = 0; for (const p of m.pos) { cx += p[0]; cy += p[1]; cz += p[2]; } const k = m.pos.length || 1; cx /= k; cy /= k; cz /= k;
    for (let i = 0; i < pos.length; i++) { const [x, y, z] = pos[i]; pos[i] = [cx + (x - cx) * MORDE_E_HAND_SCALE, y * MORDE_E_HAND_SCALE, cz + (z - cz) * MORDE_E_HAND_SCALE]; }
  }
  if (lift) { // 손목 축으로 일으키기: 손끝(-Z)이 위(+Y)로
    let wz = -Infinity; for (let i = 0; i < m.pos.length; i++) wz = Math.max(wz, pos[i][2]); // 손바닥(줄인 뒤)의 손목 쪽 끝
    const a = lift * 55 * _lolDeg, ca = Math.cos(a), sa = Math.sin(a);
    for (let i = 0; i < pos.length; i++) { const [x, y, z] = pos[i], dz = z - wz; pos[i] = [x, y * ca - dz * sa, wz + dz * ca + y * sa]; }
  }
  const L = [0.35, 0.85, 0.4], ll = Math.hypot(...L);
  for (let i = 0; i < pos.length; i++) {
    const nl = Math.hypot(...nrm[i]) || 1, dl = Math.abs((nrm[i][0] * L[0] + nrm[i][1] * L[1] + nrm[i][2] * L[2]) / (nl * ll));
    uv[i] = [0.5 + (1 - dl) * 0.32, 0.5];
  }
  return { pos, uv, idx, original: true };
}

const MORDE_E_HAND_SCALE = 0.72;
const MORDE_E_HAND_STAGES = { rise1: [0, 0.1], rise2: [0, 0.15], rise3: [0.08, 0.2], rise4: [0.15, 0.2], curl1: [0.3, 0.18], curl2: [0.5, 0.15], curl3: [0.75, 0.12], curl4: [1, 0.1] }; // [curl, lift] - lift 1 = 55°: 222차 처음엔 1까지 세워 손끝이 화면 위로 벗어났다
function _mordeEHandStages() {
  const o = {};
  for (const [k, [c, l]] of Object.entries(MORDE_E_HAND_STAGES)) {
    o['mordekaiser_e_hand_' + k + '_outer'] = () => _mordeEHand('mordekaiser_base_hand_outer', 0, c, l);
    o['mordekaiser_e_hand_' + k + '_inner'] = () => _mordeEHand('mordekaiser_base_hand_inner', 1, c, l);
  }
  return o;
}

function lolMeshFromData(name, k = [1, 1, 1], rotY = 0, rotX = 0, rotZ = 0, maxY = Infinity, minY = -Infinity) { // minY(220차): 원래 Y가 이보다 작은 꼭짓점이 든 삼각형도 뺀다(모데카이저 E 손 - 짧고 붙은 손가락 잘라 내기) // maxY(218차): 원래 Y가 이보다 큰 꼭짓점이 든 삼각형은 뺀다(모데카이저 E 손 - 팔 잘라 내기) // rotX: X축으로 먼저 기울임(도, +는 위쪽(+Y)을 앞(+Z)으로), rotZ(218차): 그보다 먼저 Z축 회전(+X → +Y)
  const d = typeof LOL_VFX_MESH_DATA !== 'undefined' && LOL_VFX_MESH_DATA[name]; if (!d) return null;
  const n = d[0], c = Math.cos(rotY * _lolDeg), sn = Math.sin(rotY * _lolDeg), cx = Math.cos(rotX * _lolDeg), sx = Math.sin(rotX * _lolDeg), cz = Math.cos(rotZ * _lolDeg), sz = Math.sin(rotZ * _lolDeg), pos = [], uv = [];
  for (let i = 0; i < n; i++) {
    const xr = d[1 + i * 3] / 10 * k[0], yr = d[2 + i * 3] / 10 * k[1], z0 = d[3 + i * 3] / 10 * k[2];
    const x = xr * cz - yr * sz, y0 = xr * sz + yr * cz;
    const y = y0 * cx - z0 * sx, z = y0 * sx + z0 * cx;
    pos.push([x * c + z * sn, y, -x * sn + z * c]);
    uv.push([d[1 + n * 3 + i * 2] / 1000, d[2 + n * 3 + i * 2] / 1000]);
  }
  let idx = d.slice(1 + n * 5);
  if (maxY < Infinity || minY > -Infinity) { const keep = []; for (let t = 0; t + 2 < idx.length; t += 3) if ([idx[t], idx[t + 1], idx[t + 2]].every((j) => d[2 + j * 3] / 10 <= maxY && d[2 + j * 3] / 10 >= minY)) keep.push(idx[t], idx[t + 1], idx[t + 2]); idx = keep; }
  return { pos, uv, idx, original: true };
}




// 127차: 오른 메시 근사. 원작 .scb는 공개되지 않았다(숫양 정령 .skn만 OBJ로 공개 - lol_vfx_mesh_data.js).
// 기둥(ornn_base_q_pillar): 원작 텍스처 ornn_base_q_pillar_tx.png는 불투명한 바위 판 4장 아틀라스다 - 판마다 텍스처의 윤곽(픽셀 좌표,
// 512×512)을 적어 둔다. 129차부터 판 하나를 기둥 하나의 옆면으로 감는다(아래 _ornnMeshPillar - 127차의 피라미드 판은 공식보다 작고 뾰족했다).
const _ORNN_MESH_PILLAR_PANELS = [ // [꼭대기 x, 위 y, 아래 y, 윤곽...]
  [210, 2, 218, [[195, 8], [225, 2], [232, 40], [265, 45], [305, 190], [150, 218], [0, 180], [100, 35], [185, 35]]],
  [420, 5, 182, [[408, 5], [432, 8], [440, 40], [478, 30], [500, 150], [410, 182], [325, 155], [345, 40], [405, 40]]],
  [342, 180, 375, [[330, 180], [355, 182], [365, 210], [450, 215], [510, 330], [415, 375], [240, 345], [245, 225], [310, 210]]],
  [172, 318, 505, [[160, 318], [185, 322], [185, 345], [280, 350], [315, 440], [140, 505], [5, 440], [90, 330], [150, 340]]],
];
// 129차: 공식 영상(ability_0516_Q1)의 기둥은 뾰족한 판이 아니라 굵고 각진 바위 기둥 2~3개 묶음이다(위가 평평, 아래가 조금 벌어짐).
//   텍스처의 판 하나 = 기둥 하나의 옆면을 펼친 것(판 안의 세로 접힌 선 = 모서리, 위 작은 조각 = 윗면)으로 보고 각진 기둥에 감는다.
//   크기(원작 배율 0.7을 곱한 뒤): 묶음 지름 약 95·높이 약 185/155/130 - 공식 영상과 같은 화면(오른 키가 같게)으로 녹화해 견준 값([추정]).
const _ORNN_PILLAR_COLS = [ // [중심 x, 중심 z, 반지름, 높이, 판 번호, 돌림(도)] - 배율 0.7을 곱하기 전 값
  [-22, 8, 33, 266, 0, 10], [25, 11, 29, 220, 1, 40], [0, -29, 31, 187, 3, 70],
];
function _ornnMeshPillar() {
  const pos = [], uv = [], idx = [], N = 5;
  for (const [cx, cz, r, h, pn, rot] of _ORNN_PILLAR_COLS) {
    const [tx, y0, y1, poly] = _ORNN_MESH_PILLAR_PANELS[pn];
    const xs = poly.map((q) => q[0]), xmin = Math.min(...xs) + 12, xmax = Math.max(...xs) - 12, vt = y0 + 34, vb = y1 - 8;
    const rings = [[0, 1.15, 1], [0.22, 1.02, 0.8], [1, 0.92, 0]]; // [높이 비율, 반지름 배율, v(0=위 1=아래)]
    const base = pos.length, tilt = 0.12 * r; // 윗면이 조금 기울어 있다
    for (const [hy, rk, tv] of rings) for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2 + rot * _lolDeg, ca = Math.cos(a), sa = Math.sin(a);
      const y = hy * h + (hy === 1 ? tilt * ca : 0);
      pos.push([cx + sa * r * rk, y, cz + ca * r * rk]);
      uv.push([(xmin + (xmax - xmin) * (i / N)) / 512, (vt + (vb - vt) * tv) / 512]);
    }
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) {
      const p0 = base + k * (N + 1) + i, p1 = p0 + 1, q0 = p0 + N + 1, q1 = q0 + 1;
      idx.push(p0, q0, p1, p1, q0, q1);
    }
    const top = base + (rings.length - 1) * (N + 1), c = pos.length; // 윗면: 판 위 작은 조각
    pos.push([cx, h, cz]); uv.push([tx / 512, (y0 + 14) / 512]);
    for (let i = 0; i < N; i++) { pos.push(pos[top + i].slice()); const a = (i / N) * Math.PI * 2; uv.push([(tx + Math.sin(a) * 12) / 512, (y0 + 16 + Math.cos(a) * 10) / 512]); }
    for (let i = 0; i < N; i++) idx.push(c, c + 1 + i, c + 1 + (i + 1) % N);
  }
  return { pos, uv, idx };
}
// 반구(위가 막힌 그릇): 반지름 R, 높이 비율 hk - u = 둘레, v = 꼭대기 0 → 바닥 1
const _ornnMeshDome = (R, hk = 1, segs = 32, rings = 10) => _lolMeshGrid(rings, segs, (a, b) => {
  const th = a * Math.PI * 2, ph = b * Math.PI / 2;
  return { p: [Math.sin(th) * Math.sin(ph) * R, Math.cos(ph) * R * hk, Math.cos(th) * Math.sin(ph) * R], uv: [a, b] };
});
// 울퉁불퉁한 돌덩이(작은 구를 찌그러뜨림) - 기둥이 부서질 때 조각(기둥 텍스처의 한 판 부분을 쓴다)
const _ornnMeshRock = (R, seed) => _lolMeshGrid(6, 8, (a, b) => {
  const th = a * Math.PI * 2, ph = b * Math.PI, j = 1 + 0.25 * Math.sin(th * 3 + seed) * Math.sin(ph * 2 + seed);
  return { p: [Math.sin(th) * Math.sin(ph) * R * j, Math.cos(ph) * R * 0.8 * j + R * 0.5, Math.cos(th) * Math.sin(ph) * R * j], uv: [0.1 + 0.4 * a, 0.55 + 0.4 * b] };
});
// 원작 메시 이름(파일 이름, 소문자) → 근사 모양
const LOL_VFX_MESH_SHAPES = {
  // 127차: 오른(모양은 위 _ornn* 주석·영상 비교로 정함 - 원작 .scb 미공개)
  ornn_base_r_ram1: () => lolMeshFromData('ornn_base_r_ram1'), // R 숫양 정령(원작 OBJ, 묶인 자세)
  ornn_base_q_pillar: () => _ornnMeshPillar(),
  ornn_base_z_lava_torus: () => lolMeshDisc(280, 40, 6, 'planar'), // Q 용암 웅덩이(기둥 발밑) - 납작한 원판(129차: 공식 영상의 고리 크기에 맞춰 230 → 280)
  haga_halfsphere_01: () => _ornnMeshDome(60, 0.8), // Q 예고 용암 거품
  ornn_base_e_charge: () => lolMeshShell(110), // E 돌진 앞 불꽃 껍질(앞 +Z)
  ornn_base_e_dome: () => _ornnMeshDome(140, 0.15), // E 충격파·Q 적중 불꽃 돔 - 낮고 넓게(높이 비율 0.15: 공식 영상은 땅을 덮는 붉은 돔)
  ornn_base_r_explosion_impact: () => lolMeshFrustum(15, 90, 70), // R 박치기 충격 원뿔
  ornn_base_e_ivern_base_e_shared_aoering: () => lolMeshRing(500, 545, 64), // E 범위 고리(× 0.44 = 반경 약 230 - 공식 영상의 고리는 바닥 빛 가장자리와 같은 크기)
  ornn_base_p_ore: () => _ornnMeshRock(30, 1),
  ornn_base_q_cracks_path: () => lolMeshPlane(60, 120),
  ornn_base_q_rock1: () => _ornnMeshRock(45, 0), ornn_base_q_rock2: () => _ornnMeshRock(38, 2), ornn_base_q_rock3: () => _ornnMeshRock(30, 4),
  ornn_base_w_flamethrower_burst_curve: () => lolMeshBand(0, 260, -25, 25, 16),
  ornn_base_w_flamethrower_burst_curve2: () => lolMeshBand(0, 260, -25, 25, 16),
  nilah_skin01_flatplane: () => lolMeshPlane(100, 100),
  nilah_base_flatplane: () => lolMeshPlane(100, 100),
  nilah_base_swipe2: () => lolMeshBand(15, 80, -180, 180, 48), // 한 바퀴 고리 - 원작 UV가 u 방향으로 흐르고(birthUvScrollRate)·uvScale 0.2로 한 바퀴에 늘이므로 360°여야 한다. R에서 ×5.5 = 반지름 440(R 범위 450)
  nilah_base_q_swipe_mesh_glow: () => lolMeshBand(15, 85, -95, 95, 24),
  nilah_base_r_cascircle_swirl: () => lolMeshFrustum(1.45, 1.9, 1, 48),
  taliya_aoe_waves: () => lolMeshRing(180, 300, 48, 30), // 퍼지는 물결 고리: 닐라 E에서 ×0.5 = 반지름 90~150(공식 영상 E 시작 물결 크기). 원판으로 두면 E에 큰 원판이 덮였다
  nilah_base_inhalewaves: () => lolMeshDisc(150, 48, 8, 'polar', 0, 0.35),
  nilah_base_r_puddle_mesh: () => lolMeshSoftDisc(100, 40, 8), // R 마무리 물웅덩이(×2~3 = 반지름 200~300). 텍스처가 거의 불투명이라 가장자리를 꼭짓점 알파로 지운다
  nilah_base_r_bubble: () => lolMeshFrustum(4, 1, 15, 24),
  upspike: () => lolMeshFrustum(1.5, 0, 10, 12),
  nilah_base_r_cone_blast: () => lolMeshFrustum(10, 100, 70, 40),
  nilah_base_e_cas_donut: () => lolMeshFrustum(55, 70, 40, 32),
  nilah_base_w_donutmesh: () => lolMeshTorus(120, 14, 40, 8), // W 무지개 고리: 균일 배율 0.3~1.3 → 반지름 35~155
  common_vlad_bloodking_torus: () => lolMeshTorus(260, 45, 40, 8), // W 나선 빛: 배율 (0.2~0.5, 0.8~2, 0.2~0.5) → 닐라를 감는 세로로 긴 고리
  jax_base_e_dodgemesh: () => lolMeshSphere(60, 24, 12, 0), // 닐라 W 감싸는 공: 균일 배율 2.2~3 → 반지름 130~180(공식 영상 W 공 크기), 중심은 에미터 위치(높이 100·185)
  akali_base_e_watersplash_2: () => lolMeshFrustum(20, 50, 40, 24),
  nilah_base_e_dash_front_big_02: () => lolMeshShell(80),
  nilah_base_e_dash_front_small_02: () => lolMeshShell(50),
  nilah_base_e_dash_ground_02: () => lolMeshPlane(60, 250, 0),
  nilah_base_e_wake_left: () => lolMeshBand(60, 110, -150, -30, 12),
  nilah_base_e_wake_right: () => lolMeshBand(60, 110, 30, 150, 12),
  e_musicsheetlayout: () => lolMeshPlane(40, 40),
  nilah_base_ba_trail_01: () => lolMeshBand(70, 150, -130, 130, 28, 60),
  nilah_base_ba_trail_02: () => lolMeshBand(70, 150, 130, -130, 28, 60),
  nilah_base_ba_crit_tar_whip_02: () => lolMeshBand(60, 140, -120, 120, 24, 40),
  // 111차: 쉔
  shen_base_p_sword: () => lolMeshShenSword(1), // 떠 있는 영혼의 검(칼끝이 아래)
  shen_base_p_sword_hilt: () => lolMeshShenSword(1, 'y', true), // 검 손잡이 부분
  // Q 강화 검: 공식 영상에서 쉔 키의 약 1.5배인 큰 빛 검이 쉔 뒤로 비스듬히 솟는다 - 떠 있는 검의 2배, 날이 +X
  shen_base_q_sword: () => lolMeshShenSword(-1, 'x', false, 2.0),
  shen_base_q_sword_attack_sheathed: () => lolMeshShenSword(-1, 'x', false, 2.0),
  shen_base_p_sword_swirl_cloth: () => lolMeshFrustum(13, 9, 45, 24), // 검을 감싸고 올라가는 영기(×2.76·2.4 = 반지름 25~36, 높이 108)
  // 111차: 쉔 - 원작 정의가 공개되지 않아 tools/shen_vfx_authored.py에서 직접 쓴 이펙트의 모양(원작 메시 이름이 아님)
  shen_w_dome: () => { // W 반지름 350 돔(높이 0.55 - 공식 영상에서 납작하다) - 윤곽(비스듬히 보이는 곳)이 밝다(공식 영상: 흰빛 도는 테두리, 안은 거의 투명)
    const g = _lolMeshGrid(14, 48, (a, b) => {
      const ang = a * Math.PI * 2, ph = b * Math.PI / 2;
      return { p: [Math.sin(ang) * 350 * Math.sin(ph), 350 * 0.55 * Math.cos(ph), Math.cos(ang) * 350 * Math.sin(ph)], uv: [a, b] };
    });
    g.nrm = g.pos.map(([x, y, z]) => [x / 350, y / (350 * 0.55 * 0.55), z / 350]); g.fresnel = 2.2; g.fresnelMin = 0.08;
    return g;
  },
  shen_w_dome_rim: () => _lolMeshGrid(4, 48, (a, b) => { // 돔 바닥 둘레의 밝은 띠(텍스처 가운데 흰 점만 쓴다)
    const ang = a * Math.PI * 2, r = 350, y = 70 * (1 - b);
    return { p: [Math.sin(ang) * r, y, Math.cos(ang) * r], uv: [0.5, 0.5], a: Math.sin(b * Math.PI) * (0.4 + 0.6 * b) };
  }),
  shen_r_bubble: () => { // R 보호막 구: 반지름 105, 중심 높이 100 - 윤곽이 진하다(공식 영상의 분홍 비눗방울)
    const g = _lolMeshGrid(14, 32, (a, b) => {
      const th = a * Math.PI * 2, ph = b * Math.PI;
      return { p: [Math.sin(th) * Math.sin(ph) * 105, 100 + Math.cos(ph) * 105, Math.cos(th) * Math.sin(ph) * 105], uv: [a, b] };
    });
    g.nrm = g.pos.map(([x, y, z]) => [x, y - 100, z]); g.fresnel = 1.6; g.fresnelMin = 0.25;
    return g;
  },
  shen_q_slow_band: () => _lolMeshGrid(2, 32, (a, b) => { // Q 둔화: 대상 발목을 감는 물결 띠(반지름 60, 높이 40)
    const ang = a * Math.PI * 2;
    return { p: [Math.sin(ang) * 60, 40 * (1 - b), Math.cos(ang) * 60], uv: [a * 2, b], a: Math.sin(b * Math.PI) };
  }),
  // 113차: 초가스 - 원작 메시(OBJ로 공개된 .skn, 묶인 자세). 뼈 애니메이션(.anm)은 공개되지 않았다.
  ezreal_base_bow: () => lolMeshFromData('ezreal_base_bow'), // 213차: 원작 활 메시 그대로(Q 활)
  ezreal_base_bow_drawn: () => lolMeshFromData('ezreal_base_bow_drawn'), // 213차: 원작 활 메시를 당긴 자세로 구부린 것(R 활) // 213차: 이즈리얼 R 활(원작 .skn, 폭 194 - 바닥과 나란히, 가운데 가시가 +Z(조준 방향))
  chogath_base_q_spikes01_skinned: () => lolMeshFromData('chogath_base_q_spikes01_skinned'), // Q 바깥 가시 고리(반지름 117, 높이 88)
  chogath_base_q_spikes01: () => lolMeshFromData('chogath_base_q_spikes01_skinned'), // 같은 가시 고리의 .scb(표면에서 조각이 생긴다 - emissionMeshName)
  chogath_base_q_spikes02: () => lolMeshFromData('chogath_base_q_spikes01_skinned', [0.6, 0.8, 0.6], 15), // 안쪽 작은 가시(.scb 미공개 - 바깥 고리를 줄여 근사)
  // E 가시: 묶인 자세는 똑바로 선 모양이다. 뼈 애니메이션이 없어 공식 영상처럼 진행 방향(+Z)으로 55° 기울여 둔다
  // 114차: 공식 영상의 가시는 우리 것보다 굵다(뼈 애니메이션이 가시를 벌려 세우는 것으로 보인다) - 폭 2배·길이 1.3배로 근사
  chogath_base_e_mis_spikesingle_mesh: () => lolMeshFromData('chogath_base_e_mis_spikesingle_mesh', [3.2, 1.3, 3.2], 0, 55), // E 가시 하나
  chogath_base_e_mis_spiketripple_mesh: () => lolMeshFromData('chogath_base_e_mis_spiketripple_mesh', [1.5, 1.3, 2], 0, 55), // E 가시 세 개
  // 113차: 초가스 W 부채꼴 판(직접 쓴 정의용 - 원작 메시 이름이 아님): 초가스 발밑(z 0)에서 앞으로 700, 폭 ±400(사거리 650·60°를 덮는다)
  chogath_w_cone: () => lolMeshPlane(400, 700, 0),
  // W 부채꼴 안을 채우는 판: 60°·반지름 650(위키), 가장자리로 갈수록 흐려진다(꼭짓점 알파). u = 각도 방향, v = 초가스 → 끝
  // 114차: 공식 영상은 분홍 음파가 초가스 앞보다 부채꼴 바깥쪽(대상이 있는 쪽, 반지름의 60~90%)에 진하게 몰려 있다 → 알파를 그쪽에 둔다
  chogath_w_fan: () => _lolMeshGrid(10, 24, (a, b) => {
    const ang = (-30 + 60 * a) * _lolDeg, r = 30 + 620 * b, radial = Math.exp(-Math.pow((b - 0.72) / 0.28, 2));
    return { p: [Math.sin(ang) * r, 0, Math.cos(ang) * r], uv: [a, b], a: Math.pow(Math.sin(a * Math.PI), 0.6) * (0.15 + 0.85 * radial) };
  }),
};
// 147차(이 저장소 124차에서 옮김): 요네 - 원작 메시 이름으로 모양을 알 수 있는 것만 원작 좌표(LoL 단위)로 만든 원기둥·판.
// 색·텍스처·크기·회전·UV 흐름·팔레트·침식·수명은 원작 에미터 데이터를 그대로 쓴다. u = 둘레, v = 위(끝 a1) 0 → 아래(a0) 1
function _yoneCyl(r, a0, a1, axis) {
  return _lolMeshGrid(1, 24, (a, b) => {
    const ang = a * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang), h = a1 + (a0 - a1) * b;
    return { p: axis === 'z' ? [r * c, r * s, h] : [r * c, h, r * s], uv: [a, b] };
  });
}
Object.assign(LOL_VFX_MESH_SHAPES, {
  yone_base_q_cylinder: () => _yoneCyl(10, -5, 5, 'z'), // 축이 Z(원작 birthRotation 90°X로 세움, scale.z가 높이 - 7×1.5×10 ≈ 105: 발밑~허리)
  yone_q_wind_passive: () => _yoneCyl(10, -5, 5, 'z'),
  yone_base_cylinder: () => _yoneCyl(100, 0, 100, 'y'), // 축이 Y(scale.y가 자라며 위로 솟음)
  yone_base_swirl: () => _yoneCyl(30, -15, 15, 'z'),
  // R 경고 바닥 띠(원작 R 경고: 180° 돌려 앞으로, ×(0.85,1,1.3) ≈ 폭 225·길이 1000)
  yone_base_r_dash: () => _lolMeshGrid(1, 1, (a, b) => ({ p: [-132 + 264 * a, 2, -770 + 770 * b], uv: [a, b] })),
  yone_base_r_plane: () => _lolMeshGrid(1, 1, (a, b) => ({ p: [-10 + 20 * a, 20 - 20 * b, 0], uv: [a, b] })), // 세로 판(바닥에서 위로)
});
// 154차: 벡스 - 원작 .scb는 공개되지 않아 이름·원작 배율·텍스처 모양·공식 영상(ability_0711_*)으로 모양을 짐작한 근사다.
// 크기는 "메시 좌표 × 원작 에미터 배율"이 영상의 크기와 맞게 잡았다([추정]). +Z = 앞(날아가는 방향), Y = 위.
// 휘어진 띠: pts(가운데 선, 끝으로 갈수록 가늘어짐) - u = 폭, v = 앞(0) → 뒤(1)
function _vexRibbon(pts, w0, w1, lift = 0) {
  return _lolMeshGrid(1, pts.length - 1, (a, b) => {
    const t = a * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(t)), f = t - i, p0 = pts[i], p1 = pts[i + 1];
    const x = p0[0] + (p1[0] - p0[0]) * f, y = p0[1] + (p1[1] - p0[1]) * f, z = p0[2] + (p1[2] - p0[2]) * f;
    let tx = p1[0] - p0[0], tz = p1[2] - p0[2]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const w = (w0 + (w1 - w0) * a) * (b - 0.5);
    return { p: [x + tz * w, y + lift * (b - 0.5), z - tx * w], uv: [b, a], a: Math.sin(Math.max(0.05, a) * Math.PI) ** 0.5 };
  });
}
// 타원체(가로 rx, 높이 ry, 앞뒤 rz) - u = 둘레, v = 앞 0 → 뒤 1
const _vexEllipsoid = (rx, ry, rz, y0 = 0) => _lolMeshGrid(10, 20, (a, b) => {
  const th = a * Math.PI * 2, ph = b * Math.PI;
  return { p: [Math.sin(th) * Math.sin(ph) * rx, y0 + Math.cos(th) * Math.sin(ph) * ry, Math.cos(ph) * rz], uv: [a, b] };
});
// 세로 판(카메라 쪽 -Z를 향함, 바닥에서 h0 → h1), 위에서 내려다보는 카메라라 조금 뒤로 눕힌다(tilt 도)
const _vexStandPlane = (hx, h0, h1, tilt = 50) => _lolMeshGrid(1, 1, (a, b) => {
  const h = h1 + (h0 - h1) * b, t = tilt * _lolDeg;
  return { p: [-hx + 2 * hx * a, h0 + (h - h0) * Math.cos(t), (h - h0) * Math.sin(t)], uv: [a, b] };
});
// 원작 에미터의 birthRotation0(도, Z→X→Y)을 미리 되돌린 모양: 아래 모양은 "회전이 끝난 뒤의 모습"(+Z 앞, Y 위)으로 그리고,
// 원작 정의가 메시를 돌리는 각도(ang)의 역회전을 꼭짓점에 먼저 걸어 둔다. 원작 메시는 대개 Z가 위인 좌표로 만들어져 -90°X로 세운다.
// 160차: 벡스 R 탄 - 앞(v 0)이 가시 spikes개로 갈라지고 뒤로 갈수록 가늘고 흐려지는 판(공식 R1 영상의 그림자 창 모양 [추정])
function _vexClaw(hw, zFront, zBack, spikes, depth, y) {
  return _lolMeshGrid(6, spikes * 6, (a, b) => {
    const zf = zFront - depth * (1 - Math.abs(Math.sin(spikes * Math.PI * a)));
    return { p: [(a - 0.5) * 2 * hw * (1 - 0.7 * b), y, zf + (zBack - zf) * b], uv: [a, b], a: 1 - Math.pow(b, 1.5) };
  });
}
function _vexPre(shape, ang) {
  if (!shape || typeof lolVfxEulerZXY !== 'function') return shape;
  const m = lolVfxEulerZXY(ang), inv = (v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  const one = (g) => Object.assign({}, g, { pos: g.pos.map(inv) });
  return shape.parts ? Object.assign({}, shape, { parts: shape.parts.map(one) }) : one(shape);
}
Object.assign(LOL_VFX_MESH_SHAPES, {
  // Q 넓은 파동(×4·7·4): 벡스 앞 초승달 띠(폭 약 ±180·영상), 안쪽이 낮고 바깥이 조금 올라간다
  vex_base_q_wave_noisemesh: () => _vexPre(_lolMeshGrid(3, 24, (a, b) => {
    const ang = (-62 + 124 * a) * _lolDeg, r = 30 + 18 * (1 - b);
    return { p: [Math.sin(ang) * r * 1.5, 4 * (1 - b), Math.cos(ang) * r - 30], uv: [a, b], a: Math.sin(a * Math.PI) ** 0.7 * Math.sin(b * Math.PI) };
  }), [-90, 0, 0]),
  vex_base_q_casmesh: () => _vexPre(lolMeshBand(4, 30, -60, 60, 16), [-90, 180, 0]), // 시전 순간 손끝 부채꼴(×4)
  // Q 시작 꼬리 3가닥(×0.6·0.6·1.15): 벡스에서 앞으로 휘어 나가는 그림자 줄기(영상 Q1 4번째 칸의 파란 갈고리)
  vex_base_q_trail1: () => _vexPre(_vexRibbon([[0, 30, 0], [-60, 50, 60], [-90, 45, 150], [-60, 30, 230]], 50, 8), [90, 0, 0]),
  vex_base_q_trail2: () => _vexPre(_vexRibbon([[0, 30, 0], [60, 50, 60], [90, 45, 150], [60, 30, 230]], 50, 8), [90, 0, 0]),
  vex_base_q_trail3: () => _vexPre(_vexRibbon([[0, 40, -20], [0, 70, 80], [10, 60, 180], [0, 40, 260]], 40, 6), [90, 0, 0]),
  // Q 그림자 머리(×6.5): 둥근 머리 + 귀(바깥 잡음 ×6.6·6.6·10은 뒤로 길게), 눈 판, 귀 테두리
  vex_base_q_coreshadow_v2: () => _vexPre(_vexEllipsoid(9, 8, 10, 10), [-90, 0, -180]),
  vex_base_q_coreshadow_v2_outernoise: () => _vexPre(_vexEllipsoid(10, 9, 9, 10), [-90, 0, -180]),
  vex_base_q_coreshadow_eyemesh: () => _vexPre(_lolMeshGrid(1, 1, (a, b) => ({ p: [-8 + 16 * a, 19, 6 - 10 * b], uv: [a, b] })), [-90, 0, -180]),
  vex_base_q_coreshadow_v2_earfresnel: () => _vexPre(({ parts: [-1, 1].map((sd) => _vexRibbon([[sd * 5, 15, 4], [sd * 8, 24, 0], [sd * 10, 30, -6]], 7, 1)) }), [-90, 0, -180]),
  vex_base_mis_eye: () => _vexPre(_vexEllipsoid(10, 10, 10, 12), [180, 270, -90]),
  vex_base_q_coreshadow_lead: () => _vexPre(_vexEllipsoid(9, 7, 16, 10), [-90, 0, -180]), // 가속한 빠른 탄(×5·5·6)
  rammus_skin17_particles_2_75: () => lolMeshShell(60, 16), // 반구 덮개(×1.3)
  // 272차: 람머스 W 껍질(공식 W1 영상 - 몸을 넉넉히 감싸는 구, 지름이 람머스 몸의 약 1.3배). 원작 메시 이름은 공개되지 않아 지은 이름
  rammus_base_w_shell: () => lolMeshSphere(92, 24, 12),
  rammus_base_w_shell_in: () => lolMeshSphere(86, 24, 12),
  rammus_base_w_shell_x: () => { const m = lolMeshSphere(89, 24, 12); m.pos = m.pos.map(([x, y, z]) => [x, -z, y]); return m; }, // 옆으로 누인 구(줄무늬가 엇갈리게)
  // R 착지 물결: 원작 R_Ring_Shockwave는 띠 텍스처(가로 = 둘레, 세로 = 안팎)라 고리 판에 감는다
  rammus_base_r_shockwave_ring: () => lolMeshRing(300, 420, 48),
  vex_base_q_tar_swirlmesh: () => lolMeshFrustum(50, 60, 25), // 맞은 자리 소용돌이(×0.7·0.7·4)
  // W: 충격파(×1·3·1 - 원 둘레 벽), 회오리(×32·3·32), 고리 무늬(×4·1.5·1.3 - 넓적한 고리)
  vex_base_w_shockwave_sm: () => lolMeshFrustum(290, 320, 25), // 공식 W1 영상: 바깥 고리가 보호막의 약 4.5배 [추정]
  vex_base_w_tar_tornado_swirls_v02: () => lolMeshFrustum(13, 15, 8),
  vex_base_w_praxis: () => lolMeshRing(90, 112, 48),
  vex_base_swirlies_v3: () => lolMeshTorus(22, 4, 24, 6),
  common_sru_dustring_geo: () => lolMeshRing(70, 110, 40),
  // W 보호막(×6~9.5): 벡스를 감싸는 공, 그림자(×10·9·8)는 카메라 쪽을 향한 판
  vex_base_w_shield: () => lolMeshSphere(11, 24, 12, 9),
  vex_base_w_shield_outside: () => lolMeshSphere(15, 24, 12, 13),
  vex_base_w_shadowmesh: () => _vexStandPlane(9, 0, 20),
  vex_base_w_shadowmesh_eyes: () => _vexStandPlane(9, 6, 16),
  // E 표식: 원작 크기 곡선이 탄이 날아가는 동안 커져서(0.075초 ×0.2 → 1초 ×1.1 등) 최대 사거리(0.6초)에 떨어질 때 반지름 약 300이 되게 잡았다.
  //   테두리 벽(×2.9·2.5·2.5), 연기 테두리(×2.6·1·2.6), 안을 채우는 원판(×3·1.425·1.425), 팀 고리(×32)
  viego_base_r_edge: () => lolMeshFrustum(52, 56, 4),
  vex_base_e_tell_smokeedge: () => lolMeshFrustum(30, 33, 5),
  hecarim_base_w_fill_circle: () => lolMeshDisc(38, 32, 6, 'planar'),
  lux_base_e_indicator: () => lolMeshRing(14.4, 15.4, 64),
  vex_base_e_tell_facemesh: () => _lolMeshGrid(1, 1, (a, b) => ({ p: [-60 + 120 * a, 2, 60 - 120 * b], uv: [a, b] })),
  vex_base_e_casmesh: () => _vexPre(lolMeshBand(5, 45, -50, 50, 12), [0, 180, 0]),
  teemo_skin08_r_praxis: () => lolMeshRing(120, 160, 48),
  vex_base_spell3_missile: () => lolMeshFromData('vex_base_spell3_missile'),
  // R 탄(영상 R1: 귀 달린 보라 창 - 폭 약 100·길이 약 350): 바닥과 나란한 판, 텍스처 위(귀)가 앞
  vex_base_r1_missile_plane_v2: () => _vexPre(_vexClaw(10, 26, -48, 2, 22, 12), [-90, 0, 180]), // 160차: 사각판 → 가시 창(길이 46 → 74, 폭 22 → 20, 앞 갈고리 2개)
  vex_base_r_missile_plane_v2_eyes: () => _vexPre(_lolMeshGrid(1, 1, (a, b) => ({ p: [-12 + 24 * a, 16, 14 - 24 * b], uv: [a, b] })), [-90, 0, 180]),
  vex_r_r1_mis_top: () => _vexPre(_vexClaw(11, 28, -26, 2, 18, 10), [-90, 0, 180]),
  vex_base_r_missilecapsule: () => _vexPre(_vexEllipsoid(20, 10, 24, 10), [90, 0, 0]),
  vex_base_r_target_shadowmesh: () => _vexStandPlane(40, 0, 80),
  vex_base_r_target_shadowmesh_eyes: () => _vexStandPlane(25, 40, 65),
  // R 시전 꼬리(영상 R1 4번째 칸: 벡스를 반 바퀴 감는 보라 호)
  vex_base_r_cas_trail1: () => _vexPre(_vexRibbon(Array.from({ length: 9 }, (_, i) => { const t = (-150 + 200 * i / 8) * _lolDeg; return [Math.sin(t) * 110, 40, Math.cos(t) * 110]; }), 30, 6), [180, 0, 180]),
  vex_base_r_cas_trail2: () => _vexPre(_vexRibbon(Array.from({ length: 9 }, (_, i) => { const t = (150 - 200 * i / 8) * _lolDeg; return [Math.sin(t) * 90, 60, Math.cos(t) * 90]; }), 26, 5), [180, 0, 180]),
  urgot_base_ba_airhelix: () => _yoneCyl(6, -6, 6, 'z'),
  jhin_skin14_saucer5: () => _vexPre(lolMeshDisc(60, 32, 4, 'polar'), [90, 90, 90]),
  vex_base_p_icon: () => _vexStandPlane(12, 0, 24, 40),
  // 159차: 소환사 주문(원작 정의 - tools/extract_summoner_vfx.py). .scb는 공개되지 않아 근사 모양.
  darius_skin65_global_ss_heal_swirl: () => lolMeshFrustum(85, 140, 130, 32), // 회복 소용돌이 깔때기(×0.25~0.75 → 반지름 20~105)
  shyvana_skin08_r_dash_half_sphere: () => _ornnMeshDome(100, 1), // 눈덩이 폭발 반구
  shyvana_skin08_dash_half_sphere: () => _ornnMeshDome(100, 1),
});
// 161차: 그웬(원작 정의 - tools/gwen_vfx_authored.py). .scb는 공개되지 않아 근사 모양 - 크기는 원작 birthScale과 공식 영상(Q·W·E·R)에 맞춤.
// 팔각형(W 안개 - 공식 W1 영상: 안개 테두리가 팔각형) 둘레의 점: a 0 → 1 한 바퀴, R = 꼭짓점까지 반지름
function _gwenOct(a, R) {
  const t = a * 8, k = Math.min(7, Math.floor(t)), f = t - k, a0 = (k * 45 + 22.5) * _lolDeg, a1 = ((k + 1) * 45 + 22.5) * _lolDeg;
  return [Math.sin(a0) * R * (1 - f) + Math.sin(a1) * R * f, Math.cos(a0) * R * (1 - f) + Math.cos(a1) * R * f];
}
// 팔각 벽: 아래 반지름 r0(y 0) → 위 r1(y h), u = 둘레(segU번 반복), v = 위 0 → 아래 1, 위아래 끝은 투명
const _gwenOctWall = (r0, r1, h, segU = 1, fadeTop = true) => _lolMeshGrid(3, 64, (a, b) => {
  const r = r1 + (r0 - r1) * b, [x, z] = _gwenOct(a, r);
  return { p: [x, h * (1 - b), z], uv: [a * segU, b], a: fadeTop ? Math.sin(Math.min(1, b * 1.15) * Math.PI * 0.5 + 0.0001) : 1 };
});
// 팔각 돔(안개 덮개): 반지름 R, 높이 H - 가운데가 낮게 보이게 위는 거의 투명(공식 영상: 테두리 쪽이 진한 푸른 막)
const _gwenOctDome = (R, H) => _lolMeshGrid(8, 64, (a, b) => {
  const [x, z] = _gwenOct(a, R * b), y = H * Math.cos(b * Math.PI * 0.5);
  return { p: [x, y, z], uv: [x / (2 * R) + 0.5, z / (2 * R) + 0.5], a: 0.25 + 0.75 * b * b };
});
// 가위 날 부채꼴 한 쌍(Q): u = 그웬 0 → 날끝 1(원작 UV 흐름이 텍스처를 바깥으로 밀어 날끝 호가 밝다 - 공식 Q1 영상의 초승달),
//   v = 각도 edge0(v 0, 텍스처 위쪽 밝은 줄) → edge1. 왼날은 거울.
const _gwenBlades = (R, edge0, edge1, y) => ({ parts: [1, -1].map((sd) => _lolMeshGrid(4, 16, (a, b) => {
  const ang = sd * (edge0 + (edge1 - edge0) * b) * _lolDeg, r = R * (0.06 + 0.94 * a);
  return { p: [Math.sin(ang) * r, y * a, Math.cos(ang) * r], uv: [a, b], a: Math.min(1, a * 4) };
})) });
// 끈 고리(가로 고리, 높이 h의 띠): u = 둘레, v = 위 0 → 아래 1
const _gwenRingWall = (R, h, y0 = 0, rep = 1) => _lolMeshGrid(1, 48, (a, b) => {
  const ang = a * Math.PI * 2;
  return { p: [Math.sin(ang) * R, y0 + h * (0.5 - b), Math.cos(ang) * R], uv: [a * rep, b], a: 1 };
});
// 바늘(R): +Z로 뾰족한 가는 방추(길이 L, 굵기 w) - 세로 판 두 장을 엇갈려 어느 방향에서나 보이게
const _gwenNeedle = (L, w) => ({ parts: [0, 1].map((k) => _lolMeshGrid(1, 8, (a, b) => {
  const z = -L * 0.5 + L * a, wid = w * Math.sin(Math.min(1, a * 1.15) * Math.PI) * (b - 0.5) * 2;
  return { p: k ? [wid, 0, z] : [0, wid, z], uv: [a, b] };
})) });
// 긴 끈(E 돌진·평타 적중·R 탄 꼬리): +Z 뒤로 길게(앞 0 → 뒤 -L), 가로 판
const _gwenStrand = (L, w) => _lolMeshGrid(1, 12, (a, b) => ({ p: [w * (b - 0.5) * 2, 0, -L * a], uv: [a, b], a: Math.sin(Math.max(0.03, a) * Math.PI) ** 0.6 }));
Object.assign(LOL_VFX_MESH_SHAPES, {
  // Q 가위(×1.5·3·2.7 → 길이 약 510, 끝 폭 약 ±280): 원점은 그웬 뒤 50(원작 생성 위치 z -50 - 판정 사다리꼴도 뒤 50 ~ 앞 465, 끝 폭 360).
  //   OPEN은 벌어진 날(바깥 날 끝이 밝다), CLOSE는 닫히는 날(가운데 줄이 밝다)
  gwen_base_q_atk01_open: () => _gwenBlades(190, 40, 4, 12),
  gwen_base_q_atk01_close: () => _gwenBlades(190, 2, 40, 4),
  gwen_base_q_boxthread: () => _lolMeshGrid(1, 32, (a, b) => { // 가위질 자리 둘레의 사각 실(×2·3·1.5)
    const t = a * 4, k = Math.min(3, Math.floor(t)), f = t - k, c = [[-1, 1], [1, 1], [1, -1], [-1, -1], [-1, 1]];
    const x = (c[k][0] + (c[k + 1][0] - c[k][0]) * f) * 75, z = (c[k][1] + (c[k + 1][1] - c[k][1]) * f) * 75 + 75, w = 4 * (b - 0.5);
    return { p: [x * (1 + w / 75), 2, z + w], uv: [a * 4, b] };
  }),
  gwen_base_r_strandring: () => _gwenRingWall(110, 24, 0, 2), // Q 가위질 위아래로 감기는 실 고리(원작 90° 돌림 - 세로 고리)
  // 요네 W 휘두름(그웬 Q가 빌려 씀): 띠 Glow(×3·0·7 → 앞 약 450), Core(×0.4·0·0.6 → 반지름 약 360)
  gwen_borrow_yone_base_w_swipe_mesh_glow: () => lolMeshBand(45, 66, -55, 55, 24),
  gwen_borrow_yone_base_w_swipe_mesh_core: () => lolMeshBand(150, 600, -45, 45, 20),
  // W 안개: 원작 게임 데이터 ZoneRadius 370(gwen.bin GwenW) - 공식 W1 영상의 팔각 테두리도 반경 약 350~370.
  //   팀 고리 벽(×4.45 → 370), 처음 실(×2), 덮개(×2.2), 엮인 실(×2), 바깥 벽(×1.8), 모서리 고리(×3.15), 전체 막(×1)
  gwen_borrow_common_global_teamring_mesh: () => lolMeshFrustum(83, 83, 10, 64),
  gwen_base_w_birthstrandsmesh: () => _gwenOctWall(185, 185, 30, 4),
  gwen_base_w_birthcastmesh02: () => _gwenOctDome(168, 40),
  gwen_base_w_birthcastmeshweaving01: () => _gwenOctWall(185, 182, 25, 8),
  gwen_base_w_outeredgemesh001: () => _gwenOctWall(206, 202, 55, 3),
  gwen_base_w_wraparound_strands: () => _gwenOctWall(206, 202, 120, 4),
  gwen_base_w_ringmesh01: () => _lolMeshGrid(2, 64, (a, b) => { // 팔각 테두리 띠(면마다 u 0 → 1 - 모서리 무늬 텍스처)
    const [x, z] = _gwenOct(a, 118 - 8 * b);
    return { p: [x, 1, z], uv: [(a * 8) % 1 || (a > 0 ? 1 : 0), b] };
  }),
  gwen_w_fullmesh: () => _gwenOctDome(370, 90),
  gwen_base_w_castspiral: () => lolMeshDisc(132, 48, 6, 'polar', 0, 0.5),
  gwen_borrow_vladimir_skin21_e_disc_2: () => lolMeshRing(17, 23, 48),
  gwen_borrow_kayn_base_q_spikes: () => lolMeshFrustum(185, 215, 80, 40),
  gwen_borrow_kayn_base_q_weaponswipe_edge: () => lolMeshBand(230, 260, -180, 180, 48),
  gwen_borrow_kassadin_skin14_common_vlad_bloodking_torus: () => lolMeshTorus(260, 45, 40, 8),
  // E·R·평타 끈(긴 실), R 바늘, R 시전 실 감기, 적중 충격파
  gwen_base_e_energyrush: () => _gwenStrand(100, 12),
  gwen_base_r_needlemesh: () => _vexPre(_gwenNeedle(90, 7), [-90, 90, 0]), // 원작 돌림(-90·90·0)을 미리 되돌려 바늘이 날아가는 쪽(+Z)을 향하게
  gwen_base_r_windupmesh01: () => _vexRibbon(Array.from({ length: 9 }, (_, i) => { const t = (-120 + 240 * i / 8) * _lolDeg; return [Math.sin(t) * 60, 30 + 10 * Math.sin(t * 2), Math.cos(t) * 60]; }), 14, 4),
  gwen_base_r_windupmesh02: () => _vexRibbon(Array.from({ length: 9 }, (_, i) => { const t = (120 - 240 * i / 8) * _lolDeg; return [Math.sin(t) * 50, 45, Math.cos(t) * 50]; }), 10, 3),
  gwen_base_r_windupmesh03: () => _vexRibbon(Array.from({ length: 9 }, (_, i) => { const t = (-160 + 320 * i / 8) * _lolDeg; return [Math.sin(t) * 70, 20 + 30 * i / 8, Math.cos(t) * 70]; }), 12, 3),
  gwen_borrow_irelia_skin18_vfx_cone_md: () => lolMeshFrustum(0, 120, 160, 24),
  gwen_borrow_irelia_skin18_sk: () => lolMeshRing(20, 32, 40),
  gwen_base_r_billmesh: () => lolMeshRing(60, 100, 40),
  // 평타 휘두름(×1·3·2.7 → 앞 약 220, 원작 평타 사거리 150 + 몸)
  //   원작 돌림(0·180·0)을 미리 되돌려 앞(대상 쪽)을 향하게
  gwen_base_ba_atkswipe01_b: () => _vexPre(lolMeshBand(25, 80, -85, 85, 24, 12), [0, 180, 0]),
  gwen_base_ba_atkswipe02_a: () => _vexPre(lolMeshBand(25, 80, 85, -85, 24, 12), [0, 180, 0]),
  gwen_base_ba_atkswipe03_a: () => _vexPre(lolMeshBand(20, 85, -110, 110, 28, 12), [0, 180, 0]),
});
// 164차: 모데카이저(원작 정의 + 손으로 쓴 정의 - tools/mordekaiser_vfx_authored.py). .scb는 공개되지 않아 근사 모양.
// 크기: 패시브 오라 반경 325(위키) - 공식 P1 영상의 반투명 초록 돔이 반경 약 340, 높이는 낮다(위에서 보면 타원 띠).
// 돔(위가 뚫린 그릇을 엎은 모양): 아래 반지름 R(y 0) → 위 0.35R(y H), u = 둘레, v = 위 0 → 아래 1, 위로 갈수록 투명
const _mordeDome = (R, H) => _lolMeshGrid(6, 64, (a, b) => {
  const ang = a * Math.PI * 2, r = R * (0.35 + 0.65 * Math.sin(b * Math.PI * 0.5)), y = H * Math.cos(b * Math.PI * 0.5);
  return { p: [Math.sin(ang) * r, y, Math.cos(ang) * r], uv: [a, b], a: Math.pow(b, 4) }; // 위에서 보면 가운데가 비치고 테두리가 진하다(공식 P1 영상)
});
// 216차: E 구덩이(공식 E1 영상) - 끝이 둥근 캡슐(길이 2HL, 반폭 R). 둘레를 따라 s(0→1)로 도는 점. +Z가 시스템 앞(모데카이저 쪽).
function _mordeStadiumPt(s, HL, R) {
  const h = HL - R, P = 4 * h + 2 * Math.PI * R; let d = s * P;
  if (d < 2 * h) return [R, -h + d];                                   // 오른쪽 곧은 변(-z → +z)
  d -= 2 * h; if (d < Math.PI * R) { const a = d / R; return [R * Math.cos(a), h + R * Math.sin(a)]; } // 앞 반원
  d -= Math.PI * R; if (d < 2 * h) return [-R, h - d];                 // 왼쪽 곧은 변(+z → -z)
  d -= 2 * h; const a = Math.PI + d / R; return [R * Math.cos(a), -h + R * Math.sin(a)]; // 뒤 반원
}
// 바닥: 가운데에서 둘레로(v 0 → 1) 넓어지는 캡슐 판, uv = 평면(세로로 긴 원작 바닥 텍스처가 길이 방향으로), 가장자리 알파는 원작 텍스처가 맡는다
// 218차: 가까운 끝(+Z, 모데카이저 쪽)이 원점이고 -Z로 2HL 뻗는다 - Z 크기를 키우면 모데카이저 쪽에서 펼쳐지고, 줄이면 먼 끝이 접혀 온다(공식 E1 영상)
const _mordeStadiumFloor = (HL, R) => _lolMeshGrid(6, 96, (a, b) => {
  const [x, z] = _mordeStadiumPt(a, HL, R);
  return { p: [x * b, 0, z * b - HL], uv: [0.5 + x * b / (2 * R), 0.5 - z * b / (2 * HL)] };
});
// 둘레 벽: 높이 H, u = 둘레(tile번 반복), v = 아래 0(밝은 쪽) → 위 1
const _mordeStadiumWall = (HL, R, H, tile) => _lolMeshGrid(1, 96, (a, b) => {
  const [x, z] = _mordeStadiumPt(a, HL, R);
  return { p: [x, H * b, z], uv: [a * tile, b], a: 1 - b };
});
// 217차: 둘레 띠(안쪽 HL-w·R-w → 바깥 HL·R). 같은 곧은 변 길이(HL-R)라 정확한 등간격 띠다. u = 둘레(tile번), v = 안 0 → 밖 1,
//   바깥 끝만 살짝 흐린다(원작 e_ledge 텍스처가 안쪽 가시 모양 흐림을 갖고 있다).
const _mordeStadiumBand = (HL, R, w, tile) => _lolMeshGrid(4, 96, (a, b) => {
  const [xi, zi] = _mordeStadiumPt(a, HL - w, R - w), [xo, zo] = _mordeStadiumPt(a, HL, R);
  return { p: [xi + (xo - xi) * b, 0, zi + (zo - zi) * b - HL], uv: [a * tile, b], a: Math.min(1, (1 - b) / 0.15) }; // 원작 테두리 텍스처가 안쪽 흐림을 맡는다
});
Object.assign(LOL_VFX_MESH_SHAPES, {
  // 217차: E 손 - 원작 메시(손바닥 법선 = 메시 X). 218차: 팔은 잘라 내고(원래 Y 24 위) 손만 ×15(길이 330·폭 255 - 공식 영상의 구덩이 폭만 한 손).
  //   선 손: 손가락이 위(rotZ 180), 손바닥이 모데카이저(+Z)를 보게(rotY 90). 선 손은 ×12 - 손목이 원점에서 265 아래라 위치를 +265 올린다
  mordekaiser_base_hand_inner: () => lolMeshFromData('mordekaiser_base_hand_inner', [12, 12, 12], 90, 0, 180, 24),
  mordekaiser_base_hand_outer: () => lolMeshFromData('mordekaiser_base_hand_outer', [12, 12, 12], 90, 0, 180, 24),
  // 219차: 구덩이 바닥에 엎드린 손(공식 E1 0.4~0.6초 - 구덩이만 한 손, 손바닥은 가운데, 긴 손가락이 먼 끝(-Z, 대상 쪽)으로 펼쳐짐).
  //   팔은 잘라 낸 원작 메시 ×12(길이 270·폭 200), 두께(원래 X)는 ×9 - 구덩이에서 떠오르는 손(두께가 있어야 바닥에 묻혀 보이지 않는다)
  mordekaiser_e_hand_flat_inner: () => _mordeEHand('mordekaiser_base_hand_inner', 1),
  mordekaiser_e_hand_flat_outer: () => _mordeEHand('mordekaiser_base_hand_outer', 0),
  mordekaiser_e_hand_grip_inner: () => _mordeEHand('mordekaiser_base_hand_inner', 1, 0.55),
  mordekaiser_e_hand_grip_outer: () => _mordeEHand('mordekaiser_base_hand_outer', 0, 0.55),
  mordekaiser_e_hand_fist_outer: () => _mordeEHand('mordekaiser_base_hand_outer', 0, 1, 0.1), // 222차: 말림 끝(curl4)과 같은 자세로 끌려온다
  // 222차: 솟음(rise 1~4: 일으킴 0.25~1, 손가락 펴짐) → 말림(curl 1~4: 손가락 0.25~1, 일으킴 1 → 0.55)
  ..._mordeEHandStages(),
  mordekaiser_e_pit_rim: () => _mordeStadiumBand(440, 130, 30, 6),
  mordekaiser_e_pit_floor: () => _mordeStadiumFloor(440, 130), // 판정 길이 800·폭 200보다 조금 넓게(공식 영상)
  mordekaiser_e_pit_wall: () => _mordeStadiumWall(440, 130, 45, 6),
  mordekaiser_passive_cyclone: () => _mordeDome(360, 150), // ×0.95·1.5(CycloneDark) → 반경 340, 높이 225
  mordekaiser_passive_cyclone_b: () => _mordeDome(370, 70), // 가장자리 가시 소용돌이(×1.1)
  mordekaiser_passive_ring: () => lolMeshRing(320, 370, 64), // 바닥 테두리
  mordekaiser_passive_rippleedge: () => lolMeshFrustum(355, 372, 60, 64), // ×1.15 바깥 물결 벽
  // 오라 안 바닥 구덩이(Passive_Pit_B·Pit_A_Cap)는 원작이 스텐실로 바닥을 파내 그린다 - 이 엔진은 스텐실을 못 그려 불투명한 원판만 남아서 모양을 두지 않는다(그리지 않음)
  // 흩날리는 쇳조각(공식 P1 영상의 푸른 삼각 조각, ×0.5 → 약 25)
  mordekaiser_base_w_active_piece1: () => _lolMeshGrid(1, 1, (a, b) => ({ p: [(a - 0.5) * 50 * (1 - b), 0, (b - 0.5) * 50], uv: [a, b] })),
  mordekaiser_base_w_aura_ring_mesh: () => lolMeshFrustum(60, 64, 24, 40), // 몸 둘레 쇠 고리(×2.5)
  mordekaiser_base_r_smoke_a: () => lolMeshFrustum(250, 120, 700, 32), // W 불기둥(×0.22·0.32 → 반경 55, 높이 225 - 공식 W1 영상)
  // 평타 휘두름(손으로 쓴 정의): 앞 반원 띠, 몸 높이 100, 반경 40 → 230(평타 사거리 175 + 몸)
  mordekaiser_ha_swipe_l2r: () => lolMeshBand(40, 230, -100, 100, 24, 100),
  mordekaiser_ha_swipe_r2l: () => lolMeshBand(40, 230, 100, -100, 24, 100),
});
// 170차: 노틸러스(원작 정의 4개 + 손으로 쓴 정의 - tools/nautilus_vfx_authored.py). .scb는 공개되지 않아 근사 모양.
//   닻(Nautilus_Base_Q_anchor*.scb)은 모양을 두지 않는다 - 게임 모델의 닻을 떼어 그린다(nautilus_lol_vfx.js).
Object.assign(LOL_VFX_MESH_SHAPES, {
  nautilus_base_w_shield_sphere: () => lolMeshSphere(11, 32, 16), // W 보호막 공: 원작 배율 (11.5, 10, 10) → 반지름 약 125(공식 W1 영상 몸을 감싸는 청록 공)
  // W 보호막 둥근 창(원작 common_viewport_shield_03.scb 근사): 몸 둘레 반지름 R에 바깥을 보는 세운 판 n장(한 변 2h).
  //   판 사이는 같은 자리 꼭짓점을 겹쳐 넓이 0으로 잇고, 틈 칸은 u = 1(텍스처 가장자리 - 투명)만 읽어 보이지 않는다.
  nautilus_w_portholes: () => lolMeshPortholes(6, 72, 28),
  nautilus_w_portholes_glow: () => lolMeshPortholes(6, 74, 40),
  // 평타 휘두름(손으로 쓴 정의): 앞 반원 띠, 높이 110, 반경 50 → 220(평타 사거리 175 + 몸)
  nautilus_ha_swing_l: () => lolMeshBand(50, 220, -100, 100, 24, 110),
  nautilus_ha_swing_r: () => lolMeshBand(50, 220, 100, -100, 24, 110),
  nautilus_ha_swing_down: () => lolMeshBand(40, 240, -40, 40, 16, 60), // 패시브·R 내려찍기: 앞쪽 좁은 부채꼴
});
// 275차: 아트록스 원작 정의(연결 파일 *_Multi_Skins_*.bin에서 꺼낸 56개)의 메시 - .scb는 공개되지 않아 근사한다.
// 휘두름 자국(BA_Trail_01·Q_Trail_01~03): 원작 애니메이션(아트록스 GLB의 같은 클립)에서 검(Weapon → Weapon_Tip) 자취를 30fps×4로 뽑아
//   날 끝(v 0)과 날의 1/4 지점(v 1) 사이를 잇는 띠로 만들었다(열 17개 = 날 끝 자취 길이로 고르게, u = 휘두르는 방향).
//   뽑은 구간: BA_Trail_01 = Attack3 0.17~0.37초(원작 정의에 회전·배율이 없는 평타 3), Q_Trail_01 = Q1_Ult 0.40~0.735초,
//   Q_Trail_02 = Q2_Ult 0.467~0.77초, Q_Trail_03 = Q3_Ult 0.233~0.70초(각 클립의 원작 이벤트 프레임 → 검이 땅에 닿을 때).
//   원작 에미터가 메시를 돌리고(birthRotation0)·늘이므로(birthScale0) 그 역을 미리 걸어 둔다 - 그려지면 애니메이션의 검 자취와 겹친다.
//   평타 1·2(회전 -20°·40°, 좌우 뒤집기)와 R 평타(-30°X)는 원작처럼 같은 메시를 돌려 쓴다.
const _AATROX_SWING = { // 열마다 [날 끝 x, y, z, 안쪽 x, y, z] (LoL 단위, 아트록스 발밑 기준, +Z 앞)
  ba_trail_01: [[19,269,-186,101,296,-62],[67,289,-167,101,287,-20],[111,277,-136,96,270,14],[145,250,-94,86,247,44],[168,223,-44,71,225,71],[184,205,11,53,197,86],[181,189,71,34,171,97],[161,173,128,14,145,106],[119,171,178,-10,137,110],[64,167,215,-36,130,110],[2,155,235,-60,123,104],[-63,140,237,-83,116,92],[-125,123,222,-103,109,73],[-174,108,182,-116,106,42],[-213,98,131,-125,107,9],[-236,86,73,-120,107,-22],[-234,70,11,-101,108,-50]],
  q_trail_01: [[-14,317,-161,-15,457,-127],[-13,367,-178,-15,470,-83],[-11,423,-186,-13,480,-60],[-24,444,-140,-15,467,-8],[-15,470,-101,-15,443,43],[-11,487,-50,-13,417,91],[-11,479,7,-13,379,117],[-11,468,63,-13,339,140],[-11,442,116,-14,301,161],[-12,407,167,-14,265,180],[-12,372,218,-15,229,199],[-12,323,250,-15,191,200],[-12,264,267,-15,153,187],[-11,205,283,-14,116,174],[-11,142,276,-14,81,158],[-10,79,268,-13,45,142],[-9,16,261,-13,10,126]],
  q_trail_02: [[6,571,-42,-103,502,-78],[-23,581,-97,-115,490,-58],[-86,563,-120,-131,475,-28],[-152,524,-141,-148,461,-23],[-204,486,-117,-158,441,1],[-233,459,-59,-151,414,36],[-239,436,9,-130,389,70],[-223,410,72,-101,359,94],[-182,390,124,-70,329,106],[-122,386,165,-41,303,106],[-52,374,173,-12,278,99],[22,358,171,18,254,90],[76,307,166,36,223,81],[124,247,159,51,189,72],[161,186,137,63,156,59],[185,124,97,72,123,42],[208,61,58,81,89,25]],
  q_trail_03: [[-69,540,-204,-60,639,-113],[-55,595,-211,-45,664,-96],[-42,637,-194,-32,675,-65],[-28,653,-157,-23,645,-22],[-22,611,-117,-18,576,13],[-41,552,-135,-31,499,19],[-29,565,-88,-18,463,67],[-8,588,-20,-2,440,116],[1,560,51,-2,393,129],[9,528,120,-2,346,142],[14,467,172,-2,299,151],[20,406,224,-2,252,161],[16,333,255,-2,204,164],[9,256,280,-2,156,166],[4,177,293,-1,108,164],[1,95,291,0,60,159],[-1,14,288,1,11,154]],
};
function _aatroxSwing(key, rot, sc) {
  const cols = _AATROX_SWING[key], n = cols.length - 1;
  const g = _lolMeshGrid(2, n, (a, b) => { const c = cols[Math.round(a * n)]; return { p: [c[0] + (c[3] - c[0]) * b, c[1] + (c[4] - c[1]) * b, c[2] + (c[5] - c[2]) * b], uv: [a, b] }; });
  const s = _vexPre(g, rot);
  return Object.assign({}, s, { pos: s.pos.map((p) => [p[0] / sc[0], p[1] / sc[1], p[2] / sc[2]]) });
}
Object.assign(LOL_VFX_MESH_SHAPES, {
  aatrox_base_ba_trail_01: () => _aatroxSwing('ba_trail_01', [0, 0, 0], [1, 1, 1]),
  aatrox_base_q_trail_01: () => _aatroxSwing('q_trail_01', [0, 180, 0], [1.2, 1, 1.2]),
  aatrox_base_q_trail_02: () => _aatroxSwing('q_trail_02', [0, 150, 0], [1.2, 0.9, 1.2]),
  aatrox_base_q_trail_03: () => _aatroxSwing('q_trail_03', [0, 180, 0], [1.2, 1, 1.2]),
  // 반구들(u = 둘레, v = 꼭대기 0 → 가장자리 1): 크기는 원작 birthScale0을 곱한 뒤 공식 영상(ability_0266_*)의 크기가 되게
  aatrox_base_q_cone_blast: () => _ornnMeshDome(165, 0.35), // Q3·R 공포 폭발 돔: ×1.8 → 반지름 약 300(공식 Q1 영상의 3타 원과 같은 크기), 높이 배율이 1 → 2 → -0.3으로 솟았다 꺼진다
  aatrox_base_aa_crit_dome: () => _ornnMeshDome(60, 0.7), // 치명타 적중 붉은 돔(×1.5 → 90)
  aatrox_base_e_dash_half_sphere: () => _ornnMeshDome(50, 1), // E 출발·강화 평타 불꽃 반구(×2.8~3 → 150, 원작 회전 90°X로 앞을 본다)
  aatrox_base_w_blackhole_geo: () => _ornnMeshDome(200, 1), // W 사슬 대상의 붉은 공(×0.35·0.5 → 반지름 70·높이 100 - 공식 W1 영상)
  aatrox_base_w_suckin_cone: () => lolMeshFrustum(60, 15, 50, 32), // W 빨려 드는 불씨 원뿔(×2·1.5 → 반지름 120)
  aatrox_base_w_ground_ring: () => lolMeshBand(50, 110, 0, 360, 48, 1), // W 영역 고리(×2.5 → 125~275): 바깥(v 0)이 밝은 선, 안으로 흘러내림
  aatrox_base_w_core_sphere: () => lolMeshSphere(50, 24, 12, 0), // 패시브 발동·귀환 빛 공(×1~1.5)
  aatrox_base_r_swirl: () => lolMeshFrustum(10, 16, 28, 24), // R 공포 소용돌이(×6 → 반지름 60~96, 높이 170)
  aatrox_base_death_revivenoodles: () => lolMeshBand(30, 160, 0, 360, 48, 2), // 부활·귀환 바닥 핏줄 고리
  aatrox_base_w_down_move_crack: () => _lolMeshGrid(1, 1, (a, b) => ({ p: [-15 + 30 * a, 0, 15 - 30 * b], uv: [a, b] })), // W 불덩이가 지나간 갈라짐(작은 판)
  global_debuff_ampen_shield_glow: () => _lolMeshGrid(4, 8, (a, b) => { const t = (a - 0.5) * 1.6; return { p: [Math.sin(t) * 45, 90 * (1 - b), Math.cos(t) * 45 - 45], uv: [a, b] }; }), // 패시브 표식(휘어진 방패 면)
  illaoi_base_q_impactcard: () => _lolMeshGrid(1, 1, (a, b) => ({ p: [0, 2 * (1 - b), -1 + 2 * a], uv: [a, b] })), // Q1 땅을 찍는 세운 판(×50·60 → 높이 100·길이 120)
});
const _lolMeshCache = new Map();
function lolVfxMeshShape(path) {
  if (!path) return null;
  const key = String(path).replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.(scb|sco|skn)$/, '');
  if (_lolMeshCache.has(key)) return _lolMeshCache.get(key);
  const f = LOL_VFX_MESH_SHAPES[key], shape = f ? f() : null;
  _lolMeshCache.set(key, shape);
  return shape;
}
// 269차: 공용 기절 표시(원작 Shared/Particles/LOC_Stun)의 RadialDiscWarped.scb - 공개되지 않아 근사.
//   이름(방사형 원판)대로 u = 둘레, v = 중심 → 가장자리로 텍스처(Stun_Radial 줄무늬)를 감아 원작의 u 흐름(초당 0.5)이 소용돌이로 돈다.
//   반지름 130 × 원작 birthScale 0.3 ≈ 39(공식 레넥톤 W1 영상 3.2초 - 머리 위 소용돌이 지름이 어깨 폭쯤).
//   "Warped"는 가운데가 살짝 솟은 모양으로 근사하고, 가운데·가장자리는 알파로 부드럽게 사라지게 한다.
Object.assign(LOL_VFX_MESH_SHAPES, { radialdiscwarped: () => _lolMeshGrid(6, 40, (a, b) => {
  const ang = a * Math.PI * 2, r = 130 * (0.12 + 0.88 * b);
  return { p: [Math.sin(ang) * r, 24 * (1 - b) * (1 - b), Math.cos(ang) * r], uv: [a, b], a: Math.min(1, b / 0.25) * Math.min(1, (1 - b) / 0.2) };
}) });
// 267차: 레넥톤 분노 Q 불꽃(원작 텍스처 Renekton_Base_Q_cas_rage_Renekton_Runewars_Swipe - 가로로 흐르는 꼬리 띠, 왼쪽이 밝은 머리).
//   평평한 판에 붙이면 네모 테두리가 보였다 → 한 바퀴 띠(반지름 150~360, u = 둘레 방향)에 둘러 회전 베기 불꽃 고리로 근사(원작 .scb 미공개).
Object.assign(LOL_VFX_MESH_SHAPES, {
  renekton_base_q_rage_band: () => lolMeshBand(150, 360, 0, 360, 48, 0),
  // Q 회전 베기 소용돌이(원작 텍스처 Renekton_Base_Q_Erode_01): 텍스처 가장자리가 완전히 검지 않아(최대 13/255) 더하기로 그리면
  //   네모 테두리가 비쳤다 → 같은 텍스처를 평면 좌표 그대로 입힌 원판(반지름 100, 가장자리 15%에서 알파 0으로)에 그린다.
  renekton_base_q_swirl_disc: () => _lolMeshGrid(8, 48, (a, b) => {
    const ang = a * Math.PI * 2, R = 100, x = Math.sin(ang) * R * b, z = Math.cos(ang) * R * b;
    return { p: [x, 0, z], uv: [0.5 + x / (2 * R), 0.5 - z / (2 * R)], a: Math.max(0, Math.min(1, (1 - b) / 0.15)) };
  }),
});
// 177차: 세트(원작 정의 40개). .scb는 공개되지 않아 근사 모양 - 크기는 원작 정의의 birthScale0·scale0와 공식 스킬 영상으로 정했다.
//   휘두름 메시는 한 바퀴 띠로 두고(원작 uvScale 0.5 → 텍스처가 반 바퀴만 덮는다) 방향은 텍스처 흐름이 맡는다.
const _settSaucer = (R, h) => _lolMeshGrid(4, 32, (a, b) => { const t = a * Math.PI * 2; return { p: [Math.sin(t) * R * b, h * b, Math.cos(t) * R * b], uv: [a, b], a: Math.sin(Math.min(1, b * 1.15) * Math.PI * 0.5) }; });
const _settComet = (r, L) => _lolMeshGrid(8, 16, (a, b) => { const t = a * Math.PI * 2, k = Math.sqrt(1 - b) * r; return { p: [Math.sin(t) * k, Math.cos(t) * k, -L * b], uv: [a, b] }; });
// R 구덩이: 원작 메시는 움푹한 그릇이지만 이 게임 바닥에 묻히면 테두리만 짙은 고리로 보여(177차 점검) 바닥 바로 위 원판으로 둔다.
//   텍스처(금 간 구덩이)는 불투명이라 바깥 30%에서 투명하게 흐린다. uv는 위에서 본 평면 투영.
const _settCrater = (R, h) => _lolMeshGrid(6, 40, (a, b) => { const t = a * Math.PI * 2, x = Math.sin(t) * R * b, z = Math.cos(t) * R * b; return { p: [x, h, z], uv: [0.5 + x / (2 * R), 0.5 - z / (2 * R)], a: Math.min(1, Math.max(0, (1 - b) / 0.3)) }; });
// W 바닥 사다리꼴(+X 방향 길이 L, 시작 반폭 w0 → 끝 반폭 w1): u = 가로, v = 세트 0 → 끝 1
const _settTrapX = (L, w0, w1) => _lolMeshGrid(4, 4, (a, b) => { const w = w0 + (w1 - w0) * b; return { p: [L * b, 0, (a - 0.5) * 2 * w], uv: [a, b] }; });
const _settTrapZ = (L, w0, w1) => _lolMeshGrid(4, 4, (a, b) => { const w = w0 + (w1 - w0) * b; return { p: [(a - 0.5) * 2 * w, 0, L * b], uv: [a, b] }; });
Object.assign(LOL_VFX_MESH_SHAPES, {
  sett_base_ba_01_mesh: () => lolMeshBand(100, 170, 0, 360, 48, 0), // 평타 왼손: 배율 (0.7, 0, 0.3) → 가로 약 120 × 앞뒤 50 납작한 고리, 높이 160
  sett_base_ba_swipe_02: () => lolMeshBand(60, 140, 0, 360, 48, 110), // 오른손(패시브) 강타: 몸 높이 110
  sett_base_q_swipe_a_mesh: () => lolMeshBand(70, 160, 0, 360, 48, 110), // Q 왼손 훅(배율 1.2 → 반경 84~192)
  sett_base_q_swipe_b_mesh: () => lolMeshBand(70, 160, 360, 0, 48, 110), // Q 오른손 훅(반대로 돈다)
  sett_base_saucer_mesh: () => _settSaucer(10, 4), // 공기 압력 고리(접시): 배율 10~50 → 반경 100~500
  sett_base_comet_mesh: () => _settComet(10, 100), // 혜성 꼬리: 머리 반경 10, 뒤(−Z)로 100
  sett_base_air_mesh: () => _ornnMeshDome(50, 1), // E 공기 덮개: 배율 (2.4, 2.5, 3) → 120~150
  sett_base_plane: () => lolMeshPlane(25, 25), // E 바닥 판: 배율 9 × 8 → 450 × 400
  sett_base_w_ground_layer: () => _settTrapX(60, 12.5, 26), // W 바닥 사다리꼴: 배율 13 × 12 → 길이 780, 폭 300 → 620
  sett_base_w_ground_cone: () => _settTrapZ(527, 150, 310), // W 사다리꼴 테두리: 배율 (1, 1, 1.5) → 길이 790
  sett_base_r_crater: () => _settCrater(1, 0.01), // R 구덩이: 배율 300 → 반경 300, 바닥 위 약 3
  sett_base_r_ring: () => lolMeshFrustum(10, 11, 3, 40), // R 충격 벽: 배율 50 × 0.32~0.56 → 반경 160~280
  sett_base_r_taurus: () => lolMeshFrustum(100, 110, 30, 40), // R 톱니 고리 벽: 배율 3 × 0.8~1.25 → 반경 240~375
  sett_base_r_cas_shockwave: () => lolMeshRing(60, 100, 48), // R 바닥 충격파: 배율 4 × 0.24~1.2 → 반경 96~480
  sett_base_r_cylinder: () => lolMeshFrustum(5, 5, 20, 24), // R 돌진 바람 원통: 배율 15 → 반경 75
});
// 266차: 공식 P1 영상의 보호막은 경선·위선 격자가 아니라 여러 방향으로 기운 원(대원) 여러 개가 엮인 털실 공 모양이다.
//   원작 메시는 공개되지 않아, 반지름 150 구 위에 기울기가 다른 대원 20개를 가는 띠로 놓아 근사한다.
//   띠의 가로(u)는 격자 텍스처(Z_ShieldGrid, 32px마다 3px 흰 줄)의 줄 하나(24~40px)만 덮어 가는 선이 된다.
//   띠 사이를 잇는 면은 알파 0 꼭짓점을 겹쳐 두어 보이지 않는다. 기울기는 황금각 나선으로 고르게 흩었다(결정적).
function _blitzShieldRings(n, R, w, segs) {
  const axes = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n, r = Math.sqrt(1 - y * y), t = i * 2.39996323;
    axes.push([Math.cos(t) * r, y, Math.sin(t) * r]);
  }
  const basis = (nx) => { // 축에 수직인 두 단위 벡터
    const ref = Math.abs(nx[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nz = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return v.map((x) => x / l); };
    const e1 = nz(cr(nx, ref)); return [e1, cr(nx, e1)];
  };
  const B = axes.map(basis);
  return _lolMeshGrid(n * 4 - 1, segs, (a, b) => {
    const row = Math.round(b * (n * 4 - 1)), ring = Math.floor(row / 4), k = row % 4, ax = axes[ring], [e1, e2] = B[ring];
    const th = a * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th), side = k < 2 ? -1 : 1, off = side * w / R;
    const p = [0, 1, 2].map((j) => (e1[j] * c + e2[j] * sn + ax[j] * off) * R);
    return { p, uv: [k < 2 ? 24 / 256 : 40 / 256, a * 4], a: k === 0 || k === 3 ? 0 : 1 };
  });
}
Object.assign(LOL_VFX_MESH_SHAPES, {
  blitzcrank_base_p_shield_rings: () => _blitzShieldRings(20, 150, 5.5, 48),
});
// 183차: 리산드라(원작 정의 36개). .skn 셋(E 손·R 얼음 첨탑·R 바닥 조각)은 원작 OBJ(lol_vfx_mesh_data.js), .scb는 공개되지 않아 근사 모양.
//   크기는 원작 정의의 birthScale0·scale0와 공식 스킬 영상(ability_0127_*)으로 정했다. 방향은 엔진의 회전 순서(Z → X → Y)로 원작 birthRotation0을
//   거친 뒤의 모습을 기준으로 잡았다 - 원작 메시의 실제 축은 알 수 없어 [추정]이다.
// 마름모 단면 결정 기둥(Y축으로 늘임): secs = [[y, 반폭 x, 반두께 z], ...], 텍스처 영역 u0~u1·v0~v1. alongU면 길이 방향이 u(가로로 그린 창 텍스처).
function _lissCrystal(secs, u0, u1, v0, v1, alongU = false) {
  const n = secs.length - 1, y0 = secs[0][0], y1 = secs[n][0], ring = [[-1, 0], [0, 1], [1, 0], [0, -1], [-1, 0]], across = [0, 0.5, 1, 0.5, 0];
  return _lolMeshGrid(n, 4, (a, b) => {
    const [y, hx, hz] = secs[Math.round(b * n)], k = Math.round(a * 4), t = (y - y0) / (y1 - y0 || 1);
    const along = alongU ? u0 + (u1 - u0) * t : v0 + (v1 - v0) * t, ac = alongU ? v0 + (v1 - v0) * across[k] : u0 + (u1 - u0) * across[k];
    return { p: [ring[k][0] * hx, y, ring[k][1] * hz], uv: alongU ? [along, ac] : [ac, along] };
  });
}
// 여러 결정을 한 모양으로(위치·기울기를 준 결정 기둥 묶음) - parts의 각 모양을 삼각형으로 합친다
function _lissMerge(parts) {
  const pos = [], uv = [], idx = [];
  for (const { g, dx = 0, dz = 0, tilt = 0, yaw = 0 } of parts) {
    const base = pos.length, ct = Math.cos(tilt * _lolDeg), st = Math.sin(tilt * _lolDeg), cy = Math.cos(yaw * _lolDeg), sy = Math.sin(yaw * _lolDeg);
    for (let i = 0; i < g.pos.length; i++) {
      let [x, y, z] = g.pos[i];
      [x, y] = [x * ct + y * st, -x * st + y * ct]; // 바깥(+X)으로 기울임
      [x, z] = [x * cy + z * sy, -x * sy + z * cy];
      pos.push([x + dx, y, z + dz]); uv.push(g.uv[i]);
    }
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const p0 = base + r * (g.cols + 1) + c, p1 = p0 + 1, q0 = p0 + g.cols + 1, q1 = q0 + 1;
      idx.push(p0, q0, p1, p1, q0, q1);
    }
  }
  return { pos, uv, idx };
}
// 원뿔(+Y로 높이 h, 밑 반지름 r): u = 둘레, v = 끝 0 → 밑 1 / along 'negx'면 -X로 눕힌다
const _lissCone = (r, h, axis = 'y') => _lolMeshGrid(4, 24, (a, b) => {
  const t = a * Math.PI * 2, rr = r * b, x = Math.sin(t) * rr, z = Math.cos(t) * rr, y = h * (1 - b);
  return { p: axis === 'negx' ? [-y, x, z] : [x, y, z], uv: [a, b], a: Math.min(1, (1 - b) * 3) };
});
// Z축 나선 원통(바람 소용돌이): 반지름 r, z 0 → L, 둘레 u, 길이 v
const _lissHelix = (r, L) => _lolMeshGrid(6, 24, (a, b) => { const t = a * Math.PI * 2; return { p: [Math.sin(t) * r, Math.cos(t) * r, L * b], uv: [a, b], a: Math.sin(b * Math.PI) }; });
// 얼음 덩어리(자신 R): 육각 결정 기둥 여럿 - 가운데 큰 기둥(반지름 60, 높이 150)과 둘레의 기울어진 작은 기둥 6개(높이 90~120)
const _lissIceBlock = (k = 1) => _lissMerge([
  { g: _lissCrystal([[0, 55 * k, 55 * k], [110 * k, 60 * k, 60 * k], [150 * k, 8 * k, 8 * k]], 0.05, 0.42, 0.45, 0.05) },
  ...[0, 60, 120, 180, 240, 300].map((yaw, i) => ({ g: _lissCrystal([[0, 26 * k, 26 * k], [(70 + 15 * (i % 3)) * k, 22 * k, 22 * k], [(95 + 15 * (i % 3)) * k, 4 * k, 4 * k]], 0.55, 0.98, 0.85, 0.45),
    dx: Math.cos(yaw * _lolDeg) * 48 * k, dz: -Math.sin(yaw * _lolDeg) * 48 * k, tilt: 28, yaw })),
]);
Object.assign(LOL_VFX_MESH_SHAPES, {
  // Q 얼음창: 회전 (270, 180, 0)을 거치면 +Y가 앞(+Z)이 된다. 배율 (0.49, 0.56, 0.64) → 길이 약 190·폭 30(공식 영상: 챔피언 키만 한 창).
  //   텍스처 아래쪽 밝은 가로 창(u 0.15~0.95, v 0.76~0.92 - 밝은 띠)을 길이 방향으로 입힌다 - 왼쪽(u 0.15)이 뾰족한 끝.
  lissandra_q_spike_01: () => _lissCrystal([[-170, 6, 5], [-100, 22, 16], [60, 26, 18], [140, 12, 8], [170, 1, 1]], 0.95, 0.15, 0.76, 0.92, true),
  // Q 파편 폭발 원뿔(다른 챔피언과 같이 쓰는 이즈리얼 총구 원뿔) - 끝이 -X(회전 (0, 90, 0)을 거치면 앞)로 벌어진다고 보았다[추정].
  //   배율 (7, 17, 7) × 최대 (7, 10, 7) → 길이 약 200, 반지름 50. E 시전(배율 12 × 4)에서는 길이 60의 작은 섬광.
  common_ezreal_pulsefire_muzzle_cone: () => _lissCone(0.7, 1.2, 'negx'),
  // 얼음 결정 조각(평타·적중·패시브 폭발): 길이 12·폭 6 → 배율 2~6이면 24~72
  lissandra_ba_crystal: () => _lissCrystal([[-6, 0.5, 0.5], [-2, 3, 2.5], [3, 2.5, 2], [6, 0.4, 0.4]], 0.0, 0.6, 0.05, 0.45), // 어두운 남색 면 + 왼쪽 밝은 모서리(공식 영상: 검푸른 조각)
  // W 속박 결정: 원작은 바닥 50 아래(EmitterPosition)에서 50° 기울여 솟는다. 배율은 5.5 × 붙은 대상 크기 배율(0.005 × 130 = 0.65) ≈ 3.6이고
  //   수명이 무한(-1)이라 높이 배율이 처음 값(0.5)에 머문다 → 길이 방향 약 1.8. 길이 105면 땅 위로 약 70(공식 영상: 허리 높이 결정이 발을 둘러싼다).
  lissandra_crystal_root: () => _lissCrystal([[0, 9, 6], [65, 7, 5], [105, 0.5, 0.5]], 0.0, 0.45, 1, 0),
  // E 갈퀴 뒤 얼음 가시: 가로 0.4 × 높이 0.35 십자 판 → 배율 140이면 56 × 49(공식 영상: 갈퀴 뒤로 낮고 가는 검은 자국), 텍스처 위쪽 줄(가시)
  lissandra_e_crystal: () => _lissMerge([
    { g: _lolMeshGrid(1, 1, (a, b) => ({ p: [-0.2 + 0.4 * a, 0.35 * (1 - b), 0], uv: [a, 0.02 + 0.46 * b] })) },
    { g: _lolMeshGrid(1, 1, (a, b) => ({ p: [0, 0.35 * (1 - b), -0.2 + 0.4 * a], uv: [a, 0.52 + 0.46 * b] })) },
  ]),
  // E 도착 소용돌이: 반지름 40 → 55, 높이 70(배율 1.1 × 최대 (0.5, 3, 0.5))
  lissandra_e_swirl: () => lolMeshFrustum(40, 55, 70, 32),
  // 패시브 노예 주위 바람 나선: Z축 원통 - 회전 X 90 + 배율 -5로 위로 선다. 반지름 1.6 × 48 = 77, 길이 24 × 5 = 120
  lissandra_base_windhelix: () => _lissHelix(1.6, 24),
  // 자신 R 얼음 덩어리(배율 (1.3, 1.3, 1.5) → 높이 약 200, 폭 약 200)·번쩍임 덮개
  lissandra_r_iceblock: () => _lissIceBlock(1),
  lissandra_r_iceblock_flash: () => _lissIceBlock(1.04),
  lissandra_r_selfcast_swhoosh: () => lolMeshFrustum(70, 50, 150, 32), // 자신 R 휘감는 바람(배율 1.8·1.4 → 반지름 90~125, 높이 210)
  // W: 바닥 금(배율 4 → 반지름 450), 퍼지는 오로라 벽(배율 3 × 0.5 → 2: 반지름 110 → 450), 얼음 물결 고리(배율 7 → 반지름 450)
  lissandra_w_cracks: () => lolMeshRing(8, 112, 48),
  lissandra_w_cloud_geo: () => lolMeshFrustum(75, 80, 18, 48),
  lissandra_w_praxiswave_geo: () => lolMeshFrustum(64, 64, 10, 48),
  // R 검은 얼음 테두리 빛(배율 9 → 반지름 550)
  lissandra_r_groundchunks_growflat: () => lolMeshDisc(61, 48, 6, 'polar'),
  lissandra_r_mark_swirl: () => lolMeshFrustum(40, 46, 40, 32), // R 대상 표식 소용돌이(배율 0.75 × 2~3 → 반지름 60~90)
  // 원작 .skn(OBJ): E 얼음 손, R 얼음 첨탑, R 바닥 얼음 조각
  // E 손: 원작은 땅 아래(-119)에서 손 애니메이션(Lissandra_E_Hand.anm)으로 끌어올린다 - 애니메이션이 없어 묶인 자세를 위로 옮긴다.
  //   회전 (-90, 180, 0)을 거치면 메시 +Z가 위라 +Z로 180(× 0.75 = 135) 올려 손가락이 땅 위로 나오게 했다[추정].
  lissandra_e_hand: () => { const g = lolMeshFromData('lissandra_e_hand'); if (g) g.pos = g.pos.map(([x, y, z]) => [x, y, z + 180]); return g; },
  lissandra_ult: () => lolMeshFromData('lissandra_ult'),
  lissandra_r_groundchunks_rig: () => lolMeshFromData('lissandra_r_groundchunks_rig'),
  // Q 부서지는 창(.skn이지만 꼭짓점 7천 개라 넣지 않았다): 원작처럼 Z축으로 길이 4.4·폭 0.6 → 배율 75면 길이 330(Q 창과 같은 텍스처)
  lissandraspearshatter: () => { const g = _lissCrystal([[-2.2, 0.05, 0.05], [-1.2, 0.3, 0.2], [1.2, 0.3, 0.2], [2.2, 0.05, 0.05]], 0.95, 0.15, 0.68, 0.93, true); g.pos = g.pos.map(([x, y, z]) => [x, z + 0.25, y]); return g; },
});
// 192차: 오공(tools/wukong_vfx_authored.py - 스킨 5번 정의의 구조를 기본 텍스처로). .scb는 공개되지 않아 근사 모양.
Object.assign(LOL_VFX_MESH_SHAPES, {
  // 평타 휘두름(배율 1, 회전 Y 180, 발밑 기준): 앞 반원 띠. UV는 u 방향으로 흐른다(particleUVScrollRate -12 → -2.4) - 반경 40 → 220(평타 사거리 175 + 몸), 높이 90
  wukong_base_ba_01_swipe: () => lolMeshBand(40, 220, 80, -80, 24, 90),
  wukong_base_ba_02_swipe: () => lolMeshBand(40, 220, -80, 80, 24, 100),
  wukong_base_ba_03_swipe: () => lolMeshBand(40, 200, 40, -140, 24, 60), // E 내려찍기(Spell3): 위에서 앞으로 - 낮게
  // E 근두운 양옆 구름결(배율 (3, 15, 5), 회전 Y 90): 낮은 원뿔대 → 길이 약 150·폭 약 90·높이 60[추정]
  wukong_base_nimbussides: () => lolMeshFrustum(22, 30, 4, 32),
  // E 돌진 바람 나선(배율 (9, 9, -18)): Z축 나선 반지름 8 → 72, 길이 10 → 180(뒤로)
  monkeyking_base_e_airhelix: () => _lissHelix(8, 10),
});
// 197차: 가렌 R(tools/garen_vfx_authored.py - 스킨 6번 정의를 기본 텍스처로). .scb는 공개되지 않아 근사 모양[추정].
// 검 판: 세로 판 두 장(X·Z 방향 십자 - 어느 쪽에서 봐도 보이게), 중심이 원점. 배율 3 → 폭 190·높이 780(에미터 높이 400이라 칼끝이 바닥에 닿는다)
const _garenSwordPlane = () => ({ parts: [0, 1].map((k) => _lolMeshGrid(1, 1, (a, b) => {
  const s = -32 + 64 * a, y = 130 - 260 * b;
  return { p: k ? [0, y, s] : [s, y, 0], uv: [a, b] };
})) });
Object.assign(LOL_VFX_MESH_SHAPES, {
  garen_base_r_sword_plane: _garenSwordPlane,
  garen_ezreal_pulsefire_muzzle_cone: () => _lissCone(0.7, 1.2, 'negx'), // 공용 원뿔(이즈리얼 메시) - 이미 있는 근사와 같게
  garen_ha_ap_sphere_geo: () => lolMeshSphere(35, 24, 12, 0), // 폭발 구: 배율 2.5~3 × (0.5 → 1.4) → 반지름 약 45 → 150
  garen_base_r_praxis: () => lolMeshFrustum(40, 50, 30, 40), // 바닥에서 솟는 금빛 고리 벽: 배율 3 × (0.3 → 1) → 반지름 36 → 150
});
// 227차: 바루스(원작 스킨1 정의를 기본 이름·텍스처로 옮김 - tools/varus_vfx_port.py). .scb는 공개되지 않아 근사 모양[추정].
//   크기는 원작 정의의 birthScale0·scale0를 곱해 공식 영상(ability_0110_*)의 크기에 맞췄다(LoL 단위, Y 위, +Z 앞).
// 세운 판 두 장(X·Y 십자, 어느 쪽에서 봐도 보이게): z0 → z1로 길고 반폭 w, u = 가로, v = z0 0 → z1 1
const _varusCross = (w, z0, z1) => ({ parts: [0, 1].map((k) => _lolMeshGrid(1, 1, (a, b) => {
  const s = -w + 2 * w * a, z = z0 + (z1 - z0) * b;
  return { p: k ? [0, s, z] : [s, 0, z], uv: [a, b] };
})) });
// 나선 꼬리(+Y로 길이 L - 원작 바루스 미사일은 +Y가 진행 방향이고, 정의의 회전 [180,180,0]이 +Y를 뒤로 돌린다):
// 반지름 r에서 끝으로 갈수록 좁아지며 감긴다, u = 둘레, v = 밑 0 → 끝 1. 끝·밑은 꼭짓점 알파로 사라진다
const _varusSwirl = (r, L, turns = 1.5) => _lolMeshGrid(8, 24, (a, b) => {
  const t = a * Math.PI * 2 + b * turns * Math.PI * 2, rr = r * (1 - 0.6 * b);
  return { p: [Math.sin(t) * rr, L * b, Math.cos(t) * rr], uv: [a, b], a: Math.sin(Math.min(1, b * 4) * Math.PI / 2) * (1 - b) };
});
Object.assign(LOL_VFX_MESH_SHAPES, {
  // E 지대(배율 8~11): 바닥 원판 반지름 28 → 약 250~310(E 반경 300), 둥근 무늬 텍스처를 평면 좌표로
  varus_base_e_groundcrater: () => lolMeshDisc(28, 40, 6, 'planar'),
  // 가장자리에서 솟는 낮은 벽(텍스처 위 검정 → 아래 흰빛): 높이 배율 1 → 3으로 커지며 솟는다
  varus_base_e_groundcrater_concentric: () => lolMeshFrustum(30, 31, 6, 48),
  // 일그러진 벽(덩굴 텍스처): 안쪽으로 기운 고리
  varus_base_e_groundcrater_difformed: () => lolMeshFrustum(29, 25, 9, 48),
  // E 꽂힌 화살(배율 100·100·60, X로 90° 세움): 십자 판 길이 1.6 × 60 = 약 96, 폭 0.2 × 100 = 20
  varus_arrow_beam: () => _varusCross(0.2, -0.8, 0.8),
  // W 오한 표식 구슬(배율 3): 물방울 텍스처 십자 판(약 36 × 48)
  varus_base_counter: () => _varusCross(6, -8, 8),
  // R 적중 감는 덩굴 원통(배율 7.5~16 × 6): 반지름 8 → 60~130, 높이 30 → 180(공식 영상: 덩굴이 대상 몸보다 크게 감는다)
  varus_base_r_root_cylinder_1: () => lolMeshFrustum(8, 6.5, 30, 32),
  // R 화살 끝 원뿔(배율 2 × 0.8 → 1.6, X로 90° 눕힘): 반지름 3 → 15(× 3.2 = 48), 길이 40(× 3.2 = 128). 넓은 끝으로 갈수록 사라진다
  sru_dragon_ba2_conemesh: () => _lolMeshGrid(4, 24, (a, b) => { const t = a * Math.PI * 2, r = 3 + 12 * b; return { p: [Math.sin(t) * r, 40 * b, Math.cos(t) * r], uv: [a, 1 - b], a: Math.sin(Math.min(1, (1 - b) * 1.4) * Math.PI / 2) }; }),
  // Q·W 화살 끝 감기는 빛(배율 0.5~1)
  varus_base_q_swirls: () => _varusSwirl(40, 160),
  varus_base_q_swirls_2: () => _varusSwirl(45, 200),
  varus_base_w_swirls: () => _varusSwirl(45, 180),
  // Q 충전 활 끝의 뾰족한 빛(배율 1.6·0.9): 원뿔 밑 반지름 30, 높이 70
  varus_base_sharp_mesh: () => _lissCone(30, 70),
  // W 강화 충전 화살(배율 1.5, 앞 +Z로 50): 화살대·화살촉·번진 빛
  varus_base_arrow_shaft: () => _varusCross(2.5, -110, 0),
  varus_base_arrow_head: () => _varusCross(9, 0, 28),
  varus_base_arrow_blur_mesh: () => _varusCross(18, -20, 40),
  varus_base_arrow_streaks: () => _varusCross(10, -120, 10),
});
// 241차: 야스오(원작 정의 53개). .scb는 공개되지 않아 근사 모양 - 축은 원작 정의의 birthRotation0으로 정했다.
//   바람 장막(회전 ≈ 90·90·90): 메시 +X = 옆, +Y = 앞, −Z = 위. 배율(wind_wall 5·3·5)이면 폭 약 400·높이 300.
//   E 표식(회전 90·0·180, 배율 20·20·0): 메시 XY 평면이 바닥. 평타 휘두름(회전 Y 83~126°): 메시 −X 쪽(−105°) 부채꼴이 앞.
const _yasuoWall = (hw, h, bulge, back = 0, edgeOnly = 0) => _lolMeshGrid(4, 24, (a, b) => {
  const s = -1 + 2 * a, x = hw * s, k = 1 - s * s;
  return { p: [x, back + bulge * k, -h * (1 - b)], uv: [a, b], a: Math.sin(Math.PI * a) ** (edgeOnly ? 0.3 : 0.6) * Math.min(1, b * 4) };
});
const _yasuoXYRing = (rIn, rOut, segs = 48) => _lolMeshGrid(2, segs, (a, b) => {
  const t = a * Math.PI * 2, r = rOut + (rIn - rOut) * b;
  return { p: [Math.sin(t) * r, Math.cos(t) * r, 0], uv: [a, b] };
});
const _yasuoHelixZ = (r, L, turns = 2) => _lolMeshGrid(10, 24, (a, b) => {
  const t = a * Math.PI * 2 + b * turns * Math.PI * 2, rr = r * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, b * 1.4)));
  return { p: [Math.sin(t) * rr, Math.cos(t) * rr, L * b], uv: [a, b], a: Math.sin(Math.PI * b) };
});
const _yasuoTubeZ = (r, L) => _lolMeshGrid(4, 24, (a, b) => { const t = a * Math.PI * 2; return { p: [Math.sin(t) * r, Math.cos(t) * r, L * b], uv: [a, b] }; });
const _yasuoStandPlane = (hw, h) => _lolMeshGrid(1, 1, (a, b) => ({ p: [-hw + 2 * hw * a, 0, h * (1 - b)], uv: [a, b] }));
Object.assign(LOL_VFX_MESH_SHAPES, {
  yasuo_w_windwall_mesh: () => _yasuoWall(40, 60, 12), // 앞으로 볼록한 바람 벽
  yasuo_w_windwall_behind_mesh: () => _yasuoWall(40, 60, 8, -6), // 벽 뒤 겹
  yasuo_w_windwall_side_mesh: () => _yasuoWall(48, 55, 4, -10, 1), // 양 끝으로 감기는 바람(가운데는 옅게)
  yasuo_w_windwall_top_mesh: () => _lolMeshGrid(2, 24, (a, b) => ({ p: [-60 + 120 * a, -10 + 20 * b, -58], uv: [a, b], a: Math.sin(Math.PI * a) })), // 벽 위 가장자리 바람
  yasuo_base_e_big_tonado: () => lolMeshFrustum(25, 55, 100, 32), // 회오리(Q3 배율 1.75·2.5 → 반지름 44~96, 높이 250)
  yasuo_base_e_big_tonado_shape: () => lolMeshFrustum(22, 50, 100, 32),
  yasuo_base_q_knock_up_tar: () => lolMeshFrustum(90, 130, 220, 32), // Q3 맞은 대상 회오리(배율 0.5·1 → 반지름 45~65, 높이 220)
  yasuo_base_e_q_blade_trail: () => lolMeshBand(100, 145, 0, 300, 48, 40), // EQ 원형 베기(배율 1.5 → 반지름 150~217 = EQ 반경 215)
  yasuo_base_e_q_slash_black: () => lolMeshBand(70, 105, 0, 330, 48, 30),
  yasuo_e_slash_inner_circle: () => lolMeshBand(30, 75, 0, 360, 48, 20),
  yasuo_base_e_dash_timer: () => lolMeshBand(50, 100, 0, 360, 48, 10), // R 착지 뒤 바람(배율 2 → 100~200)
  yasuo_base_r_ground_blast: () => lolMeshFrustum(60, 70, 30, 40), // R 착지 충격 고리 벽(배율 0.1 → 3)
  yasuo_base_e_timer_mesh: () => _yasuoXYRing(3, 4, 48), // E 표식 고리(배율 20 → 반지름 60~80)
  yasuo_basic_attack_mesh_01: () => lolMeshBand(18, 30, -175, -35, 32, 0), // 평타 휘두름(배율 4.5~6 → 반지름 80~180)
  yasuo_base_passive_hit: () => lolMeshSphere(50, 24, 12, 55), // 결의 보호막 구(배율 1.75 → 반지름 87)
  yasuo_base_passive_wind: () => lolMeshSphere(55, 24, 12, 60),
  yasuo_base_q_second_swirl: () => _yasuoHelixZ(250, 3000, 2), // Q 찌르기 소용돌이(배율 0.2·0.15 → 반지름 50, 길이 450 = Q 사거리)
  yasuo_base_r_sword_wind2: () => _yasuoTubeZ(40, 120), // R 칼 바람(무기 뼈)
  yasuo_q_wind_passive: () => lolMeshFrustum(40, 50, 120, 32), // Q3 준비 몸 둘레 바람
  yasuo_base_q3_indicator_ring: () => lolMeshBand(5.2, 5.66, 0, 360, 64, 0), // 배율 38 → 반지름 198~215(EQ 반경)
  yasuo_base_e_dash_afterimage: () => _yasuoStandPlane(50, 150), // E 잔상 판(회전 X −60 → 비스듬히 선다)
  yasuo_base_q_ground_rock: () => lolMeshSphere(25, 8, 5, 0), // Q3 회오리가 튀기는 돌
});
// 261차: 다이애나(원작 정의 31개). R_Cas_Mesh.skn(다이애나 몸 모양)은 원작 OBJ(lol_vfx_mesh_data.js), .scb는 공개되지 않아 근사 모양.
//   크기는 원작 정의의 birthScale0과 스킬 수치(베기 175, R 475)로 정했다. 휘두름 메시는 세트(177차)처럼 한 바퀴 띠로 두고 방향은 텍스처 흐름이 맡는다
//   (같은 칼 궤적 메시를 Attack1·2(회전 Y 180)와 Attack3(회전 0)이 함께 쓰므로 한쪽으로 치우친 모양은 어느 한쪽에서 뒤로 간다).
// 타원 원뿔대: 원작 배율이 x·z에서 달라(R 달빛 벽 (2.8, 2.226, 2.226)) 두 방향 모두 R 반경이 되게 반지름을 나눠 준다.
const _dianaEllipseWall = (rx, rz, h, segs = 48) => _lolMeshGrid(1, segs, (a, b) => {
  const ang = a * Math.PI * 2;
  return { p: [Math.sin(ang) * rx, h * (1 - b), Math.cos(ang) * rz], uv: [a, b] };
});
Object.assign(LOL_VFX_MESH_SHAPES, {
  diana_base_r_cas_mesh: () => lolMeshFromData('diana_base_r_cas_mesh'), // 원작: 다이애나 몸(키 169 × 배율 1.1~1.2)
  diana_base_ba_weapontrail: () => lolMeshBand(40, 125, 0, 360, 48, 0), // 칼 궤적: 배율 1.2~1.35 → 반경 50~170(사거리 150)
  diana_ba_swipe_01: () => lolMeshBand(60, 160, 0, 360, 48, 0), // 평타 1 휘두름 판(가운데 뼈 높이)
  diana_ba_swipe_02: () => lolMeshBand(60, 160, 0, 360, 48, 90), // 평타 2·3: 바닥 뼈에서 내므로 몸 높이 90을 넣는다
  diana_ba_swipe_03: () => lolMeshBand(60, 160, 0, 360, 48, 90),
  diana_base_ba3_floor_swipe: () => lolMeshBand(20, 100, 0, 360, 48, 2), // 베기 바닥 쓸림: 배율 1.8 → 반경 180(베기 175)
  diana_base_ba3_floor_swipe_2: () => lolMeshBand(20, 100, 0, 360, 48, 3),
  diana_base_ba3_floor_swipe_cylinder: () => lolMeshFrustum(97, 97, 30, 48), // 베기 둘레 낮은 벽: 배율 1.8 → 반경 175
  diana_base_w_shield: () => lolMeshSphere(11, 32, 16, 9), // W 보호막 구: 배율 9~11 → 반지름 약 115, 가운데 높이 약 100
  diana_base_w_sheen: () => lolMeshSphere(8, 32, 16, 6.5), // W 보호막 빛 껍질: 배율 15 → 반지름 120
  diana_base_w_orb: () => lolMeshSphere(15, 16, 8, 0), // W 구체: 배율 2 → 반지름 30
  zilean_skin05_q_indicator_teamcircle: () => lolMeshRing(35, 37.7, 64), // R 범위 고리: 배율 12.6 → 반지름 440~475
  diana_base_r_ult_praxis_fire: () => _dianaEllipseWall(170, 213, 40), // R 달빛 벽: 475 ÷ 2.8 · 475 ÷ 2.226, 높이 2.226 × 40 ≈ 90
  diana_base_r_aoe_2: () => _dianaEllipseWall(170, 213, 20),
  diana_base_r_expo_cylinder: () => lolMeshFrustum(100, 100, 100, 48), // R 솟는 빛 기둥: 배율 4.5 → 반경 450, 높이 3 → 300
});
// 273차: 돌거북 나뉘기 투사체(원작 SRU_Krug_Spawn_Mis의 krugMesh - SRU_Krugs_Mis_Mesh.scb, 텍스처 SRU_KrugMini_base_TX_CM) - 공개되지 않아 근사.
//   던진 돌거북이 몸을 웅크린 바위 덩어리로 날아가는 것을 공(반지름 30 × 원작 birthScale 1.25 ≈ 작은 돌거북 몸 반지름)으로, 텍스처는 위도·경도로 감는다.
Object.assign(LOL_VFX_MESH_SHAPES, { sru_krugs_mis_mesh: () => _lolMeshGrid(10, 20, (a, b) => {
  const th = a * Math.PI * 2, ph = b * Math.PI, R = 30;
  return { p: [Math.sin(ph) * Math.sin(th) * R, Math.cos(ph) * R, Math.sin(ph) * Math.cos(th) * R], uv: [a, b] };
}) });
// 273차: 신속의 성소 시야 고리(원작 SRU_Crab_Base_Z_VisionRing_Green·Red)의 .scb 두 개 - 공개되지 않아 근사.
//   성소 범위(반지름 500) 가장자리에 두른 띠로 본다. u = 둘레(텍스처를 여러 번 되풀이 - 원작 u 흐름이 둘레를 따라 돈다), v = 바깥 0 → 안 1.
//   - speed_edge_indicator_01: 가운데에 밝은 빛줄기가 있는 가로 줄 텍스처 → 가는 띠(480~520), 둘레에 4번.
//   - speed_water_edge_01: 위쪽이 물거품인 물가 텍스처(SRU_River_Shore_01) → 넓은 띠(440~520), 둘레에 8번.
const _lolShrineBand = (rIn, rOut, rep) => _lolMeshGrid(1, 96, (a, b) => {
  const ang = a * Math.PI * 2, r = rOut + (rIn - rOut) * b;
  return { p: [Math.sin(ang) * r, 0, Math.cos(ang) * r], uv: [a * rep, b] };
});
Object.assign(LOL_VFX_MESH_SHAPES, {
  common_sru_sigil_speed_edge_indicator_01: () => _lolShrineBand(480, 520, 4),
  common_sru_sigil_speed_water_edge_01: () => _lolShrineBand(440, 520, 8),
});
