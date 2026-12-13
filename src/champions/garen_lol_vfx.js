/* garen_lol_vfx.js — 197차: 가렌 R(데마시아의 정의)을 원작 형식(VfxSystemDefinitionData)으로 재생한다
 * 데이터: assets/lolvfx/data/garen_skin0.json (tools/garen_vfx_authored.py - 스킨 6번 R 정의를 기본 텍스처로 옮긴 것)
 *   - 공식 영상과 비교해 Q·W·E는 예전 텍스처 이펙트(garen_vfx.js, 115차)가 비슷해 그대로 두고, 크게 달랐던 R만 바꾼다.
 *   - garen_vfx.js의 _garenFxPlay(종류)가 먼저 garenLolKind를 부른다. 원작 형식을 냈으면 예전 이펙트는 건너뛴다.
 * 온라인: garenLolFxNet.play를 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 */
const GAREN_LOL_VFX_URL = 'assets/lolvfx/data/garen_skin0.json';
const garenLolVfx = { state: 'idle', promise: null };
function garenLolVfxActive() { return garenLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function garenLolVfxLoad() {
  if (garenLolVfx.promise) return garenLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  garenLolVfx.state = 'loading';
  garenLolVfx.promise = fetch(GAREN_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    garenLolVfx.state = 'ready';
    console.log('[Garen VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { garenLolVfx.state = 'failed'; console.warn('[Garen VFX] 이펙트 정의를 못 읽어 예전 이펙트를 쓴다:', err && err.message); return false; });
  return garenLolVfx.promise;
}
// 이펙트 하나. at: 'unit'(opts.unit을 따라감) | 'fixed'(opts.position)
function garenLolFx(c, name, at = 'fixed', opts = {}) {
  if (!garenLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, boundObject = null;
    const u = opts.unit;
    if (at === 'unit' && u && (u.root || u.mesh)) {
      attach = () => ({ position: getWorldPosition(u) || (u.root || u.mesh).position, quaternion: (u.root || u.mesh).quaternion });
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (!u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = c.root.quaternion.clone();
    }
    return lolVfx.spawn(name, { attach, position, quaternion, visible, groundY: c.root.position.y, boundObject });
  } catch (err) { console.error('[Garen VFX] 이펙트 오류(무시):', name, err); return null; }
}
const garenLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!garenLolVfxActive()) { garenLolVfxLoad().then((ok) => { if (ok) garenLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return garenLolFx(c, name, at, opts) ? true : null;
  },
};
function garenLolPlay(c, name, at, opts) {
  garenLolVfxLoad();
  if (!garenLolVfxActive()) return false;
  return !!garenLolFxNet.play(c, name, at, opts || {});
}
// 종류(garen_vfx.js _garenFxPlay의 kind) → 원작 정의. 냈으면 true.
//   적중 때 그 자리에: 하늘에서 내려오는 빛줄기·원뿔(R_Indicator) + 떨어져 꽂히는 검(R_Sword_Tar) + 금빛 폭발 구·바닥 균열(R_Tar_Impact).
//   공식 영상: 시전 뒤 약 0.43초에 빛줄기·검·폭발이 함께 보이고, 균열은 약 1.3초 남는다.
//   (1차 녹화에서 R_Indicator를 시전 때 냈더니 빛줄기 수명 0.55초라 폭발 전에 사라졌다 - 공식 영상은 시전 순간엔 아무것도 없고 폭발 때 빛줄기가 있다.)
const GAREN_LOL_KINDS = {
  rImpact: (c, pos) => { if (!garenLolPlay(c, 'Garen_Base_R_Indicator', 'fixed', { position: pos })) return false;
    garenLolPlay(c, 'Garen_Base_R_Sword_Tar', 'fixed', { position: pos }); garenLolPlay(c, 'Garen_Base_R_Tar_Impact', 'fixed', { position: pos }); return true; },
};
function garenLolKind(c, kind, a, b) {
  const f = GAREN_LOL_KINDS[kind];
  if (!f || !c || c.championId !== 'garen') return false;
  try { return !!f(c, a, b); } catch (err) { console.error('[Garen VFX] 이펙트 오류(무시):', kind, err); return false; }
}
// 매 프레임(garen.js): 데이터 미리 읽기
function garenLolVfxUpdate(c) { if (c && c.championId === 'garen') garenLolVfxLoad(); }
if (typeof window !== 'undefined') { window.garenLolVfxActive = garenLolVfxActive; window.garenLolVfxLoad = garenLolVfxLoad; window.garenLolKind = garenLolKind; } // 점검 도구용
