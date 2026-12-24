/* ============================================================
   265차: 드래곤(원소 6종·장로)·내셔 남작 원작 동작
   268차: 협곡의 전령·공허 유충·공허 진드기, 더하기 트랙(blendMode 1), 프레임 구간·한 프레임 시간, 원작 동작 이벤트
   ------------------------------------------------------------
   원작 파츠(tools/fetch_epic_anim.js → assets/jungle/anim):
   - 원작 .skn(뼈 가중치 메시)·.skl(뼈대)·.anm(동작) 그대로 - 읽기는 src/loader/lol_skin_anim.js
   - 원작 동작 그래프(animations/skin0.bin): 클립 종류 Atomic·Selector(확률)·Sequencer·Parallel·ConditionFloat(거리·각도 조건)·
     Parametric(각도로 두 클립 섞기), 트랙(우선순위)·마스크(관절별 가중치), 섞기 표(앞 클립 → 뒤 클립: 섞는 시간 또는 전환 클립)
   게임이 부르는 클립 이름은 원작 그대로다: Idle1·Run·Attack1·Spell1~9·Death·Spawn·Landing.
   [근사] 공개 자료에 없는 것:
   - 섞기 표에 없는 두 클립 사이 섞는 시간(0.2초), 클립 mFlags 뜻(반복은 게임 상태로 정한다)
   - 원작 엔진이 어느 순간 어느 클립을 부르는지(능력 → Spell 번호는 클립의 원작 소리 이름으로 맞췄다)
   - 268차: 트랙 blendMode 1은 더하기(addLolPose - 원작 데이터가 차이 자세다), mTickDuration은 한 프레임 시간(재생 속도 = (1/fps)/tick)으로 읽었다.
     동작 이벤트는 전령·유충·진드기만 재생한다(원작 이펙트 정의가 있는 파티클·메시 숨기기. 소리·옛 .troy 파티클은 없다).
     드래곤·바론은 능력 이펙트를 epic_vfx.js가 그대로 낸다.
   270차: 나머지 정글 몬스터(푸른 파수꾼·붉은 덩굴정령·심술 두꺼비·늑대·칼날부리·돌거북·바위게)와 식물 3종.
   - 평타는 원작 캐릭터 정의의 평타 목록(확률·평타 주문 mAnimationName·castFrame - 그래프 attacks)에서 고른다.
   - 서브메시별 텍스처(materialOverride - 작은 두꺼비. 푸른 파수꾼 새 텍스처는 원작 .skn에 그 서브메시가 없어 쓰이지 않는다), 처음 숨김 서브메시를 보이게 하는 원작 이벤트(두꺼비 Spawn).
   [근사] 공개 자료에 없는 것: 작은 칼날부리 등장 Spawn2·3·4와 작은 늑대 왼쪽·오른쪽 등장은 캠프 안 순서로 나눴다.
     바위게는 Death 클립이 없어 Crab_Hide(껍질에 숨기)를 죽음 동작으로, 기절이면 Crab_Stun. 식물: 봉오리 Idle1(씨앗), 다 자라면 Grow_Idle,
     터지면 Trigger. 옛 .troy 이름만 있는 이벤트(대부분의 평타·죽음 파티클)는 원작 정의가 공개 자료에 없어 내지 않는다.
   ============================================================ */

const EPIC_ANIM_KINDS = ['sru_dragon_fire', 'sru_dragon_earth', 'sru_dragon_water', 'sru_dragon_air', 'sru_dragon_hextech', 'sru_dragon_chemtech', 'sru_dragon_elder', 'sru_baron',
  'sru_riftherald', 'sru_horde', 'sru_horde_mini',
  // 270차
  'sru_blue', 'sru_red', 'sru_gromp', 'sru_murkwolf', 'sru_murkwolfmini', 'sru_razorbeak', 'sru_razorbeakmini', 'sru_krug', 'sru_krugmini', 'sru_krugminimini',
  'sru_crab', 'sru_plant_satchel', 'sru_plant_health', 'sru_plant_vision',
  'sru_crabward']; // 273차: 신속의 성소(바위게를 잡으면 생기는 원작 Sru_CrabWard)
