/* varus_lol_vfx.js — 227차: 바루스 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(172차 애쉬와 같은 구조)
 * 데이터: assets/lolvfx/data/varus_skin0.json (tools/varus_vfx_authored.py)
 *   - 원작 정의는 4개만 공개돼 있어, 원작 이름표·텍스처·애니메이션 이벤트에 공식 스킬 영상을 보고 손으로 쓴 에미터를 붙였다.
 *   - 평타 화살·적중, W 오한 구슬(1~3)·터뜨리기·강화, Q 충전·화살·적중, E 위로 쏘기·화살비·더럽혀진 땅, R 손·덩굴·감싸기·퍼지는 사슬.
 * 온라인: varusLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다. 움직임은 값으로만 정한다(path·tether).
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const VARUS_LOL_VFX_URL = 'assets/lolvfx/data/varus_skin0.json';
const varusLolVfx = { state: 'idle', promise: null, events: {} };
function varusLolVfxActive() { return varusLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function varusLolVfxLoad() {
  if (varusLolVfx.promise) return varusLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  varusLolVfx.state = 'loading';
  varusLolVfx.promise = fetch(VARUS_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    varusLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    varusLolVfx.state = 'ready';
    console.log('[Varus VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { varusLolVfx.state = 'failed'; console.warn('[Varus VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return varusLolVfx.promise;
}
function varusLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._varusLolBones || (c._varusLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _varusLolZ = new THREE.Vector3(0, 0, 1);
// 227차: 원작 바루스 미사일 정의는 로컬 +Y가 날아가는 쪽이다(꼬리 입자 속도·화살 끝 위치가 +Y, 땅 빛 판이 XY 평면).
// 그래서 미사일은 +Y = 진행 방향, +Z = 위, +X = 진행 × 위로 놓는다(평타 화살 판·땅 빛 판이 바닥과 나란히, R 돌 조각은 +Z 속도로 튀어 올라 중력으로 떨어진다).
function _varusLolMisQuat(dir, fallback) {
  const f = dir ? new THREE.Vector3(dir.x, dir.y || 0, dir.z) : null;
  if (!f || f.lengthSq() < 1e-8) return fallback ? fallback.clone() : new THREE.Quaternion();
  f.normalize();
  const up = Math.abs(f.y) > 0.95 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0); // 거의 수직으로 떨어지면 위 대신 바루스 쪽
  const x = new THREE.Vector3().crossVectors(f, up).normalize(), z = new THREE.Vector3().crossVectors(x, f).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, f, z));
}
function _varusLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_varusLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 바루스를 따라감) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑) | 'proj'(투사체를 따라감)
//   | 'fixed'(opts.position·opts.dir)
//   | 'drop'(opts.from 하늘 점에서 opts.position 땅 점까지 opts.duration초 동안 곧게 떨어진다 - E 화살비 한 발)
//   | 'tether'(opts.from 유닛에서 opts.unit 유닛으로 빔 끝이 opts.duration초 동안 기어간다 - R 퍼지는 사슬)
//   | 'path'(opts.position에서 opts.dir로 opts.length까지: 속도 opts.speed(월드/초), 또는 opts.steps(초마다 바뀌는 속도 - R)
function varusLolFx(c, name, at = 'unit', opts = {}) {
  if (!varusLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null, beamTarget = opts.target || null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._varusEnd) { sys._varusEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone' && /^buffbone_glb_channel_loc$/i.test(opts.bone || '')) {
      // 227차: 화살 끝 뼈(CHANNEL_LOC)는 이 모델에서 움직이지 않고 발밑에 있다(축은 +Y = 바라보는 쪽, +Z = 위). 그래서 활 앞(BUFFBONE_GLB_WEAPON_1)에서
      // 바라보는 쪽으로 40 나간 곳을 화살 끝으로 쓰고, 축은 원작 뼈와 같게(+Y 앞, +Z 위) - Q 충전 빛·화살 줄기·땅의 붉은 빛이 활 앞에 선다
      const w = varusLolBone(c, 'BUFFBONE_GLB_WEAPON_1'), p = new THREE.Vector3(), fwd = new THREE.Vector3();
      attach = () => {
        fwd.set(0, 0, 1).applyQuaternion(c.root.quaternion).setY(0).normalize();
        if (w) w.getWorldPosition(p); else p.copy(c.root.position).setY(c.root.position.y + lolRangeToWorld(130));
        p.addScaledVector(fwd, lolRangeToWorld(40));
        return { position: p, quaternion: _varusLolMisQuat(fwd, c.root.quaternion) };
      };
      visible = () => c.root.visible !== false;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : varusLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false; // 수풀·전장의 안개로 바루스가 안 보이면 활 빛도 그리지 않는다
    } else if (at === 'proj') { // 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _varusLolMisQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) {
          if (seen && !opts.dir) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-8) q.copy(_varusLolMisQuat({ x: dx, z: dz })); } // 쫓아가는 화살은 날아가는 쪽을 본다
          prev.copy(p); last.copy(p); seen = true;
        } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _varusLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const len = opts.length || lolRangeToWorld(1000), t0 = performance.now(), p = new THREE.Vector3(), steps = opts.steps || null;
      const v = opts.speed || lolRangeToWorld(1500);
      const dist = (t) => { // 지난 거리(월드): steps면 1초마다 다음 속도
        if (!steps || !steps.length) return v * t;
        let s = 0, k = 0;
        while (t > 0) { const dt = Math.min(1, t); s += steps[Math.min(steps.length - 1, k)] * dt; t -= dt; k++; }
        return s;
      };
      attach = () => { const s = dist((performance.now() - t0) / 1000); if (s >= len) end(); return { position: p.copy(start).addScaledVector(d, Math.min(len, s)), quaternion: q }; };
    } else if (at === 'drop') { // 227차: 원작 E_Mis_Long 한 발 - 앞(+z)이 떨어지는 쪽을 본다
      const a = opts.from.clone(), b = opts.position.clone(), t0 = performance.now(), dur = Math.max(0.05, opts.duration || 0.5) * 1000, p = new THREE.Vector3();
      const q = _varusLolMisQuat(b.clone().sub(a));
      attach = () => { const k = (performance.now() - t0) / dur; if (k >= 1 && sys && !sys._varusEnd) { sys._varusEnd = true; sys.stop(true); } return { position: p.copy(a).lerp(b, Math.min(1, k)), quaternion: q }; }; // 원작 미사일처럼 닿으면 바로 지운다(빛 입자 수명 2초가 공중에 남지 않게)
    } else if (at === 'tether') { // 227차: 원작 R_secondary_beam(빔) - 감염된 대상(빔 출발)에서 덩굴 끝이 opts.duration초 동안 이 대상으로 기어간다
      const a = opts.from, b = opts.unit, t0 = performance.now(), dur = Math.max(0.05, opts.duration || 2) * 1000, p = new THREE.Vector3();
      const posOf = (x) => x && (getWorldPosition(x) || (x.root || x.mesh).position);
      attach = () => {
        const pa = posOf(a), pb = posOf(b);
        if (!pa || !pb || (b.hp != null && b.hp <= 0) || (a.hp != null && a.hp <= 0)) end();
        return { position: pa || p, quaternion: c.root.quaternion };
      };
      beamTarget = () => { const pa = posOf(a), pb = posOf(b); if (!pa || !pb) return null; return p.copy(pa).lerp(pb, Math.min(1, (performance.now() - t0) / dur)); };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _varusLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, target: beamTarget, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._varusLolKeyed || (c._varusLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Varus VFX] 이펙트 오류(무시):', name, err); return null; }
}
const varusLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!varusLolVfxActive()) { varusLolVfxLoad().then((ok) => { if (ok) varusLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return varusLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._varusLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다)
function varusLolPlay(c, name, at, opts) {
  varusLolVfxLoad();
  if (!varusLolVfxActive()) return false;
  return !!varusLolFxNet.play(c, name, at, opts || {});
}
function varusLolStop(c, key, hard) { if (varusLolVfxActive() && c && c._varusLolKeyed && c._varusLolKeyed[key]) varusLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 평타(Varus_BA_charge - 화살 끝 빛), R(Varus_R_hand_cas - 손에 모이는 덩굴). 각 화면이 자기 애니메이션으로 내므로 보내지 않는다.
function varusLolVfxTick(c) {
  if (!c || c.championId !== 'varus') return;
  varusLolVfxLoad();
  if (!varusLolVfxActive()) return;
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._varusLolClip && act === c._varusLolAct && t + 1e-4 < (c._varusLolT || 0);
  const changed = clip !== c._varusLolClip || act !== c._varusLolAct;
  c._varusLolClip = clip; c._varusLolAct = act; c._varusLolT = t;
  if (!changed && !restarted) return;
  const list = varusLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._varusLolClipToken = (c._varusLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|recall|taunt|death|dance|joke|laugh|_sound/i.test(name)) continue; // 스킬·평타만
    c._champTimeout(() => { if (c._varusLolClipToken === token) varusLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
if (typeof window !== 'undefined') { window.varusLolVfxActive = varusLolVfxActive; window.varusLolVfxLoad = varusLolVfxLoad; window.varusLolFx = varusLolFx; } // 점검 도구용
