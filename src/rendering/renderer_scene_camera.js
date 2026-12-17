/* ============================================================
   1. RENDERER / SCENE / CAMERA
   ============================================================ */
const container = document.getElementById('canvas-container');

// 233차: 전용 서버 시뮬레이션 페이지는 화면을 그리지 않는다 - WebGL 문맥(소프트웨어 GPU 프로세스 ~90MB)을 만들지 않고 같은 모양의 빈 렌더러를 쓴다.
//   그림(텍스처)도 풀지 않는다(1×1 빈 캔버스로 대신 - 게임 규칙은 그림을 읽지 않는다). Render 무료 서버 메모리(512MB) 때문.
function _netSimStubRenderer() {
  const noop = () => {};
  return { isSimStub: true, domElement: document.createElement('canvas'), info: { render: { frame: 0, calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 }, programs: [], reset: noop },
    capabilities: { getMaxAnisotropy: () => 1, isWebGL2: true, maxTextureSize: 4096 }, shadowMap: { enabled: false, type: 0 }, outputColorSpace: '', toneMapping: 0,
    setPixelRatio: noop, getPixelRatio: () => 1, setSize: noop, render: noop, initTexture: noop, compile: noop, dispose: noop, setClearColor: noop, getContext: () => null };
}
if (NET_SIM_SKIP_VISUALS) {
  const blank = () => { const c = document.createElement('canvas'); c.width = c.height = 1; return c; };
  const fake = function(url, onLoad) { const c = blank(); setTimeout(() => { if (onLoad) onLoad(c); }, 0); return c; };
  if (THREE.ImageLoader) THREE.ImageLoader.prototype.load = fake;
  if (THREE.ImageBitmapLoader) THREE.ImageBitmapLoader.prototype.load = fake;
}
const renderer = NET_SIM_SKIP_VISUALS ? _netSimStubRenderer() : new THREE.WebGLRenderer({ antialias:true });
// 151차(최적화): 고해상도 화면(배율 2)에서 픽셀 수가 4배가 되어 가장 큰 GPU 부담이었다 - 기본 상한을 1.5로(옵션 '해상도 배율'로 더 낮출 수 있다)
const RENDER_PIXEL_RATIO_CAP = 1.5;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, RENDER_PIXEL_RATIO_CAP));
// 151차(최적화): 스킨 메시(챔피언·미니언·E 남은 몸 복제)의 경계 구를 처음 화면에 들 때 three가 정점 전체를 뼈 변형까지 계산해 만든다
// (프로파일: computeBoundingSphere·applyBoneTransform이 새 모델이 생길 때마다 수십 ms). 형상 경계 구를 2배로 넉넉히 키워 쓴다
// (화면 밖 판정·클릭 1차 판정용이라 넉넉해도 결과는 같다 - 클릭은 그 뒤 삼각형으로 정확히 고른다).
if (THREE.SkinnedMesh && THREE.Sphere) {
  THREE.SkinnedMesh.prototype.computeBoundingSphere = function() {
    const g = this.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    if (!this.boundingSphere) this.boundingSphere = new THREE.Sphere();
    this.boundingSphere.copy(g.boundingSphere); this.boundingSphere.radius *= 2;
    return this;
  };
}
renderer.setSize(window.innerWidth, window.innerHeight);
// 최적화(문서 4-7절 "그림자는 거의 버려도 된다"): PCFSoftShadowMap +
// 2048 해상도 실시간 그림자맵은 저사양 GPU에서 가장 비싼 항목 중 하나다.
// 셰이더 그림자 계산 자체를 완전히 끄고, 유닛 밑에는 타원형 반투명
// blob(아래 createBlobShadow 참고)을 깔아서 "그림자처럼 보이지만 실제
// 광원 계산은 전혀 없는" 방식으로 대체한다. castShadow/receiveShadow
// 플래그는 코드 곳곳에 남겨둬도 shadowMap이 꺼져 있으면 렌더러가 그
// 패스 자체를 건너뛰므로 비용이 0이다(하나씩 지우고 다닐 필요 없음).
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.top = '0px';
labelRenderer.domElement.style.pointerEvents = 'none';
container.appendChild(labelRenderer.domElement);
// 209차: 머리 위 표시(체력 바·이름표 - CSS2DObject)는 조상이 숨겨져 있으면 그리지 않는다.
// three.js CSS2DRenderer는 그 물체 자신의 visible만 보고 부모는 보지 않는다. 그래서 시야(vision_system.js)가 부쉬·안개 속 상대의
// 몸(root)을 숨겨도, 다른 코드(예: 죽음 화면 처리의 "살아 있으면 체력 바 보이기")가 체력 바의 visible을 다시 켜면 몸 없이 바만 보였다.
// 그리기 직전에 숨겨진 조상 아래의 CSS2D만 잠깐 끄고, 그린 뒤 되돌린다(다른 코드가 정한 값은 바꾸지 않는다).
const _labelHiddenTmp = [];
function _collectLabelsUnderHidden(o, hidden) {
  const ch = o.children;
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i], h = hidden || !c.visible;
    if (h && c.isCSS2DObject && c.visible) { c.visible = false; _labelHiddenTmp.push(c); }
    if (c.children.length) _collectLabelsUnderHidden(c, h);
  }
}
function renderLabels(sceneObj, cam) {
  _labelHiddenTmp.length = 0;
  _collectLabelsUnderHidden(sceneObj, false);
  labelRenderer.render(sceneObj, cam);
  for (const c of _labelHiddenTmp) c.visible = true;
  _labelHiddenTmp.length = 0;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1117);
