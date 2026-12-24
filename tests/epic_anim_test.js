// 265차: 드래곤·내셔 남작, 268차: 협곡의 전령·공허 유충·진드기 원작 뼈대·동작 - 원작 파일 읽기, 관절 맞춤, 동작 그래프 실행, 게임 연결을 node에서 점검한다.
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
const NORMAL = ['sru_blue', 'sru_red', 'sru_gromp', 'sru_murkwolf', 'sru_murkwolfmini', 'sru_razorbeak', 'sru_razorbeakmini', 'sru_krug', 'sru_krugmini', 'sru_krugminimini', 'sru_crab'];
const PLANTS = ['sru_plant_satchel', 'sru_plant_health', 'sru_plant_vision'];
assert(kinds.length === 26 && kinds.includes('sru_crabward') && kinds.includes('sru_baron') && kinds.includes('sru_dragon_elder') && ['sru_riftherald', 'sru_horde', 'sru_horde_mini', ...NORMAL, ...PLANTS].every((k) => kinds.includes(k)), '원작 동작 대상: 드래곤 7종 + 내셔 남작 + 전령·유충·진드기 + 270차 정글 몬스터 11종·식물 3종 + 273차 성소(Sru_CrabWard)');
// 270차: 정글 데이터의 모든 몬스터·식물 종류가 원작 동작을 쓴다
const JD = /const JUNGLE_UNIT_DATA = \{([\s\S]*?)\n\};/.exec(read('src/world/jungle_system.js'))[1];
const jkinds = [...JD.matchAll(/^\s+(sru_[a-z_]+):/gm)].map((m) => m[1]);
assert(jkinds.length >= 25 && jkinds.every((k) => kinds.includes(k)), `정글 몬스터·식물 ${jkinds.length}종이 모두 원작 동작 대상`);
const graphs = {};
for (const k of kinds) {
  const g = JSON.parse(fs.readFileSync(path.join(D, k + '.json'), 'utf8')); graphs[k] = g;
  const skn = L.parseLolSkn(fs.readFileSync(path.join(D, g.skn))), skl = L.parseLolSkl(fs.readFileSync(path.join(D, g.skl)));
  assert(skn.major === 4 && skn.vertexCount > (PLANTS.includes(k) ? 400 : 1000) && skn.index.length % 3 === 0, `${k}: 원작 .skn ${g.skn}(꼭짓점 ${skn.vertexCount})`);
  let maxInf = 0; for (const b of skn.influence) maxInf = Math.max(maxInf, b);
  assert(maxInf < skl.influences.length && skl.influences.every((j) => j < skl.joints.length), `${k}: 뼈 번호 → 영향 목록 → 관절이 모두 범위 안`);
  // 묶인 자세: 로컬 TRS를 쌓은 월드 행렬 × 역바인드 = 단위 행렬
  const mat = (t, r, s) => { const [x, y, z, w] = r; const m = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, t[0], t[1], t[2], 1]; for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) m[c * 4 + q] *= s[c]; return m; };
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) o[c * 4 + r] += a[q * 4 + r] * b[c * 4 + q]; return o; };
  const W = []; let err = 0;
  skl.joints.forEach((j, i) => { W[i] = j.parent >= 0 ? mul(W[j.parent], mat(j.t, j.r, j.s)) : mat(j.t, j.r, j.s); const id = mul(W[i], mat(j.ibT, j.ibR, j.ibS)); for (let q = 0; q < 16; q++) err = Math.max(err, Math.abs(id[q] - (q % 5 === 0 ? 1 : 0))); });
  assert(err < 0.02, `${k}: 묶인 자세 × 역바인드 ≈ 단위(오차 ${err.toFixed(4)})`);
  const hs = new Set(skl.joints.map((j) => j.hash)), anms = [...new Set(Object.values(g.clips).map((c) => c.anm).filter(Boolean))];
  // 동작 관절 중 뼈대에 있는 관절 수(268차: 유충 파일에는 뼈대에 없는 관절 트랙도 있어 '맞는 관절 수'로 본다. 진드기 Idle1은 원작도 13관절만 움직인다)
  let worst = Infinity;
  for (const a of anms) { const A = L.parseLolAnm(fs.readFileSync(path.join(D, a))); let hit = 0; for (const h of A.tracks.keys()) if (hs.has(h)) hit++; worst = Math.min(worst, hit); }
  // 270차: 식물(관절 5~10개, 동작 5개)·바위게(이 게임이 부르는 동작 6개)는 적다 273차: 성소는 동작 3개(등장·대기·끝)
  assert(anms.length >= (PLANTS.includes(k) || k === 'sru_crab' ? 5 : k === 'sru_crabward' ? 3 : 8) && worst >= Math.min(13, skl.joints.length), `${k}: 동작 ${anms.length}개, 모든 동작이 뼈대 관절을 움직인다(가장 적은 동작 ${worst}개 관절)`);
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
assert(/epicAnimAttach\(u\)\) return true;/.test(js) && /epicAnimUpdate\(u, dt\); return;/.test(js) && /epicAnimDying\(u, dt\)/.test(js) && /epicAnimAttack\(u, total, cast\)/.test(js), '정글: 뼈대 메시 붙이기·매 프레임·평타·죽음에 원작 동작');
assert(/epicAnimFx\(u, ev\)/.test(ab), '에픽 능력 이펙트와 함께 원작 Spell 클립');
assert(man.includes('src/world/epic_anim.js') && man.includes('src/loader/lol_skin_anim.js'), '빌드 목록에 새 파일');
for (const [fx, clip] of Object.entries(EA.EPIC_ANIM_FX_CLIP)) { const G = /^grub/.test(fx) ? graphs.sru_horde : bg; assert(G.clips[clip] || G.alias[clip], `능력 ${fx} → 원작 클립 ${clip}`); }
assert(/EPIC_ANIM_DEFAULT_BLEND = 0\.2/.test(ea), '섞기 표에 없는 섞기 시간(근사) 0.2초');

