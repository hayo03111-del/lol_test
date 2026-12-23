/* masteryi_lol_vfx.js — 271차: 마스터 이 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(레넥톤·블리츠크랭크와 같은 구조)
 * 데이터: assets/lolvfx/data/masteryi_skin0.json (tools/masteryi_vfx_authored.py)
 *   - 원작 정의가 공개되지 않아 23개 모두 원작 이름표·원작 텍스처로 공식 스킬 영상을 보고 손으로 썼다.
 *   - 평타 휘두르기 자국·적중, 패시브 이중 타격, Q 시전·빛줄기·대상·재등장, W 시전·지속·회복, E 칼날 빛(검 뼈 셋), R 시전·지속·처치.
 * 켜 두는 이펙트(W 명상·E 칼날·R 지속)는 각 화면이 자기 상태(statusEffects - 온라인에서도 복제된다)를 보고 매 프레임 켜고 끈다.
 * 한 번 나는 이펙트는 yiLolFxNet.play를 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const YI_LOL_VFX_URL = 'assets/lolvfx/data/masteryi_skin0.json';
const yiLolVfx = { state: 'idle', promise: null };
function yiLolVfxActive() { return yiLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function yiLolVfxLoad() {
  if (yiLolVfx.promise) return yiLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  yiLolVfx.state = 'loading';
  yiLolVfx.promise = fetch(YI_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    yiLolVfx.state = 'ready';
    console.log('[Master Yi VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { yiLolVfx.state = 'failed'; console.warn('[Master Yi VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return yiLolVfx.promise;
}
function yiLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._yiLolBones || (c._yiLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k) && (!cache.get(k) || cache.get(k).parent)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _yiLolZ = new THREE.Vector3(0, 0, 1);
function _yiLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_yiLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 마스터 이를 따라감) | 'bone'(opts.bone 뼈 - 못 찾으면 발밑)
//   | 'fixed'(opts.position·opts.dir) | 'path'(opts.position → opts.to를 opts.time초에 움직이고 끝에 닿으면 멈춘다 - Q 빛줄기)
function yiLolFx(c, name, at = 'unit', opts = {}) {
  if (!yiLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, sys = null;
    const u = opts.unit || c;
    if (at === 'unit') {
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
    } else if (at === 'bone') {
      const b = yiLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => !(c.root && c.root.visible === false) && !(c.model && c.model.visible === false);
    } else if (at === 'path') {
      const a = (opts.position || c.root.position).clone(), b = (opts.to || a).clone(), t0 = performance.now(), T = Math.max(0.02, opts.time || 0.08);
      const q = _yiLolDirQuat({ x: b.x - a.x, z: b.z - a.z }, c.root.quaternion), p = new THREE.Vector3();
      // 끝에 닿은 뒤 0.08초 더 끝자리에서 내고 멈춘다(프레임이 느리면 끝자리 입자를 내기 전에 멈춰 줄이 앞부분만 남았다 - 4차 녹화)
      attach = () => { const el = (performance.now() - t0) / 1000, k = Math.min(1, el / T); if (el >= T + 0.08 && sys && !sys._yiEnd) { sys._yiEnd = true; sys.stop(false); } return { position: p.copy(a).lerp(b, k), quaternion: q }; };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _yiLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && at === 'unit' && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._yiLolKeyed || (c._yiLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Master Yi VFX] 이펙트 오류(무시):', name, err); return null; }
}
const yiLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!yiLolVfxActive()) { yiLolVfxLoad().then((ok) => { if (ok) yiLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return yiLolFx(c, name, at, opts) ? true : null;
  },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다). net = false면 이 화면에만 낸다.
function yiLolPlay(c, name, at, opts, net = true) {
  yiLolVfxLoad();
  if (!yiLolVfxActive()) return false;
  if (net) yiLolFxNet.play(c, name, at, opts || {});
  else yiLolFx(c, name, at, opts || {});
  return true;
}
const YI_LOL_SWORD_TIP = 'Buffbone_Cstm_Sword4_Loc';
// 평타 휘두르기 자국: 맞기 직전 0.2초 동안만 검 끝을 따라간다(선딜 내내 내면 칼을 들어 올리는 동작에도 줄이 남는다 - 오공 Q와 같은 방식)
function yiLolSwingFx(c, info) {
  if (!c || !info) return;
  yiLolVfxLoad();
  if (!yiLolVfxActive()) return;
  const passive = info.overrideId === 'masteryiPassive', crit = /crit/i.test(String(info.key || ''));
  const wuju = typeof hasStatus === 'function' && hasStatus(c, 'MASTERYI_E');
  const base = passive ? 'P_Trail_1' : crit ? 'Crit' : (c._yiLolSwingN = ((c._yiLolSwingN || 0) + 1) % 2) ? 'BA1' : 'BA2';
  const name = 'MasterYi_Base_' + (passive ? base : base + (wuju ? '_Wuju_Trail' : '_Trail'));
  const windup = Math.max(0.05, info.windup || 0.2), lead = Math.min(0.2, windup * 0.6);
  c._champTimeout(() => yiLolPlay(c, name, 'bone', { bone: YI_LOL_SWORD_TIP, stopAfter: lead + 0.06 }), Math.max(0, windup - lead) * 1000);
}
// 켜 두는 이펙트: 매 프레임 상태를 보고 켜고 끈다(각 화면이 자기 상태로 정하므로 보내지 않는다)
function yiLolVfxTick(c) {
  if (!c || c.championId !== 'masteryi') return;
  yiLolVfxLoad();
  if (!yiLolVfxActive()) return;
  const alive = c.hp > 0 && c.state !== STATE.DEAD && c.state !== STATE.RESPAWN && !(c.root && c.root.visible === false);
  const shown = alive && !(c.model && c.model.visible === false); // Q 중에는 몸이 사라진다
  const has = (id) => (c.statusEffects || []).some((e) => e && e.id === id && (!e.expiresAt || e.expiresAt > performance.now()));
  const m = c._yiLolKeyed || (c._yiLolKeyed = {});
  const want = (key, on, name, at = 'unit', bone) => {
    if (on && !m[key]) yiLolFx(c, name, at, { key, bone });
    else if (!on && m[key]) { m[key].stop(false); m[key] = null; }
  };
  want('w', alive && (c.currentActionKey === 'masteryiW' || has('masteryiW_sustain')), 'MasterYi_Base_W_Buf');
  const e = shown && has('masteryiE');
  want('e1', e, 'MasterYi_Base_E_Sword1_buf', 'bone', 'Buffbone_Cstm_Sword1_Loc');
  want('e2', e, 'MasterYi_Base_E_buff', 'bone', 'Buffbone_Cstm_Sword2_Loc');
  want('e3', e, 'MasterYi_Base_E_buff', 'bone', 'Buffbone_Cstm_Sword3_Loc');
  want('e4', e, 'MasterYi_Base_E_Sword4_buf', 'bone', 'Buffbone_Cstm_Sword4_Loc');
  want('r', shown && has('masteryiR_as'), 'MasterYi_Base_R_Buf');
}
if (typeof window !== 'undefined') { window.yiLolVfxActive = yiLolVfxActive; window.yiLolVfxLoad = yiLolVfxLoad; window.yiLolFx = yiLolFx; } // 점검 도구용