scene.fog = new THREE.Fog(0x0d1117, 90, 250);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 300); // 73차: 원작 카메라 시야각 40°

// MOBA-style quarter view camera rig: fixed pitch/yaw offset, only zoom is
// adjustable. Distances are recomputed per-champion by
// applyCameraDistanceForChampion() (추가 수정사항 12) once a GLB loads;
// these are just sane defaults for before anything is loaded.
const cameraRig = {
  yaw: (typeof GAME_MAP_ID !== 'undefined' && GAME_MAP_ID === 'sr') ? Math.PI * 1.25 : Math.PI * 0.25, // 247차: 협곡은 225°에서 본다(화면에서 원작처럼 파랑 왼쪽 아래)
  pitch: THREE.MathUtils.degToRad(56), // 73차: 원작 카메라 각도(약 56°)
  distance: 19.45, // 73차: 원작 최대 거리 2,250 LoL(챔피언을 불러오면 applyCameraDistanceForChampion이 정확히 다시 맞춘다)
  minDistance: 10.7,
  maxDistance: 19.45,
  followPos: new THREE.Vector3(0, 0, 0),
  // 34차: 원작 카메라 조작 - Y = 카메라 고정 켜기/끄기, Space(누르고 있기)·F1 = 내 챔피언으로 카메라 이동.
  // 고정을 풀면 마우스를 화면 가장자리에 대면 그쪽으로 카메라가 움직인다. 처음은 지금까지처럼 고정 상태.
  locked: true,
  centerHeld: false,
  freePos: new THREE.Vector3(0, 0, 0),
  edgePointer: null,
};
const CAMERA_EDGE_PX = 14;             // 화면 가장자리 몇 픽셀 안에서 움직일지
const CAMERA_EDGE_SPEED_PER_DIST = 1.4; // 초당 이동 거리 = 카메라 거리 x 이 값(멀리 볼수록 빨리)
window.addEventListener('pointermove', (e) => { cameraRig.edgePointer = { x: e.clientX, y: e.clientY }; });
document.addEventListener('mouseleave', () => { cameraRig.edgePointer = null; });
window.addEventListener('blur', () => { cameraRig.edgePointer = null; cameraRig.centerHeld = false; });
// 이번 프레임 카메라가 바라볼 지점. 고정이거나 Space를 누르고 있으면 챔피언, 아니면 가장자리로 움직인 자유 지점.
function cameraFocusPoint(champPos, dt) {
  if (cameraRig.minimapFocus) return cameraRig.minimapFocus; // 68차: 미니맵 좌클릭(누르고 있는 동안) 그 자리를 본다
  if (cameraRig.locked || cameraRig.centerHeld) { cameraRig.freePos.copy(champPos); return champPos; }
  const p = cameraRig.edgePointer;
  if (p && document.hasFocus()) {
    let sx = 0, sy = 0;
    if (p.x <= CAMERA_EDGE_PX) sx = -1; else if (p.x >= window.innerWidth - 1 - CAMERA_EDGE_PX) sx = 1;
    if (p.y <= CAMERA_EDGE_PX) sy = -1; else if (p.y >= window.innerHeight - 1 - CAMERA_EDGE_PX) sy = 1;
    if (sx || sy) {
      // 화면 오른쪽/위쪽에 해당하는 바닥 방향(카메라는 yaw 방향 뒤에서 내려다본다).
      const right = new THREE.Vector3(Math.cos(cameraRig.yaw), 0, -Math.sin(cameraRig.yaw));
      const up = new THREE.Vector3(-Math.sin(cameraRig.yaw), 0, -Math.cos(cameraRig.yaw));
      const step = cameraRig.distance * CAMERA_EDGE_SPEED_PER_DIST * (cameraRig.edgeSpeedMul || 1) * dt; // 72차: 설정 창 "카메라 이동 속도"
      cameraRig.freePos.addScaledVector(right, sx * step).addScaledVector(up, -sy * step);
      if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.cameraBoundsLol && typeof srWorldToLol === 'function') {
        // 250차: 협곡은 원작 map11.bin Camera 상수(cam_MinX 300 ~ cam_MaxX 14400, cam_MinY 520 ~ cam_MaxY 14765) 안에서 벽 위로도 움직인다
        const B = howlingAbyssMap.cameraBoundsLol, [lx, lz] = srWorldToLol(cameraRig.freePos);
        const w = srLolToWorld([Math.max(B.minX, Math.min(B.maxX, lx)), Math.max(B.minY, Math.min(B.maxY, lz))]);
        cameraRig.freePos.x = w.x; cameraRig.freePos.z = w.z;
      } else if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.clampPosition) cameraRig.freePos.copy(howlingAbyssMap.clampPosition(cameraRig.freePos.clone()));
    }
  }
  return cameraRig.freePos;
}
function toggleCameraLock() {
  cameraRig.locked = !cameraRig.locked;
  if (typeof showSkillToast === 'function') showSkillToast(cameraRig.locked ? '카메라 고정 (Y)' : '카메라 고정 해제 (Y) - 화면 가장자리로 이동, Space로 복귀');
}

