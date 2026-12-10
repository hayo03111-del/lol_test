/* renekton_lol_vfx.js — 190차: 레넥톤 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(올라프·리산드라와 같은 구조)
 * 데이터: assets/lolvfx/data/renekton_skin0.json (tools/renekton_vfx_authored.py)
 *   - 원작 정의 1개(W 칼 달구기 - 몸 텍스처를 칼만 주황인 원작 텍스처로 바꾼다)는 그대로, 나머지 17개는 원작 이름표·텍스처로 공식 영상을 보고 손으로 썼다.
 *   - W 칼 달구기는 몸 재질을 바꾸므로 'model'(레넥톤 모델을 넘김)로 낸다.
 * 온라인: renektonLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 데이터를 못 읽으면 예전 단순 이펙트(R 보라 고리)가 그대로 나온다.
 */
const RENEKTON_LOL_VFX_URL = 'assets/lolvfx/data/renekton_skin0.json';
const renektonLolVfx = { state: 'idle', promise: null, events: {} };
function renektonLolVfxActive() { return renektonLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function renektonLolVfxLoad() {
  if (renektonLolVfx.promise) return renektonLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  renektonLolVfx.state = 'loading';
  renektonLolVfx.promise = fetch(RENEKTON_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    renektonLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    renektonLolVfx.state = 'ready';
    console.log('[Renekton VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { renektonLolVfx.state = 'failed'; console.warn('[Renekton VFX] 이펙트 정의를 못 읽어 단순 도형을 쓴다:', err && err.message); return false; });
  return renektonLolVfx.promise;
}
function renektonLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._renektonLolBones || (c._renektonLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _renektonLolZ = new THREE.Vector3(0, 0, 1);
function _renektonLolDirQuat(dir, fallback, yForward = false) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  const q = d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_renektonLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
  return yForward ? q.multiply(_renektonLolYFwd) : q;
}
// 이펙트의 +Y를 앞(진행 방향)으로 눕힌다(Q 부서진 파편: 원작 정의의 속도가 Y 1700·저항 1.7 → 약 1000 거리 = 파편 사거리)
const _renektonLolYFwd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 레넥톤을 따라감 - model은 몸에 덧칠·몸 재질 바꾸기, opts.bone이 있으면 입자는 그 뼈에서) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑)
//   | 'proj'(opts.proj 투사체를 따라감) | 'fixed'(opts.position·opts.dir, opts.yForward면 이펙트의 +Y가 앞) | 'path'(opts.position에서 opts.dir로 opts.length까지 opts.speed(월드/초)로 이동, 끝에 닿으면 멈춘다)
function renektonLolFx(c, name, at = 'unit', opts = {}) {
  if (!renektonLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._renektonEnd) { sys._renektonEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      const q = opts.dir ? _renektonLolDirQuat(opts.dir) : null;
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: q || (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
      // model + opts.bone: 몸 재질은 바꾸고 입자는 그 뼈에서 낸다(W 칼 달구기의 초록 가시 줄 - 1차 녹화: 발밑에서 나 몸에 가려 안 보였다)
      const b = at === 'model' && opts.bone ? renektonLolBone(u, opts.bone) : null;
      if (b) attach = b;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : renektonLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false;
    } else if (at === 'proj') { // 투사체(평타)를 따라감 - 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _renektonLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) {
          if (seen) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-8) q.copy(_renektonLolDirQuat({ x: dx, z: dz })); } // 쫓아가는 탄은 날아가는 쪽을 본다
          prev.copy(p); last.copy(p); seen = true;
        } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _renektonLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward), d = new THREE.Vector3(0, 0, 1).applyQuaternion(_renektonLolDirQuat(opts.dir, c.root.quaternion));
      const len = opts.length || lolRangeToWorld(1000), t0 = performance.now(), p = new THREE.Vector3(), v = opts.speed || lolRangeToWorld(1500);
      attach = () => { const s = v * (performance.now() - t0) / 1000; if (s >= len) end(); return { position: p.copy(start).addScaledVector(d, Math.min(len, s)), quaternion: q }; };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _renektonLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
        const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(!!opts.stopHard), opts.stopAfter * 1000); // stopHard: 남은 입자까지 바로 지운다
    if (s && opts.key) { const m = c._renektonLolKeyed || (c._renektonLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Renekton VFX] 이펙트 오류(무시):', name, err); return null; }
}
const renektonLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!renektonLolVfxActive()) { renektonLolVfxLoad().then((ok) => { if (ok) renektonLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return renektonLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._renektonLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다)
function renektonLolPlay(c, name, at, opts) {
  renektonLolVfxLoad();
  if (!renektonLolVfxActive()) return false;
  return !!renektonLolFxNet.play(c, name, at, opts || {});
}
function renektonLolStop(c, key, hard) { if (renektonLolVfxActive() && c && c._renektonLolKeyed && c._renektonLolKeyed[key]) renektonLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 평타 휘두르기 1·2·치명타(레이아웃 뼈 = 발밑), W 휘두르기(Spell2·Spell2b), E 손 흰 빛(Spell3).
//   GLB 클립 Spell2U는 원작 renekton_spell2_raged.anm(애니메이션 bin의 Spell2b)이다[추정 - 이름이 다르다]. 평타는 공격 속도에 맞춰
//   클립을 빠르게 돌리므로 이벤트 시각도 재생 속도(timeScale)로 나눈다.
const RENEKTON_LOL_CLIP_ALIAS = { spell2u: 'spell2b' };
function renektonLolVfxTick(c) {
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._renektonLolClip && act === c._renektonLolAct && t + 1e-4 < (c._renektonLolT || 0);
  const changed = clip !== c._renektonLolClip || act !== c._renektonLolAct;
  c._renektonLolClip = clip; c._renektonLolAct = act; c._renektonLolT = t;
  if (!changed && !restarted) return;
  const key = clip.toLowerCase().replace(/\.anm$/, '');
  const list = renektonLolVfx.events[RENEKTON_LOL_CLIP_ALIAS[key] || key];
  if (!list) return;
  const token = (c._renektonLolClipToken = (c._renektonLolClipToken || 0) + 1);
  const ts = act && act.timeScale > 0 ? act.timeScale : 1;
  for (const [name, frame, bone] of list) {
    if (/emote_|taunt|death/i.test(name)) continue;
    c._champTimeout(() => { if (c._renektonLolClipToken === token) renektonLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 / ts * 1000);
  }
}
// 매 프레임(renekton.js _renektonTick): 데이터 미리 읽기, 애니메이션 이벤트
function renektonLolVfxUpdate(c) {
  if (!c || c.championId !== 'renekton') return;
  renektonLolVfxLoad();
  if (!renektonLolVfxActive()) return;
  renektonLolVfxTick(c);
}
if (typeof window !== 'undefined') { window.renektonLolVfxActive = renektonLolVfxActive; window.renektonLolVfxLoad = renektonLolVfxLoad; window.renektonLolFx = renektonLolFx; } // 점검 도구용
