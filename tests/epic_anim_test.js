// 265차: 드래곤·내셔 남작 원작 뼈대·동작 - 원작 파일 읽기, 관절 맞춤, 동작 그래프 실행, 게임 연결을 node에서 점검한다.
const fs = require('fs'), path = require('path');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const root = path.join(__dirname, '..');
const D = path.join(root, 'assets/jungle/anim');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const L = require(path.join(root, 'src/loader/lol_skin_anim.js'));
const EA = require(path.join(root, 'src/world/epic_anim.js'));
Object.assign(global, L);

// ELF 해시: 원작 .skl의 관절 nameHash와 같다
assert(L.lolElfHash('Root') === L.parseLolSkl(fs.readFileSync(path.join(D, 'sru_dragon_air.skl'))).joints[0].hash, 'ELF 해시 = .skl 관절 해시(Root)');

const kinds = EA.EPIC_ANIM_KINDS;
assert(kinds.length === 8 && kinds.includes('sru_baron') && kinds.includes('sru_dragon_elder'), '원작 동작 대상: 드래곤 7종 + 내셔 남작');
const graphs = {};
for (const k of kinds) {
  const g = JSON.parse(fs.readFileSync(path.join(D, k + '.json'), 'utf8')); graphs[k] = g;
  const skn = L.parseLolSkn(fs.readFileSync(path.join(D, g.skn))), skl = L.parseLolSkl(fs.readFileSync(path.join(D, g.skl)));
  assert(skn.major === 4 && skn.vertexCount > 1000 && skn.index.length % 3 === 0, `${k}: 원작 .skn ${g.skn}(꼭짓점 ${skn.vertexCount})`);
  let maxInf = 0; for (const b of skn.influence) maxInf = Math.max(maxInf, b);
  assert(maxInf < skl.influences.length && skl.influences.every((j) => j < skl.joints.length), `${k}: 뼈 번호 → 영향 목록 → 관절이 모두 범위 안`);
  // 묶인 자세: 로컬 TRS를 쌓은 월드 행렬 × 역바인드 = 단위 행렬
  const mat = (t, r, s) => { const [x, y, z, w] = r; const m = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, t[0], t[1], t[2], 1]; for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) m[c * 4 + q] *= s[c]; return m; };
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) o[c * 4 + r] += a[q * 4 + r] * b[c * 4 + q]; return o; };
  const W = []; let err = 0;
  skl.joints.forEach((j, i) => { W[i] = j.parent >= 0 ? mul(W[j.parent], mat(j.t, j.r, j.s)) : mat(j.t, j.r, j.s); const id = mul(W[i], mat(j.ibT, j.ibR, j.ibS)); for (let q = 0; q < 16; q++) err = Math.max(err, Math.abs(id[q] - (q % 5 === 0 ? 1 : 0))); });
  assert(err < 0.02, `${k}: 묶인 자세 × 역바인드 ≈ 단위(오차 ${err.toFixed(4)})`);
  const hs = new Set(skl.joints.map((j) => j.hash)), anms = [...new Set(Object.values(g.clips).map((c) => c.anm).filter(Boolean))];
  let worst = 1;
  for (const a of anms) { const A = L.parseLolAnm(fs.readFileSync(path.join(D, a))); let hit = 0; for (const h of A.tracks.keys()) if (hs.has(h)) hit++; worst = Math.min(worst, hit / A.tracks.size); }
  assert(anms.length >= 20 && worst >= 0.9, `${k}: 동작 ${anms.length}개, 동작 관절이 뼈대와 맞는다(가장 낮은 비율 ${worst.toFixed(2)})`);
  for (const m of Object.values(g.masks)) assert(m.length === skl.joints.length, `${k}: 마스크 가중치 수 = 관절 수(${m.length})`);
  for (const [n, c] of Object.entries(g.clips)) for (const x of [...(c.list || []), ...(c.pairs || []).map((p) => p[0])]) if (!g.clips[x]) assert(false, `${k}: ${n}의 하위 클립 ${x}가 없다`);
}
// 원작 그래프의 클립 이름
const dg = graphs.sru_dragon_fire, bg = graphs.sru_baron;
assert(['Idle1', 'Run', 'Attack1', 'Spell2', 'Landing', 'Death', 'Spawn'].every((n) => dg.clips[n]), '드래곤 그래프: Idle1·Run·Attack1·Spell2(이륙)·Landing·Death·Spawn');
assert(dg.clips.Run.anm === 'sru_dragon_flying_run.anm' && dg.clips.Attack1.mask === 'Attack' && dg.clips.Death.anm === 'sru_dragon_death.anm', '드래곤: 날며 달리기, 목·머리 마스크 공격, 원작 죽음');
assert(dg.clips.Idle1.type === 'ConditionFloat' && dg.clips.Idle1.pairs.map((p) => p[1]).join() === '0,600,1100' && dg.clips.Idle1.updater === 'LookAtInterestDistance', '드래곤 Idle1: 관심 대상 거리 0/600/1100(공격 대기·경계·평상)');
assert(bg.alias.Spell7 === '{b8f641da}' && bg.alias.Spell8 === '{abf62d63}' && bg.alias.Spell5_Windup === '{de57cd2e}', '바론: 해시로만 남은 클립 이름(FNV1a) Spell7·Spell8·Spell5_Windup');
assert(Object.keys(dg.blend).length > 100 && dg.blend['{01eecb7f}|Spell2'] && Math.abs(dg.blend['{01eecb7f}|Spell2'].time - 0.4) < 1e-6, '섞기 표: 경계 대기 → 이륙 0.4초(원작 TimeBlendData)');
assert(Object.values(dg.blend).some((b) => b.clip === '{2e0bbceb}'), '섞기 표: 경계 → 평상 전환 클립(원작 TransitionClipBlendData, idle_al2n)');

