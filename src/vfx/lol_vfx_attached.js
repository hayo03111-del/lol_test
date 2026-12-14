/* lol_vfx_attached.js — 108차: 붙은 대상 몸에 그리는 이펙트(VfxPrimitiveAttachedMesh)
 * 원작은 이펙트가 붙은 챔피언의 메시를 그대로 한 번 더 그린다(같은 뼈대·같은 동작). 여기서도 챔피언의 SkinnedMesh를
 * 같은 뼈대에 묶은 겹 메시로 그린다. 그리는 것:
 *  - 텍스처(모델 UV × uvScale + birthUVOffset + birthUvScrollRate×나이) × 입자 색(Color × birthColor)
 *  - reflectionDefinition: 가장자리 빛(프레넬) - 정면 reflectionOpacityDirect(음수 = 없음) → 가장자리 reflectionOpacityGlancing,
 *    reflectionFresnel(지수), reflectionFresnelColor. 큐브맵은 흰색(Generic_White_Cubemap)이라 색만 쓴다.
 *  - 168차: reflectionDefinition.fresnel(지수)이 있으면 입자 색(몸 덮개 색)을 가장자리 쪽으로만 보이게 한다: 색 × (1 - |N·V|)^fresnel.
 *    없으면 몸 전체가 단색 덩어리가 됐다(요네 E 표식·오른 W 취약). 원작 셰이더 코드는 공개되지 않아 공식 영상과 맞는 식을 골랐다
 *    (요네 E 표식 fresnel 10 = 어두운 몸에 가는 빨간 테두리). 값이 없으면 예전처럼 색을 몸 전체에 쓴다.
 * 블렌드는 에미터의 blendMode(1 알파, 4 더하기 등)를 그대로 쓴다. 겹 메시는 입자가 있는 동안만 보인다.
 * 쓰는 쪽: lolVfx.spawn(이름, { attach, attachModel: 챔피언 model(Object3D) })
 */
