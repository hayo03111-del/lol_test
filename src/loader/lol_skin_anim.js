/* ============================================================
   265차: 원작 뼈대 메시(.skn)·뼈대(.skl)·동작(.anm) 읽기와 재생
   ------------------------------------------------------------
   원작 파일을 그대로 읽는다(tools/fetch_epic_anim.js가 Riot 공식 패치 CDN의 Map11.wad.client에서 꺼낸 것).
   형식은 LeagueToolkit(SkinnedMesh·RigResource·CompressedAnimationAsset·UncompressedAnimationAsset)과 같다.
   - .skn: 'r3d2' 0x00112233, 버전 4.x(서브메시·꼭짓점: 위치, 뼈 번호 u8×4, 가중치 f32×4, 법선, uv[, 색][, 접선])
   - .skl: 새 형식(0x22FD4FC3) - 관절(부모, 로컬 TRS, 역바인드 TRS, 이름 해시)과 영향 목록(skn 뼈 번호 → 관절)
   - .anm: 'r3d2canm'(압축, 1~3판) / 'r3d2anmd'(비압축 4·5판). 관절은 이름의 ELF 해시로 맞춘다.
   재생: 압축 동작은 관절·종류(회전·이동·크기)마다 띄엄띄엄 놓인 키 사이를 Catmull-Rom(시간 간격 반영)으로 잇는다.
   [근사] 원작 평가기의 정확한 가중치 식은 공개 자료에서 확인하지 못했다(같은 키를 지나는 매끄러운 곡선).
   ============================================================ */

// ELF 해시(소문자) - .anm 관절 해시, .skl 관절 nameHash
function lolElfHash(s) {
  let h = 0;
  s = String(s).toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h = ((h << 4) + s.charCodeAt(i)) >>> 0;
    const g = h & 0xF0000000;
    if (g) h ^= g >>> 24;
    h &= ~g; h >>>= 0;
  }
  return h >>> 0;
}

function _lolStr(dv, o, n) { let s = ''; for (let i = 0; i < n; i++) { const c = dv.getUint8(o + i); if (!c) break; s += String.fromCharCode(c); } return s; }
function _lolCStr(dv, o) { let s = ''; for (let i = o; i < dv.byteLength; i++) { const c = dv.getUint8(i); if (!c) break; s += String.fromCharCode(c); } return s; }

function parseLolSkn(buf) {
  const dv = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  if (dv.getUint32(0, true) !== 0x00112233) throw new Error('not skn');
  const major = dv.getUint16(4, true), minor = dv.getUint16(6, true);
  if (major !== 4 && major !== 2) throw new Error('skn version ' + major + '.' + minor);
  let o = 8;
  const nsub = dv.getUint32(o, true); o += 4;
  const submeshes = [];
  for (let i = 0; i < nsub; i++) {
    submeshes.push({ name: _lolStr(dv, o, 64), startVertex: dv.getUint32(o + 64, true), vertexCount: dv.getUint32(o + 68, true), startIndex: dv.getUint32(o + 72, true), indexCount: dv.getUint32(o + 76, true) });
    o += 80;
  }
  if (major === 4) o += 4; // flags
  const ni = dv.getUint32(o, true), nv = dv.getUint32(o + 4, true); o += 8;
  let vsize = 52, vtype = 0;
  if (major === 4) { vsize = dv.getUint32(o, true); vtype = dv.getUint32(o + 4, true); o += 8 + 24 + 16; }
  const index = new Uint16Array(ni);
  for (let i = 0; i < ni; i++) index[i] = dv.getUint16(o + i * 2, true);
  o += ni * 2;
  const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const influence = new Uint8Array(nv * 4), weight = new Float32Array(nv * 4);
  for (let v = 0; v < nv; v++) {
    const b = o + v * vsize;
    for (let k = 0; k < 3; k++) position[v * 3 + k] = dv.getFloat32(b + k * 4, true);
    for (let k = 0; k < 4; k++) influence[v * 4 + k] = dv.getUint8(b + 12 + k);
    for (let k = 0; k < 4; k++) weight[v * 4 + k] = dv.getFloat32(b + 16 + k * 4, true);
    for (let k = 0; k < 3; k++) normal[v * 3 + k] = dv.getFloat32(b + 32 + k * 4, true);
    uv[v * 2] = dv.getFloat32(b + 44, true); uv[v * 2 + 1] = dv.getFloat32(b + 48, true);
  }
  return { major, minor, vertexType: vtype, submeshes, index, position, normal, uv, influence, weight, vertexCount: nv };
}

