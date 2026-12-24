/* rammus_lol_vfx.js — 272차: 람머스 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(마스터 이·레넥톤과 같은 구조)
 * 데이터: assets/lolvfx/data/rammus_skin0.json (tools/rammus_vfx_authored.py)
 *   - 원작 정의가 공개되지 않아 19개 모두 원작 이름표·원작 텍스처로 공식 스킬 영상을 보고 손으로 썼다.
 *   - 평타 적중, Q 구르기·충돌·맞은 적·멈춤, W 껍질·끝·반사, E 도발 빛살·도발 표식, R 착지 예고·도약·착지·여진.
 * 켜 두는 이펙트(Q 구르기·W 껍질·R 도약)는 각 화면이 자기 상태를 보고 매 프레임 켜고 끈다(Q·W·R 상태는 온라인에서 _rammus로 복제된다).
 * 한 번 나는 이펙트는 rmLolFxNet.play를 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const RAMMUS_LOL_VFX_URL = 'assets/lolvfx/data/rammus_skin0.json';
const rmLolVfx = { state: 'idle', promise: null };
function rmLolVfxActive() { return rmLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function rmLolVfxLoad() {
  if (rmLolVfx.promise) return rmLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  rmLolVfx.state = 'loading';
  rmLolVfx.promise = fetch(RAMMUS_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    rmLolVfx.state = 'ready';
    console.log('[Rammus VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { rmLolVfx.state = 'failed'; console.warn('[Rammus VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return rmLolVfx.promise;
}
function rmLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._rmLolBones || (c._rmLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k) && (!cache.get(k) || cache.get(k).parent)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _rmLolZ = new THREE.Vector3(0, 0, 1);
function _rmLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_rmLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 람머스를 따라감) | 'bone'(opts.bone 뼈 - 못 찾으면 발밑)
//   | 'fixed'(opts.position·opts.dir) | 'path'(opts.position → opts.to를 opts.time초에 움직이고 끝에 닿으면 멈춘다 - R 도약)
function rmLolFx(c, name, at = 'unit', opts = {}) {
  if (!rmLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, sys = null;
    const u = opts.unit || c;
    if (at === 'unit') {
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
    } else if (at === 'bone') {
      const b = rmLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => !(c.root && c.root.visible === false) && !(c.model && c.model.visible === false);
    } else if (at === 'path') {
      const a = (opts.position || c.root.position).clone(), b = (opts.to || a).clone(), t0 = performance.now(), T = Math.max(0.02, opts.time || 0.08);
      const q = _rmLolDirQuat({ x: b.x - a.x, z: b.z - a.z }, c.root.quaternion), p = new THREE.Vector3();
      // 끝에 닿은 뒤 0.08초 더 끝자리에서 내고 멈춘다(프레임이 느리면 끝자리 입자를 내기 전에 멈춰 줄이 앞부분만 남았다 - 4차 녹화)
      attach = () => { const el = (performance.now() - t0) / 1000, k = Math.min(1, el / T); if (el >= T + 0.08 && sys && !sys._rmEnd) { sys._rmEnd = true; sys.stop(false); } return { position: p.copy(a).lerp(b, k), quaternion: q }; };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _rmLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && at === 'unit' && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._rmLolKeyed || (c._rmLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Rammus VFX] 이펙트 오류(무시):', name, err); return null; }
}
const rmLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!rmLolVfxActive()) { rmLolVfxLoad().then((ok) => { if (ok) rmLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return rmLolFx(c, name, at, opts) ? true : null;
  },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다). net = false면 이 화면에만 낸다.
function rmLolPlay(c, name, at, opts, net = true) {
  rmLolVfxLoad();
  if (!rmLolVfxActive()) return false;
  if (net) rmLolFxNet.play(c, name, at, opts || {});
  else rmLolFx(c, name, at, opts || {});
  return true;
}
// 켜 두는 이펙트: 매 프레임 상태를 보고 켜고 끈다(각 화면이 자기 상태로 정하므로 보내지 않는다)
function rmLolVfxTick(c) {
  if (!c || c.championId !== 'rammus') return;
  rmLolVfxLoad();
  if (!rmLolVfxActive()) return;
  const r = c._rammus || {};
  const alive = c.hp > 0 && c.state !== STATE.DEAD && c.state !== STATE.RESPAWN && !(c.root && c.root.visible === false);
  const m = c._rmLolKeyed || (c._rmLolKeyed = {});
  const v3 = (p) => (p && Number.isFinite(p.x) ? new THREE.Vector3(p.x, p.y || 0, p.z) : null); // 온라인으로 받은 상태는 평범한 객체다
  const want = (key, on, name, at = 'unit', opts = {}) => {
    if (on && !m[key]) rmLolFx(c, name, at, Object.assign({ key }, opts));
    else if (!on && m[key]) { m[key].stop(false); m[key] = null; }
    return on;
  };
  want('q', alive && !!r.roll, 'Rammus_Base_PB_buff');
  const w = alive && !!(r.wUntil && performance.now() < r.wUntil);
  if (!want('w', w, 'Rammus_Base_W_buf_01') && c._rmLolWWas && alive) rmLolFx(c, 'Rammus_Base_W_out_01'); // 끝날 때 한 번 번쩍(각 화면이 낸다)
  c._rmLolWWas = w;
  const j = alive && r.jump;
  want('rj', !!j, 'Rammus_Base_R_Jump');
  want('rpb', !!(j && j.powerball), 'Rammus_Base_R_PB_glow');
  // 착지 예고: 도약하는 동안 내려앉을 자리에
  if (j && v3(j.to) && !m.rind) rmLolFx(c, 'Rammus_Base_R_LandPositionIndicator', 'fixed', { key: 'rind', position: v3(j.to) });
  else if (!j && m.rind) { m.rind.stop(false); m.rind = null; }
  // 여진 동안: 착지 자리에 테두리·흙먼지
  const a = r.aftershocks;
  if (a && v3(a.center) && !m.raft) rmLolFx(c, 'Rammus_Base_R_TremorAftershocks', 'fixed', { key: 'raft', position: v3(a.center) });
  else if (!a && m.raft) { m.raft.stop(false); m.raft = null; }
}
if (typeof window !== 'undefined') { window.rmLolVfxActive = rmLolVfxActive; window.rmLolVfxLoad = rmLolVfxLoad; window.rmLolFx = rmLolFx; } // 점검 도구용
