/* blitzcrank_lol_vfx.js — 178차: 블리츠크랭크 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(럭스 lux_lol_vfx.js와 같은 구조)
 * 데이터: assets/lolvfx/data/blitzcrank_skin0.json (tools/blitzcrank_vfx_authored.py)
 *   - Q 손·끌어오기는 원작 정의(메시 에미터만 뺌), 나머지는 원작 이름표·텍스처에 공식 스킬 영상을 보고 손으로 쓴 에미터.
 *   - 등 증기, 평타 적중, 패시브 보호막(발동·격자 구·맞음), Q 시전·손·끌어오기, W 발동·폭주·둔화, E 주먹·몸·적중·피, R 기본 지속(가슴·표식·번개)·사용·적중.
 * 온라인: blitzLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const BLITZ_LOL_VFX_URL = 'assets/lolvfx/data/blitzcrank_skin0.json';
const blitzLolVfx = { state: 'idle', promise: null };
function blitzLolVfxActive() { return blitzLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function blitzLolVfxLoad() {
  if (blitzLolVfx.promise) return blitzLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  blitzLolVfx.state = 'loading';
  blitzLolVfx.promise = fetch(BLITZ_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx)); // 처음 쓸 때 텍스처를 받느라 늦게 보이지 않게
    blitzLolVfx.state = 'ready';
    console.log('[Blitzcrank VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { blitzLolVfx.state = 'failed'; console.warn('[Blitzcrank VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return blitzLolVfx.promise;
}
// 뼈 찾기(대소문자 무시)
function blitzLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._blitzLolBones || (c._blitzLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k) && (!cache.get(k) || cache.get(k).parent)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _blitzLolUp = new THREE.Vector3(0, 0, 1);
function _blitzLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_blitzLolUp, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 블리츠크랭크를 따라감) | 'bone'(opts.bone 뼈 - 못 찾으면 발밑)
//   | 'proj'(opts.getPos가 돌려주는 위치를 따라감 - null을 돌려주면 멈춘다, 방향 opts.dir) | 'fixed'(opts.position·opts.dir)
function blitzLolFx(c, name, at = 'unit', opts = {}) {
  if (!blitzLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, sys = null;
    const u = opts.unit || c;
    if (at === 'unit') {
      attach = () => { const p = getWorldPosition(u) || c.root.position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
    } else if (at === 'bone') {
      const b = blitzLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => !(c.root && c.root.visible === false);
    } else if (at === 'proj') {
      const get = opts.getPos, last = new THREE.Vector3();
      let seen = false, q = _blitzLolDirQuat(opts.dir, c.root.quaternion);
      attach = () => {
        const p = get ? get() : null;
        if (p) { last.copy(p); seen = true; if (opts.getDir) { const d = opts.getDir(); if (d) q = _blitzLolDirQuat(d, q); } }
        else if (seen && sys && !sys._blitzEnd) { sys._blitzEnd = true; sys.stop(false); }
        return { position: seen ? last : c.root.position, quaternion: q };
      };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _blitzLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && at === 'unit' && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._blitzLolKeyed || (c._blitzLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Blitzcrank VFX] 이펙트 오류(무시):', name, err); return null; }
}
const blitzLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!blitzLolVfxActive()) { blitzLolVfxLoad().then((ok) => { if (ok) blitzLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return blitzLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._blitzLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); m[key] = null; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다). net = false면 이 화면에만 낸다(Q 손처럼 위치 함수를 넘기는 것 - 함수는 보낼 수 없다).
function blitzLolPlay(c, name, at, opts, net = true) {
  blitzLolVfxLoad();
  if (!blitzLolVfxActive()) return false;
  if (net) blitzLolFxNet.play(c, name, at, opts || {});
  else blitzLolFx(c, name, at, opts || {});
  return true;
}
function blitzLolStop(c, key, hard) { if (c && c._blitzLolKeyed && c._blitzLolKeyed[key]) blitzLolFxNet.stop(c, key, !!hard); }
// 켜 두는 이펙트(등 증기·R 기본 지속 가슴 빛): 매 프레임 상태를 보고 켜고 끈다. 각 화면이 자기 상태로 정하므로 보내지 않는다.
function blitzLolVfxTick(c) {
  if (!c || c.championId !== 'blitzcrank') return;
  blitzLolVfxLoad();
  if (!blitzLolVfxActive()) return;
  const alive = c.hp > 0 && c.state !== STATE.DEAD && c.state !== STATE.RESPAWN && !(c.root && c.root.visible === false);
  const m = c._blitzLolKeyed || (c._blitzLolKeyed = {});
  const want = (key, on, name) => {
    if (on && !m[key]) blitzLolFx(c, name, 'unit', { key });
    else if (!on && m[key]) { m[key].stop(false); m[key] = null; }
  };
  want('steam', alive, 'Blitzcrank_Base_I_steam');
  want('rIdle', alive && typeof c._blitzRPassiveOn === 'function' && c._blitzRPassiveOn(), 'Blitzcrank_Base_R_idle_ChestGlow');
}
if (typeof window !== 'undefined') { window.blitzLolVfxActive = blitzLolVfxActive; window.blitzLolVfxLoad = blitzLolVfxLoad; window.blitzLolFx = blitzLolFx; } // 점검 도구용