// ---- 268차 ----
const hg = graphs.sru_riftherald, gg = graphs.sru_horde, mg = graphs.sru_horde_mini;
assert(hg.alias.SpinAttack === '{19dac8a1}' && hg.clips['{19dac8a1}'].anm === 'sru_riftherald_spinningpunch.anm', '전령: 해시로만 남은 SpinAttack = {19dac8a1}(spinningpunch)');
assert(hg.clips.Dash.start === 75 && hg.clips.Dash.anm === hg.clips.Dash_Windup.anm, '전령 돌진: Dash = dash_windup 75프레임(2.5초)부터 반복');
assert(hg.tracks.Eye.blendMode === 1 && hg.clips.Eye_Open.track === 'Eye' && gg.tracks.LookAt.blendMode === 1 && dg.tracks.Attack.blendMode === 1, '원작 더하기 트랙(blendMode 1): 전령 눈·유충 LookAt·드래곤 공격');
assert(gg.clips.Attack1a.end === 4 && gg.clips.Attack1B.start === 6 && Math.abs(gg.clips.Attack1B.tick - 0.02) < 1e-6, '유충 평타: 준비(0~4프레임) + 마무리(6프레임부터, 한 프레임 0.02초)');
assert(mg.clips.Death1.events.some((e) => e.type === 'hide' && e.frame === 12 && e.subs[0] === 'SmallGrubby_Mat'), '진드기 죽음: 12프레임에 SmallGrubby_Mat 숨기기(원작 이벤트)');
// 이벤트 이펙트 이름은 원작 이펙트 정의 파일에 있다
const vfxNames = (f) => new Set(Object.keys(JSON.parse(read('assets/lolvfx/data/' + f + '_skin0.json')).vfx).map((n) => n.split('/').pop()));
for (const [k, G] of [['sru_riftherald', hg], ['sru_horde', gg], ['sru_horde_mini', mg]]) {
  const V = vfxNames(k); let n = 0;
  for (const c of Object.values(G.clips)) for (const e of c.events || []) if (e.type === 'fx' && e.fx) { n++; assert(V.has(e.fx), `${k}: 동작 이벤트 이펙트 ${e.fx}가 원작 정의에 있다`); }
  assert(n > 0, `${k}: 원작 정의가 있는 동작 이벤트 ${n}개`);
}
assert(hg.clips['{19dac8a1}'].events.some((e) => e.fx === 'SRU_RiftHerald_Base_SpinAttack_Swipe' && e.bones[0] === 'BUFFBONE_GLB_GROUND_LOC'), '전령 SpinAttack: 휘두르기 이펙트를 땅 뼈에(원작 이벤트)');
// 프레임 구간·속도
const mkA = (g, k) => { const sk = L.parseLolSkl(fs.readFileSync(path.join(D, g.skl))), a = { graph: g, skl: sk, anm: {} }; for (const c of Object.values(g.clips)) if (c.anm && !a.anm[c.anm]) a.anm[c.anm] = L.parseLolAnm(fs.readFileSync(path.join(D, c.anm))); return a; };
const GA = mkA(gg), HA = mkA(hg), MA = mkA(mg);
const a1 = EA._epicInst(GA, 'Attack1a', {}), b1 = EA._epicInst(GA, 'Attack1B', {});
assert(Math.abs(a1.dur - 4 / 30) < 1e-6 && Math.abs(b1.t0 - 6 / 30) < 1e-6 && Math.abs(b1.rate - (1 / 30) / 0.02) < 1e-3, '프레임 구간: 준비 4/30초, 마무리는 6프레임부터 ×1.67 속도');
// 이벤트: 시간이 프레임을 지나면 한 번
const m1 = EA._epicInst(MA, 'Death1', {}), um = mk(2000);
EA._epicStep(MA, um, m1, 9 / 30); const f9 = m1.fired.size; EA._epicStep(MA, um, m1, 4 / 30); const f13 = m1.fired.size; EA._epicStep(MA, um, m1, 1);
assert(f9 === 0 && f13 === 2 && m1.fired.size === 2, '동작 이벤트: 10·12프레임을 지날 때 한 번씩(이펙트·메시 숨기기)');
// 더하기: 단위 차이면 그대로, 유충 lookat 45°면 머리가 돈다
const P0 = [{ t: [1, 2, 3], r: [0, 0.3826834, 0, 0.9238795], s: [1, 1, 1] }], ID = [{ t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] }];
const add0 = L.addLolPose(P0, ID, 1, null, []);
assert(add0[0].t[0] === 1 && Math.abs(add0[0].r[1] - 0.3826834) < 1e-6, '더하기: 단위 차이 자세는 아래 자세 그대로');
const yaw = (q) => Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[2] * q[2])) * 180 / Math.PI;
const add1 = L.addLolPose(P0, [{ t: [0, 0, 0], r: [0, 0.3826834, 0, 0.9238795], s: [1, 1, 1] }], 0.5, null, []);
assert(Math.abs(yaw(add1[0].r) - 67.5) < 0.5, `더하기 가중치 0.5: 45° + 22.5° = ${yaw(add1[0].r).toFixed(1)}°`);
const lk = EA._epicLayers(GA, mk(100), (() => { const o = EA._epicInst(GA, 'Idle1', { loop: true }); EA._epicStep(GA, mk(100), o, 0.1); return o; })(), []);
assert(lk.length === 2 && lk.some((x) => x.track === 'LookAt' && x.add) && lk.some((x) => x.track === 'Default' && !x.add), '유충 Idle1(가까움): 몸 동작 + 더하기 LookAt 층');
const eye = EA._epicLayers(HA, mk(2000), (() => { const o = EA._epicInst(HA, 'Eye_Open', { loop: true }); EA._epicStep(HA, mk(2000), o, 0.2); return o; })(), []);
assert(eye.length === 1 && eye[0].add && eye[0].track === 'Eye', '전령 눈 Eye_Open: 더하기 한 층(덧씌우기 칸)');
assert(EA.EPIC_ANIM_SPAWN.sru_horde_mini === 'Hatch' && EA.EPIC_ANIM_CAST_FRAME.sru_riftherald === 12, '진드기 등장 = Hatch, 전령 평타 시전 프레임 12(원작 SRU_RiftHeraldBasicAttack)');
const vf = read('src/world/epic_vfx.js');
assert(/opts\.bone/.test(vf) && /heraldSwipe': if \(!u\._ska\)/.test(vf) && /grubSpawnMinis': if \(!u\._ska\)/.test(vf), '이펙트: 뼈에 붙이기, 동작 이벤트가 내는 이펙트는 두 번 내지 않는다');