function parseLolSkl(buf) {
  const dv = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  if (dv.getUint32(4, true) !== 0x22FD4FC3) throw new Error('skl: 옛 형식은 지원하지 않는다');
  const jointCount = dv.getUint16(14, true), influenceCount = dv.getUint32(16, true);
  const jointsOff = dv.getInt32(20, true), influencesOff = dv.getInt32(28, true);
  const joints = [];
  for (let i = 0; i < jointCount; i++) {
    const b = jointsOff + i * 100;
    const f = (k) => dv.getFloat32(b + k, true);
    const nameOff = dv.getInt32(b + 96, true);
    joints.push({
      flags: dv.getUint16(b, true), id: dv.getInt16(b + 2, true), parent: dv.getInt16(b + 4, true), hash: dv.getUint32(b + 8, true), radius: f(12),
      t: [f(16), f(20), f(24)], s: [f(28), f(32), f(36)], r: [f(40), f(44), f(48), f(52)],
      ibT: [f(56), f(60), f(64)], ibS: [f(68), f(72), f(76)], ibR: [f(80), f(84), f(88), f(92)],
      name: _lolCStr(dv, b + 96 + nameOff),
    });
  }
  const influences = [];
  for (let i = 0; i < influenceCount; i++) influences.push(dv.getUint16(influencesOff + i * 2, true));
  return { joints, influences };
}

// 48비트 양자화 사원수(가장 큰 성분 생략) → [x, y, z, w]
function _lolQuat48(a0, a1, a2) {
  const bits = BigInt(a0) | (BigInt(a1) << 16n) | (BigInt(a2) << 32n);
  const mi = Number((bits >> 45n) & 3n);
  const S = Math.SQRT2, IS = 1 / Math.SQRT2;
  const va = Number((bits >> 30n) & 0x7FFFn) / 32767 * S - IS, vb = Number((bits >> 15n) & 0x7FFFn) / 32767 * S - IS, vc = Number(bits & 0x7FFFn) / 32767 * S - IS;
  const d = Math.sqrt(Math.max(0, 1 - (va * va + vb * vb + vc * vc)));
  return mi === 0 ? [d, va, vb, vc] : mi === 1 ? [va, d, vb, vc] : mi === 2 ? [va, vb, d, vc] : [va, vb, vc, d];
}

