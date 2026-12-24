/* aatrox_lol_vfx.js — 120차: 아트록스 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(쉔·초가스와 같은 방식)
 * 데이터: assets/lolvfx/data/aatrox_skin0.json (tools/aatrox_vfx_original.py)
 *   - 275차: 원작 정의 56개 그대로(120차의 손으로 쓴 정의는 지웠다). skin0.bin의 연결 파일(*_Multi_Skins_*.bin)을 Riot 게임 파일에서 꺼냈다.
 *     메시(.scb 미공개)의 근사 모양은 lol_vfx_meshes.js 275차 절 - 휘두름 자국은 원작 애니메이션의 검 자취로 만들었다.
 *   - 애니메이션 이벤트(원작 애니메이션 bin): 평타 1~3·치명타·강화 평타·R 평타의 휘두름 자국, Q 1~3타 휘두름 자국 - aatroxLolVfxTick
 * 온라인: aatroxLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보내 참가자 화면에서도 같은 이펙트를 낸다.
 * 원작 데이터를 못 읽으면(파일로 열기·네트워크 오류) 예전 단순 이펙트가 그대로 나온다.
 */
const AATROX_LOL_VFX_URL = 'assets/lolvfx/data/aatrox_skin0.json';
const aatroxLolVfx = { state: 'idle', promise: null, events: {} };
function aatroxLolVfxActive() { return aatroxLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function aatroxLolVfxLoad() {
  if (aatroxLolVfx.promise) return aatroxLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  aatroxLolVfx.state = 'loading';
  aatroxLolVfx.promise = fetch(AATROX_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase()] = list;
    aatroxLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx)); // 처음 쓸 때 텍스처를 받느라 늦게 보이지 않게
    aatroxLolVfx.state = 'ready';
    console.log('[Aatrox VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { aatroxLolVfx.state = 'failed'; console.warn('[Aatrox VFX] 이펙트 정의를 못 읽어 예전 이펙트를 쓴다:', err && err.message); return false; });
  return aatroxLolVfx.promise;
}
const _aatroxLolUp = new THREE.Vector3(0, 0, 1);
function _aatroxLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_aatroxLolUp, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 아트록스를 따라감) | 'model'(unit + 몸에 그리는 이펙트) | 'fixed'(opts.position·opts.dir)
//   | 'follow'(아트록스를 따라가되 방향은 opts.dir로 고정 - Q 예고) | 'path'(opts.position에서 opts.dir로 opts.speed로 opts.length만큼)
function aatroxLolFx(c, name, at = 'unit', opts = {}) {
  if (!aatroxLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null;
    const u = opts.unit || c;
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || c.root.position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'follow') {
      const q = _aatroxLolDirQuat(opts.dir, c.root.quaternion);
      attach = () => ({ position: c.root.position, quaternion: q });
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _aatroxLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const speed = opts.speed || lolRangeToWorld(1800), len = opts.length || lolRangeToWorld(825), t0 = performance.now(), p = new THREE.Vector3();
      attach = () => ({ position: p.copy(start).addScaledVector(d, Math.min(len, speed * (performance.now() - t0) / 1000)), quaternion: q });
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _aatroxLolDirQuat(opts.dir, c.root.quaternion);
    }
    const tgt = opts.target;
    const target = tgt ? () => { const p = tgt.isVector3 ? tgt : getWorldPosition(tgt); return p ? p.clone() : null; } : undefined;
    const s = lolVfx.spawn(name, { attach, position, quaternion, target, visible, attachModel, groundY: c.root.position.y });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._aatroxLolKeyed || (c._aatroxLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Aatrox VFX] 이펙트 오류(무시):', name, err); return null; }
}
const aatroxLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!aatroxLolVfxActive()) { aatroxLolVfxLoad().then((ok) => { if (ok) aatroxLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return aatroxLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._aatroxLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); m[key] = null; },
};
// 원작 형식 이펙트를 냈으면 true(예전 이펙트는 건너뛴다)
function aatroxLolPlay(c, name, at, opts) {
  aatroxLolVfxLoad();
  if (!aatroxLolVfxActive()) return false;
  aatroxLolFxNet.play(c, name, at, opts || {}); // 인자를 비워 두면 연출 복제가 보내지 않는다
  return true;
}
// 275차: 애니메이션 이벤트(원작 애니메이션 bin의 ParticleEventData) - 지금 클립의 시각이 이벤트 프레임(30fps)을 지나면 낸다.
//   클립 시각(action.time)으로 재므로 공격 속도·Q 시전 시간에 맞춰 빨라진 클립에서도 원작과 같은 자세에서 나온다.
//   이벤트 뼈는 모두 발밑 뼈(C_Buffbone_GLB_Layout_Loc)라 아트록스를 따라가게(unit) 낸다. 춤·도발·죽음 이벤트는 내지 않는다.
function aatroxLolVfxTick(c) {
  if (!aatroxLolVfxActive() || !c || !c.root) return;
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  if (clip !== c._aatLolClip || act !== c._aatLolAct || t + 1e-4 < (c._aatLolT ?? 0)) { c._aatLolClip = clip; c._aatLolAct = act; c._aatLolT = -1e-6; }
  const t0 = c._aatLolT; c._aatLolT = t;
  const list = aatroxLolVfx.events[clip.toLowerCase()];
  if (!list || t <= t0) return;
  for (const [name, frame] of list) {
    const ft = (frame || 0) / 30;
    if (ft > t0 && ft <= t && !/death|dance|taunt/i.test(name)) aatroxLolFx(c, name, 'unit', {});
  }
}
function aatroxLolStop(c, key, hard) { if (aatroxLolVfxActive()) aatroxLolFxNet.stop(c, key, !!hard); }
if (typeof window !== 'undefined') { window.aatroxLolVfxActive = aatroxLolVfxActive; window.aatroxLolVfxLoad = aatroxLolVfxLoad; window.aatroxLolFx = aatroxLolFx; window.aatroxLolVfxTick = aatroxLolVfxTick; } // 점검 도구용
