/* lissandra_lol_vfx.js — 183차: 리산드라 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(세트·럭스와 같은 구조)
 * 데이터: assets/lolvfx/data/lissandra_skin0.json (tools/lissandra_vfx_authored.py)
 *   - 원작 정의 36개를 그대로 쓴다. 원작 메시 .skn 셋(E 손·R 얼음 첨탑·R 바닥 조각)은 OBJ로 공개돼 lol_vfx_mesh_data.js에 넣었고,
 *     .scb는 공개되지 않아 근사 모양(lol_vfx_meshes.js 183차 절)으로 그린다.
 *   - 평타 얼음 탄·적중, Q 얼음창·부서진 파편·적중·둔화, W 서릿발·속박, E 갈퀴·끝 표시·출발·도착·적중,
 *     R 얼음 첨탑(적)·얼음 덩어리(자신)·검은 얼음·둔화, 패시브 얼음 노예·폭발.
 * 온라인: lissLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다 - 날아가는 것은 'path'(시작점·방향·속도)로 보낸다.
 * 데이터를 못 읽으면 lissandra.js의 단순 도형이 그대로 나온다.
 */
const LISS_LOL_VFX_URL = 'assets/lolvfx/data/lissandra_skin0.json';
const lissLolVfx = { state: 'idle', promise: null, events: {} };
function lissLolVfxActive() { return lissLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function lissLolVfxLoad() {
  if (lissLolVfx.promise) return lissLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  lissLolVfx.state = 'loading';
  lissLolVfx.promise = fetch(LISS_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    lissLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    lissLolVfx.state = 'ready';
    console.log('[Lissandra VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { lissLolVfx.state = 'failed'; console.warn('[Lissandra VFX] 이펙트 정의를 못 읽어 단순 도형을 쓴다:', err && err.message); return false; });
  return lissLolVfx.promise;
}
function lissLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._lissLolBones || (c._lissLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _lissLolZ = new THREE.Vector3(0, 0, 1);
function _lissLolDirQuat(dir, fallback, yForward = false) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  const q = d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_lissLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
  return yForward ? q.multiply(_lissLolYFwd) : q;
}
// 이펙트의 +Y를 앞(진행 방향)으로 눕힌다(Q 부서진 파편: 원작 정의의 속도가 Y 1700·저항 1.7 → 약 1000 거리 = 파편 사거리)
const _lissLolYFwd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 리산드라를 따라감 - model은 몸에 덧칠) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑)
//   | 'proj'(opts.proj 투사체를 따라감) | 'fixed'(opts.position·opts.dir, opts.yForward면 이펙트의 +Y가 앞) | 'path'(opts.position에서 opts.dir로 opts.length까지 opts.speed(월드/초)로 이동, 끝에 닿으면 멈춘다)
function lissLolFx(c, name, at = 'unit', opts = {}) {
  if (!lissLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._lissEnd) { sys._lissEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      const q = opts.dir ? _lissLolDirQuat(opts.dir) : null;
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: q || (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : lissLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false;
    } else if (at === 'proj') { // 투사체(평타)를 따라감 - 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _lissLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) {
          if (seen) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-8) q.copy(_lissLolDirQuat({ x: dx, z: dz })); } // 쫓아가는 탄은 날아가는 쪽을 본다
          prev.copy(p); last.copy(p); seen = true;
        } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _lissLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward), d = new THREE.Vector3(0, 0, 1).applyQuaternion(_lissLolDirQuat(opts.dir, c.root.quaternion));
      const len = opts.length || lolRangeToWorld(1000), t0 = performance.now(), p = new THREE.Vector3(), v = opts.speed || lolRangeToWorld(1500);
      attach = () => { const s = v * (performance.now() - t0) / 1000; if (s >= len) end(); return { position: p.copy(start).addScaledVector(d, Math.min(len, s)), quaternion: q }; };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _lissLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(!!opts.stopHard), opts.stopAfter * 1000); // stopHard: 남은 입자까지 바로 지운다
    if (s && opts.key) { const m = c._lissLolKeyed || (c._lissLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Lissandra VFX] 이펙트 오류(무시):', name, err); return null; }
}
const lissLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!lissLolVfxActive()) { lissLolVfxLoad().then((ok) => { if (ok) lissLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return lissLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._lissLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다)
function lissLolPlay(c, name, at, opts) {
  lissLolVfxLoad();
  if (!lissLolVfxActive()) return false;
  return !!lissLolFxNet.play(c, name, at, opts || {});
}
function lissLolStop(c, key, hard) { if (lissLolVfxActive() && c && c._lissLolKeyed && c._lissLolKeyed[key]) lissLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): E 시전 왼손 빛(Spell3). Q_Swipe·R_Hand_Glow·R_Hand_Cas는 원작 데이터에 정의가 없어 나오지 않는다.
function lissLolVfxTick(c) {
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._lissLolClip && act === c._lissLolAct && t + 1e-4 < (c._lissLolT || 0);
  const changed = clip !== c._lissLolClip || act !== c._lissLolAct;
  c._lissLolClip = clip; c._lissLolAct = act; c._lissLolT = t;
  if (!changed && !restarted) return;
  const list = lissLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._lissLolClipToken = (c._lissLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|taunt|death/i.test(name)) continue; // 스킬만(죽음 이펙트는 원작 죽음 메시가 공개되지 않았다)
    c._champTimeout(() => { if (c._lissLolClipToken === token) lissLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
// 매 프레임(lissandra.js _lissUpdate): 데이터 미리 읽기, 애니메이션 이벤트
function lissLolVfxUpdate(c) {
  if (!c || c.championId !== 'lissandra') return;
  lissLolVfxLoad();
  if (!lissLolVfxActive()) return;
  lissLolVfxTick(c);
}
if (typeof window !== 'undefined') { window.lissLolVfxActive = lissLolVfxActive; window.lissLolVfxLoad = lissLolVfxLoad; window.lissLolFx = lissLolFx; } // 점검 도구용