// 결과: { duration, fps, tracks: Map(관절 해시 → { r: [[시간, x,y,z,w]...], t: [[시간, x,y,z]...], s: [...] }) }
function parseLolAnm(buf) {
  const dv = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const magic = _lolStr(dv, 0, 8), version = dv.getUint32(8, true);
  const tracks = new Map();
  const track = (h) => { let t = tracks.get(h); if (!t) { t = { r: [], t: [], s: [] }; tracks.set(h, t); } return t; };
  if (magic === 'r3d2canm') {
    const jointCount = dv.getInt32(24, true), frameCount = dv.getInt32(28, true);
    const duration = dv.getFloat32(36, true), fps = dv.getFloat32(40, true);
    let o = 44 + 24; // 오차 기준 3개(각 f32 2개)
    const v3 = () => { const r = [dv.getFloat32(o, true), dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true)]; o += 12; return r; };
    const tMin = v3(), tMax = v3(), sMin = v3(), sMax = v3();
    const framesOff = dv.getInt32(o, true) + 12, hashesOff = dv.getInt32(o + 8, true) + 12;
    const hashes = []; for (let i = 0; i < jointCount; i++) hashes.push(dv.getUint32(hashesOff + i * 4, true));
    for (let i = 0; i < frameCount; i++) {
      const b = framesOff + i * 10;
      const time = dv.getUint16(b, true) / 65535 * duration, jt = dv.getUint16(b + 2, true);
      const j = jt & 0x3FFF, type = jt >> 14;
      const a0 = dv.getUint16(b + 4, true), a1 = dv.getUint16(b + 6, true), a2 = dv.getUint16(b + 8, true);
      const tr = track(hashes[j]);
      if (type === 0) tr.r.push([time, ..._lolQuat48(a0, a1, a2)]);
      else {
        const mn = type === 1 ? tMin : sMin, mx = type === 1 ? tMax : sMax;
        (type === 1 ? tr.t : tr.s).push([time, mn[0] + (mx[0] - mn[0]) * a0 / 65535, mn[1] + (mx[1] - mn[1]) * a1 / 65535, mn[2] + (mx[2] - mn[2]) * a2 / 65535]);
      }
    }
    for (const tr of tracks.values()) for (const k of ['r', 't', 's']) tr[k].sort((a, b) => a[0] - b[0]);
    return { duration, fps, tracks, compressed: true };
  }
  if (magic === 'r3d2anmd' && version === 5) {
    const trackCount = dv.getInt32(28, true), frameCount = dv.getInt32(32, true), frameDur = dv.getFloat32(36, true);
    const hashesOff = dv.getInt32(40, true) + 12, vecOff = dv.getInt32(52, true) + 12, quatOff = dv.getInt32(56, true) + 12, framesOff = dv.getInt32(60, true) + 12;
    const hashes = []; for (let i = 0; i < trackCount; i++) hashes.push(dv.getUint32(hashesOff + i * 4, true));
    const vec = (i) => [dv.getFloat32(vecOff + i * 12, true), dv.getFloat32(vecOff + i * 12 + 4, true), dv.getFloat32(vecOff + i * 12 + 8, true)];
    const quat = (i) => _lolQuat48(dv.getUint16(quatOff + i * 6, true), dv.getUint16(quatOff + i * 6 + 2, true), dv.getUint16(quatOff + i * 6 + 4, true));
    for (let f = 0; f < frameCount; f++) for (let k = 0; k < trackCount; k++) {
      const b = framesOff + (f * trackCount + k) * 6, time = f * frameDur, tr = track(hashes[k]);
      tr.t.push([time, ...vec(dv.getUint16(b, true))]); tr.s.push([time, ...vec(dv.getUint16(b + 2, true))]); tr.r.push([time, ...quat(dv.getUint16(b + 4, true))]);
    }
    return { duration: Math.max(0, frameCount - 1) * frameDur, fps: 1 / frameDur, tracks, compressed: false };
  }
  if (magic === 'r3d2anmd' && version === 4) {
    const trackCount = dv.getInt32(28, true), frameCount = dv.getInt32(32, true), frameDur = dv.getFloat32(36, true);
    const vecOff = dv.getInt32(52, true) + 12, quatOff = dv.getInt32(56, true) + 12, framesOff = dv.getInt32(60, true) + 12;
    const vec = (i) => [dv.getFloat32(vecOff + i * 12, true), dv.getFloat32(vecOff + i * 12 + 4, true), dv.getFloat32(vecOff + i * 12 + 8, true)];
    const quat = (i) => [0, 4, 8, 12].map((k) => dv.getFloat32(quatOff + i * 16 + k, true));
    for (let f = 0; f < frameCount; f++) for (let k = 0; k < trackCount; k++) {
      const b = framesOff + (f * trackCount + k) * 12, time = f * frameDur, tr = track(dv.getUint32(b, true));
      tr.t.push([time, ...vec(dv.getUint16(b + 4, true))]); tr.s.push([time, ...vec(dv.getUint16(b + 6, true))]); tr.r.push([time, ...quat(dv.getUint16(b + 8, true))]);
    }
    return { duration: Math.max(0, frameCount - 1) * frameDur, fps: 1 / frameDur, tracks, compressed: false };
  }
  throw new Error('anm 형식 ' + magic + ' ' + version);
}