const LOL_VFX_ATTACHED_VERT = `
#include <common>
#include <skinning_pars_vertex>
uniform float uInflate;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  transformed += normalize(objectNormal) * uInflate; // 147차(이 저장소 126차): 원작 birthScale0(1.01) 부풀림 - 뒤쪽 층(pass<0)은 몸 밖 외곽선으로만 보인다
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vN = normalize(normalMatrix * objectNormal); vV = normalize(-mv.xyz); vUv = uv;
  gl_Position = projectionMatrix * mv;
}`;
const LOL_VFX_ATTACHED_FRAG = `
uniform sampler2D map; uniform float useMap; uniform vec4 color; uniform vec2 uvScale; uniform vec2 uvOff;
uniform vec3 rimColor; uniform float rimDirect; uniform float rimGlance; uniform float rimPow; uniform float useRim;
uniform float useFres; uniform float fresPow;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  vec4 c = color;
  if (useMap > 0.5) c *= texture2D(map, fract(vUv * uvScale + uvOff));
  if (useFres > 0.5) { float g = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), fresPow); c.rgb *= g; c.a *= g; }
  if (useRim > 0.5) {
    float f = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), max(0.01, rimPow));
    float o = mix(max(0.0, rimDirect), rimGlance, f);
    c.rgb += rimColor * o; c.a = max(c.a, o * color.a);
  }
  gl_FragColor = c;
}`;
class LolVfxAttachedOverlay {
  constructor(emitter, model) {
    const e = emitter.def, tc = emitter.system.manager.textures;
    const map = e.texture ? tc.get(e.texture) : null;
    const rd = e.reflectionDefinition || null;
    const fc = rd && rd.reflectionFresnelColor ? rd.reflectionFresnelColor : [1, 1, 1, 1];
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uInflate: { value: 0 },
        map: { value: map || LOL_VFX_WHITE }, useMap: { value: map && !rd ? 1 : 0 }, color: { value: new THREE.Vector4(1, 1, 1, 1) },
        uvScale: { value: new THREE.Vector2(1, 1) }, uvOff: { value: new THREE.Vector2(0, 0) },
        rimColor: { value: new THREE.Vector3(fc[0], fc[1], fc[2]) }, rimDirect: { value: rd ? (rd.reflectionOpacityDirect ?? 0) : 0 },
        rimGlance: { value: rd ? (rd.reflectionOpacityGlancing ?? 1) : 0 }, rimPow: { value: rd ? 1 / Math.max(0.05, rd.reflectionFresnel ?? 1) : 1 }, useRim: { value: rd ? 1 : 0 },
        useFres: { value: rd && typeof rd.fresnel === 'number' ? 1 : 0 }, fresPow: { value: rd && typeof rd.fresnel === 'number' ? Math.max(0.01, rd.fresnel) : 1 },
      },
      vertexShader: LOL_VFX_ATTACHED_VERT, fragmentShader: LOL_VFX_ATTACHED_FRAG, transparent: true, depthWrite: false, toneMapped: false,
    });
    const tmp = lolVfxMakeMaterial(e, null, null); // 원작 blendMode → three 블렌드 설정만 빌려 온다
    for (const k of ['blending', 'blendEquation', 'blendSrc', 'blendDst']) this.material[k] = tmp[k];
    tmp.dispose();
    this.meshes = [];
    // 147차(이 저장소 126차): 원작 pass<0 층은 캐릭터보다 먼저 그려져 캐릭터에 가려지고, 1.01배 부풀린 만큼 몸 밖 외곽선(후광)만 보인다
    // → 뒷면만 부풀려 그린다(요네 E 몸 덮개의 어두운 연기 층)
    const bs = lolVfxSample(e.birthScale0, 0, null, [1, 1, 1]) || [1, 1, 1], grow = Math.max(0, Math.max(bs[0], bs[1], bs[2]) - 1);
    const inflateK = (e.pass || 0) < 0 ? Math.max(grow, 0.006) : 0;
    if (inflateK > 0) this.material.side = THREE.BackSide;
    const hidden = model.userData.lolVfxHidden || new Set();
    // 병합(동료 122차): mSubmeshesToDraw(재질 이름)가 있으면 그 부분만 덮는다(요네 등)
    const want = (((emitter.prim && emitter.prim.mMesh) || {}).mSubmeshesToDraw || []).map((n) => String(n).toLowerCase());
    model.traverse((o) => {
      if (!o.isSkinnedMesh || (o.visible === false && !hidden.has(o)) || !o.parent || o.userData.lolVfxOverlay || (o.userData && o.userData.lolAtt)) return;
      if (want.length && !want.includes(String((o.material && o.material.name) || o.name || '').toLowerCase())) return;
      if (o.geometry && !o.geometry.attributes.normal && o.geometry.computeVertexNormals) o.geometry.computeVertexNormals();
      const m = new THREE.SkinnedMesh(o.geometry, this.material);
      m.userData.lolVfxOverlay = true;
      m.bind(o.skeleton, o.bindMatrix);
      m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
      m.frustumCulled = false; m.renderOrder = 2000 + (e.pass || 0) * 0.001; m.visible = false;
      o.parent.add(m);
      this.meshes.push(m);
      if (inflateK > 0 && o.geometry) {
        if (!o.geometry.boundingSphere && o.geometry.computeBoundingSphere) o.geometry.computeBoundingSphere();
        const rad = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1;
        this.material.uniforms.uInflate.value = Math.max(this.material.uniforms.uInflate.value, rad * inflateK * 2);
      }
    });
  }
  update(emitter, sysT) {
    const p = emitter.particles[0], e = emitter.def;
    const on = !!(p && p.world);
    for (const m of this.meshes) m.visible = on;
    if (!on) return;
    const u = this.material.uniforms, c = p.color;
    u.color.value.set(c[0], c[1], c[2], c[3]);
    const s = lolVfxSample(e.uvScale, p.t || 0, null, [1, 1]);
    u.uvScale.value.set(s[0], s[1]);
    const off = [p.buvOff[0] + p.age * p.buvScroll[0], p.buvOff[1] + p.age * p.buvScroll[1]];
    u.uvOff.value.set(off[0] - Math.floor(off[0]), off[1] - Math.floor(off[1]));
  }
  dispose() { for (const m of this.meshes) if (m.parent) m.parent.remove(m); this.meshes = []; this.material.dispose(); }
}

