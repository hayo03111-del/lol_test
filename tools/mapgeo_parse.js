// 251차: 원작 지형 메시(.mapgeo, 'OEGM') 읽기. 형식은 pyRitoFile(mapgeo.py, 버전 5~17)을 따랐고 18은 17과 같은지 끝까지 읽어 확인한다.
// 결과: { version, models: [{ positions(Float32Array xyz), uv0(Float32Array), uv1(라이트맵), indices(Uint32Array), submeshes[{name,indexStart,indexCount}],
//          matrix(16), layer, quality, isBush, bakedLight{path,scale,offset}, textureOverrides[{index,path}] }] }
const ELEM_SIZE = [4, 8, 12, 16, 4, 4, 4, 4, 8, 8];
function halfToFloat(h) {
  const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
  if (e === 0) return s * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? NaN : s * Infinity;
  return s * Math.pow(2, e - 15) * (1 + f / 1024);
}
function parseMapgeo(buf) {
  let p = 0;
  const u8 = () => buf.readUInt8(p++), u16 = () => { const v = buf.readUInt16LE(p); p += 2; return v; };
  const u32 = () => { const v = buf.readUInt32LE(p); p += 4; return v; }, i32 = () => { const v = buf.readInt32LE(p); p += 4; return v; };
  const f32 = () => { const v = buf.readFloatLE(p); p += 4; return v; };
  const str = () => { const n = u32(); const s = buf.toString('utf8', p, p + n); p += n; return s; };
  if (buf.toString('latin1', 0, 4) !== 'OEGM') throw new Error('mapgeo 아님');
  p = 4; const version = u32();
  if (version < 13) throw new Error('지원하지 않는 버전 ' + version);
  const texOverrides = [];
  if (version >= 17) { const n = u32(); for (let i = 0; i < n; i++) texOverrides.push({ index: u32(), path: str() }); }
  else { texOverrides.push({ index: 0, path: str() }, { index: 1, path: str() }); }
  const descs = [];
  { const n = u32(); for (let i = 0; i < n; i++) { const usage = u32(), ec = u32(), els = []; for (let k = 0; k < ec; k++) els.push({ name: u32(), format: u32() }); p += 8 * (15 - ec); descs.push({ usage, els }); } }
  const vbOff = [], vbSize = [];
  { const n = u32(); for (let i = 0; i < n; i++) { p += 1; const sz = u32(); vbOff.push(p); vbSize.push(sz); p += sz; } }
  const ibs = [];
  { const n = u32(); for (let i = 0; i < n; i++) { p += 1; const sz = u32(); ibs.push({ off: p, size: sz }); p += sz; } }
  const models = [];
  const nModels = u32();
  for (let m = 0; m < nModels; m++) {
    const vertexCount = u32(), vbCount = u32(), descId = u32();
    const vbIds = []; for (let i = 0; i < vbCount; i++) vbIds.push(i32());
    const positions = new Float32Array(vertexCount * 3); let uv0 = null, uv1 = null, normals = null, colors = null;
    vbIds.forEach((vbId, k) => {
      const d = descs[descId + k]; let stride = 0; const offs = [];
      for (const e of d.els) { offs.push(stride); stride += ELEM_SIZE[e.format]; }
      if (stride * vertexCount > vbSize[vbId] + 1) throw new Error(`정점 버퍼 크기 다름 m${m}`);
      d.els.forEach((e, ei) => {
        const base = vbOff[vbId] + offs[ei];
        if (e.name === 0 && e.format === 2) for (let v = 0; v < vertexCount; v++) { const a = base + v * stride; positions[v * 3] = buf.readFloatLE(a); positions[v * 3 + 1] = buf.readFloatLE(a + 4); positions[v * 3 + 2] = buf.readFloatLE(a + 8); }
        else if (e.name === 2 && e.format === 2) { normals = new Float32Array(vertexCount * 3); for (let v = 0; v < vertexCount; v++) { const a = base + v * stride; normals[v * 3] = buf.readFloatLE(a); normals[v * 3 + 1] = buf.readFloatLE(a + 4); normals[v * 3 + 2] = buf.readFloatLE(a + 8); } }
        else if ((e.name === 7 || e.name === 14) && (e.format === 1 || e.format === 7)) {
          const t = new Float32Array(vertexCount * 2);
          for (let v = 0; v < vertexCount; v++) { const a = base + v * stride; if (e.format === 1) { t[v * 2] = buf.readFloatLE(a); t[v * 2 + 1] = buf.readFloatLE(a + 4); } else { t[v * 2] = halfToFloat(buf.readUInt16LE(a)); t[v * 2 + 1] = halfToFloat(buf.readUInt16LE(a + 2)); } }
          if (e.name === 7) uv0 = t; else uv1 = t; // Texcoord7 = 라이트맵 UV
        } else if (e.name === 4 && (e.format === 4 || e.format === 6)) {
          colors = new Uint8Array(vertexCount * 4); for (let v = 0; v < vertexCount; v++) { const a = base + v * stride; for (let c = 0; c < 4; c++) colors[v * 4 + c] = buf[a + c]; }
          if (e.format === 4) for (let v = 0; v < vertexCount; v++) { const t = colors[v * 4]; colors[v * 4] = colors[v * 4 + 2]; colors[v * 4 + 2] = t; }
        }
      });
    });
    const indexCount = u32(), ibId = u32();
    const ib = ibs[ibId]; const idxSize = ib.size / indexCount === 4 ? 4 : 2;
    const indices = new Uint32Array(indexCount);
    for (let i = 0; i < indexCount; i++) indices[i] = idxSize === 4 ? buf.readUInt32LE(ib.off + i * 4) : buf.readUInt16LE(ib.off + i * 2);
    const layer = u8();
    let bucketHash = 0; if (version >= 15) bucketHash = u32();
    const submeshes = []; { const n = u32(); for (let i = 0; i < n; i++) { const hash = u32(); const name = str(); const indexStart = u32(), cnt = u32(), minV = u32(), maxV = u32(); submeshes.push({ name, indexStart, indexCount: cnt, minV, maxV }); } }
    const noCull = !!u8();
    const bbox = [f32(), f32(), f32(), f32(), f32(), f32()];
    const matrix = []; for (let i = 0; i < 16; i++) matrix.push(f32());
    const quality = u8();
    let isBush = false, render = 0;
    if (version >= 14) { isBush = !!u8(); render = version < 16 ? u8() : u16(); }
    const bakedLight = { path: str(), scale: [f32(), f32()], offset: [f32(), f32()] };
    const stationaryLight = { path: str(), scale: [f32(), f32()], offset: [f32(), f32()] };
    const textureOverrides = [];
    if (version < 17) { textureOverrides.push({ index: 0, path: str() }); p += 16; }
    else { const n = u32(); for (let i = 0; i < n; i++) textureOverrides.push({ index: u32(), path: str() }); p += 16; }
    models.push({ vertexCount, positions, normals, uv0, uv1, colors, indices, layer, submeshes, noCull, bbox, matrix, quality, isBush, render, bakedLight, stationaryLight, textureOverrides });
  }
  return { version, texOverrides, models, endOfModels: p, size: buf.length };
}
// 원작 바닥 메시로 높이 격자(25 LoL)를 만든다. 바닥이 없는 칸(벽 밑)은 이웃 값으로 채운다.
function groundHeightField(tris) {
  const CELL = 25, MIN = -1000, N = Math.ceil(17000 / CELL);
  const top = new Float32Array(N * N).fill(-1e9), cnt = new Uint16Array(N * N); // 칸마다 가장 높은 바닥면(가장자리가 땅속으로 내려가는 치마 부분은 무시)
  for (const [a, b, c] of tris) {
    const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0], c[0]) - MIN) / CELL)), x1 = Math.min(N - 1, Math.ceil((Math.max(a[0], b[0], c[0]) - MIN) / CELL));
    const z0 = Math.max(0, Math.floor((Math.min(a[2], b[2], c[2]) - MIN) / CELL)), z1 = Math.min(N - 1, Math.ceil((Math.max(a[2], b[2], c[2]) - MIN) / CELL));
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-6) continue;
    { // 가파른 면(바닥 가장자리가 땅속으로 내려가는 치마)은 높이 격자에 넣지 않는다
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (Math.abs(ny) < 0.5 * Math.hypot(nx, ny, nz)) continue;
    }
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const px = MIN + gx * CELL, pz = MIN + gz * CELL;
      const l1 = ((b[2] - c[2]) * (px - c[0]) + (c[0] - b[0]) * (pz - c[2])) / d, l2 = ((c[2] - a[2]) * (px - c[0]) + (a[0] - c[0]) * (pz - c[2])) / d, l3 = 1 - l1 - l2;
      if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
      const k = gz * N + gx; top[k] = Math.max(top[k], l1 * a[1] + l2 * b[1] + l3 * c[1]); cnt[k]++;
    }
  }
  let h = new Float32Array(N * N), known = new Uint8Array(N * N);
  for (let k = 0; k < N * N; k++) if (cnt[k]) { h[k] = top[k]; known[k] = 1; }
  // 빈칸 채우기: 아는 이웃 평균으로 번져 나간다
  for (let it = 0; it < 400; it++) {
    let changed = 0; const nh = h.slice(), nk = known.slice();
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const k = z * N + x; if (known[k]) continue;
      let s = 0, c = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue; const kk = zz * N + xx; if (known[kk]) { s += h[kk]; c++; } }
      if (c) { nh[k] = s / c; nk[k] = 1; changed++; }
    }
    h = nh; known = nk; if (!changed) break;
  }
  return (x, z) => {
    const fx = (x - MIN) / CELL, fz = (z - MIN) / CELL, x0 = Math.max(0, Math.min(N - 2, Math.floor(fx))), z0 = Math.max(0, Math.min(N - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - x0)), tz = Math.max(0, Math.min(1, fz - z0));
    const v = (xx, zz) => h[zz * N + xx];
    return (v(x0, z0) * (1 - tx) + v(x0 + 1, z0) * tx) * (1 - tz) + (v(x0, z0 + 1) * (1 - tx) + v(x0 + 1, z0 + 1) * tx) * tz;
  };
}

module.exports = { parseMapgeo, halfToFloat, groundHeightField };