// 270차: 캠프가 처음 생기기 전에 받아 둔다(등장 동작이 처음부터 보이게). 에픽 몬스터는 생길 때 받는다.
const EPIC_ANIM_PRELOAD = EPIC_ANIM_KINDS.slice(11);
// 268차: 등장 클립(진드기는 알에서 깨어나기 Hatch), 평타 시전 프레임(원작 캐릭터 정의의 평타 주문 castFrame - 시전 시점에 맞춰 재생 속도를 정한다)
const EPIC_ANIM_SPAWN = { sru_horde_mini: 'Hatch', sru_crab: 'Crab_Spawn', sru_crabward: '{57fa74ad}' };
// 270차: 등장 클립이 여럿인 작은 몬스터(캠프 안 순서로 돌려 쓴다[근사]) - 작은 늑대는 이름이 해시로만 남았다(왼쪽 {99fc01f8}·오른쪽 {06891e07})
const EPIC_ANIM_SPAWN_SET = { sru_razorbeakmini: ['Spawn2', 'Spawn3', 'Spawn4'], sru_murkwolfmini: ['{99fc01f8}', '{06891e07}'] };
// 270차: 내지 않는 메시 숨기기 이벤트. 붉은 덩굴정령 Death는 0프레임에 몸 전체(RedBuff_TX)를 숨기고 원작 죽음 파티클(옛 .troy - 공개 자료 없음)이
// 대신 보여 준다. 그 파티클을 낼 수 없어 숨기지 않고 죽음 동작을 보여 준다[근사].
const EPIC_ANIM_SKIP_HIDE = { sru_red: ['Death'] };
// 270차: 죽음 클립(차례로 한 번씩). 바위게는 원작 그래프에 Death가 없다. 식물은 터지기(Trigger) 뒤 땅속으로(Death - underground.anm).
const EPIC_ANIM_DEATH = { sru_crab: ['Crab_Hide'], sru_plant_satchel: ['Trigger', 'Death'], sru_plant_health: ['Trigger', 'Death'], sru_plant_vision: ['Trigger', 'Death'] };
const EPIC_ANIM_CAST_FRAME = { sru_riftherald: 12, sru_horde: 7, sru_horde_mini: 14.1 };
const EPIC_ANIM_DEFAULT_BLEND = 0.2;
const EPIC_ANIM_FX_REPLACE = { sru_crabward: true };
// 255·256차 능력(_epicFxA 이름) → 원작 클립. 클립 이름은 그 클립에 붙은 원작 소리로 정했다:
// Spell2 BaronDeathBreath, Spell3_Channel BaronAcidBall, Spell5 BaronTail, Spell6 BaronBackSideStun, Spell7 BaronPullSpellMissile,
// Spell9 NewSpellLivingArtillery. Spell8은 소리가 없어 남은 능력(균열 공격)에 붙였다[근사].
const EPIC_ANIM_FX_CLIP = {
  baronPoolCast: 'Spell3_Windup', baronPoolThrow: 'Spell3',
  baronShotWarn: 'Spell2_Windup', baronShotFire: 'Spell2',
  baronTentacleWarn: 'Spell5_Windup', baronTentacleHit: 'Spell5',
  baronRear: 'Spell6',
  baronPullCast: 'Spell7',
  baronHuntCast: 'Spell9',
  baronRiftCast: 'Spell8',
  grubSpawnMinis: 'Hatch', // 268차: 유충이 진드기를 낳는 원작 클립(SRU_Horde_SpawnMinis_Cas 이벤트가 붙어 있다)
};
const _epicAnimAssets = {};
const _epicAnimBin = {};

function epicAnimSupported(kind) { return EPIC_ANIM_KINDS.includes(kind); }
function _epicAnimFetch(name) {
  if (!_epicAnimBin[name]) _epicAnimBin[name] = fetch('assets/jungle/anim/' + name).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + name); return r.arrayBuffer(); });
  return _epicAnimBin[name];
}