// 108차: 재질 덮어쓰기(materialOverrideDefinitions) - 원작은 붙은 챔피언의 재질을 그 텍스처로 바꾼다.
// 닐라 W의 MatOverride-InvisBody는 완전히 투명한 텍스처(Illaoi_Base_E_SpiritMat, 알파 0)라 원래 몸이 사라지고
// 몸에 그리는 겹(Base2 무지개 흐름·Edges2 가장자리 빛)만 남는다. 여기서는 입자가 있는 동안 원래 몸을 숨기는 것으로 재현한다
// (투명 텍스처 = 숨기기). 여러 이펙트가 겹쳐도 마지막 하나가 끝날 때 되살린다(참조 수).
// 190차: 텍스처 바꾸기 - 덮어쓰기 텍스처(baseTexture)가 투명하지 않으면 몸을 숨기는 것이 아니라 다른 모습으로 바꾸는 것이다
//   (레넥톤 W: 칼만 달군 주황으로 칠한 같은 배치의 몸 텍스처, 오공 W 분신: 빨간 곳을 초록으로 칠한 몸 텍스처).
//   이때는 몸을 숨기지 않고 입자가 있는 동안 몸 재질의 텍스처(map)만 baseTexture로 바꾼다 - 모델 텍스처와 UV 배치가 같아야 한다(원작 모델에서 뽑은 GLB).
//   194차: 190차에는 "전환 텍스처(transitionTexture)가 있으면 바꾸기"로 나눴는데, 오공 분신(전환 텍스처 없음)이 숨겨졌다.
//   그래서 텍스처를 읽어 알파가 모두 0에 가까우면(모데카이저 base_empty32, 닐라 spiritmat) 숨기기, 아니면 바꾸기로 나눈다.
//   읽기 전에는 아무것도 하지 않고(다음 프레임에 다시 본다), 못 읽으면 예전처럼 숨긴다. 전환 텍스처로 서서히 바뀌는 모습은 아직 없다(바로 바뀐다).
class LolVfxMaterialOverride {
  constructor(model, def, textures) {
    this.model = model; this.on = false;
    this.path = def && def.baseTexture && textures && textures.resolve ? def.baseTexture : null;
    this.textures = textures;
    if (this.path) this._tex(); // 미리 읽기 - 처음 켤 때 아직 못 읽었으면 몸이 검게 보였다(190차 레넥톤 1차 녹화)
  }
  // 읽은 텍스처 정보 { tex, ready, empty }
  _tex() {
    const cache = LolVfxMaterialOverride.swapCache || (LolVfxMaterialOverride.swapCache = new Map());
    const key = this.path.toLowerCase();
    if (!cache.has(key)) {
      const url = this.textures.resolve(this.path);
      const info = { tex: null, ready: !url, empty: !url };
      if (url) {
        info.tex = new THREE.TextureLoader().load(url, (t) => { info.empty = LolVfxMaterialOverride.isEmptyImage(t.image); info.ready = true; },
          undefined, () => { info.empty = true; info.ready = true; });
        info.tex.flipY = false; info.tex.colorSpace = THREE.SRGBColorSpace; // glTF 몸 텍스처와 같은 방식
      }
      cache.set(key, info);
    }
    return cache.get(key);
  }
  // 알파가 모두 8/255 미만이면 투명(숨기기용) 텍스처. 그림을 못 읽는 환경이면 투명하지 않은 것으로 본다.
  static isEmptyImage(img) {
    try {
      if (!img || typeof document === 'undefined') return false;
      const c = document.createElement('canvas'); c.width = 32; c.height = 32;
      const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return false;
      g.drawImage(img, 0, 0, 32, 32);
      const d = g.getImageData(0, 0, 32, 32).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] >= 8) return false;
      return true;
    } catch (e) { return false; }
  }
  set(on) {
    if (on === this.on) return;
    const m = this.model, ud = m.userData;
    const info = this.path ? this._tex() : { ready: true, empty: true };
    if (on && !info.ready) return; // 다 읽은 뒤에 정한다(그 전엔 원래 몸 그대로 - 다음 프레임에 다시 본다)
    if (on) this.mode = info.empty ? 'hide' : 'swap';
    if (this.mode === 'swap') {
      const tex = info.tex;
      this.on = on;
      ud.lolVfxSwapCount = (ud.lolVfxSwapCount || 0) + (on ? 1 : -1);
      if (on && ud.lolVfxSwapCount === 1) {
        ud.lolVfxSwapped = new Map();
        m.traverse((o) => {
          if (!o.isSkinnedMesh || o.userData.lolVfxOverlay) return;
          for (const mat of Array.isArray(o.material) ? o.material : [o.material]) if (mat && mat.map && !ud.lolVfxSwapped.has(mat)) { ud.lolVfxSwapped.set(mat, mat.map); mat.map = tex; mat.needsUpdate = true; }
        });
      } else if (!on && ud.lolVfxSwapCount <= 0) {
        ud.lolVfxSwapCount = 0;
        for (const [mat, map] of ud.lolVfxSwapped || []) { mat.map = map; mat.needsUpdate = true; }
        ud.lolVfxSwapped = null;
      }
      return;
    }
    this.on = on;
    ud.lolVfxHideCount = (ud.lolVfxHideCount || 0) + (on ? 1 : -1);
    if (on && ud.lolVfxHideCount === 1) {
      ud.lolVfxHidden = new Set();
      m.traverse((o) => { if (o.isSkinnedMesh && o.visible && !o.userData.lolVfxOverlay) { o.visible = false; ud.lolVfxHidden.add(o); } });
    } else if (!on && ud.lolVfxHideCount <= 0) {
      ud.lolVfxHideCount = 0;
      for (const o of ud.lolVfxHidden || []) o.visible = true;
      ud.lolVfxHidden = null;
    }
  }
  dispose() { this.set(false); }
}
