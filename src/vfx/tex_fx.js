/* tex_fx.js — 114차: 원작 텍스처로 만드는 짧은 이펙트(장판·섬광·피 튀김·궤적)를 돌리는 작은 관리자.
 * 원작 파티클 정의(VfxSystemDefinitionData)가 공개 자료에 없는 챔피언(다리우스 - 공용 Multi bin이 CommunityDragon에 없음)은
 * 원작 텍스처(assets/lolvfx/assets/characters/<id>/skins/base/particles)를 three.js 메시에 입혀, 원작 영상(위키 스킬 영상)과
 * 같은 시각·크기·색으로 맞춘다.
 *  - texFxTexture(path): 텍스처 캐시(같은 그림은 한 번만 불러온다).
 *  - texFxMaterial(path, opts): 이펙트마다 새 재질(불투명도·색을 이펙트마다 따로 바꾸므로 - 온라인 복제도 재질 불투명도를 옮긴다).
 *  - getTexFx().add({ obj, life, update(fx, dt, k) }): 장면에 붙이고 매 프레임 update(k = 0~1 진행도). 수명이 끝나면 떼고 정리한다.
 *    fx.until(pred)로 조건이 끝날 때까지 늘일 수 있다(예: W 강화 동안 도끼 빛).
 */
const TEX_FX_ROOT = 'assets/lolvfx/';
const _texFxCache = new Map();
function texFxTexture(path) {
  let t = _texFxCache.get(path);
  if (t) return t;
  // 116차: 그림이 오기 전엔 재질을 숨긴다(처음 쓰는 이펙트가 한두 프레임 흰 네모로 보이던 문제 - 시연 녹화에서 발견).
  const waiting = [];
  t = new THREE.TextureLoader().load(TEX_FX_ROOT + path, () => { t.userData.loaded = true; for (const m of waiting) m.visible = true; waiting.length = 0; try { if (typeof renderer !== 'undefined' && renderer && renderer.initTexture) renderer.initTexture(t); } catch (e) {} }, // 151차: 받자마자 GPU에 올려 둔다(처음 쓰는 순간 업로드로 끊기지 않게)
    undefined, () => { t.userData.failed = true; waiting.length = 0; });
  t.userData.waiting = waiting;
  if ('colorSpace' in t && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  _texFxCache.set(path, t);
  return t;
}
// 챔피언을 고를 때 그 챔피언 이펙트 그림을 미리 받아 둔다(첫 사용 때 늦게 뜨지 않게).
function texFxPreload(paths) { for (const p of paths || []) texFxTexture(p); }
const TEX_FX_PRELOAD = {}; // 챔피언 id → 그림 경로 목록(각 챔피언 *_vfx.js가 채운다)
function texFxPreloadFor(id) { try { if (typeof THREE === 'undefined') return; if (id === 'yone' && typeof yoneVfxEnsureLoaded === 'function') yoneVfxEnsureLoaded(); if (TEX_FX_PRELOAD.__units) texFxPreload(TEX_FX_PRELOAD.__units); if (id && TEX_FX_PRELOAD[id]) texFxPreload(TEX_FX_PRELOAD[id]); } catch (e) {} }
// 아틀라스(cols×rows) 한 칸만 쓰는 텍스처(칸마다 복제본 캐시 - 그림 데이터는 공유).
function texFxTextureFrame(path, cols, rows, idx) {
  const key = `${path}#${cols}x${rows}:${idx}`;
  let t = _texFxCache.get(key);
  if (t) return t;
  t = texFxTexture(path).clone();
  t.repeat.set(1 / cols, 1 / rows);
  t.offset.set((idx % cols) / cols, 1 - (Math.floor(idx / cols) + 1) / rows);
  t.needsUpdate = true;
  _texFxCache.set(key, t);
  return t;
}
function texFxMaterial(path, opts = {}) {
  const params = {
    map: opts.frame ? texFxTextureFrame(path, opts.frame[0], opts.frame[1], opts.frame[2]) : path ? texFxTexture(path) : null, transparent: true, depthWrite: false,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    color: new THREE.Color(opts.color != null ? opts.color : 0xffffff), opacity: opts.opacity != null ? opts.opacity : 1,
    side: THREE.DoubleSide,
  };
  let m;
  if (opts.sprite) { delete params.side; m = new THREE.SpriteMaterial(params); } else m = new THREE.MeshBasicMaterial(params);
  const base = path ? texFxTexture(path) : null;
  if (base && !base.userData.loaded && !base.userData.failed) { m.visible = false; base.userData.waiting.push(m); }
  return m;
}
// 바닥에 눕힌 정사각형(장판·피 자국). size = 한 변(월드). y는 바닥 겹침을 피하는 높이.
function texFxGroundQuad(path, size, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), texFxMaterial(path, opts));
  m.rotation.x = -Math.PI / 2; m.position.y = opts.y != null ? opts.y : 0.03;
  m.renderOrder = opts.renderOrder != null ? opts.renderOrder : 3;
  return m;
}
// 바닥 고리(텍스처 전체가 바깥 반경 outer에 맞춰 입혀지고 innerFrac×outer 안쪽은 비운다 - 고리 그림의 한 줄만 쓸 때).
function texFxGroundRing(path, outer, innerFrac, opts = {}) {
  const m = new THREE.Mesh(new THREE.RingGeometry(outer * innerFrac, outer, 96, 1), texFxMaterial(path, opts));
  m.rotation.x = -Math.PI / 2; m.position.y = opts.y != null ? opts.y : 0.03;
  m.renderOrder = opts.renderOrder != null ? opts.renderOrder : 3;
  return m;
}
// 카메라를 보는 판(섬광·핏방울).
function texFxSprite(path, size, opts = {}) {
  const s = new THREE.Sprite(texFxMaterial(path, Object.assign({}, opts, { sprite: true })));
  if (opts.overlay) s.material.depthTest = false; // 섬광: 캐릭터 몸에 가려지지 않게 위에 덮어 그린다(원작 적중 섬광)
  s.scale.set(size, size, 1); s.renderOrder = opts.renderOrder != null ? opts.renderOrder : (opts.overlay ? 20 : 5);
  return s;
}
// 116차: 세로 기둥(빛기둥·꽂힌 검) - 바닥(y=0)에 아래 끝이 붙은 세로 판이 세로축으로만 돌아 카메라를 본다.
// 카메라를 보는 판(Sprite)은 내려다보는 카메라 쪽으로 뒤로 기울어, 키가 큰 기둥은 아래 끝이 대상보다 화면 앞쪽에 떨어져 보였다(가렌 R).
// scale.x = 폭, scale.y = 높이. 매 프레임 texFxFaceCamera(m)를 부른다.
function texFxPillar(path, opts = {}) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
  const m = new THREE.Mesh(geo, texFxMaterial(path, opts));
  m.renderOrder = opts.renderOrder != null ? opts.renderOrder : 6;
  return m;
}
const _texFxV = new THREE.Vector3();
function texFxFaceCamera(m) {
  if (typeof camera === 'undefined' || !camera || !m) return;
  m.getWorldPosition(_texFxV);
  m.rotation.y = Math.atan2(camera.position.x - _texFxV.x, camera.position.z - _texFxV.z);
}
// 0→1→0 모양 봉우리(t0까지 올라가 t1부터 내려감).
function texFxEnvelope(k, rise = 0.15, fall = 0.6) {
  if (k <= 0 || k >= 1) return 0;
  if (k < rise) return k / rise;
  if (k > fall) return Math.max(0, (1 - k) / (1 - fall));
  return 1;
}
// 115차: 이펙트 주인이 죽었거나 장면에서 빠졌는가(빠진 봇의 강화 이펙트가 남은 시간 동안 계속 바닥 자국을 만들던 문제).
function texFxOwnerGone(u) { return !u || !u.root || !!u._removed || !(u.hp > 0); }
class TexFxManager {
  constructor(scene) { this.scene = scene; this.list = []; }
  add(fx) {
    fx.t = 0; fx.life = Math.max(0.01, fx.life || 1);
    // 232차: 전용 서버 시뮬레이션 페이지는 그리지 않고 이 관리자의 update도 돌지 않는다 - 붙이면 영원히 남아(미니언·포탑 탄 꼬리 스프라이트가
    //   7분에 5만 개) 메모리·프레임이 계속 늘었다. 바로 정리한다.
    if (typeof NET_SIM_SKIP_VISUALS !== 'undefined' && NET_SIM_SKIP_VISUALS) { fx.dead = true; this._dispose(fx); return fx; }
    if (fx.obj && !fx.obj.parent) this.scene.add(fx.obj);
    fx.until = fx.until || null;
    this.list.push(fx);
    return fx;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const fx = this.list[i];
      fx.t += dt;
      const holding = fx.until && fx.until();
      if (holding && fx.t > fx.life * 0.5) fx.t = fx.life * 0.5; // 조건이 이어지는 동안 가운데(가장 진한 때)에 머문다
      const k = Math.min(1, fx.t / fx.life);
      try { if (fx.update) fx.update(fx, dt, k); } catch (e) { console.warn('[TEXFX]', e); fx.t = fx.life; }
      if (fx.t >= fx.life || fx.dead) { this.list.splice(i, 1); this._dispose(fx); }
    }
  }
  _dispose(fx) {
    if (fx.onEnd) { try { fx.onEnd(); } catch (e) {} fx.onEnd = null; } // 116차: 장면 밖 물체(칼 빛 메시 등)를 끝낼 때
    const o = fx.obj; if (!o) return;
    if (o.parent) o.parent.remove(o);
    o.traverse((n) => { if (n.geometry) n.geometry.dispose(); const ms = Array.isArray(n.material) ? n.material : n.material ? [n.material] : []; for (const m of ms) m.dispose(); }); // 텍스처는 캐시라 남긴다
  }
  clear() { for (const fx of this.list) this._dispose(fx); this.list = []; }
}
let _texFxManager = null;
function getTexFx() { if (!_texFxManager && typeof scene !== 'undefined') _texFxManager = new TexFxManager(scene); return _texFxManager; }