// 원작 파일을 받아 뼈 가중치 BufferGeometry와 동작을 만든다(몬스터 종류마다 한 번)
function epicAnimLoad(kind) {
  if (_epicAnimAssets[kind] || !epicAnimSupported(kind)) return;
  if (typeof fetch !== 'function' || typeof THREE === 'undefined' || typeof parseLolSkn !== 'function') { _epicAnimAssets[kind] = 'failed'; return; }
  _epicAnimAssets[kind] = 'loading';
  fetch('assets/jungle/anim/' + kind + '.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(async (g) => {
    const anmNames = [...new Set(Object.values(g.clips).map((c) => c.anm).filter(Boolean))];
    const [sknB, sklB, ...anmB] = await Promise.all([_epicAnimFetch(g.skn), _epicAnimFetch(g.skl), ...anmNames.map(_epicAnimFetch)]);
    const skn = parseLolSkn(sknB), skl = parseLolSkl(sklB);
    const anm = {}; anmNames.forEach((n, i) => { anm[n] = parseLolAnm(anmB[i]); });
    const nv = skn.vertexCount, si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
    for (let v = 0; v < nv; v++) {
      let sum = 0; for (let k = 0; k < 4; k++) sum += skn.weight[v * 4 + k];
      for (let k = 0; k < 4; k++) { si[v * 4 + k] = skl.influences[skn.influence[v * 4 + k]] || 0; sw[v * 4 + k] = sum > 0 ? skn.weight[v * 4 + k] / sum : (k ? 0 : 1); }
    }
    const idx = [], groups = [];
    // 270차: 처음 숨긴 서브메시도 원작 이벤트가 보이게 하면(두꺼비 Spawn - 작은 두꺼비) 메시에 넣고 처음엔 숨긴다
    const shown = new Set(); for (const c of Object.values(g.clips)) for (const e of c.events || []) for (const n of e.show || []) shown.add(n.toLowerCase());
    for (const s of skn.submeshes) {
      const hidden = g.hide.some((h) => h.toLowerCase() === s.name.toLowerCase());
      if (hidden && !shown.has(s.name.toLowerCase())) continue;
      groups.push({ name: s.name, start: idx.length, count: s.indexCount, hidden });
      for (let i = 0; i < s.indexCount; i++) idx.push(skn.index[s.startIndex + i]);
    }
    // 268차: 메시 숨기기 이벤트(진드기 죽음 SmallGrubby_Mat)가 있으면 서브메시마다 재질을 따로 둔다. 270차: 서브메시별 텍스처(mats)도
    const hideEv = Object.values(g.clips).some((c) => (c.events || []).some((e) => e.type === 'hide')) || !!g.mats;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(skn.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(skn.normal, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(skn.uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.setIndex(idx);
    if (hideEv) groups.forEach((G, i) => geo.addGroup(G.start, G.count, i));
    geo.computeBoundingSphere();
    const texOf = (n) => { const t = new THREE.TextureLoader().load(`assets/jungle/${n}.webp`); t.flipY = false; if ('colorSpace' in t && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const material = new THREE.MeshStandardMaterial({ map: texOf(g.tex || JUNGLE_TEXTURE[kind]), roughness: 0.85, metalness: 0, alphaTest: 0.3, side: THREE.DoubleSide });
    // 서브메시마다: 이름, 처음 숨김, 원작 텍스처(materialOverride)
    const subs = hideEv ? groups.map((G) => ({ name: G.name, hidden: !!G.hidden, map: g.mats && g.mats[G.name.toLowerCase()] ? texOf(g.mats[G.name.toLowerCase()]) : null })) : null;
    _epicAnimAssets[kind] = { graph: g, skl, anm, geometry: geo, material, groups: subs };
    if (typeof epicVfxLoad === 'function' && typeof EPIC_VFX_FILES !== 'undefined' && EPIC_VFX_FILES[kind]) epicVfxLoad(kind); // 동작 이벤트 이펙트를 미리
    if (typeof jungleMonsters !== 'undefined') for (const u of jungleMonsters) if (u.kind === kind && !u._ska) epicAnimAttach(u, true);
    if (typeof junglePlants !== 'undefined') for (const u of junglePlants) if (u.kind === kind && !u._ska) epicAnimAttach(u, true); // 270차
  }).catch((err) => { console.warn('[EPIC ANIM] 원작 동작 로딩 실패', kind, err && err.message); _epicAnimAssets[kind] = 'failed'; });
}

// 몬스터 하나에 뼈대 메시를 붙인다. late: 나중에 받은 경우(등장 동작은 생긴 지 1초 안일 때만)
function epicAnimAttach(u, late) {
  const A = _epicAnimAssets[u.kind];
  if (!A || typeof A !== 'object' || u.isDead) return false;
  if (u._fallback) { u.body.remove(u._fallback); u._fallback = null; }
  if (u.modelMesh && u.modelMesh.parent) u.modelMesh.parent.remove(u.modelMesh);
  const bones = A.skl.joints.map((j) => { const b = new THREE.Bone(); b.name = j.name; b.position.set(j.t[0], j.t[1], j.t[2]); b.quaternion.set(j.r[0], j.r[1], j.r[2], j.r[3]); b.scale.set(j.s[0], j.s[1], j.s[2]); return b; });
  const subMat = {};
  const mat = A.groups ? A.groups.map((G) => { const m = A.material.clone(); if (G.map) m.map = G.map; m.visible = !G.hidden; return (subMat[G.name.toLowerCase()] = m); }) : A.material;
  const mesh = new THREE.SkinnedMesh(A.geometry, mat);
  A.skl.joints.forEach((j, i) => { if (j.parent >= 0) bones[j.parent].add(bones[i]); else mesh.add(bones[i]); });
  const inv = A.skl.joints.map((j) => new THREE.Matrix4().compose(new THREE.Vector3(...j.ibT), new THREE.Quaternion(...j.ibR), new THREE.Vector3(...j.ibS)));
  mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
  mesh.frustumCulled = false; // 등장·날기 동작은 묶인 자세 경계 밖으로 나간다
  mesh.scale.setScalar(lolRangeToWorld(1) * (JUNGLE_SKIN_SCALE[u.kind] || 1));
  u.bodyModel.position.set(0, 0, 0); u.bodyModel.rotation.set(0, 0, 0); u.bodyModel.scale.set(1, 1, 1);
  u.bodyModel.add(mesh);
  u.modelMesh = mesh; u.usingRealModel = true;
  const boneByName = {}; A.skl.joints.forEach((j, i) => { boneByName[j.name.toLowerCase()] = bones[i]; });
  u._ska = { asset: A, bones, boneByName, subMat, mesh, base: null, overlay: null, pose: [], flying: false, last: '', bornAt: u._epicAnimBorn != null ? u._epicAnimBorn : _jungleSimTime };
  const fresh = !late || _jungleSimTime - u._ska.bornAt < 1;
  // 바론 Spawn은 숨은 자세 1초 × 14번 뒤에 기어 나온다. 이 게임은 20:00에 생기자마자 싸울 수 있어 숨은 대기는 건너뛰고 기어 나오기부터 돌린다[근사].
  epicAnimRequest(u, fresh ? _epicSpawnClip(u) : _epicIdleClip(u), { loop: !fresh, skipHidden: true });
  _epicAnimApply(u, 0);
  return true;
}

// 270차: 등장·대기 클립. 식물은 봉오리면 씨앗(Idle1), 다 자라면 Grow_Idle이고 등장 동작이 없다.
function _epicSpawnClip(u) {
  if (u.isJunglePlant) return _epicIdleClip(u);
  const set = EPIC_ANIM_SPAWN_SET[u.kind];
  if (set) {
    // 캠프 정의에서 같은 종류 중 몇 번째 자리인지(생기는 순간에는 camp.alive가 아직 앞 세대라 자리로 찾는다)
    const spots = u.camp && u.camp.def && u.camp.def.units ? u.camp.def.units.filter((x) => x[0] === u.kind) : [];
    let i = -1;
    // 가장 가까운 자리(벽 안 좌표는 걸을 수 있는 칸으로 옮겨져 조금 어긋난다)
    if (u.home && typeof srLolToWorld === 'function') { let bd = Infinity; spots.forEach((x, j) => { const w = srLolToWorld(x[1]), d = Math.hypot(w.x - u.home.x, w.z - u.home.z); if (d < bd) { bd = d; i = j; } }); }
    if (i < 0) { const mates = u.camp && u.camp.alive ? u.camp.alive.filter((m) => m.kind === u.kind) : []; i = mates.indexOf(u); if (i < 0) i = mates.length; }
    return set[i % set.length];
  }
  return EPIC_ANIM_SPAWN[u.kind] || 'Spawn';
}
function _epicIdleClip(u) { return u.isJunglePlant && !u._bud ? 'Grow_Idle' : 'Idle1'; }

// ---- 동작 그래프 실행 ----
function _epicClip(A, name) { const g = A.graph; return g.clips[name] || g.clips[(g.alias || {})[name]] || null; }
function _epicKey(A, name) { const g = A.graph; return g.clips[name] ? name : (g.alias || {})[name] || name; }
function _epicBlendRule(A, from, to) { return from && to ? A.graph.blend[from + '|' + to] || null : null; }

function _epicInst(A, name, opt) {
  const key = _epicKey(A, name), c = A.graph.clips[key];
  if (!c) return null;
  const o = { name: key, c, loop: !!opt.loop, speed: opt.speed || 1, done: false, wrapped: false };
  switch (c.type) {
    case 'Atomic': {
      // 268차: 프레임 구간(start·end, 원작 프레임 번호)과 한 프레임 시간(tick → 재생 속도 배수)
      o.anm = A.anm[c.anm]; o.t = 0;
      const fps = (o.anm && o.anm.fps) || 30, full = o.anm ? o.anm.duration : 0;
      o.fps = fps; o.t0 = c.start != null ? Math.min(full, c.start / fps) : 0;
      o.dur = Math.max(0, (c.end != null ? Math.min(full, c.end / fps) : full) - o.t0);
      o.rate = c.tick > 0 ? (1 / fps) / c.tick : 1;
      o.fired = c.events ? new Set() : null;
      break;
    }
    case 'Selector': o.child = _epicInst(A, _epicPick(c.pairs), opt); break;
    case 'Sequencer': {
      // skipHidden: 앞쪽의 숨은 자세(…_hidden.anm) 대기 클립을 건너뛴다(바론 Spawn - 아래 epicAnimAttach 설명)
      o.i = 0;
      if (opt.skipHidden) while (o.i < c.list.length - 1 && /hidden/.test((A.graph.clips[c.list[o.i]] || {}).anm || '')) o.i++;
      o.child = _epicInst(A, c.list[o.i], { ...opt, skipHidden: false, loop: opt.loop && o.i === c.list.length - 1 }); break;
    }
    case 'Parallel': o.kids = c.list.map((n) => _epicInst(A, n, opt)).filter(Boolean); break;
    case 'Parametric': o.kids = c.pairs.map((p) => _epicInst(A, p[0], opt)); break;
    case 'ConditionFloat': o.sel = -1; o.child = null; o.prev = null; o.k = 1; o.fade = 0; o.pend = -1; o.pendT = 0; break;
    default: return null;
  }
  return o;
}
function _epicPick(pairs) {
  let sum = 0; for (const p of pairs) sum += Math.max(0, p[1]);
  if (sum <= 0) return pairs[0][0];
  let r = Math.random() * sum; for (const p of pairs) { r -= Math.max(0, p[1]); if (r <= 0) return p[0]; }
  return pairs[pairs.length - 1][0];
}
function _epicLeaf(o) { while (o && !o.anm) o = o.child || (o.kids && o.kids[0]); return o ? o.name : null; }
function _epicParam(u, updater) {
  const P = u._ska.param || {};
  return updater === 'LookAtInterestDistance' ? P.dist : updater === 'LookAtSpellTargetAngle' ? P.targetAngle : P.angle;
}
// 조건 클립: 값 이하인 마지막 항목(거리: 가까우면 공격 대기, 멀면 평상). 먼 쪽으로 바뀔 때는 mHoldAnimationToHigher초 기다린다.
function _epicCondIndex(c, v) { let k = 0; for (let i = 0; i < c.pairs.length; i++) if (v >= c.pairs[i][1]) k = i; return k; }

function _epicStep(A, u, o, dt) {
  if (!o) return;
  o.wrapped = false;
  const c = o.c;
  // 270차: 묶음 클립(두꺼비 Spawn = Sequencer)에 붙은 이벤트는 시작할 때 한 번
  if (c.events && c.type !== 'Atomic' && !o.firedAll) { o.firedAll = true; if (u && u._ska && u._ska.subMat) for (const e of c.events) _epicAnimEvent(u, e); }
  if (c.type === 'Atomic') {
    o.t += dt * o.speed * o.rate;
    if (o.t >= o.dur) {
      if (o.loop && o.dur > 0) { if (o.fired) _epicEvents(A, u, o, o.dur); o.t %= o.dur; o.wrapped = true; if (o.fired) o.fired.clear(); }
      else { o.t = o.dur; o.done = true; }
    }
    if (o.fired) _epicEvents(A, u, o, o.t);
  } else if (c.type === 'Selector') {
    _epicStep(A, u, o.child, dt);
    if (o.child && o.child.wrapped) { o.child = _epicInst(A, _epicPick(c.pairs), { loop: true, speed: o.speed }); o.wrapped = true; }
    o.done = !o.child || o.child.done;
  } else if (c.type === 'Sequencer') {
    _epicStep(A, u, o.child, dt);
    if (o.child && o.child.done && o.i < c.list.length - 1) {
      o.i++;
      o.child = _epicInst(A, c.list[o.i], { loop: o.loop && o.i === c.list.length - 1, speed: o.speed });
      _epicStep(A, u, o.child, 0);
    }
    o.done = o.i >= c.list.length - 1 && (!o.child || o.child.done);
  } else if (c.type === 'Parallel' || c.type === 'Parametric') {
    let all = true; for (const k of o.kids) { if (!k) continue; _epicStep(A, u, k, dt); if (!k.done && k.dur !== 0) all = false; }
    o.done = all; o.wrapped = o.kids.some((k) => k && k.wrapped);
  } else if (c.type === 'ConditionFloat') {
    const v = _epicParam(u, c.updater), want = _epicCondIndex(c, v == null ? 1e9 : v);
    if (o.sel < 0) { o.sel = want; o.child = _epicInst(A, c.pairs[want][0], { loop: o.loop, speed: o.speed }); }
    else if (want !== o.sel && (c.midPlay || (o.child && o.child.wrapped))) {
      // 먼 쪽(뒤 항목)으로 바뀔 때만 지금 항목의 hold초를 기다린다
      if (want > o.sel && c.pairs[o.sel][2] > 0) { if (o.pend !== want) { o.pend = want; o.pendT = 0; } o.pendT += dt; }
      if (!(want > o.sel && c.pairs[o.sel][2] > 0) || o.pendT >= c.pairs[o.sel][2]) {
        const next = _epicInst(A, c.pairs[want][0], { loop: o.loop, speed: o.speed });
        const rule = _epicBlendRule(A, _epicLeaf(o.child), _epicLeaf(next)) || _epicBlendRule(A, o.child && o.child.name, next && next.name);
        o.prev = o.child; o.sel = want; o.pend = -1;
        if (rule && rule.clip) { o.child = { name: rule.clip, c: { type: '_Then' }, first: _epicInst(A, rule.clip, { loop: false, speed: o.speed }), then: next, done: false }; o.fade = 0.1; }
        else { o.child = next; o.fade = rule ? rule.time : EPIC_ANIM_DEFAULT_BLEND; }
        o.k = o.fade > 0 ? 0 : 1;
      }
    } else o.pend = -1;
    _epicStep(A, u, o.child, dt); if (o.prev) _epicStep(A, u, o.prev, dt);
    if (o.k < 1) { o.k = Math.min(1, o.k + dt / Math.max(1e-3, o.fade)); if (o.k >= 1) o.prev = null; }
    o.done = !!(o.child && o.child.done); o.wrapped = !!(o.child && o.child.wrapped);
  } else if (c.type === '_Then') {
    if (o.first && !o.first.done) { _epicStep(A, u, o.first, dt); } else { if (o.first) { o.first = null; } _epicStep(A, u, o.then, dt); }
    const cur = o.first || o.then; o.done = !!(cur && cur.done && !o.first); o.wrapped = !!(cur && cur.wrapped);
  }
}

// 268차: 원작 동작 이벤트 - 클립 시간이 이벤트 프레임을 지나면 한 번 낸다(반복하면 다시).
function _epicEvents(A, u, o, upTo) {
  const ev = o.c.events;
  for (let i = 0; i < ev.length; i++) {
    if (o.fired.has(i)) continue;
    const t = ev[i].frame / o.fps - o.t0;
    if (t < -1e-6 || t > o.dur + 1e-6 || t > upTo + 1e-6) continue;
    o.fired.add(i);
    if (u && u._ska && u._ska.subMat && !(ev[i].type === 'hide' && (EPIC_ANIM_SKIP_HIDE[u.kind] || []).includes(o.name))) _epicAnimEvent(u, ev[i]);
  }
}
function _epicAnimEvent(u, e) {
  const S = u._ska;
  if (e.type === 'hide') { for (const n of e.subs || []) { const m = S.subMat[n.toLowerCase()]; if (m) m.visible = false; } for (const n of e.show || []) { const m = S.subMat[n.toLowerCase()]; if (m) m.visible = true; } return; }
  if (e.type !== 'fx' || !e.fx || typeof epicFx !== 'function') return; // 옛 .troy만 있는 이벤트는 원작 정의가 없어 내지 않는다
  const list = e.bones && e.bones.length ? e.bones : [null];
  // 273차: 성소 그림자(원작 Ward_Shadow - 입자 하나가 90초 산다)는 대기 클립이 돌 때마다 다시 나와, 앞의 것을 바로 지운다(겹치지 않게)[근사]
  const key = EPIC_ANIM_FX_REPLACE[u.kind] && !e.detach ? 'ev:' + e.fx : null;
  if (key) epicFxStop(u, key, true);
  for (const bn of list) epicFx(u, e.fx, { bone: bn ? S.boneByName[bn.toLowerCase()] || null : null, key });
}

// 층 목록 [{ track, pose, mask, w, add }]. 매개변수 클립은 두 이웃 클립을 섞는다. add = 더하기 트랙(blendMode 1).
function _epicLayers(A, u, o, out) {
  if (!o) return out;
  const c = o.c, skl = A.skl;
  if (c.type === 'Atomic') {
    if (!o.anm) return out;
    const pose = sampleLolAnm(o.anm, skl, o.t0 + o.t, []);
    const tr = c.track || 'Default';
    out.push({ track: tr, pose, mask: c.mask ? A.graph.masks[c.mask] : null, w: 1, add: ((A.graph.tracks || {})[tr] || {}).blendMode === 1 });
  } else if (c.type === 'Selector' || c.type === 'Sequencer') _epicLayers(A, u, o.child, out);
  else if (c.type === '_Then') _epicLayers(A, u, o.first || o.then, out);
  else if (c.type === 'Parallel') for (const k of o.kids) _epicLayers(A, u, k, out);
  else if (c.type === 'Parametric') {
    const v = _epicParam(u, c.updater) || 0, P = c.pairs;
    let i = 0; while (i < P.length - 2 && v > P[i + 1][1]) i++;
    const a = P[i][1], b = P[i + 1][1], k = b > a ? Math.max(0, Math.min(1, (v - a) / (b - a))) : 0;
    const la = _epicLayers(A, u, o.kids[i], []), lb = _epicLayers(A, u, o.kids[i + 1], []);
    if (la[0] && lb[0]) { blendLolPose(la[0].pose, lb[0].pose, k, null, la[0].pose); la[0].track = c.track || la[0].track; la[0].add = ((A.graph.tracks || {})[la[0].track] || {}).blendMode === 1; out.push(la[0]); }
    else if (la[0] || lb[0]) out.push(la[0] || lb[0]);
  } else if (c.type === 'ConditionFloat') {
    const cur = _epicLayers(A, u, o.child, []);
    if (o.prev && o.k < 1) _epicCrossfade(_epicLayers(A, u, o.prev, []), cur, o.k, out); else out.push(...cur);
  }
  return out;
}
// 앞 층들 → 뒤 층들로 k(0~1)만큼. 같은 트랙끼리 섞고, 한쪽에만 있는 트랙은 가중치로 들고 나간다.
function _epicCrossfade(prev, cur, k, out) {
  for (const L of cur) {
    const P = prev.find((x) => x.track === L.track);
    if (P) { blendLolPose(P.pose, L.pose, k, null, L.pose); L.w = P.w + (L.w - P.w) * k; if (!L.mask && P.mask) L.mask = null; out.push(L); }
    else { L.w *= k; out.push(L); }
  }
  for (const P of prev) if (!cur.some((x) => x.track === P.track)) { P.w *= 1 - k; out.push(P); }
  return out;
}

// 게임 쪽 요청. 마스크가 있는 층만으로 된 클립(드래곤 Attack1 = 머리·목)은 덧씌우기 칸, 나머지는 몸 전체 칸.
function epicAnimRequest(u, name, opt = {}) {
  const S = u._ska; if (!S) return false;
  const A = S.asset, inst = _epicInst(A, name, opt);
  if (!inst) return false;
  const probe = []; _epicStep(A, u, inst, 0); _epicLayers(A, u, inst, probe);
  // 마스크가 있거나 더하기 트랙인 층만으로 된 클립(드래곤 Attack1, 전령 눈 Eye_Open)은 덧씌우기 칸
  const overlay = probe.length > 0 && probe.every((L) => L.mask || L.add);
  const slot = overlay ? 'overlay' : 'base';
  const old = S[slot];
  const rule = old && _epicBlendRule(A, old.inst.name, inst.name);
  let next = inst, fade = rule && rule.time != null ? rule.time : EPIC_ANIM_DEFAULT_BLEND;
  if (rule && rule.clip) { next = { name: inst.name, c: { type: '_Then' }, first: _epicInst(A, rule.clip, { loop: false }), then: inst, done: false, loop: inst.loop }; fade = 0.1; }
  if (!old) fade = 0;
  S[slot] = { inst: next, prev: old ? old.inst : null, k: fade > 0 ? 0 : 1, fade, req: name, onEnd: opt.onEnd || null };
  S.last = slot === 'base' ? name : S.last;
  return true;
}
function epicAnimPlaying(u) { return u._ska && u._ska.base ? u._ska.base.req : null; }

function _epicAnimParams(u) {
  // 관심 대상: 싸우는 중이면 그 대상, 아니면 가장 가까운 챔피언(LookAtInterestDistance·Angle)
  const p = u.mesh.position, yaw = u.body.rotation.y;
  const rel = (q) => { const dx = q.x - p.x, dz = q.z - p.z, c = Math.cos(-yaw), s = Math.sin(-yaw); const lx = dx * c + dz * s, lz = -dx * s + dz * c; return { d: Math.hypot(dx, dz), a: Math.atan2(lx, lz) * 180 / Math.PI }; };
  let best = null, bd = Infinity;
  // 270차 고침: 예전에는 없는 함수(getAllChampionsForTargeting)를 불러 가까운 챔피언을 못 찾았다(싸울 때만 경계 대기가 나왔다).
  const champs = typeof listChampionUnits === 'function' ? listChampionUnits() : [];
  for (const c of champs) { if (!c || c.isTrainingDummy || c.isDead || c.hp <= 0 || (typeof isChampionAlive === 'function' && !isChampionAlive(c))) continue; const q = getWorldPosition(c); if (!q) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } }
  const t = u.aggroTarget && !u.aggroTarget.isDead ? getWorldPosition(u.aggroTarget) : null;
  const focus = t || best;
  const R = focus ? rel(focus) : null;
  const toLol = typeof lolRangeToWorld === 'function' ? 1 / lolRangeToWorld(1) : 1;
  u._ska.param = { dist: best ? bd * toLol : 1e9, angle: R ? R.a : 0, targetAngle: t ? rel(t).a : 0 };
  if (u.state === 'combat' && t) u._ska.param.dist = Math.min(u._ska.param.dist, R.d * toLol);
}

// 매 프레임: 게임 상태 → 원작 클립, 그래프 진행, 뼈 자세 쓰기
function epicAnimUpdate(u, dt) {
  const S = u._ska; if (!S) return false;
  _epicAnimParams(u);
  const isDragon = /^sru_dragon_/.test(u.kind);
  // 온라인 참가자 화면: 방장이 보낸 자리가 바뀌면 움직이는 것으로 본다
  const p = u.mesh.position, lp = S.lastPos || (S.lastPos = { x: p.x, z: p.z });
  const moved = u._netGuest && dt > 0 && Math.hypot(p.x - lp.x, p.z - lp.z) / dt > 0.3;
  lp.x = p.x; lp.z = p.z;
  const moving = !!(u._anim && u._anim.moving) || moved;
  // 한 번만 도는 클립(등장·공격·스킬·이륙·착지) 동안은 바꾸지 않는다. 착지 중에 다시 움직이면 날기로 돌아간다.
  const base = S.base, busy = base && !base.inst.done && !base.inst.loop && base.req !== 'Run' && base.req !== 'Idle1' && !(base.req === 'Landing' && moving);
  const casting = u.kind === 'sru_riftherald' && _epicAnimHerald(u, S);
  if (u.kind === 'sru_riftherald') _epicAnimHeraldEye(u, S);
  if (!u.isDead && !busy && !casting) {
    if (isDragon) {
      // 드래곤: 땅에서는 Idle1, 움직이면 날아서 Run. 초기화(집으로 돌아가기) 출발 때 이륙(Spell2), 도착하면 착지(Landing).
      if (moving) {
        if (!S.flying && u.state === 'reset') { S.flying = true; epicAnimRequest(u, 'Spell2', { loop: false }); }
        else { S.flying = true; if (S.last !== 'Run') epicAnimRequest(u, 'Run', { loop: true }); }
      } else if (S.flying) { S.flying = false; epicAnimRequest(u, 'Landing', { loop: false }); }
      else if (S.last !== 'Idle1') epicAnimRequest(u, 'Idle1', { loop: true });
    } else if (u.kind === 'sru_baron') { if (S.last !== 'Idle1') epicAnimRequest(u, 'Idle1', { loop: true }); }
    else if (u.isJunglePlant) { const want = _epicIdleClip(u); if (S.last !== want) epicAnimRequest(u, want, { loop: true }); } // 270차: 식물
    else if (u.kind === 'sru_crab' && typeof isStunned === 'function' && isStunned(u)) { if (S.last !== 'Crab_Stun') epicAnimRequest(u, 'Crab_Stun', { loop: true }); } // 270차
    else { // 268차: 전령·유충·진드기, 270차: 나머지 정글 몬스터 - 움직이면 Run, 아니면 Idle1(거리 조건 그래프)
      const want = moving ? 'Run' : 'Idle1';
      if (S.last !== want) epicAnimRequest(u, want, { loop: true });
    }
  }
  _epicAnimApply(u, dt);
  return true;
}
// 268차: 전령 능력 동작. 돌진(HeraldLeapAttack, 원작 주문 동작 dash_windup): 준비 Dash_Windup(원작 파일 75프레임 = 2.5초 = 이 게임 준비 시간)
// → 달리기 Dash(같은 파일 75프레임부터 반복) → 끝 Dash_Hit. 휘두르기(HeraldSpinAttack, 동작 SpinAttack). 시전 중이면 true.
function _epicAnimHerald(u, S) {
  const st = u._epic || null, c = st && st.cast;
  if (c !== S.castRef) {
    if (S.castRef && S.castRef.kind === 'charge' && !u.isDead) epicAnimRequest(u, 'Dash_Hit', { loop: false });
    S.castRef = c; S.castPhase = null;
    if (c && !u.isDead) epicAnimRequest(u, c.kind === 'charge' ? 'Dash_Windup' : 'SpinAttack', { loop: false });
  }
  if (c && c.kind === 'charge' && c.moveAt != null && _jungleSimTime >= c.moveAt && S.castPhase !== 'dash') { S.castPhase = 'dash'; epicAnimRequest(u, 'Dash', { loop: true }); }
  return !!c;
}
// 전령 등의 눈: 열려 있으면 원작 더하기 동작 Eye_Open(눈 트랙)을 계속 덧씌우고, 맞아서 닫히면 걷는다.
function _epicAnimHeraldEye(u, S) {
  const open = !u.isDead && typeof epicHeraldEyeOpen === 'function' && epicHeraldEyeOpen(u);
  const on = S.overlay && S.overlay.req === 'Eye_Open' && !S.overlay.out;
  if (open && !on && !(S.overlay && !S.overlay.out)) epicAnimRequest(u, 'Eye_Open', { loop: true });
  else if (!open && on) S.overlay.out = 1;
}
function _epicSlotStep(S, A, u, slot, dt) {
  const s = S[slot]; if (!s) return;
  _epicStep(A, u, s.inst, dt); if (s.prev) _epicStep(A, u, s.prev, dt);
  if (s.k < 1) { s.k = Math.min(1, s.k + dt / Math.max(1e-3, s.fade)); if (s.k >= 1) s.prev = null; }
  if (s.inst.done && !s.inst.loop) {
    if (s.onEnd) { const f = s.onEnd; s.onEnd = null; f(); }
    if (slot === 'overlay' && !s.out) { s.out = 1; }
  }
  if (slot === 'overlay' && s.out) { s.out -= dt / EPIC_ANIM_DEFAULT_BLEND; if (s.out <= 0) S.overlay = null; }
}
function _epicAnimApply(u, dt) {
  const S = u._ska, A = S.asset;
  _epicSlotStep(S, A, u, 'base', dt); _epicSlotStep(S, A, u, 'overlay', dt);
  // 270차(정글 몬스터 30여 마리): 시야 밖이라 숨긴 몸(vision_system이 mesh.visible을 끈다)은 시간만 흘리고 자세 계산은 건너뛴다
  if (u.mesh && u.mesh.visible === false) return;
  const layers = [];
  for (const slot of ['base', 'overlay']) {
    const s = S[slot]; if (!s) continue;
    const cur = _epicLayers(A, u, s.inst, []);
    const L = s.prev && s.k < 1 ? _epicCrossfade(_epicLayers(A, u, s.prev, []), cur, s.k, []) : cur;
    if (slot === 'overlay' && s.out) for (const x of L) x.w *= Math.max(0, s.out);
    layers.push(...L);
  }
  const tr = A.graph.tracks || {};
  layers.sort((a, b) => ((tr[a.track] || {}).priority || 0) - ((tr[b.track] || {}).priority || 0));
  const J = A.skl.joints;
  let pose = S.pose;
  for (let i = 0; i < J.length; i++) pose[i] = { t: J[i].t.slice(), r: J[i].r.slice(), s: J[i].s.slice() };
  for (const L of layers) if (L.w > 0) pose = L.add ? addLolPose(pose, L.pose, L.w, L.mask, pose) : blendLolPose(pose, L.pose, L.w, L.mask, pose);
  for (let i = 0; i < J.length; i++) {
    const b = S.bones[i], P = pose[i];
    b.position.set(P.t[0], P.t[1], P.t[2]); b.quaternion.set(P.r[0], P.r[1], P.r[2], P.r[3]); b.scale.set(P.s[0], P.s[1], P.s[2]);
  }
}

// 평타 시작: 공격 주기보다 긴 원작 동작은 빠르게 돌린다(시전 시점이 주기 안에 들어오게)
// 268차: 원작 평타 주문의 castFrame이 있으면 그 프레임이 시전 시점(cast초)에 오도록 속도를 정한다.
function epicAnimAttack(u, period, cast) {
  const S = u._ska; if (!S || u.isDead) return;
  if (u.kind === 'sru_riftherald' && S.castRef) return; // 능력 동작 중
  const A = S.asset;
  // 270차: 원작 평타 목록(확률)에서 고른다. 없으면 Attack1.
  const list = A.graph.attacks, pick = list && list.length ? list[list.length > 1 ? _epicPickIndex(list.map((a) => a.p)) : 0] : null;
  const clip = pick ? pick.clip : 'Attack1', inst = _epicInst(A, clip, {});
  if (!inst) return;
  let dur = 0; const walk = (o) => { if (!o) return; if (o.anm) dur = Math.max(dur, o.dur / (o.rate || 1)); (o.kids || []).forEach(walk); walk(o.child); };
  walk(inst);
  const cf = pick && pick.castFrame != null ? pick.castFrame : EPIC_ANIM_CAST_FRAME[u.kind];
  let speed;
  if (cf != null && cast > 0) speed = (cf / 30) / cast;
  else speed = dur > period && period > 0 ? dur / period : 1;
  epicAnimRequest(u, clip, { loop: false, speed });
}
function _epicPickIndex(ws) {
  let sum = 0; for (const w of ws) sum += Math.max(0, w);
  let r = Math.random() * sum; for (let i = 0; i < ws.length; i++) { r -= Math.max(0, ws[i]); if (r <= 0) return i; }
  return ws.length - 1;
}
// 능력 이펙트 이름 → 원작 클립
function epicAnimFx(u, fxName) {
  const clip = EPIC_ANIM_FX_CLIP[fxName];
  if (clip && u && u._ska && !u.isDead) epicAnimRequest(u, clip, { loop: false });
}
// 죽음: 원작 Death를 끝까지 돌린 뒤 1초 동안 가라앉는다. 끝나면 true.
function epicAnimDying(u, dt) {
  const S = u._ska; if (!S) return null;
  if (!S.dying) {
    S.dying = { sinkAt: null }; S.overlay = null;
    // 270차: 바위게 원작 죽음 터짐 이펙트(스킨0 resourceMap Sru_Crab_Passive_Crab_Death_Pop) - 원작 스크립트가 내는 시점은 공개되지 않아 쓰러질 때[근사]
    if (u.kind === 'sru_crab' && typeof epicFx === 'function') epicFx(u, 'Sru_Crab_Skin05_Z_Crab_Death_Pop');
    const list = EPIC_ANIM_DEATH[u.kind] || ['Death'];
    const play = (i) => { if (i >= list.length || !epicAnimRequest(u, list[i], { loop: false, onEnd: () => play(i + 1) })) S.dying.sinkAt = _jungleSimTime; };
    play(0);
  }
  _epicAnimApply(u, dt);
  if (S.dying.sinkAt == null) return _jungleSimTime - u._dieAt > 15; // 안전장치
  const k = (_jungleSimTime - S.dying.sinkAt) / 1.0;
  u.bodyModel.position.y = -k * (u.modelHeight || 1) * 0.6;
  return k >= 1;
}

// ---------------- 273차: 신속의 성소(원작 Sru_CrabWard) ----------------
// 원작 캐릭터 정의 Characters/Sru_CrabWard: 바위게 .skn·.skl·텍스처를 skinScale 0.75로, 자기 동작 그래프로 움직인다.
// 생기면 등장({57fa74ad}: 그림자·더듬이 물결·소리 이벤트) → 대기({6bc66d7e}: 그림자) → 끝나면 Crab_Burrow(땅속으로, Ward_DeSpawn 이벤트).
const EPIC_SHRINE_IDLE = '{6bc66d7e}', EPIC_SHRINE_END = 'Crab_Burrow';
function epicShrineCreate(pos, yaw) {
  if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene || !pos) return null;
  epicAnimLoad('sru_crabward');
  const mesh = new THREE.Group(); mesh.position.set(pos.x, 0, pos.z);
  const body = new THREE.Group(); body.rotation.y = yaw || 0; mesh.add(body);
  const bodyModel = new THREE.Group(); body.add(bodyModel);
  scene.add(mesh);
  return { kind: 'sru_crabward', isShrineWard: true, mesh, body, bodyModel, isDead: false, modelHeight: 1, _epicAnimBorn: _jungleSimTime };
}
function _epicShrineRemove(w) {
  if (!w || w.gone) return;
  w.gone = true;
  const m = w._epicFxKeyed; if (m) for (const k of Object.keys(m)) if (m[k]) { m[k].stop(true); m[k] = null; }
  if (w.mesh && w.mesh.parent) w.mesh.parent.remove(w.mesh);
}
// 매 프레임. 끝났으면(땅속으로 다 들어갔거나 동작을 못 받았으면) true
function epicShrineTick(w, dt) {
  if (!w || w.gone) return true;
  if (!w._ska) {
    const A = _epicAnimAssets[w.kind];
    if (A === 'failed') { if (w.ending) _epicShrineRemove(w); return !!w.gone; }
    if (!A || typeof A !== 'object' || !epicAnimAttach(w, true)) return false;
  }
  const S = w._ska;
  if (w.ending && !w.burrowing) {
    w.burrowing = true;
    if (!epicAnimRequest(w, EPIC_SHRINE_END, { loop: false, onEnd: () => _epicShrineRemove(w) })) _epicShrineRemove(w);
  } else if (!w.ending && S.base && S.base.inst.done && S.last !== EPIC_SHRINE_IDLE) epicAnimRequest(w, EPIC_SHRINE_IDLE, { loop: true });
  if (!w.gone) _epicAnimApply(w, dt);
  return !!w.gone;
}
// 성소가 끝날 때: 그림자를 지우고 땅속으로
function epicShrineEnd(w) {
  if (!w || w.ending) return;
  w.ending = true;
  epicFxStop(w, 'ev:SRU_Crab_Base_Ward_Shadow', false);
  if (!w._ska) _epicShrineRemove(w);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { EPIC_SHRINE_IDLE, EPIC_SHRINE_END, epicShrineCreate, epicShrineTick, epicShrineEnd, EPIC_ANIM_FX_REPLACE, EPIC_ANIM_KINDS, EPIC_ANIM_FX_CLIP, EPIC_ANIM_SPAWN, EPIC_ANIM_CAST_FRAME, EPIC_ANIM_SPAWN_SET, EPIC_ANIM_DEATH, EPIC_ANIM_PRELOAD, EPIC_ANIM_SKIP_HIDE, epicAnimSupported, _epicSpawnClip, _epicIdleClip, epicAnimAttack, _epicPickIndex, _epicInst, _epicStep, _epicLayers, _epicCondIndex };