// ---- 270차: 나머지 정글 몬스터·식물 ----
for (const k of NORMAL) {
  const g = graphs[k], has = (n) => !!(g.clips[n] || (g.alias || {})[n]);
  const dl = EA.EPIC_ANIM_DEATH[k] || ['Death'];
  assert(has('Idle1') && has('Run') && dl.every(has), `${k}: Idle1·Run·${dl.join('→')} 클립`);
  for (const sp of EA.EPIC_ANIM_SPAWN_SET[k] || [EA.EPIC_ANIM_SPAWN[k] || 'Spawn']) assert(has(sp), `${k}: 등장 클립 ${sp}`);
  if (k !== 'sru_crab') {
    const at = g.attacks || [];
    let sum = 0; for (const a of at) { sum += a.p; assert(has(a.clip) && a.castFrame > 0, `${k}: 원작 평타 ${a.clip}(확률 ${a.p}, 시전 프레임 ${a.castFrame})`); }
    assert(at.length >= 1 && Math.abs(sum - (at.length > 1 ? 1 : at[0].p)) < 0.01, `${k}: 평타 확률 합 ${sum.toFixed(2)}`);
  }
}
for (const k of PLANTS) { const g = graphs[k]; assert(['Idle1', 'Grow_Idle', 'Trigger'].every((n) => g.clips[n]), `${k}: 씨앗 Idle1·다 자람 Grow_Idle·터짐 Trigger`); assert(EA.EPIC_ANIM_DEATH[k].join() === 'Trigger,Death' && g.clips.Death, `${k}: 죽음 = 터짐 Trigger → 땅속 Death`); }
// 원작 캐릭터 정의 값(평타 슬롯 확률, 평타 주문 mAnimationName·castFrame)
const atk = (k) => graphs[k].attacks.map((a) => `${a.clip}:${a.p}:${Math.round(a.castFrame * 100) / 100}`).join(' ');
assert(atk('sru_red') === 'Attack1:1:16' && atk('sru_blue') === 'attack1:1:17', '파수꾼·덩굴정령: 평타 슬롯 하나(Attack1, 시전 17·16프레임)');
assert(atk('sru_krug') === 'Attack1:0.4:18 Attack2:0.4:18 Attack3:0.2:18', '고대 돌거북: Attack1·2·3 = 0.4·0.4·0.2, 18프레임');
assert(atk('sru_razorbeak') === 'Attack1:0.7:9 Attack2:0.3:9' && atk('sru_murkwolf') === 'Attack1_base:0.5:15 Attack2_base:0.5:15', '칼날부리 0.7·0.3, 늑대 0.5·0.5');
assert(graphs.sru_krugmini.attacks.length === 5 && atk('sru_gromp') === 'Attack_ranged:1:12', '돌거북 평타 5가지, 두꺼비 Attack_ranged 12프레임');
const rnd = Math.random; Math.random = () => 0.75; const pi = EA._epicPickIndex([0.4, 0.4, 0.2]); Math.random = () => 0.05; const p0 = EA._epicPickIndex([0.4, 0.4, 0.2]); Math.random = rnd;
assert(pi === 1 && p0 === 0, '평타 고르기: 확률 구간(0.75 → 두 번째, 0.05 → 첫 번째)');
// 서브메시: 두꺼비는 처음 숨긴 작은 두꺼비를 Spawn에서 보이게 하고, 그 텍스처는 materialOverride
const gp = graphs.sru_gromp;
assert(gp.hide.includes('SRU_Gromp_Mini_Mat') && gp.clips.Spawn.type === 'Sequencer' && gp.clips.Spawn.events.some((e) => e.type === 'hide' && e.show.includes('SRU_Gromp_mini_mat')), '두꺼비: 처음 숨김 → Spawn 이벤트로 보이기(원작)');
assert(gp.mats.sru_gromp_mini_mat === 'sru_gromp_mini_tx_cm' && fs.existsSync(path.join(root, 'assets/jungle/sru_gromp_mini_tx_cm.webp')), '두꺼비: 작은 두꺼비 원작 텍스처');
assert(graphs.sru_red.clips.Death.events.some((e) => e.type === 'hide') && EA.EPIC_ANIM_SKIP_HIDE.sru_red.includes('Death'), '덩굴정령 Death 몸 숨기기는 내지 않는다(대신 보일 옛 파티클이 없다)');
// 이벤트 이펙트(원작 정의가 있는 것): 바위게 발 물보라·등장, 돌거북 죽음
for (const k of ['sru_crab', 'sru_krugmini']) {
  const V = vfxNames(k); let n = 0;
  for (const c of Object.values(graphs[k].clips)) for (const e of c.events || []) if (e.type === 'fx' && e.fx) { n++; assert(V.has(e.fx), `${k}: 동작 이벤트 이펙트 ${e.fx}가 원작 정의에 있다`); }
  assert(n > 0, `${k}: 원작 정의가 있는 동작 이벤트 ${n}개`);
}
assert(vfxNames('sru_crab').has('Sru_Crab_Skin05_Z_Crab_Death_Pop') && /Sru_Crab_Skin05_Z_Crab_Death_Pop/.test(ea), '바위게 죽음 터짐(원작 resourceMap Crab_Death_Pop)');
// 시전 프레임 → 속도: 고대 돌거북 18프레임 / mAttackCastTime 0.6초 = 원래 속도
assert(Math.abs((18 / 30) / 0.6 - 1) < 1e-6, '고대 돌거북: castFrame 18 = mAttackCastTime 0.6초(속도 1)');
// 작은 칼날부리 등장 클립 고르기: 캠프 안 순서
const fakeU = (k, i) => { const camp = { alive: [] }; for (let j = 0; j < i; j++) camp.alive.push({ kind: k }); return { kind: k, camp }; };
assert(/function _epicSpawnClip/.test(ea) && EA.EPIC_ANIM_SPAWN_SET.sru_razorbeakmini.join() === 'Spawn2,Spawn3,Spawn4' && graphs.sru_murkwolfmini.clips['{99fc01f8}'].anm === 'sru_murkwolfmini_spawn_left.anm', '작은 칼날부리 Spawn2·3·4, 작은 늑대 왼쪽·오른쪽 등장');
assert([0, 1, 2, 3].map((i) => EA._epicSpawnClip(fakeU('sru_razorbeakmini', i))).join() === 'Spawn2,Spawn3,Spawn4,Spawn2', '작은 칼날부리: 캠프에서 생긴 순서대로 Spawn2·3·4');
global.srLolToWorld = (p) => ({ x: p[0], z: p[1] });
const rcamp = { def: { units: [['sru_razorbeak', [0, 0]], ['sru_razorbeakmini', [10, 0]], ['sru_razorbeakmini', [20, 0]], ['sru_razorbeakmini', [30, 0]], ['sru_razorbeakmini', [40, 0]], ['sru_razorbeakmini', [50, 0]]] }, alive: [] };
assert([10, 20, 30, 41, 49].map((x) => EA._epicSpawnClip({ kind: 'sru_razorbeakmini', camp: rcamp, home: { x, z: 0.5 } })).join() === 'Spawn2,Spawn3,Spawn4,Spawn2,Spawn3', '작은 칼날부리: 캠프 정의에서 가장 가까운 자리 순서(벽 밖으로 옮겨진 자리도)');
delete global.srLolToWorld;
assert(EA._epicSpawnClip({ kind: 'sru_crab' }) === 'Crab_Spawn' && EA._epicSpawnClip({ kind: 'sru_krug' }) === 'Spawn' && EA._epicSpawnClip({ kind: 'sru_plant_health', isJunglePlant: true, _bud: true }) === 'Idle1' && EA._epicIdleClip({ isJunglePlant: true }) === 'Grow_Idle', '등장: 바위게 Crab_Spawn, 돌거북 Spawn, 식물 봉오리 Idle1(씨앗)·다 자람 Grow_Idle');
// 식물: 터지면 Trigger를 보여 주고 치운다
const jp = read('src/world/jungle_plants.js');
assert(/_plantRemove\(u, true\)/.test(jp) && /animate && u\._ska/.test(jp), '식물: 원작 동작이 있으면 터지는 동작 뒤 치운다');
assert(/EPIC_ANIM_PRELOAD\) epicAnimLoad\(k\)/.test(js), '캠프가 생기기 전에 원작 동작을 받아 둔다');
assert(/listChampionUnits\(\)/.test(ea) && !/getAllChampionsForTargeting\(\)/.test(ea) && /function listChampionUnits\(/.test(read('src/core/00_global_constants.js')), '관심 대상: 게임의 챔피언 목록(listChampionUnits)에서 가장 가까운 챔피언');
assert(/u\.mesh && u\.mesh\.visible === false\) return;/.test(ea), '시야 밖에 숨긴 몸은 자세 계산을 건너뛴다');
// ---- 273차: 신속의 성소(원작 Sru_CrabWard)·돌거북 나뉘기 원작 이펙트 ----
{
  const W = JSON.parse(read('assets/jungle/anim/sru_crabward.json'));
  assert(W.skn === 'sru_crab.skn' && W.skl === 'sru_crab.skl' && W.tex === 'sru_crab_tx_cm', '성소: 원작 Sru_CrabWard 스킨 = 바위게 .skn·.skl·텍스처');
  assert(/sru_crabward: 0\.75/.test(read('src/world/jungle_system.js')), '성소: 원작 skinScale 0.75');
  const fx = (c) => (W.clips[c].events || []).filter((e) => e.type === 'fx' && e.fx).map((e) => e.fx);
  assert(W.clips['{57fa74ad}'].anm === 'sru_crab_ward_spawn.anm' && fx('{57fa74ad}').includes('SRU_Crab_Base_Ward_Shadow') && fx('{57fa74ad}').includes('SRU_Crab_Base_Ward_antenna_wake'), '성소 등장: 원작 ward_spawn + 그림자·더듬이 물결 이벤트');
  assert(W.clips[EA.EPIC_SHRINE_IDLE].anm === 'sru_crab_ward_idle.anm' && fx(EA.EPIC_SHRINE_IDLE).includes('SRU_Crab_Base_Ward_Shadow'), '성소 대기: 원작 ward_idle + 그림자');
  assert(W.clips[EA.EPIC_SHRINE_END].anm === 'sru_crab_burrow.anm' && fx(EA.EPIC_SHRINE_END).includes('SRU_Crab_Base_Ward_DeSpawn'), '성소 끝: 원작 Crab_Burrow + Ward_DeSpawn');
  assert(EA.EPIC_ANIM_SPAWN.sru_crabward === '{57fa74ad}' && EA.EPIC_ANIM_FX_REPLACE.sru_crabward, '성소: 등장 클립, 그림자 이벤트는 겹치지 않게 바꿔 낀다');
  const crab = JSON.parse(read('assets/lolvfx/data/sru_crab_skin0.json')).vfx, P = 'Characters/Sru_Crab/Skins/Skin0/Particles/';
  assert(['SRU_Crab_Base_Ward_Shadow', 'SRU_Crab_Base_Ward_DeSpawn', 'SRU_Crab_Base_Z_VisionRing_Green', 'SRU_Crab_Base_Z_VisionRing_Red', 'SRU_Crab_Base_Z_Speed_buff'].every((n) => crab[P + n]), '성소 이펙트 정의가 바위게 원작 정의 파일에 있다');
  const vf = read('src/world/epic_vfx.js'), rs = read('src/world/rift_systems.js'), js2 = read('src/world/jungle_system.js'), me = read('src/vfx/lol_vfx_meshes.js');
  assert(/sru_crabward: 'sru_crab'/.test(vf) && /sru_krug: 'sru_krug'/.test(vf), '이펙트 정의 파일: 성소 → 바위게, 고대 돌거북');
  assert(/epicShrineCreate\(pos/.test(rs) && /epicVfxShrineSpeed\(s\.ward, c, B\.msSec\)/.test(rs) && /_riftShrineFallbackRing/.test(rs), '성소: 원작 성소·속도 버프 이펙트, 정의를 못 읽을 때만 단순한 고리');
  assert(/common_sru_sigil_speed_edge_indicator_01/.test(me) && /common_sru_sigil_speed_water_edge_01/.test(me) && /sru_krugs_mis_mesh/.test(me), '공개되지 않은 .scb(시야 고리 띠 2개, 던진 돌거북) 근사 모양');
  // 돌거북: 원작 주문 SpawnMiniKrug_Mis = FixedTimeMovement 1.25초, 중력 2200, 오른손에서
  const K = JSON.parse(read('assets/lolvfx/data/sru_krug_skin0.json')).vfx, KM = JSON.parse(read('assets/lolvfx/data/sru_krugmini_skin0.json')).vfx;
  assert(K['Characters/SRU_Krug/Skins/Skin0/Particles/SRU_Krug_Spawn_Mis'] && K['Characters/SRU_Krug/Skins/Skin0/Particles/SRU_Krug_Spawn_Impact'] && KM['Characters/SRU_KrugMini/Skins/Skin0/Particles/SRU_KrugMini_Spawn_Mis'] && KM['Characters/SRU_KrugMini/Skins/Skin0/Particles/SRU_KrugMini_Spawn_Impact'], '돌거북 던지기·떨어짐 원작 정의');
  assert(/travelSec: 1\.25, gravity: 2200/.test(vf) && /boneByName\.r_hand/.test(vf) && /p\.y \+= g \* t \* \(sec - t\) \/ 2/.test(vf), '던지기: 원작 1.25초·중력 2200 포물선, 오른손(R_HAND)에서');
  assert(/_jungleSplits\.push\(\{ at: _jungleSimTime \+ T/.test(js2) && /!\(c\._splitPending > 0\) && gt >= c\.nextSpawnAt/.test(js2) && /!\(u\.camp\._splitPending > 0\)\) u\.camp\.nextSpawnAt/.test(js2), '나뉘기: 떨어질 때 생기고, 날아가는 동안은 캠프가 빈 것으로 보지 않는다');
}
console.log(`epic_anim_test: ${pass} passed`);
