// 256차: 우물 단상 높이(srStand)·우물 바닥 원 숨김·에픽 몬스터 원작 이펙트 이름·원작 .bin(PROP) 읽기 도구를 점검한다.
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const root = path.join(__dirname, '..');
const src = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// ---- 우물 단상 높이 ----
const ctx = { console, Math, Buffer, Int16Array, Uint8Array, Set, GAME_MAP_ID: 'sr', srOriginalGeometry: { loaded: true },
  srWorldToLol: (p) => [p.x * 100, p.z * 100], lolRangeToWorld: (x) => x / 100 };
vm.createContext(ctx);
vm.runInContext(src('src/world/sr_stand_data.js') + '\n' + src('src/world/sr_stand.js') + '\nthis.S = srStand;', ctx);
const S = ctx.S;
assert(vm.runInContext('SR_STAND.regions.length', ctx) === 2, '단상 자료 2곳(파랑·빨강 우물)');
assert(Math.abs(S.heightLol(400, 400) - 86) < 0.5, '파랑 우물 단상 높이 86 (' + S.heightLol(400, 400) + ')');
assert(Math.abs(S.heightLol(14300, 14350) - 73.5) < 1, '빨강 우물 단상 높이 ≈ 73.5 (' + S.heightLol(14300, 14350) + ')');
assert(S.heightLol(950, 950) > 0 && S.heightLol(950, 950) < 40, '경사로는 중간 높이 (' + S.heightLol(950, 950) + ')');
assert(S.heightLol(7000, 7000) === 0, '맵 가운데는 0');
assert(Math.abs(S.liftWorld(4, 4) - 0.86) < 0.01, '월드 좌표 올림 = 단상 높이 × 단위');
ctx.GAME_MAP_ID = 'aram';
assert(S.liftWorld(4, 4) === 0, '협곡이 아니면 올리지 않는다');
ctx.GAME_MAP_ID = 'sr'; ctx.srOriginalGeometry.loaded = false;
assert(S.liftWorld(4, 4) === 0, '원작 지형을 못 읽었으면 올리지 않는다');

// ---- 우물 바닥 원(지어낸 파란/빨간 원) ----
const ts = src('src/world/turret_system.js');
assert(/zoneMesh\.visible = false; ringMesh\.visible = false;/.test(ts), '우물 바닥 구역 원과 테두리를 그리지 않는다');

// ---- 에픽 몬스터 원작 이펙트: 코드가 부르는 이름이 모두 원작 정의에 있다 ----
const vfxSrc = src('src/world/epic_vfx.js');
const called = [...new Set([...vfxSrc.matchAll(/'((?:SRU|sru)_[A-Za-z0-9_]+_(?:Base|BA)_[A-Za-z0-9_]+)'/g)].map((m) => m[1]))];
const known = new Set();
for (const f of fs.readdirSync(path.join(root, 'assets/lolvfx/data')).filter((f) => /^sru_/.test(f))) {
  const d = JSON.parse(fs.readFileSync(path.join(root, 'assets/lolvfx/data', f), 'utf8'));
  for (const [k, v] of Object.entries(d.vfx)) if (v.__type === 'VfxSystemDefinitionData') { known.add(k.split('/').pop()); if (v.particleName) known.add(v.particleName); }
}
const missing = called.filter((n) => !known.has(n));
assert(called.length >= 45 && missing.length === 0, `epic_vfx.js가 부르는 원작 이펙트 ${called.length}개가 모두 정의에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 정의가 쓰는 텍스처가 저장소에 모두 있다
let texMiss = [], texN = 0;
for (const f of fs.readdirSync(path.join(root, 'assets/lolvfx/data')).filter((f) => /^sru_/.test(f))) {
  for (const t of new Set(fs.readFileSync(path.join(root, 'assets/lolvfx/data', f), 'utf8').match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || [])) {
    texN++;
    const p = 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png');
    if (!fs.existsSync(path.join(root, p))) texMiss.push(p);
  }
}
assert(texN > 300 && texMiss.length === 0, `에픽 이펙트 텍스처 ${texN}개가 모두 있다${texMiss.length ? ' - 없음: ' + texMiss.slice(0, 5).join(',') : ''}`);
const ab = src('src/world/epic_abilities.js');
for (const ev of ['baronPoolCast', 'baronShotWarn', 'baronTentacleWarn', 'baronRear', 'baronHuntCast', 'baronPullCast', 'baronRiftCast', 'heraldChargeWind', 'heraldSwipe', 'grubSpawnMinis', 'grubShield'])
  assert(ab.includes(`'${ev}'`) && vfxSrc.includes(`'${ev}'`), `능력 ${ev}가 원작 이펙트를 낸다`);

// ---- 원작 .bin(PROP) 읽기 도구 ----
const { parseBin, fnv1a } = require(path.join(root, 'tools/ritobin.js'));
assert(fnv1a('') === 0x811c9dc5 && fnv1a('ABC') === fnv1a('abc'), 'FNV-1a(소문자) 해시');
const H = { fields: new Map([[fnv1a('mValue'), 'mValue'], [fnv1a('mOn'), 'mOn'], [fnv1a('mList'), 'mList']]), types: new Map([[fnv1a('TestData'), 'TestData']]), entries: new Map([[fnv1a('Test/Entry'), 'Test/Entry']]), hashes: new Map() };
const parts = [];
const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; }, u16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v); return b; }, u8 = (v) => Buffer.from([v]);
const f32 = (v) => { const b = Buffer.alloc(4); b.writeFloatLE(v); return b; };
const listBody = Buffer.concat([u32(2), f32(1.5), f32(-2)]);
const body = Buffer.concat([u32(fnv1a('Test/Entry')), u16(3),
  u32(fnv1a('mValue')), u8(10), f32(0.25),
  u32(fnv1a('mOn')), u8(0x87), u8(1),
  u32(fnv1a('mList')), u8(0x80), u8(10), u32(listBody.length), listBody]);
parts.push(Buffer.from('PROP'), u32(3), u32(1), u16(4), Buffer.from('a.bn'), u32(1), u32(fnv1a('TestData')), u32(body.length), body);
const out = parseBin(Buffer.concat(parts), H);
const e = out['Test/Entry'];
assert(e && e.__type === 'TestData' && Math.abs(e.mValue - 0.25) < 1e-6 && e.mOn === 1 && e.mList.length === 2 && e.mList[1] === -2 && out.__linked[0] === 'a.bn', '원작 PROP 형식(실수·깃발·목록·연결 파일)을 읽는다');

console.log(`${pass} passed`);
