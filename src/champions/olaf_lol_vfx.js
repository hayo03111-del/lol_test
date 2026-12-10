/* olaf_lol_vfx.js — 186차: 올라프 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(리산드라·블리츠크랭크와 같은 구조)
 * 데이터: assets/lolvfx/data/olaf_skin0.json (tools/olaf_vfx_authored.py)
 *   - 원작 정의 2개(E 시전 손 빛, Q 도끼 꼬리)는 그대로, 나머지 21개는 원작 이름표·텍스처로 공식 영상을 보고 손으로 썼다.
 *   - 날아가는·꽂힌 도끼는 olaf.js가 올라프 모델에서 떼어 낸 도끼로 그린다(원작 도끼 메시 .scb 비공개).
 * 온라인: olafLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다 - 날아가는 것은 'path'(시작점·방향·속도)로 보낸다.
 * 데이터를 못 읽으면 olaf.js의 단순 이펙트가 그대로 나온다.
 */
const OLAF_LOL_VFX_URL = 'assets/lolvfx/data/olaf_skin0.json';
const olafLolVfx = { state: 'idle', promise: null, events: {} };
function olafLolVfxActive() { return olafLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function olafLolVfxLoad() {
  if (olafLolVfx.promise) return olafLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  olafLolVfx.state = 'loading';
  olafLolVfx.promise = fetch(OLAF_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    olafLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    olafLolVfx.state = 'ready';
    console.log('[Olaf VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { olafLolVfx.state = 'failed'; console.warn('[Olaf VFX] 이펙트 정의를 못 읽어 단순 도형을 쓴다:', err && err.message); return false; });
  return olafLolVfx.promise;
}
function olafLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._olafLolBones || (c._olafLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _olafLolZ = new THREE.Vector3(0, 0, 1);
function _olafLolDirQuat(dir, fallback, yForward = false) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  const q = d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_olafLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
  return yForward ? q.multiply(_olafLolYFwd) : q;
}
// 이펙트의 +Y를 앞(진행 방향)으로 눕힌다(Q 부서진 파편: 원작 정의의 속도가 Y 1700·저항 1.7 → 약 1000 거리 = 파편 사거리)
const _olafLolYFwd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 올라프를 따라감 - model은 몸에 덧칠) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑)
//   | 'proj'(opts.proj 투사체를 따라감) | 'fixed'(opts.position·opts.dir, opts.yForward면 이펙트의 +Y가 앞) | 'path'(opts.position에서 opts.dir로 opts.length까지 opts.speed(월드/초)로 이동, 끝에 닿으면 멈춘다)
function olafLolFx(c, name, at = 'unit', opts = {}) {
  if (!olafLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._olafEnd) { sys._olafEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      const q = opts.dir ? _olafLolDirQuat(opts.dir) : null;
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: q || (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : olafLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false;
    } else if (at === 'proj') { // 투사체(평타)를 따라감 - 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _olafLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) {
          if (seen) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-8) q.copy(_olafLolDirQuat({ x: dx, z: dz })); } // 쫓아가는 탄은 날아가는 쪽을 본다
          prev.copy(p); last.copy(p); seen = true;
        } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _olafLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward), d = new THREE.Vector3(0, 0, 1).applyQuaternion(_olafLolDirQuat(opts.dir, c.root.quaternion));
      const len = opts.length || lolRangeToWorld(1000), t0 = performance.now(), p = new THREE.Vector3(), v = opts.speed || lolRangeToWorld(1500);
      attach = () => { const s = v * (performance.now() - t0) / 1000; if (s >= len) end(); return { position: p.copy(start).addScaledVector(d, Math.min(len, s)), quaternion: q }; };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _olafLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    if (!boundObject && at === 'bone') boundObject = { size: 130, height: 130 }; // 원작 E 시전 손 빛(FlexShape 0.003 × 올라프 크기) - 없으면 200 크기 빛 덩이가 된다
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(!!opts.stopHard), opts.stopAfter * 1000); // stopHard: 남은 입자까지 바로 지운다
    if (s && opts.key) { const m = c._olafLolKeyed || (c._olafLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Olaf VFX] 이펙트 오류(무시):', name, err); return null; }
}
const olafLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!olafLolVfxActive()) { olafLolVfxLoad().then((ok) => { if (ok) olafLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return olafLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._olafLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다)
function olafLolPlay(c, name, at, opts) {
  olafLolVfxLoad();
  if (!olafLolVfxActive()) return false;
  return !!olafLolFxNet.play(c, name, at, opts || {});
}
function olafLolStop(c, key, hard) { if (olafLolVfxActive() && c && c._olafLolKeyed && c._olafLolKeyed[key]) olafLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 평타 휘두르기 1~3·치명타, Q 시전 빛(무기 뼈), E 손 빛(두 손).
//   E 휘두르기 번개(Olaf_E_Swipe, 14프레임)는 피해(시전 0.25초)보다 늦어 olaf.js가 피해 순간에 낸다.
function olafLolVfxTick(c) {
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._olafLolClip && act === c._olafLolAct && t + 1e-4 < (c._olafLolT || 0);
  const changed = clip !== c._olafLolClip || act !== c._olafLolAct;
  c._olafLolClip = clip; c._olafLolAct = act; c._olafLolT = t;
  if (!changed && !restarted) return;
  const list = olafLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._olafLolClipToken = (c._olafLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|taunt|death|E_Swipe/i.test(name)) continue; // 스킬만(죽음 이펙트는 원작 죽음 메시가 공개되지 않았다)
    c._champTimeout(() => { if (c._olafLolClipToken === token) olafLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
// 매 프레임(olaf.js _olafUpdate): 데이터 미리 읽기, 애니메이션 이벤트
function olafLolVfxUpdate(c) {
  if (!c || c.championId !== 'olaf') return;
  olafLolVfxLoad();
  if (!olafLolVfxActive()) return;
  olafLolVfxTick(c);
}
if (typeof window !== 'undefined') { window.olafLolVfxActive = olafLolVfxActive; window.olafLolVfxLoad = olafLolVfxLoad; window.olafLolFx = olafLolFx; } // 점검 도구용
