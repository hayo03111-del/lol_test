/* darius_lol_vfx.js — 197차: 다리우스 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(레넥톤·오공과 같은 구조)
 * 데이터: assets/lolvfx/data/darius_skin0.json (tools/darius_vfx_authored.py)
 *   - 기본 스킨 원작 정의 2개(W 도끼 재질 바꾸기·R 몸에 튄 피) + 기본 텍스처만 쓰는 스킨 1번(대영주) 정의를 기본 이름으로 옮긴 것,
 *     스킨 1번에 없는 Q 시전 고리·R 적중은 스킨 3번 정의(서리·얼음 에미터를 뺌).
 *   - darius_vfx.js의 _dariusFxPlay(종류)가 먼저 dariusLolKind를 부른다. 원작 형식을 냈으면 예전 텍스처 이펙트(tex_fx)는 건너뛴다.
 *     원작 정의가 없는 것(Q 회복 초록 빛, 패시브 출혈 표시·녹서스의 힘)은 예전 것을 그대로 쓴다.
 * 온라인: dariusLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 */
const DARIUS_LOL_VFX_URL = 'assets/lolvfx/data/darius_skin0.json';
const dariusLolVfx = { state: 'idle', promise: null, events: {} };
function dariusLolVfxActive() { return dariusLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function dariusLolVfxLoad() {
  if (dariusLolVfx.promise) return dariusLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  dariusLolVfx.state = 'loading';
  dariusLolVfx.promise = fetch(DARIUS_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    dariusLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    dariusLolVfx.state = 'ready';
    console.log('[Darius VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { dariusLolVfx.state = 'failed'; console.warn('[Darius VFX] 이펙트 정의를 못 읽어 단순 도형을 쓴다:', err && err.message); return false; });
  return dariusLolVfx.promise;
}
function dariusLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._dariusLolBones || (c._dariusLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _dariusLolZ = new THREE.Vector3(0, 0, 1);
function _dariusLolDirQuat(dir, fallback, yForward = false) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  const q = d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_dariusLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
  return yForward ? q.multiply(_dariusLolYFwd) : q;
}
// 이펙트의 +Y를 앞(진행 방향)으로 눕힌다(Q 부서진 파편: 원작 정의의 속도가 Y 1700·저항 1.7 → 약 1000 거리 = 파편 사거리)
const _dariusLolYFwd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 레넥톤을 따라감 - model은 몸에 덧칠·몸 재질 바꾸기, opts.bone이 있으면 입자는 그 뼈에서) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑)
//   | 'proj'(opts.proj 투사체를 따라감) | 'fixed'(opts.position·opts.dir, opts.yForward면 이펙트의 +Y가 앞) | 'path'(opts.position에서 opts.dir로 opts.length까지 opts.speed(월드/초)로 이동, 끝에 닿으면 멈춘다)
function dariusLolFx(c, name, at = 'unit', opts = {}) {
  if (!dariusLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._dariusEnd) { sys._dariusEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      const q = opts.dir ? _dariusLolDirQuat(opts.dir) : null;
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: q || (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
      // model + opts.bone: 몸 재질은 바꾸고 입자는 그 뼈에서 낸다(W 칼 달구기의 초록 가시 줄 - 1차 녹화: 발밑에서 나 몸에 가려 안 보였다)
      const b = at === 'model' && opts.bone ? dariusLolBone(u, opts.bone) : null;
      if (b) attach = b;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : dariusLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false;
    } else if (at === 'proj') { // 투사체(평타)를 따라감 - 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _dariusLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) {
          if (seen) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-8) q.copy(_dariusLolDirQuat({ x: dx, z: dz })); } // 쫓아가는 탄은 날아가는 쪽을 본다
          prev.copy(p); last.copy(p); seen = true;
        } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _dariusLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward), d = new THREE.Vector3(0, 0, 1).applyQuaternion(_dariusLolDirQuat(opts.dir, c.root.quaternion));
      const len = opts.length || lolRangeToWorld(1000), t0 = performance.now(), p = new THREE.Vector3(), v = opts.speed || lolRangeToWorld(1500);
      attach = () => { const s = v * (performance.now() - t0) / 1000; if (s >= len) end(); return { position: p.copy(start).addScaledVector(d, Math.min(len, s)), quaternion: q }; };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _dariusLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
        const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(!!opts.stopHard), opts.stopAfter * 1000); // stopHard: 남은 입자까지 바로 지운다
    if (s && opts.key) { const m = c._dariusLolKeyed || (c._dariusLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Darius VFX] 이펙트 오류(무시):', name, err); return null; }
}
const dariusLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!dariusLolVfxActive()) { dariusLolVfxLoad().then((ok) => { if (ok) dariusLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return dariusLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._dariusLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다)
function dariusLolPlay(c, name, at, opts) {
  dariusLolVfxLoad();
  if (!dariusLolVfxActive()) return false;
  return !!dariusLolFxNet.play(c, name, at, opts || {});
}
function dariusLolStop(c, key, hard) { if (dariusLolVfxActive() && c && c._dariusLolKeyed && c._dariusLolKeyed[key]) dariusLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트: 다리우스 애니메이션 bin의 이펙트 이벤트는 이번 데이터에 넣지 않았다(events가 비어 있으면 아무것도 안 한다).
const DARIUS_LOL_CLIP_ALIAS = {};
function dariusLolVfxTick(c) {
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._dariusLolClip && act === c._dariusLolAct && t + 1e-4 < (c._dariusLolT || 0);
  const changed = clip !== c._dariusLolClip || act !== c._dariusLolAct;
  c._dariusLolClip = clip; c._dariusLolAct = act; c._dariusLolT = t;
  if (!changed && !restarted) return;
  const key = clip.toLowerCase().replace(/\.anm$/, '');
  const list = dariusLolVfx.events[DARIUS_LOL_CLIP_ALIAS[key] || key];
  if (!list) return;
  const token = (c._dariusLolClipToken = (c._dariusLolClipToken || 0) + 1);
  const ts = act && act.timeScale > 0 ? act.timeScale : 1;
  for (const [name, frame, bone] of list) {
    if (/emote_|taunt|death/i.test(name)) continue;
    c._champTimeout(() => { if (c._dariusLolClipToken === token) dariusLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 / ts * 1000);
  }
}
// 종류(darius_vfx.js _dariusFxPlay의 kind) → 원작 정의. 냈으면 true.
//   Q 시전 고리·휘두름은 다리우스를 따라가고, 적중은 그 자리. W 강화는 도끼 머리 뼈(BuffBone_Cstm_Weapon_*)에 붙이고
//   몸 재질 바꾸기(W_weapon_03 - 도끼날만 붉은 같은 배치의 몸 텍스처)는 다리우스 모델에, 강화가 끝나면 매 프레임 확인에서 멈춘다.
const DARIUS_LOL_KINDS = {
  // Q: 원작 Q_Ring은 첫 방출 전 0.75초(timeBeforeFirstEmission)를 기다린다 - 시전 때 시전 고리와 함께 내면 휘두를 때(0.75초) 바깥 붉은 고리가 나온다.
  //   휘두르는 순간의 흰 도끼 잔상은 Q_aoe_cast(기다림 없음)다. 1차 녹화에서 Q_Ring을 휘두를 때 내서 고리가 0.75초 늦게 한 번 더 나왔다.
  qWindup: (c) => { const a = dariusLolPlay(c, 'Darius_Base_Q_Ring_Windup', 'unit'); if (a) dariusLolPlay(c, 'Darius_Base_Q_Ring', 'unit'); return a; },
  qSwing: (c) => dariusLolPlay(c, 'Darius_Base_Q_aoe_cast', 'unit'),
  // 적중: 맞은 대상 몸에 붙인다(대상을 모르면 그 자리) - 1차 녹화에서 발밑 고정이라 섬광이 바닥에 묻혔다
  hit: (c, pos, blade, u) => blade ? (_dariusLolAt(c, 'Darius_Base_Q_tar', pos, u) && (_dariusLolAt(c, 'Darius_Base_Q_impact_spray', pos, u, _dariusLolAway(c, pos)), true))
    : _dariusLolAt(c, 'Darius_Base_Q_tar_inner', pos, u),
  wHit: (c, pos, _b, u) => _dariusLolAt(c, 'Darius_Base_W_tar', pos, u, _dariusLolAway(c, pos)),
  wArmed: (c) => {
    const bone = c._dariusAxeTipBone && c._dariusAxeTipBone();
    const bn = bone && bone.name;
    if (!dariusLolPlay(c, 'Darius_Base_W_weapon_03', 'model', { key: 'w3' })) return false;
    dariusLolPlay(c, 'Darius_Base_W_weapon_01', 'bone', { bone: bn, key: 'w1' });
    dariusLolPlay(c, 'Darius_Base_W_weapon_04', 'bone', { bone: bn, key: 'w4' });
    c._dariusLolWOn = true;
    return true;
  },
  // E: 끌려오는 대상 몸에 섬광(E_tar·Axegrab_Collision), 끌려오는 동안 대상을 따라가는 핏자국(E_tar_unit_trail, 0.4초), 다리우스 쪽으로 튀는 피(E_tar_02)
  ePull: (c, pos, toward, u) => { const d = toward ? { x: toward.x - pos.x, z: toward.z - pos.z } : null;
    if (!_dariusLolAt(c, 'Darius_Base_E_tar', pos, u)) return false;
    _dariusLolAt(c, 'Darius_Base_E_tar_02', pos, u, d); _dariusLolAt(c, 'Darius_Base_E_Axegrab_Collision', pos, u);
    if (u) dariusLolPlay(c, 'Darius_Base_E_tar_unit_trail', 'unit', { unit: u, stopAfter: 0.4 });
    return true; },
  rImpact: (c, pos, _b, u) => { if (!_dariusLolAt(c, 'Darius_Base_R_tar', pos, u)) return false;
    _dariusLolAt(c, 'Darius_Base_R_tar_02', pos, u); dariusLolPlay(c, 'Darius_Base_R_tar_03', 'fixed', { position: pos }); // 03: 바닥 피 웅덩이(그 자리)
    dariusLolPlay(c, 'Darius_Base_R_blood_spatter_self', 'model'); return true; },
};
function _dariusLolAt(c, name, pos, u, dir) { return u && (u.root || u.mesh) ? dariusLolPlay(c, name, 'unit', { unit: u, dir }) : dariusLolPlay(c, name, 'fixed', { position: pos, dir }); }
function _dariusLolAway(c, pos) { const r = c.root.position; return { x: pos.x - r.x, z: pos.z - r.z }; }
function dariusLolKind(c, kind, a, b, unit) {
  const f = DARIUS_LOL_KINDS[kind];
  if (!f || !c || c.championId !== 'darius') return false;
  try { return !!f(c, a, b, unit); } catch (err) { console.error('[Darius VFX] 이펙트 오류(무시):', kind, err); return false; }
}
// 매 프레임(darius.js): 데이터 미리 읽기, W 강화가 끝나면 도끼 빛·몸 재질을 되돌린다
function dariusLolVfxUpdate(c) {
  if (!c || c.championId !== 'darius') return;
  dariusLolVfxLoad();
  if (!dariusLolVfxActive()) return;
  if (c._dariusLolWOn && !(c.attackOverrides || []).some((o) => o.id === 'W' || o.slot === 'W')) {
    c._dariusLolWOn = false;
    for (const k of ['w1', 'w3', 'w4']) dariusLolStop(c, k, false);
  }
  dariusLolVfxTick(c);
}
if (typeof window !== 'undefined') { window.dariusLolVfxActive = dariusLolVfxActive; window.dariusLolVfxLoad = dariusLolVfxLoad; window.dariusLolFx = dariusLolFx; window.dariusLolKind = dariusLolKind; } // 점검 도구용
