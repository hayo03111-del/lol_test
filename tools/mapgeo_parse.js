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
module.exports = { parseMapgeo, halfToFloat };