function updateCameraTransform(targetPos, dt) {
  // 250차: 원작 고정 카메라는 챔피언을 늦지 않게 그대로 따라간다(설정 "카메라 부드럽게"는 기본 꺼짐) - 예전엔 따라가는 지연이 있어
  // 움직이면 챔피언이 화면 가운데에서 밀려났다. 고정을 풀고 가장자리로 움직일 때·미니맵으로 볼 때만 부드럽게 옮긴다.
  const rigid = (cameraRig.locked || cameraRig.centerHeld) && !cameraRig.minimapFocus;
  const k = rigid ? 1 : Math.min(1, dt * 6);
  // 256차: 협곡 우물 단상 위에서는 원작처럼 단상 높이를 본다
  const lift = (typeof srStand !== 'undefined') ? srStand.liftWorld(targetPos.x, targetPos.z) : 0;
  if (lift) targetPos = new THREE.Vector3(targetPos.x, targetPos.y + lift, targetPos.z);
  cameraRig.followPos.lerp(targetPos, k);
  const d = cameraRig.distance;
  const offset = new THREE.Vector3(
    Math.sin(cameraRig.yaw) * Math.cos(cameraRig.pitch) * d,
    Math.sin(cameraRig.pitch) * d,
    Math.cos(cameraRig.yaw) * Math.cos(cameraRig.pitch) * d
  );
  const desired = cameraRig.followPos.clone().add(offset);
  camera.position.lerp(desired, rigid ? 1 : Math.min(1, dt * 6));
  // 250차: 원작 카메라는 챔피언 발밑(바닥 위치)을 화면 가운데에 둔다 - 예전엔 0.65 위를 봐서 챔피언이 가운데보다 아래에 있었다
  camera.lookAt(cameraRig.followPos.x, cameraRig.followPos.y, cameraRig.followPos.z);
}

// 순간이동(리스폰·귀환) 뒤 카메라를 천천히 따라가지 않고 바로 옮긴다 - 원작도 리스폰·귀환하면 카메라가 챔피언 위로 바로 간다.
function snapCameraTo(targetPos) {
  cameraRig.followPos.copy(targetPos);
  cameraRig.freePos.copy(targetPos);
  updateCameraTransform(targetPos, 1);
}

window.addEventListener('wheel', (e) => {
  if (e.target && e.target.closest && e.target.closest('#shopWindow')) return; // 33차: 상점 창 안에서 굴리면 목록만 스크롤한다
  cameraRig.distance = THREE.MathUtils.clamp(
    cameraRig.distance + Math.sign(e.deltaY) * cameraRig.maxDistance * 0.1, // 73차: 최대 거리의 10%씩
    cameraRig.minDistance, cameraRig.maxDistance
  );
}, { passive:true });

