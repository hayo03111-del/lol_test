/* leesin_lol_vfx.js — 174차: 리 신 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(애쉬·노틸러스와 같은 구조)
 * 데이터: assets/lolvfx/data/leesin_skin0.json (tools/leesin_vfx_authored.py)
 *   - 원작 정의는 패시브 손 빛(P_buf_L) 하나만 공개돼, 나머지는 원작 이름표·텍스처·애니메이션 이벤트에 공식 스킬 영상을 보고 손으로 쓴 에미터를 붙였다.
 *   - 평타 적중(치명타), 패시브 손 빛, Q 음파·적중·표식·돌진·공명의 일격, W 보호막·돌진·강철의 의지, E 폭풍·드러난 적·무력화, R 발차기·날아가는 대상·충돌.
 * 온라인: leeLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const LEE_LOL_VFX_URL = 'assets/lolvfx/data/leesin_skin0.json';
const leeLolVfx = { state: 'idle', promise: null, events: {} };
function leeLolVfxActive() { return leeLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function leeLolVfxLoad() {
  if (leeLolVfx.promise) return leeLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  leeLolVfx.state = 'loading';
  leeLolVfx.promise = fetch(LEE_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    leeLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    leeLolVfx.state = 'ready';
    console.log('[LeeSin VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { leeLolVfx.state = 'failed'; console.warn('[LeeSin VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return leeLolVfx.promise;
}
function leeLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._leeLolBones || (c._leeLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _leeLolZ = new THREE.Vector3(0, 0, 1);
function _leeLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_leeLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 리 신을 따라감) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑) | 'proj'(투사체를 따라감)
//   | 'fixed'(opts.position·opts.dir)
//   | 'path'(opts.position에서 opts.dir로 opts.length까지: 속도 opts.speed(월드/초), 또는 opts.steps(초마다 바뀌는 속도 - R)
function leeLolFx(c, name, at = 'unit', opts = {}) {
  if (!leeLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._leeEnd) { sys._leeEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : leeLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false; // 수풀·전장의 안개로 리 신이 안 보이면 손 빛도 그리지 않는다
      if (opts.attachModel) attachModel = c.model || null; // 원작 P_buf_L의 손 전체 빛(붙은 메시)
    } else if (at === 'proj') { // 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _leeLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) {
          if (seen && !opts.dir) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-8) q.copy(_leeLolDirQuat({ x: dx, z: dz })); } // 쫓아가는 화살은 날아가는 쪽을 본다
          prev.copy(p); last.copy(p); seen = true;
        } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _leeLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const len = opts.length || lolRangeToWorld(1000), t0 = performance.now(), p = new THREE.Vector3(), steps = opts.steps || null;
      const v = opts.speed || lolRangeToWorld(1500);
      const dist = (t) => { // 지난 거리(월드): steps면 1초마다 다음 속도
        if (!steps || !steps.length) return v * t;
        let s = 0, k = 0;
        while (t > 0) { const dt = Math.min(1, t); s += steps[Math.min(steps.length - 1, k)] * dt; t -= dt; k++; }
        return s;
      };
      attach = () => { const s = dist((performance.now() - t0) / 1000); if (s >= len) end(); return { position: p.copy(start).addScaledVector(d, Math.min(len, s)), quaternion: q }; };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _leeLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._leeLolKeyed || (c._leeLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[LeeSin VFX] 이펙트 오류(무시):', name, err); return null; }
}
const leeLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!leeLolVfxActive()) { leeLolVfxLoad().then((ok) => { if (ok) leeLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return leeLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._leeLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다)
function leeLolPlay(c, name, at, opts) {
  leeLolVfxLoad();
  if (!leeLolVfxActive()) return false;
  return !!leeLolFxNet.play(c, name, at, opts || {});
}
function leeLolStop(c, key, hard) { if (leeLolVfxActive() && c && c._leeLolKeyed && c._leeLolKeyed[key]) leeLolFxNet.stop(c, key, !!hard); }
// 원작 애니메이션 이벤트(Spell3의 E_cas·E_AOE_Explosion, Spell4의 R_kick_cas)는 스킬 코드(leesin.js)가 판정 순간에 직접 낸다.
if (typeof window !== 'undefined') { window.leeLolVfxActive = leeLolVfxActive; window.leeLolVfxLoad = leeLolVfxLoad; window.leeLolFx = leeLolFx; } // 점검 도구용