// 압축 동작 읽기: 사원수는 단위 길이, 시간은 0~길이
const run = L.parseLolAnm(fs.readFileSync(path.join(D, 'sru_dragon_flying_run.anm')));
let unit = true, inT = true;
for (const tr of run.tracks.values()) { for (const q of tr.r) { if (Math.abs(Math.hypot(q[1], q[2], q[3], q[4]) - 1) > 1e-3) unit = false; if (q[0] < 0 || q[0] > run.duration + 1e-6) inT = false; } }
assert(run.compressed && Math.abs(run.duration - 2.333) < 0.01 && run.fps === 30, '압축 동작(r3d2canm): 날며 달리기 2.33초·30fps');
assert(unit && inT, '압축 동작: 사원수 단위 길이, 키 시간이 동작 길이 안');
// 키를 지나는 곡선: 키 시간에서 샘플 = 키 값
const skl = L.parseLolSkl(fs.readFileSync(path.join(D, 'sru_dragon_air.skl')));
const j5 = skl.joints[5], tr5 = run.tracks.get(j5.hash), key = tr5.r[Math.floor(tr5.r.length / 2)];
const pose = L.sampleLolAnm(run, skl, key[0], []);
assert(Math.abs(Math.abs(pose[5].r[0] * key[1] + pose[5].r[1] * key[2] + pose[5].r[2] * key[3] + pose[5].r[3] * key[4]) - 1) < 1e-4, '샘플: 키 시간에서는 키 값 그대로(Neck 회전)');
const hid = L.parseLolAnm(fs.readFileSync(path.join(D, 'sru_dragon_idle_lookat_0.anm')));
assert(!hid.compressed && hid.tracks.size > 100, '비압축 동작(r3d2anmd 5판)도 읽는다');
// 마스크 섞기: 가중치 0인 관절은 그대로
const A = [{ t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] }, { t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] }], B = [{ t: [2, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] }, { t: [2, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] }];
const O = L.blendLolPose(A, B, 1, [0, 1], []);
assert(O[0].t[0] === 0 && O[1].t[0] === 2, '마스크 섞기: 가중치 0 관절은 아래 자세, 1이면 위 자세');

// 그래프 실행(THREE 없이): 조건 클립은 거리로 고르고, 선택 클립은 원작 확률로 고른다
const asset = { graph: dg, skl, anm: {} };
for (const c of Object.values(dg.clips)) if (c.anm && !asset.anm[c.anm]) asset.anm[c.anm] = L.parseLolAnm(fs.readFileSync(path.join(D, c.anm)));
const mk = (dist) => ({ _ska: { param: { dist, angle: 0, targetAngle: 0 } } });
const leafOf = (o) => { while (o && !o.anm) o = o.child || (o.kids && o.kids[0]); return o && o.c.anm; };
const pick = (dist) => { const u = mk(dist), o = EA._epicInst(asset, 'Idle1', { loop: true }); EA._epicStep(asset, u, o, 0); return leafOf(o); };
assert(/idle_normal/.test(pick(2000)) && /idle_alert/.test(pick(800)) && /idle_aggro/.test(pick(300)), 'Idle1: 멀면 평상(normal), 600~1100 경계(alert), 600 안 공격 대기(aggro)');
const spawn = EA._epicInst(asset, 'Spawn', { loop: false }), uS = mk(2000);
let t = 0; while (!spawn.done && t < 20) { EA._epicStep(asset, uS, spawn, 1 / 30); t += 1 / 30; }
assert(spawn.done && Math.abs(t - 12.57) < 0.1, `Spawn: 원작 등장 동작이 끝까지 돌고 끝난다(${t.toFixed(2)}초)`);
const lay = EA._epicLayers(asset, mk(300), (() => { const o = EA._epicInst(asset, 'Attack1', {}); EA._epicStep(asset, mk(300), o, 0.5); return o; })(), []);
assert(lay.length === 1 && lay[0].track === 'Attack' && lay[0].mask === dg.masks.Attack, '드래곤 Attack1: 공격 트랙·목 마스크 한 층(몸은 대기 동작 그대로)');

// 게임 연결
const js = read('src/world/jungle_system.js'), ab = read('src/world/epic_abilities.js'), man = read('src/build_manifest.json'), ea = read('src/world/epic_anim.js');
assert(/epicAnimAttach\(u\)\) return true;/.test(js) && /epicAnimUpdate\(u, dt\); return;/.test(js) && /epicAnimDying\(u, dt\)/.test(js) && /epicAnimAttack\(u, total\)/.test(js), '정글: 뼈대 메시 붙이기·매 프레임·평타·죽음에 원작 동작');
assert(/epicAnimFx\(u, ev\)/.test(ab), '에픽 능력 이펙트와 함께 원작 Spell 클립');
assert(man.includes('src/world/epic_anim.js') && man.includes('src/loader/lol_skin_anim.js'), '빌드 목록에 새 파일');
for (const [fx, clip] of Object.entries(EA.EPIC_ANIM_FX_CLIP)) assert(bg.clips[clip] || bg.alias[clip], `바론 능력 ${fx} → 원작 클립 ${clip}`);
assert(/EPIC_ANIM_DEFAULT_BLEND = 0\.2/.test(ea), '섞기 표에 없는 섞기 시간(근사) 0.2초');
console.log(`epic_anim_test: ${pass} passed`);
