/* mordekaiser_lol_vfx.js — 164차: 모데카이저 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(그웬 gwen_lol_vfx.js와 같은 구조)
 * 데이터: assets/lolvfx/data/mordekaiser_skin0.json (tools/mordekaiser_vfx_authored.py)
 *   - 원작 정의 12개(CommunityDragon skins/skin0.bin): 패시브 오라·끝, W 보호막·회복, Q·R 철퇴 빛, 죽음.
 *   - 손으로 쓴 정의(원작 이름·원작 텍스처, 공식 영상 보고 맞춤): Q 예고·내려찍기·적중, E 구덩이·혼, R 시전·혼령 탄·적중·세계 안 빛·나올 때, 평타.
 *   - 메시(.scb)는 공개되지 않아 근사 모양(src/vfx/lol_vfx_meshes.js mordekaiser_*).
 * 온라인: mordekaiserLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 원작 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const MORDE_LOL_VFX_URL = 'assets/lolvfx/data/mordekaiser_skin0.json';
const mordeLolVfx = { state: 'idle', promise: null, events: {} };
function mordeLolVfxActive() { return mordeLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function mordeLolVfxLoad() {
  if (mordeLolVfx.promise) return mordeLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  mordeLolVfx.state = 'loading';
  mordeLolVfx.promise = fetch(MORDE_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    // 평타 클립 이름이 원작 이벤트 표와 다르다(GLB: AutoAttack1.anm·Crit) - 같은 휘두름을 쓴다
    if (ev.attack1_fast && !ev.autoattack1) ev.autoattack1 = ev.attack1_fast;
    if (ev.attack2 && !ev.crit) ev.crit = ev.attack2;
    mordeLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx)); // 처음 쓸 때 텍스처를 받느라 늦게 보이지 않게
    mordeLolVfx.state = 'ready';
    console.log('[Mordekaiser VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { mordeLolVfx.state = 'failed'; console.warn('[Mordekaiser VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return mordeLolVfx.promise;
}
function mordeLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._mordeLolBones || (c._mordeLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _mordeLolUp = new THREE.Vector3(0, 0, 1);
function _mordeLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_mordeLolUp, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 모데카이저를 따라감) | 'model'(unit + 몸에 그리는 이펙트) | 'bone'(opts.bone 뼈) | 'fixed'(opts.position·opts.dir)
//   | 'path'(opts.position에서 opts.to 또는 opts.dir 쪽으로 opts.speed(월드/초)로 opts.length만큼, opts.toUnit이면 그 유닛을 쫓는다)
function mordeLolFx(c, name, at = 'unit', opts = {}) {
  if (!mordeLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null;
    const u = opts.unit || c;
    if (at === 'unit' || at === 'model') {
      // 215차: opts.bone이면 그 뼈 위치(몸 방향은 유닛 그대로)에 둔다 - 원작 W_Shields는 가슴 뼈 기준 오프셋(-40·-80)이라 발밑에 두면 빛이 발 아래로 내려간다
      const ob = opts.bone ? mordeLolBone(u, opts.bone) : null, bp = new THREE.Vector3();
      attach = () => { const p = ob ? ob.getWorldPosition(bp) : (getWorldPosition(u) || c.root.position); return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') { // 원작 애니메이션 이벤트: 뼈(철퇴·손·발)에 붙는다. 몸 기준 뼈(Layout·Root)는 발밑·몸 방향
      const b = /root|ground_loc|layout_loc/i.test(opts.bone || '') ? null : mordeLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      attachModel = c.model || null;
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), t0 = performance.now(), p = new THREE.Vector3();
      const speed = opts.speed || lolRangeToWorld(1800), q = new THREE.Quaternion(), tu = opts.toUnit || null;
      const goal = () => { const g = tu ? getWorldPosition(tu) : opts.to; return g ? new THREE.Vector3(g.x, start.y, g.z) : start.clone().addScaledVector(new THREE.Vector3(opts.dir.x, 0, opts.dir.z).normalize(), opts.length || lolRangeToWorld(800)); };
      attach = () => {
        const g = goal(), d = new THREE.Vector3().subVectors(g, start), len = d.length(), s = Math.min(len, speed * (performance.now() - t0) / 1000);
        if (len > 1e-6) { d.multiplyScalar(1 / len); q.setFromUnitVectors(_mordeLolUp, d); }
        return { position: p.copy(start).addScaledVector(d, s), quaternion: q };
      };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _mordeLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._mordeLolKeyed || (c._mordeLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Mordekaiser VFX] 이펙트 오류(무시):', name, err); return null; }
}
const mordekaiserLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!mordeLolVfxActive()) { mordeLolVfxLoad().then((ok) => { if (ok) mordeLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return mordeLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._mordeLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); m[key] = null; },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다)
function mordeLolPlay(c, name, at, opts) {
  mordeLolVfxLoad();
  if (!mordeLolVfxActive()) return false;
  mordekaiserLolFxNet.play(c, name, at, opts || {}); // 인자를 비워 두면 연출 복제가 보내지 않는다
  return true;
}
function mordeLolStop(c, key, hard) { if (mordeLolVfxActive() && c && c._mordeLolKeyed && c._mordeLolKeyed[key]) mordekaiserLolFxNet.stop(c, key, !!hard); }
function mordeLolHasKey(c, key) { return !!(c && c._mordeLolKeyed && c._mordeLolKeyed[key]); }
// 애니메이션 이벤트(원작 애니메이션 bin): 클립이 새로 시작되면 그 클립의 이펙트를 그 프레임에 낸다.
//   평타 Attack2·Attack1_Fast(AutoAttack1·Crit도): 철퇴 휘두름, Q Spell1: 철퇴 빛·충전, R Spell4: 철퇴 빛, W 걸음(Spell2_Walk): 발자국, Death: 죽음.
//   각 화면이 자기 애니메이션으로 내므로 보내지 않는다(참가자 화면도 같은 동작을 튼다).
function mordeLolVfxTick(c) {
  if (!c || c.championId !== 'mordekaiser') return;
  mordeLolVfxLoad();
  if (!mordeLolVfxActive()) return;
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._mordeLolClip && act === c._mordeLolAct && t + 1e-4 < (c._mordeLolT || 0);
  const changed = clip !== c._mordeLolClip || act !== c._mordeLolAct;
  c._mordeLolClip = clip; c._mordeLolAct = act; c._mordeLolT = t;
  if (!changed && !restarted) return;
  const list = mordeLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._mordeLolClipToken = (c._mordeLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|recall|joke|dance|homeguard/i.test(name)) continue; // 스킬·평타·죽음만
    c._champTimeout(() => { if (c._mordeLolClipToken === token) mordeLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
if (typeof window !== 'undefined') { window.mordeLolVfxActive = mordeLolVfxActive; window.mordeLolVfxLoad = mordeLolVfxLoad; window.mordeLolFx = mordeLolFx; } // 점검 도구용