// 키 목록 keys([시간, 값...])에서 시간 t의 값(n성분). 압축 동작은 Catmull-Rom, 비압축(매 프레임)은 선형.
function _lolSampleKeys(keys, t, n, smooth, out, quat) {
  const L = keys.length;
  if (!L) return false;
  if (L === 1 || t <= keys[0][0]) { for (let k = 0; k < n; k++) out[k] = keys[0][k + 1]; return true; }
  if (t >= keys[L - 1][0]) { for (let k = 0; k < n; k++) out[k] = keys[L - 1][k + 1]; return true; }
  let lo = 0, hi = L - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (keys[m][0] <= t) lo = m; else hi = m; }
  const A = keys[lo], B = keys[hi], dt = B[0] - A[0] || 1e-6, u = (t - A[0]) / dt;
  // 사원수는 이웃 키와 같은 반구로 맞춘다
  const sgn = (P, Q) => { if (!quat) return 1; let d = 0; for (let k = 1; k <= 4; k++) d += P[k] * Q[k]; return d < 0 ? -1 : 1; };
  const sb = sgn(A, B);
  if (!smooth) {
    for (let k = 0; k < n; k++) out[k] = A[k + 1] + (B[k + 1] * sb - A[k + 1]) * u;
  } else {
    const P = keys[lo > 0 ? lo - 1 : lo], Q = keys[hi < L - 1 ? hi + 1 : hi];
    const sp = sgn(A, P), sq = sb * sgn(B, Q);
    const tp = lo > 0 ? A[0] - P[0] : dt, tq = hi < L - 1 ? Q[0] - B[0] : dt;
    const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    for (let k = 0; k < n; k++) {
      const a = A[k + 1], b = B[k + 1] * sb, p = lo > 0 ? P[k + 1] * sp : a, q = hi < L - 1 ? Q[k + 1] * sq : b;
      const m0 = (b - p) / (dt + tp) * dt, m1 = (q - a) / (dt + tq) * dt; // 시간 간격을 반영한 접선
      out[k] = h00 * a + h10 * m0 + h01 * b + h11 * m1;
    }
  }
  if (quat) { const l = Math.hypot(out[0], out[1], out[2], out[3]) || 1; for (let k = 0; k < 4; k++) out[k] /= l; }
  return true;
}

// 동작 anm을 시간 t에서 평가해 관절별 로컬 TRS(skl 관절 순서)를 pose에 쓴다. 키가 없는 관절은 바인드 자세 그대로.
function sampleLolAnm(anm, skl, t, pose) {
  const smooth = anm.compressed;
  for (let i = 0; i < skl.joints.length; i++) {
    const j = skl.joints[i], P = pose[i] || (pose[i] = { t: j.t.slice(), r: j.r.slice(), s: j.s.slice() });
    const tr = anm.tracks.get(j.hash);
    if (!tr) { P.t[0] = j.t[0]; P.t[1] = j.t[1]; P.t[2] = j.t[2]; for (let k = 0; k < 4; k++) P.r[k] = j.r[k]; P.s[0] = j.s[0]; P.s[1] = j.s[1]; P.s[2] = j.s[2]; continue; }
    if (!_lolSampleKeys(tr.t, t, 3, smooth, P.t, false)) { P.t[0] = j.t[0]; P.t[1] = j.t[1]; P.t[2] = j.t[2]; }
    if (!_lolSampleKeys(tr.r, t, 4, smooth, P.r, true)) for (let k = 0; k < 4; k++) P.r[k] = j.r[k];
    if (!_lolSampleKeys(tr.s, t, 3, smooth, P.s, false)) { P.s[0] = j.s[0]; P.s[1] = j.s[1]; P.s[2] = j.s[2]; }
  }
  return pose;
}

