/* sett_lol_vfx.js — 177차: 세트 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(리 신·노틸러스와 같은 구조)
 * 데이터: assets/lolvfx/data/sett_skin0.json (tools/sett_vfx_authored.py)
 *   - 원작 정의 40개가 공개돼 그대로 쓴다. 원작 메시(.scb)는 공개되지 않아 근사 모양(lol_vfx_meshes.js 177차 절)으로 그린다.
 *   - 평타 휘두름·적중(왼손·오른손·치명타), Q 손 빛·속도선·훅·적중, W 충전(금빛 몸·바닥 예고)·강펀치·적중, E 양옆 강타·적중, R 붙잡기·운반·착지 폭발.
 * 온라인: settLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다. 애니메이션 이벤트(휘두름)는 각 화면이 자기 애니메이션으로 낸다.
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const SETT_LOL_VFX_URL = 'assets/lolvfx/data/sett_skin0.json';
const settLolVfx = { state: 'idle', promise: null, events: {} };
function settLolVfxActive() { return settLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function settLolVfxLoad() {
  if (settLolVfx.promise) return settLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  settLolVfx.state = 'loading';
  settLolVfx.promise = fetch(SETT_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    if (ev.spell2_base && !ev.sett_spell2) ev.sett_spell2 = ev.spell2_base; // 이 게임의 W 기본 동작 클립 이름은 Sett_spell2.anm(원작 Spell2_BASE)
    settLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    settLolVfx.state = 'ready';
    console.log('[Sett VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { settLolVfx.state = 'failed'; console.warn('[Sett VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return settLolVfx.promise;
}
function settLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._settLolBones || (c._settLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _settLolZ = new THREE.Vector3(0, 0, 1);
function _settLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_settLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 세트을 따라감) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑) | 'proj'(투사체를 따라감)
//   | 'fixed'(opts.position·opts.dir)
//   | 'path'(opts.position에서 opts.dir로 opts.length까지: 속도 opts.speed(월드/초), 또는 opts.steps(초마다 바뀌는 속도 - R)
function settLolFx(c, name, at = 'unit', opts = {}) {
  if (!settLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._settEnd) { sys._settEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : settLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false; // 수풀·전장의 안개로 세트이 안 보이면 손 빛도 그리지 않는다
      if (opts.attachModel) attachModel = c.model || null; // 원작 P_buf_L의 손 전체 빛(붙은 메시)
    } else if (at === 'proj') { // 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _settLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) {
          if (seen && !opts.dir) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-8) q.copy(_settLolDirQuat({ x: dx, z: dz })); } // 쫓아가는 화살은 날아가는 쪽을 본다
          prev.copy(p); last.copy(p); seen = true;
        } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _settLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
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
      quaternion = _settLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(!!opts.stopHard), opts.stopAfter * 1000); // stopHard: 남은 입자까지 바로 지운다
    if (s && opts.key) { const m = c._settLolKeyed || (c._settLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Sett VFX] 이펙트 오류(무시):', name, err); return null; }
}
const settLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!settLolVfxActive()) { settLolVfxLoad().then((ok) => { if (ok) settLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return settLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._settLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다)
function settLolPlay(c, name, at, opts) {
  settLolVfxLoad();
  if (!settLolVfxActive()) return false;
  return !!settLolFxNet.play(c, name, at, opts || {});
}
function settLolStop(c, key, hard) { if (settLolVfxActive() && c && c._settLolKeyed && c._settLolKeyed[key]) settLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 평타 Attack1/2_Hit·Attack1_Passive_Hit 휘두름, Q Spell1_A/B 훅·손 빛, W Spell2 손 빛.
//   원작 이벤트 뼈 Buffbone_Cstm_HealthBar는 머리 위 뼈지만 휘두름 에미터의 위치값(높이 110~160)이 발밑 기준이라 발밑(unit)에서 낸다.
function settLolVfxTick(c) {
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._settLolClip && act === c._settLolAct && t + 1e-4 < (c._settLolT || 0);
  const changed = clip !== c._settLolClip || act !== c._settLolAct;
  c._settLolClip = clip; c._settLolAct = act; c._settLolT = t;
  if (!changed && !restarted) return;
  const ck = clip.toLowerCase().replace(/\.anm$/, ''), list = settLolVfx.events[ck];
  if (!list) return;
  // 이 게임은 Q가 아닐 때도 오른손 평타에 Spell1 클립을 쓴다 - Q 휘두름 이펙트는 강화 평타가 남았을 때만
  if (/spell1/.test(ck) && !((c._sett && c._sett.qUsesRemaining) > 0)) return;
  const token = (c._settLolClipToken = (c._settLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|recall|taunt|joke|dance|death/i.test(name)) continue; // 스킬·평타만
    const atUnit = /healthbar/i.test(bone || ''), at = /_Avatar$/.test(name) ? 'model' : atUnit ? 'unit' : 'bone'; // *_Avatar는 몸에 덧칠(붙은 메시)
    c._champTimeout(() => { if (c._settLolClipToken === token) settLolFx(c, name, at, at === 'bone' ? { bone } : {}); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
// 조건(test)이 참인 동안 켜 두는 이펙트(이름표 k마다 하나) - 거짓이 되면 끈다
function _settWhile(c, k, name, at, opts, test, hard = false) {
  const m = c._settFx || (c._settFx = new Map());
  if (m.has(k) || !test()) return;
  const key = 'sw' + (c._settFxSeq = (c._settFxSeq || 0) + 1);
  if (settLolFxNet.play(c, name, at, Object.assign({}, opts, { key }))) m.set(k, { key, test, hard });
}
// W 강한 판 기준: 투지가 상한의 80% 이상(원작 애니메이션 bin의 Spell2 = ParBarPercent 0.8 이상이면 Spell2_Strong)
function settGritStrong(c) {
  const w = c && typeof c._champData === 'function' && c._champData() && settWStats(c._champData().W), S = c && c._sett;
  if (!w || !S) return false;
  const cap = c.maxHp * (w.gritMaxHpPercent / 100);
  return cap > 0 && (S.grit || 0) >= cap * ((w.strongGritPercent || 80) / 100) - 1e-6;
}
// 매 프레임(character_controller.js): 데이터 미리 읽기, 애니메이션 이벤트, 상태에 딸린 이펙트
function settLolVfxUpdate(c) {
  if (!c || c.championId !== 'sett') return;
  settLolVfxLoad();
  if (!settLolVfxActive()) return;
  settLolVfxTick(c);
  const S = c._sett || {};
  // Q: 이동 속도 버프 동안 발밑 속도선, 강화 평타가 남은 동안 두 손 금빛
  _settWhile(c, 'qHaste', 'Sett_Base_Q_Buf_Haste', 'unit', {}, () => c.hp > 0 && !!getStatus(c, 'settQ_ms'));
  // W: 투지가 80% 이상이 되면 금빛 번쩍임·어깨 가시, 그 동안 몸 금빛(원작 영상: W를 쓰기 전부터 금빛). W로 투지를 쓰면 바로 끈다.
  const strong = c.hp > 0 && settGritStrong(c);
  if (strong && !c._settGritStrong) { settLolFxNet.play(c, 'Sett_Base_W_Max_Buf', 'unit', {}); settLolFxNet.play(c, 'Sett_Base_W_Max_Buf_Shoulders', 'unit', {}); }
  c._settGritStrong = strong;
  _settWhile(c, 'wGlow', 'Sett_Base_W_Max_Buf_Avatar', 'model', {}, () => c.hp > 0 && settGritStrong(c), true);
  if (c._settFx) for (const [k, f] of c._settFx) if (!f.test()) { settLolFxNet.stop(c, f.key, !!f.hard); c._settFx.delete(k); }
  if (S.qUsesRemaining > 0 && c.hp > 0 && performance.now() - (c._settQHandAt || 0) > 900) { // Q_Buf_Hands는 1초짜리 - 남은 동안 다시 낸다(각 화면이 자기 손에)
    c._settQHandAt = performance.now();
    settLolFx(c, 'Sett_Base_Q_Buf_Hands', 'bone', { bone: 'L_Buffbone_Glb_Hand_Loc' });
    settLolFx(c, 'Sett_Base_Q_Buf_Hands', 'bone', { bone: 'R_Buffbone_Glb_Hand_Loc' });
  }
}
function settLolStopAll(c) {
  if (!c) return;
  if (c._settFx) { for (const f of c._settFx.values()) settLolStop(c, f.key, true); c._settFx.clear(); }
  for (const k of ['wWarn', 'rBody', 'rAvatar', 'rTrail']) settLolStop(c, k, true);
  c._settGritStrong = false;
}
// 적중·W·E·R 이펙트는 스킬 코드(sett.js·controller_casting.js)가 판정 순간에 직접 낸다.
if (typeof window !== 'undefined') { window.settLolVfxActive = settLolVfxActive; window.settLolVfxLoad = settLolVfxLoad; window.settLolFx = settLolFx; window.settLolVfxUpdate = settLolVfxUpdate; window.settGritStrong = settGritStrong; } // 점검 도구용
