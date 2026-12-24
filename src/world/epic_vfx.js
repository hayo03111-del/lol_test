/* ============================================================
   256차: 에픽 몬스터 원작 이펙트(VfxSystemDefinitionData)
   ------------------------------------------------------------
   데이터: assets/lolvfx/data/<종류>_skin0.json (tools/fetch_epic_vfx.js - CommunityDragon skin0.bin +
   Map11.wad.client 안의 *_Multi_Skins_* .bin에서 꺼낸 원작 정의, tools/ritobin.js로 읽음).
   이펙트 이름은 원작 정의 이름 그대로 쓴다. 어느 능력에 어느 이펙트를 붙이는지는 원작 이름(Attack_Missile,
   AcidBall_Pool, DeathBreath, SpinAttack_Swipe …)을 따랐다. 원작 정의가 없는 화염·바다·바람·장로 드래곤은 이펙트가 없다.
   이펙트는 보이기만 한다(판정은 epic_abilities.js). 데이터를 못 읽으면 지면 예고 표시만 남는다.
   ============================================================ */
const EPIC_VFX_FILES = {
  sru_baron: 'sru_baron', sru_riftherald: 'sru_riftherald', sru_horde: 'sru_horde', sru_horde_mini: 'sru_horde_mini',
  sru_dragon_hextech: 'sru_dragon_hextech', sru_dragon_chemtech: 'sru_dragon_chemtech', sru_dragon_earth: 'sru_dragon_earth',
  sru_crab: 'sru_crab', sru_krugmini: 'sru_krugmini', // 270차: 동작 이벤트 이펙트(바위게 발 물보라·등장, 돌거북 죽음)
  sru_crabward: 'sru_crab', sru_krug: 'sru_krug', // 272차: 신속의 성소(바위게 정의 파일에 있다), 고대 돌거북 나뉘기
  sru_dragon_elder: 'sr_elder', // 257차: 장로 이펙트는 맵 파일 map11.bin에 있다(tools/fetch_elder_vfx.py)
};
const _epicVfxState = {}; // 파일 → { state, promise }
function epicVfxLoad(kind) {
  const f = EPIC_VFX_FILES[kind];
  if (!f) return Promise.resolve(false);
  const s = _epicVfxState[f] || (_epicVfxState[f] = { state: 'idle', promise: null });
  if (s.promise) return s.promise;
  if (typeof document === 'undefined' || typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  s.state = 'loading';
  s.promise = fetch('assets/lolvfx/data/' + f + '_skin0.json').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    s.state = 'ready';
    return true;
  }).catch((err) => { s.state = 'failed'; console.warn('[Epic VFX] 이펙트 정의를 못 읽었다:', f, err && err.message); return false; });
  return s.promise;
}
function epicVfxReady(kind) { const f = EPIC_VFX_FILES[kind]; return !!f && !!_epicVfxState[f] && _epicVfxState[f].state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
const _epicVfxUp = typeof THREE !== 'undefined' ? new THREE.Vector3(0, 0, 1) : null;
function _epicVfxQuat(dir) {
  if (!dir || typeof THREE === 'undefined') return typeof THREE !== 'undefined' ? new THREE.Quaternion() : null;
  const d = new THREE.Vector3(dir.x, 0, dir.z);
  return d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_epicVfxUp, d.normalize()) : new THREE.Quaternion();
}
function _epicVfxUnitPos(t) { return t ? (typeof getWorldPosition === 'function' ? getWorldPosition(t) : null) || (t.mesh && t.mesh.position) || (t.root && t.root.position) : null; }
// 이펙트 하나를 낸다. u = 이펙트 주인 몬스터(정의 파일), name = 원작 이름(마지막 경로 조각).
//   opts.at: 'unit'(opts.unit 또는 u를 따라감, 방향은 몸 방향) | 'fixed'(opts.position·opts.dir) | 'proj'(opts.from → opts.to를 opts.sec초에 날아감)
//   opts.target: 빔 끝(위치 또는 위치 함수), opts.stopAfter(초), opts.key(같은 키 이펙트는 바꿔 낀다)
//   opts.bone: 268차 - 원작 동작 이벤트의 뼈(THREE.Bone). 'unit'일 때 위치를 그 뼈를 따라가게 한다(방향은 몸 방향).
function epicFx(u, name, opts = {}) {
  if (!u || typeof THREE === 'undefined') return null;
  if (!epicVfxReady(u.kind)) { epicVfxLoad(u.kind); return null; }
  try {
    const at = opts.at || 'unit', unit = opts.unit || u;
    let attach = null, position, quaternion, visible = null;
    if (at === 'unit') {
      const yawObj = unit.body || unit.root || unit.mesh;
      const bone = opts.bone || null;
      attach = () => ({ position: bone ? bone.getWorldPosition(new THREE.Vector3()) : _epicVfxUnitPos(unit) || u.mesh.position, quaternion: yawObj ? yawObj.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion() });
      visible = () => !(unit.mesh && unit.mesh.visible === false) && !(unit.root && unit.root.visible === false);
    } else if (at === 'proj') {
      const from = opts.from.clone(), sec = Math.max(0.05, opts.sec || 0.3), t0 = performance.now();
      const toOf = () => (typeof opts.to === 'function' ? opts.to() : opts.to) || from;
      // 272차: opts.gravity(LoL 단위/초²) - 원작 GravityHeightSolver. 정해진 시간(FixedTimeMovement)에 닿도록 포물선으로 날고,
      //   방향은 속도를 따른다(VeritcalFacingMatchVelocity). 높이 = 직선 + g·t·(T − t)/2
      const g = opts.gravity ? lolRangeToWorld(opts.gravity) : 0;
      let sys = null, ended = false;
      attach = () => {
        const t = Math.min(sec, (performance.now() - t0) / 1000), k = t / sec, to = toOf();
        const p = from.clone().lerp(to, k);
        if (k >= 1 && sys && !ended) { ended = true; sys.stop(false); }
        if (!g) return { position: p, quaternion: _epicVfxQuat({ x: to.x - from.x, z: to.z - from.z }) };
        p.y += g * t * (sec - t) / 2;
        const v = new THREE.Vector3((to.x - from.x) / sec, (to.y - from.y) / sec + g * (sec / 2 - t), (to.z - from.z) / sec);
        return { position: p, quaternion: v.lengthSq() > 1e-10 ? new THREE.Quaternion().setFromUnitVectors(_epicVfxUp, v.normalize()) : new THREE.Quaternion() };
      };
      const s = lolVfx.spawn(name, { attach, groundY: 0, scale: opts.scale });
      sys = s;
      return s;
    } else {
      position = opts.position.clone ? opts.position.clone() : new THREE.Vector3(opts.position.x, opts.position.y || 0, opts.position.z);
      quaternion = _epicVfxQuat(opts.dir || (u.body ? { x: Math.sin(u.body.rotation.y), z: Math.cos(u.body.rotation.y) } : null));
    }
    const s = lolVfx.spawn(name, { attach, position, quaternion, visible, groundY: 0, scale: opts.scale, target: opts.target || null,
      boundObject: { size: (JUNGLE_UNIT_DATA[unit.kind] || {}).col ? JUNGLE_UNIT_DATA[unit.kind].col * 2 : 130, height: (JUNGLE_UNIT_DATA[unit.kind] || {}).selH || 130 } });
    if (s && opts.stopAfter > 0) setTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = u._epicFxKeyed || (u._epicFxKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Epic VFX] 이펙트 오류(무시):', name, err); return null; }
}
function epicFxStop(u, key, hard) { const m = u && u._epicFxKeyed; if (m && m[key]) { m[key].stop(!!hard); m[key] = null; } }
function _epicFxMouth(u) { const p = u.mesh.position; return new THREE.Vector3(p.x, (u.modelHeight || 1) * 0.6, p.z); }
function _epicFxChest(t) { const p = _epicVfxUnitPos(t); return p ? new THREE.Vector3(p.x, p.y + lolRangeToWorld(100), p.z) : null; }
function _epicFxDir(a, b) { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; }

// 평타 시작(jungle_system: 공격 동작을 시작할 때) - cast초 뒤에 맞는다.
function epicVfxAttackStart(u, t, cast) {
  if (!u || !t) return;
  const k = u.kind, tp = _epicVfxUnitPos(t);
  if (!tp) return;
  const tgt = () => _epicFxChest(t);
  if (k === 'sru_baron') {
    const p = u.mesh.position, f = _epicFacing(u);
    epicFx(u, 'SRU_Baron_Base_Attack_Mouth');
    // 257차: 앞쪽 대상은 시전 시점에 투사체가 날아간다(epicVfxMissile)
    if ((tp.x - p.x) * f.x + (tp.z - p.z) * f.z < 0) epicFx(u, 'SRU_Baron_Base_BA1', { at: 'fixed', position: tp, dir: _epicFxDir(p, tp) }); // 뒤쪽 대상: 땅에서 솟는 가시
  } else if (k === 'sru_horde') epicFx(u, 'SRU_Horde_Base_AA_mis', { at: 'proj', from: _epicFxMouth(u), to: tgt, sec: cast });
  else if (k === 'sru_dragon_chemtech') epicFx(u, 'sru_dragon_chemtech_Base_BA_Cas');
  else if (k === 'sru_dragon_elder') epicFx(u, 'SRX_Dragon_Elder_Cast1');
  else if (k === 'sru_dragon_hextech') {
    const st = _epicSt(u), D = EPIC_DRAKE_ATTACK[k], emp = D && (st.attacks + 1) % D.everyX === 0;
    epicFx(u, emp ? 'sru_dragon_hextech_Base_BA_Empowered_Charge' : 'sru_dragon_hextech_Base_BA_Charge');
  }
}
// 257차: 평타 투사체(시전 시점에 쏴서 원작 비행 시간 sec 뒤 맞는다 - jungle_system.js d.missile).
function epicVfxMissile(u, t, sec) {
  if (!u || !t) return;
  const tgt = () => _epicFxChest(t);
  if (u.kind === 'sru_baron') epicFx(u, 'SRU_Baron_Base_Attack_Missile', { at: 'proj', from: _epicFxMouth(u), to: tgt, sec });
  else if (u.kind === 'sru_dragon_chemtech') epicFx(u, 'sru_dragon_chemtech_Base_BA_Mis', { at: 'proj', from: _epicFxMouth(u), to: tgt, sec });
}
// 평타 적중(epicOnAttack 안).
function epicVfxAttackHit(u, t, extra) {
  const k = u.kind, tp = _epicVfxUnitPos(t);
  if (!tp) return;
  if (k === 'sru_baron') epicFx(u, 'SRU_Baron_Base_BA1_tar', { unit: t });
  else if (k === 'sru_riftherald') epicFx(u, _epicIsChamp(t) ? 'SRU_RiftHerald_Base_BA_1_fistslam' : 'SRU_RiftHerald_Base_BA_minion', { unit: t });
  else if (k === 'sru_horde') epicFx(u, 'SRU_Horde_Base_AA_tar', { unit: t });
  else if (k === 'sru_horde_mini') epicFx(u, 'SRU_Horde_Mini_Base_BA_Melee_Tar', { unit: t }) // 진드기는 근접(사거리 125);
  else if (k === 'sru_dragon_chemtech') epicFx(u, 'sru_dragon_chemtech_Base_BA_Tar', { unit: t });
  else if (k === 'sru_dragon_earth') epicFx(u, 'sru_dragon_earth_Base_BA_Tar', { unit: t });
  else if (k === 'sru_dragon_elder') {
    epicFx(u, 'SRX_Dragon_Elder_Tar1', { unit: t });
    // 두 번째 숨결(ElderDragonAttack2 사거리 1500): 표시 광선 + 시전 + 적중
    const o = extra && extra.second;
    if (o) { epicFx(u, 'SRX_Dragon_Elder_Indicator', { target: () => _epicFxChest(o), stopAfter: 0.34 }); epicFx(u, 'SRX_Dragon_Elder_Cast2', { dir: _epicFxDir(u.mesh.position, _epicVfxUnitPos(o) || u.mesh.position) }); setTimeout(() => epicFx(u, 'SRX_Dragon_Elder_Tar1', { unit: o }), 340); }
  }
  else if (k === 'sru_dragon_hextech') {
    const chain = extra && extra.chain;
    if (chain && chain.length) {
      let prev = u;
      for (const c of chain) {
        const a = prev, b = c;
        epicFx(u, 'SRU_Dragon_Hextech_Base_BA_Empowered_Beam', { at: 'unit', unit: a, target: () => _epicFxChest(b), stopAfter: 0.4 });
        epicFx(u, 'SRU_Dragon_Hextech_BA_Empowered_Tar', { unit: b });
        prev = c;
      }
    } else {
      epicFx(u, 'SRU_Dragon_Hextech_Base_BA_Beam', { target: () => _epicFxChest(t), stopAfter: 0.35 });
      epicFx(u, 'SRU_Dragon_Hextech_BA_Tar', { unit: t });
    }
  }
  if (k === 'sru_baron' || k === 'sru_riftherald') { // 시선: 마지막으로 평타를 맞은 유닛 위(8초)
    const name = k === 'sru_baron' ? 'SRU_Baron_Base_Gaze_Debuff' : 'SRU_RiftHerald_Base_Gaze_Debuff';
    const m = u._epicFxKeyed || {};
    if (!m.gaze || u._epicFxGazeOn !== t) { u._epicFxGazeOn = t; epicFx(u, name, { unit: t, key: 'gaze', stopAfter: k === 'sru_baron' ? EPIC_BARON.gazeSec : EPIC_HERALD.gazeSec }); }
  }
}
// 공허 부식 중첩(대상 머리 위 표식) - 대상마다 하나, 8초 뒤 꺼진다.
function epicVfxCorruption(u, t) {
  if (!t) return;
  const m = t._epicCorruptFx;
  if (m && !m.done && t._epicCorruptFxUntil > performance.now()) { t._epicCorruptFxUntil = performance.now() + EPIC_BARON.corruptionSec * 1000; return; }
  const s = epicFx(u, 'SRU_Baron_Base_Debuff', { unit: t });
  if (!s) return;
  t._epicCorruptFx = s; t._epicCorruptFxUntil = performance.now() + EPIC_BARON.corruptionSec * 1000;
  const check = () => { if (s.done) return; if (performance.now() >= t._epicCorruptFxUntil || t.isDead) { s.stop(false); return; } setTimeout(check, 500); };
  setTimeout(check, 500);
}
// 능력(epic_abilities.js에서 부른다). ev = 이름, a = 자리·방향 등.
function epicVfxAbility(u, ev, a = {}) {
  switch (ev) {
    case 'baronPoolCast': epicFx(u, 'SRU_Baron_Base_AcidBall_Cast'); for (const q of a.pts) epicFx(u, 'SRU_Baron_Base_AcidBall_Indicator', { at: 'fixed', position: q, stopAfter: a.sec }); break;
    case 'baronPoolThrow': for (const q of a.pts) epicFx(u, 'SRU_Baron_Base_AcidBall', { at: 'proj', from: _epicFxMouth(u), to: q, sec: a.sec }); break;
    case 'baronPoolLand': for (const q of a.pts) { epicFx(u, 'SRU_Baron_Base_AcidBall_Explosion', { at: 'fixed', position: q }); epicFx(u, 'SRU_Baron_Base_AcidBall_Pool', { at: 'fixed', position: q, stopAfter: a.sec }); } break;
    case 'baronPoolHit': epicFx(u, 'SRU_Baron_Base_AcidBall_Champion', { unit: a.unit }); break;
    case 'baronShotWarn': epicFx(u, 'SRU_Baron_Base_DeathBreath_Warn'); epicFx(u, 'SRU_Baron_Base_DeathBreath_Indicator', { at: 'fixed', position: a.from, dir: a.dir, stopAfter: a.sec }); break;
    case 'baronShotFire': epicFx(u, 'SRU_Baron_Base_DeathBreath', { at: 'fixed', position: a.from, dir: a.dir, stopAfter: a.sec }); break;
    case 'baronTentacleWarn': epicFx(u, 'SRU_Baron_Base_Tail_Target', { at: 'fixed', position: a.at, stopAfter: a.sec }); break;
    case 'baronTentacleHit': epicFx(u, 'SRU_Baron_Base_Spike_Animated', { at: 'fixed', position: a.at }); break;
    case 'baronRear': epicFx(u, 'SRU_Baron_Base_BackSpikes'); epicFx(u, 'SRU_Baron_Base_TailAttack', { at: 'fixed', position: a.at, dir: a.dir }); break;
    case 'baronHuntCast': epicFx(u, 'SRU_Baron_Base_BA_newspell_cas_red'); break;
    case 'baronHuntHit': epicFx(u, 'SRU_Baron_Base_BA_newspell_aoe_explosion', { at: 'fixed', position: a.at }); break;
    case 'baronPullCast': epicFx(u, 'SRU_Baron_Base_BA_Pull_AoE_Cast'); epicFx(u, 'SRU_Baron_Base_Pull_AoE', { at: 'fixed', position: u.mesh.position, dir: a.dir }); break;
    case 'baronPullHit': epicFx(u, 'SRU_Baron_Base_Z_Pull_AoE_Slash', { at: 'fixed', position: u.mesh.position, dir: a.dir }); break;
    case 'baronRiftCast': epicFx(u, 'SRU_Baron_Base_BA_Rift_AoE_Cast'); for (const d of a.dirs) epicFx(u, 'SRU_Baron_Base_W_RiftAttack', { at: 'fixed', position: u.mesh.position, dir: d, stopAfter: a.sec }); break;
    case 'baronRiftZone': for (const d of a.dirs) epicFx(u, 'SRU_Baron_Base_BA_Rift_AoE_Long', { at: 'fixed', position: u.mesh.position, dir: d, stopAfter: a.sec }); break;
    case 'baronForm': { // 형태(사냥·영역·전지) - 둥지 지형 변화: 영역 = 벽(Walled), 사냥 = 굴(Tunnel)
      const name = a.form === 'territorial' ? 'SRU_Baron_Base_Terrain_Walled' : a.form === 'hunting' ? 'SRU_Baron_Base_Terrain_Tunnel' : null;
      if (name) epicFx(u, name, { at: 'fixed', position: u.home, key: 'form' });
      break;
    }
    case 'heraldChargeWind': epicFx(u, 'SRU_RiftHerald_Base_SRU_RiftHerald_Dash', { key: 'dash', stopAfter: a.sec }); break;
    case 'heraldChargeHit': epicFx(u, 'SRU_RiftHerald_Base_Dash_Impact', { unit: a.unit }); break;
    case 'heraldSwipe': if (!u._ska) epicFx(u, 'SRU_RiftHerald_Base_SpinAttack_Swipe'); break; // 268차: 원작 동작(SpinAttack) 이벤트가 낸다
    case 'heraldSwipeHit': epicFx(u, 'SRU_RiftHerald_Base_SpinAttack_Tar', { unit: a.unit }); break;
    case 'heraldEyeHit': epicFx(u, 'SRU_RiftHerald_Base_BloodSpurt'); break;
    case 'grubSpawnMinis': if (!u._ska) epicFx(u, 'SRU_Horde_Base_SpawnMinis_Cas'); break; // 268차: 원작 동작(Hatch) 이벤트가 낸다
    case 'grubShield': epicFx(u, 'SRU_Horde_Base_Shield', { stopAfter: EPIC_GRUB.selfDamageSec }); break;
    case 'chemEnrage': epicFx(u, 'sru_dragon_chemtech_Base_Passive_Enrage_Start'); epicFx(u, 'sru_dragon_chemtech_Base_Passive_Enrage_Persistent', { key: 'enrage' }); break;
    default: break;
  }
}
// 매 프레임 켜 두는 이펙트: 전령 눈 빛(눈이 열려 있을 때), 화학공학 분노(체력 절반 아래), 마법공학 강화 상태.
function epicVfxTick(u) {
  if (!u || u.isDead) return;
  if (!epicVfxReady(u.kind)) { epicVfxLoad(u.kind); return; }
  const m = u._epicFxKeyed || (u._epicFxKeyed = {});
  const want = (key, on, name) => { if (on && !m[key]) epicFx(u, name, { key }); else if (!on && m[key]) epicFxStop(u, key); };
  if (u.kind === 'sru_dragon_elder') want('model', true, 'SRX_Dragon_Elder_Model_VFX'); // 257차: 장로 몸 주변 원작 이펙트
  if (u.kind === 'sru_riftherald') want('eye', typeof epicHeraldEyeOpen === 'function' && epicHeraldEyeOpen(u), 'SRU_RiftHerald_Base_EyeGlow');
  if (u.kind === 'sru_dragon_chemtech') { const on = u.hp < u.maxHp * 0.5; if (on && !m.enrage) epicVfxAbility(u, 'chemEnrage'); else if (!on && m.enrage) epicFxStop(u, 'enrage'); }
  if (u.kind === 'sru_dragon_hextech') { const st = _epicSt(u), D = EPIC_DRAKE_ATTACK[u.kind]; want('emp', (st.attacks + 1) % D.everyX === 0 && u.state === 'combat', 'sru_dragon_hextech_Base_BA_Empowered_State'); }
}
function epicVfxDeath(u) {
  if (!u) return;
  const m = u._epicFxKeyed;
  if (m) for (const k of Object.keys(m)) if (m[k]) { m[k].stop(false); m[k] = null; }
  const names = { sru_baron: 'SRU_Baron_Base_Death', sru_riftherald: 'SRU_RiftHerald_Base_Death', sru_horde: 'SRU_Horde_Base_Death', sru_horde_mini: 'SRU_Horde_Mini_Base_Death',
    sru_dragon_hextech: 'sru_dragon_hextech_Base_Death', sru_dragon_chemtech: 'sru_dragon_chemtech_Base_Death' };
  // 268차: 유충·진드기 죽음 이펙트는 원작 동작(Death) 이벤트가 뼈에 붙여 낸다
  if (u._ska && (u.kind === 'sru_horde' || u.kind === 'sru_horde_mini')) return;
  if (names[u.kind]) epicFx(u, names[u.kind], { at: 'fixed', position: u.mesh.position });
}
// 257차: 장로의 위상(버프) 원작 이펙트 - 얻을 때 SRX_Elder_Drake_Activation_Buff, 지속 SRX_Elder_Drake_Flames_Buff, 화상 SRX_Elder_Drake_Burn.
const _epicElderFxOwner = { kind: 'sru_dragon_elder', mesh: { position: typeof THREE !== 'undefined' ? new THREE.Vector3() : { x: 0, y: 0, z: 0 } } };
function epicVfxElderBuff(c, sec) {
  if (!epicVfxReady('sru_dragon_elder')) { epicVfxLoad('sru_dragon_elder').then((ok) => ok && epicVfxElderBuff(c, sec)); return; }
  epicFx(_epicElderFxOwner, 'SRX_Elder_Drake_Activation_Buff', { unit: c });
  if (c._elderFlamesFx) c._elderFlamesFx.stop(false);
  c._elderFlamesFx = epicFx(_epicElderFxOwner, 'SRX_Elder_Drake_Flames_Buff', { unit: c, stopAfter: sec });
}
function epicVfxElderBuffEnd(c) { if (c && c._elderFlamesFx) { c._elderFlamesFx.stop(false); c._elderFlamesFx = null; } }
function epicVfxElderBurn(target) {
  if (!epicVfxReady('sru_dragon_elder')) { epicVfxLoad('sru_dragon_elder'); return; }
  epicFx(_epicElderFxOwner, 'SRX_Elder_Drake_Burn', { unit: target });
}
// 272차: 신속의 성소 원작 이펙트(바위게 스킨0 resourceMap). 시야 고리는 우리 팀 성소면 SRU_Crab_Z_VisionRing_Green, 적이면 _Red.
//   성소 안에서 이동 속도를 받는 챔피언에게 SRU_Crab_Z_Speed_buff(속도 버프가 끝나면 끈다).
function epicVfxShrineRing(w, pos, ally) {
  if (!w) return null;
  if (!epicVfxReady(w.kind)) { epicVfxLoad(w.kind); return null; }
  return epicFx(w, ally ? 'SRU_Crab_Base_Z_VisionRing_Green' : 'SRU_Crab_Base_Z_VisionRing_Red', { at: 'fixed', position: pos, key: 'ring' });
}
function epicVfxShrineSpeed(w, c, sec) {
  if (!w || !c || !epicVfxReady(w.kind)) return;
  const now = performance.now() / 1000, f = c._shrineSpeedFx;
  if (f && f.s && now < f.until) { f.until = now + sec; return; }
  if (f && f.s) f.s.stop(false);
  const s = epicFx(w, 'SRU_Crab_Base_Z_Speed_buff', { unit: c });
  c._shrineSpeedFx = s ? { s, until: now + sec } : null;
}
function epicVfxShrineSpeedTick(c) {
  const f = c && c._shrineSpeedFx;
  if (f && (performance.now() / 1000 >= f.until || c.isDead)) { if (f.s) f.s.stop(false); c._shrineSpeedFx = null; }
}
// 272차: 돌거북 나뉘기 - 원작 주문 SpawnMiniKrug_Mis·SpawnMiniMiniKrug_Mis: 오른손(R_HAND)에서 던져 1.25초 동안(FixedTimeMovement)
//   중력 2200으로 날아간다(이펙트 SRU_Krug_Spawn_Mis·SRU_KrugMini_Spawn_Mis). 떨어진 곳에 SRU_Krug_Spawn_Impact·SRU_KrugMini_Spawn_Impact.
const EPIC_KRUG_THROW = { sru_krug: { mis: 'SRU_Krug_Spawn_Mis', impact: 'SRU_Krug_Spawn_Impact' }, sru_krugmini: { mis: 'SRU_KrugMini_Spawn_Mis', impact: 'SRU_KrugMini_Spawn_Impact' },
  travelSec: 1.25, gravity: 2200 };
function _epicKrugOwner(kind, pos) { return { kind, mesh: { position: pos, visible: true } }; }
function epicVfxKrugThrow(u, to) {
  const T = EPIC_KRUG_THROW[u && u.kind];
  if (!T || typeof THREE === 'undefined') return;
  if (!epicVfxReady(u.kind)) { epicVfxLoad(u.kind); return; }
  const hand = u._ska && u._ska.boneByName && u._ska.boneByName.r_hand;
  const from = hand ? hand.getWorldPosition(new THREE.Vector3()) : u.mesh.position.clone().add(new THREE.Vector3(0, (u.modelHeight || 1) * 0.5, 0));
  epicFx(_epicKrugOwner(u.kind, from), T.mis, { at: 'proj', from, to: new THREE.Vector3(to.x, 0, to.z), sec: EPIC_KRUG_THROW.travelSec, gravity: EPIC_KRUG_THROW.gravity });
}
function epicVfxKrugLand(kind, at) {
  const T = EPIC_KRUG_THROW[kind];
  if (!T || typeof THREE === 'undefined' || !epicVfxReady(kind)) return;
  epicFx(_epicKrugOwner(kind, at), T.impact, { at: 'fixed', position: new THREE.Vector3(at.x, 0, at.z) });
}
// 초기화(리셋) - 켜 둔 이펙트·형태 지형을 끈다.
function epicVfxReset(u) { const m = u && u._epicFxKeyed; if (m) for (const k of Object.keys(m)) if (m[k]) { m[k].stop(false); m[k] = null; } }
if (typeof window !== 'undefined') { window.epicFx = epicFx; window.epicVfxLoad = epicVfxLoad; window.epicVfxReady = epicVfxReady; }