// 두 자세 섞기: out = a·(1-w) + b·w (관절마다 가중치 배열 masks가 있으면 w × mask[i])
function blendLolPose(a, b, w, mask, out) {
  for (let i = 0; i < a.length; i++) {
    const k = mask ? w * (mask[i] || 0) : w, A = a[i], B = b[i], O = out[i] || (out[i] = { t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] });
    if (k <= 0) { if (O !== A) { O.t = A.t.slice(); O.r = A.r.slice(); O.s = A.s.slice(); } continue; }
    for (let c = 0; c < 3; c++) { O.t[c] = A.t[c] + (B.t[c] - A.t[c]) * k; O.s[c] = A.s[c] + (B.s[c] - A.s[c]) * k; }
    let d = 0; for (let c = 0; c < 4; c++) d += A.r[c] * B.r[c];
    const sg = d < 0 ? -1 : 1; let l = 0;
    for (let c = 0; c < 4; c++) { O.r[c] = A.r[c] + (B.r[c] * sg - A.r[c]) * k; l += O.r[c] * O.r[c]; }
    l = Math.sqrt(l) || 1; for (let c = 0; c < 4; c++) O.r[c] /= l;
  }
  return out;
}

// 267차: 더하기 층(원작 트랙 blendMode 1). 원작 더하기 동작(…_additive·lookat·드래곤 공격)은 관절 대부분이 단위 값(회전 0·이동 0)인
// 차이 자세다. 지금 자세 뒤에 곱한다: r = a.r × (단위 → b.r을 k만큼), t = a.t + b.t × k, s = a.s × (1 → b.s를 k만큼).
// 곱하는 순서는 유충 lookat 45°·90° 동작으로 확인했다(이 순서에서 머리가 +59°·+93° 돈다. 반대 순서는 −40°·+6°로 어긋난다).
function addLolPose(a, b, w, mask, out) {
  for (let i = 0; i < a.length; i++) {
    const k = mask ? w * (mask[i] || 0) : w, A = a[i], B = b[i], O = out[i] || (out[i] = { t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] });
    if (k <= 0 || !B) { if (O !== A) { O.t = A.t.slice(); O.r = A.r.slice(); O.s = A.s.slice(); } continue; }
    // 단위 → b.r 을 k만큼(nlerp)
    const sg = B.r[3] < 0 ? -1 : 1;
    let q0 = B.r[0] * sg * k, q1 = B.r[1] * sg * k, q2 = B.r[2] * sg * k, q3 = 1 + (B.r[3] * sg - 1) * k;
    const l = Math.hypot(q0, q1, q2, q3) || 1; q0 /= l; q1 /= l; q2 /= l; q3 /= l;
    const a0 = A.r[0], a1 = A.r[1], a2 = A.r[2], a3 = A.r[3];
    O.r[0] = a3 * q0 + a0 * q3 + a1 * q2 - a2 * q1;
    O.r[1] = a3 * q1 - a0 * q2 + a1 * q3 + a2 * q0;
    O.r[2] = a3 * q2 + a0 * q1 - a1 * q0 + a2 * q3;
    O.r[3] = a3 * q3 - a0 * q0 - a1 * q1 - a2 * q2;
    for (let c = 0; c < 3; c++) { O.t[c] = A.t[c] + B.t[c] * k; O.s[c] = A.s[c] * (1 + (B.s[c] - 1) * k); }
  }
  return out;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { lolElfHash, parseLolSkn, parseLolSkl, parseLolAnm, sampleLolAnm, blendLolPose, addLolPose };
