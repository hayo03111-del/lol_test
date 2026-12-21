/* ============================================================
   0. GLOBAL CONSTANTS
   ------------------------------------------------------------
   No champion-specific animation names live here anymore. Every
   champion's clip names are discovered at load time by
   AnimationRoleResolver (section 0-A below) and every world
   object is sized relative to BASE_UNIT, the normalized champion
   height (추가 수정사항 11: "기본 캐릭터 높이 = 1.0 world unit").
   ============================================================ */
const BASE_UNIT = 1.0;

/* ============================================================
   0-A0-1. TEAM SYSTEM (아군/적군/플레이어)
   ------------------------------------------------------------
   요청("아군,적군,플레이어 시스템을 만들어줘") - 지금까지 미니언/포탑/
   억제기/넥서스는 전부 `.team`('BLUE'/'RED') 필드를 갖고 서로를 generic
   하게 비교해왔지만(exp_level_system.js의 isValidMinionTarget 등),
   "플레이어가 어느 팀인가"는 어디에도 데이터로 존재하지 않고 매 파일마다
   'RED'/'BLUE' 문자열 리터럴을 직접 박아 넣는 방식(예: 01_hit_detection.js
   의 getAllEnemyUnits()가 `t.team === 'RED'`를 하드코딩, item_system.js의
   isPositionInBaseZone(..., 'BLUE') 등)으로 흩어져 있었다 - 사실상
   "시스템"이 아니라 여러 곳에 중복된 가정이었다.
   이 상수 2개 + 아래 isAllyUnit()/isEnemyUnit() 두 함수로 그 가정을 한
   곳에 모은다. CharacterController(플레이어)에 처음으로 `.team` 필드가
   생기고(PLAYER_TEAM), 더미(dummy_enemy.js)에도 `.team`이 생긴다
   (ENEMY_TEAM) - 기존 동작(플레이어=BLUE, 적=RED)은 전혀 바뀌지 않지만,
   이제 "이 둘이 같은 편인가"를 `.team` 하나만 보고 generic하게 판정할
   수 있어, 향후 아군 전용 효과(서포터 아이템/어시스트 등 - README의
   "아군 챔피언 개념이 없다" 한계)를 만들 때 그 기반으로 재사용할 수 있다.
   범위(명시): 이번 라운드는 태그/판정 기반만 깐다 - 새로 움직이거나
   싸우는 아군/적군 유닛을 추가하지 않는다(요청 시 확인된 범위).
   ============================================================ */
const PLAYER_TEAM = 'BLUE';
// 117차: 실전 시작인가(로비·사이트 접속) - 시험용 주소(?nolobby, 브라우저 점검 도구)와 노드 단위 테스트는 예전 연습장 규칙
// (가운데 시작·허수아비 3개·Q/W/E/R 1랭크)을 그대로 쓴다. ?match=1이면 시험 주소에서도 실전 규칙.
// 117차(수정): 로비에서 "게임 시작"을 눌렀을 때만 실전(점검 도구는 로비를 거치지 않고 챔피언 목록으로 불러오므로 예전 규칙 그대로).
function isMatchMode() {
  if (typeof window !== 'undefined' && window.__matchMode != null) return !!window.__matchMode;
  try { if (typeof location === 'undefined') return false; return new URLSearchParams(location.search).has('match'); } catch (e) { return false; }
}
// 실전 시작 상태로(로비 시작 - 같은 챔피언이라 다시 불러오지 않을 때도): 허수아비 치우기, 3레벨·스킬 0개·포인트 3, 우물로.
function applyMatchStart(ctrl) {
  if (!ctrl) return;
  if (typeof dummy !== 'undefined' && dummy && typeof removeDummyVisual === 'function') { removeDummyVisual(dummy); dummy = null; }
  if (typeof clearPlacedDummies === 'function') clearPlacedDummies();
  if (typeof howlingAbyssStructuresSpawned !== 'undefined' && howlingAbyssStructuresSpawned && ctrl.champLevel < 3) { ctrl.champLevel = 3; ctrl.currentExp = 0; ctrl.recomputeStats(); ctrl.hp = ctrl.maxHp; ctrl.mp = ctrl.maxMp; }
  ctrl.skillLevels = { Q: 0, W: 0, E: 0, R: 0 }; ctrl.skillPoints = ctrl.champLevel || 1;
  if (typeof getTeamSpawnPosition === 'function' && ctrl.root) { ctrl.root.position.copy(getTeamSpawnPosition(ctrl.team || PLAYER_TEAM)); ctrl.targetPos = null; if (typeof snapCameraTo === 'function') snapCameraTo(ctrl.root.position); }
  if (typeof updateBars === 'function') updateBars(ctrl);
  if (typeof updateExpUI === 'function') updateExpUI(ctrl);
}
const ENEMY_TEAM = 'RED';
// 두 유닛이 같은 팀인지/다른 팀인지 - `.team` 필드가 있는 어떤 유닛
// 쌍에도 쓸 수 있는 generic 판정(플레이어/더미/미니언/포탑/억제기/넥서스
// 전부 동일하게 적용 가능). 둘 중 하나라도 team이 없으면(예: 팀 개념이
// 없는 오브젝트) 안전하게 false를 반환한다 - "모른다"를 "아군이다/적이다"
// 로 잘못 단정하지 않는다.
function isAllyUnit(a, b) { return !!(a && b && a.team && b.team && a.team === b.team); }
function isEnemyUnit(a, b) { return !!(a && b && a.team && b.team && a.team !== b.team); }

/* ============================================================
   0-A00. WORLD DISTANCE SYSTEM (LoL Gameplay Distance ↔ World Distance)
   ------------------------------------------------------------
   버그 수정(치명적): CHAMPION_DATA의 사거리(가렌 평타 175, 마스터 이 Q
   600, 모데카이저 E 900 등)는 전부 "LoL 원본 게임 수치"인데, 지금까지
   isInRange/findEnemiesInRadius/findFirstInLine/사거리 표시 링이 이 숫자를
   그대로 Three.js 월드 좌표 거리로 취급하고 있었다. 이 프로젝트의 맵은
   100x100 world unit인데 900 같은 값을 그대로 쓰면 사실상 맵 전체보다도
   넓은 "사거리"가 되어버린다. 이 때문에 지금까지 각 스킬마다
   markSearchRadiusFallback/reappearWorldDistanceFactor/knockbackDistance
   /10 같은 임시 보정값을 따로따로 만들어 덮어왔는데, 이런 식으로 스킬마다
   다른 배율을 쓰는 방식 자체가 문제의 원인이었다.

   기준(WORLD_DISTANCE_SCALE 산출 근거): 이 프로젝트에는 이미 챔피언
   데이터 연결 전부터 쓰이던 ATTACK_RANGE(5.5 world unit, "근접 평타가
   닿아야 하는 세계 단위 거리"로 이미 튜닝되어 있던 값)가 있었다. 이
   값은 이 프로젝트의 기준 챔피언인 다리우스를 보고 튜닝된 값이므로,
   환산 기준도 "LoL 표준 근접 사거리 150 안팎"이라는 추정치가 아니라
   실제 다리우스의 평타 사거리(175 - League of Legends Wiki/Liquipedia
   기본 스탯에서 확인: Attack Range 175)를 써야 정확하다:

     WORLD_DISTANCE_SCALE = (ATTACK_RANGE(world) / 175(다리우스 실제 평타 사거리)) * 0.25
    // 현재 월드/모델 정규화 기준에서 기존 환산값이 실제 거리 대비 4배였으므로 전체를 1/4로 보정한다.

   이 계수 하나만 프로젝트 전체(기본 공격/Q/W/E/R/이동속도/사거리 표시링/
   투사체/마스터 이 알파스트라이크 재등장·추적 거리)에서 재사용한다 -
   스킬마다 다른 배율을 절대 만들지 않는다. 데이터 수정: 분모를 추정치
   150에서 실제 확인된 175로 바꿨다 - 이 하나의 상수가 전 챔피언의 모든
   거리(사거리/투사체/돌진/이동속도)에 공통으로 곱해지므로, 닐라만이
   아니라 프로젝트 전체가 동시에(더 정확한 방향으로) 약 14% 줄어든다.
   ============================================================ */
const MOVE_SPEED = 4.2 * BASE_UNIT / 1.0;
const ATTACK_RANGE = 5.5 * BASE_UNIT / 1.0;
const WORLD_DISTANCE_SCALE = (ATTACK_RANGE / 175) * 0.25 * 1.10; // 표시/실효과만 +10%; CHAMPION_DATA 원본 수치는 변경하지 않음
// LoL 원본 수치(사거리/속도) → 이 월드의 Three.js 거리로 변환.
function lolRangeToWorld(lolRange) { return (lolRange || 0) * WORLD_DISTANCE_SCALE; }
// 247차: 맵 선택 - 주소 ?map=sr 이면 소환사의 협곡(src/world/summoners_rift.js), 아니면 칼바람 나락. 로비 "맵" 선택이 주소를 바꿔 다시 연다.
const GAME_MAP_ID = (() => { try { return new URLSearchParams(location.search).get('map') === 'sr' ? 'sr' : 'ha'; } catch (e) { return 'ha'; } })();
// 역변환 - 디버그 패널 등에서 "지금 이 월드 거리가 LoL 기준 몇 유닛인지" 표시할 때 사용.
function worldDistanceToLol(worldDistance) { return (worldDistance || 0) / WORLD_DISTANCE_SCALE; }

/* ============================================================
   CHAMPION UNIT SIZE (25차 요청 "맵 크기랑 사거리 유닛 실제 크기 3요소를 비교해서 조정")
   ------------------------------------------------------------
   맵(HA_MAP_SCALE)·사거리(lolRangeToWorld)는 이미 같은 환산(WORLD_DISTANCE_SCALE)을 쓰는 LoL 단위다. 유닛 크기도 같은
   기준으로 맞춘다.
   - gameplay: 판정 반경(LoL) - 평타 사거리(가장자리 거리)·스킬 적중에 쓰는 collisionRadius. 원작 기본값 65(PC 위키:
     대부분의 챔피언·허수아비 65). 다른 값은 LeagueSandbox-Default Stats/<챔피언>.json의 GameplayCollisionRadius
     (패치 4.20 무렵 게임 파일 - 그 뒤 바뀌었으면 반영 안 됨).
   - pathing: 지형·구조물 충돌 반경(LoL) - 같은 파일의 PathfindingCollisionRadius. 닐라 32는 원래 코드 값(실제 bin 확인).
   - selection: 클릭 판정 반경(LoL) - 같은 파일의 SelectionRadius. 닐라 120은 원래 코드 값.
   - selHeight: 클릭 판정 높이(LoL, 239차) - 발밑부터 이 높이까지의 원기둥(반경 selection)을 누르면 그 챔피언이 잡힌다.
     239차: 선택 반경·높이·판정 반경은 CommunityDragon 최신 게임 데이터(<챔피언>.bin CharacterRecords/Root의 selectionRadius·
     selectionHeight·overrideGameplayCollisionRadius(없으면 65)·pathfindingCollisionRadius)로 맞췄다. 예전 4.20 값과 다른 곳:
     가렌·야스오 선택 75→120, 다리우스 판정 80→65·선택 125→120, 모데카이저 판정 80·선택 125, 세트·요네·벡스(벡스 판정 55·이동 30).
   - skinScale: 원작 스킨 배율(CommunityDragon <챔피언>/skins/skin0.bin의 skinMeshProperties.skinScale, 244차에 27명 모두 최신 값).
     모델 크기 = GLB 원본 ÷ glbScale × 100 × skinScale(LoL 단위). glbScale = GLB 내보내기 배율(GLB_EXPORT_SCALE 0.85).
     레넥톤 GLB는 내보낼 때 1.3675가 더 들어가 있어(Renekton_ModelScaleRoot 노드) glbScale 0.85 × 1.3675 = 1.1624.
   - 244차 대조(원작 .skn 메시 정점 높이 vs GLB): 판정 반경·이동 반경·선택 반경·선택 높이는 27명 모두 원작과 같았다.
     스킨 배율이 달랐던 챔피언: 아트록스 1.0→1.09, 초가스 1.0→0.8, 다리우스 1.0→1.05, 마스터 이 1.55→1.5, 람머스 1.5→1.6,
     레넥톤(실제 1.37)→1.61, 세트 1.0→1.25, 쉔 1.0→1.1, 요네 1.0→0.93.
   ============================================================ */
// 244차: 저장소 GLB 내보내기 배율. CommunityDragon 원작 .skn 메시(숨김 부속 제외)와 three로 푼 GLB 바인드 자세 정점 높이를
//   27명 모두 비교했더니 GLB = 원작 × 0.85 / 100으로 일정했다(0.844~0.855). 예전엔 1/100로 가정해 모든 챔피언이 원작의 85%였다.
const GLB_EXPORT_SCALE = 0.85;
const UNIT_SIZE_DEFAULT_LOL = { gameplay: 65, pathing: 35, selection: 100, skinScale: 1.0, glbScale: GLB_EXPORT_SCALE, verified: false };
const CHAMPION_UNIT_SIZE_LOL = {
  garen:       { selHeight: 188.9, pathing: 35, selection: 120, skinScale: 1.0, verified: true },
  darius:      { selHeight: 155, gameplay: 65, pathing: 25.7666, selection: 120, skinScale: 1.05, verified: true },
  masteryi:    { selHeight: 155, pathing: 35, selection: 125, skinScale: 1.5, verified: true },
  leesin:      { selHeight: 225, pathing: 35, selection: 102.7778, skinScale: 1.0, verified: true },
  nautilus:    { selHeight: 180, gameplay: 80, pathing: 50, selection: 125, skinScale: 1.1, verified: true },
  rammus:      { selHeight: 130, pathing: 35, selection: 120, skinScale: 1.6, verified: true },
  shen:        { selHeight: 175, gameplay: 65, pathing: 35, selection: 100, skinScale: 1.1, verified: true },
  gwen:        { selHeight: 120, gameplay: 65, pathing: 35, selection: 100, skinScale: 1.0, verified: true },
  olaf:        { selHeight: 191.7, pathing: 35, selection: 111.1, skinScale: 1.2, verified: true },
  lissandra:   { selHeight: 250, pathing: 35, selection: 120, skinScale: 1.12, verified: true },
  wukong:      { selHeight: 122.2, pathing: 35, selection: 100, skinScale: 1.2, verified: true },
  diana:       { selHeight: 188.9, pathing: 35, selection: 120, skinScale: 1.2, verified: true }, // 260차: diana.bin·skin0.bin
  blitzcrank:  { selHeight: 170, gameplay: 80, pathing: 50, selection: 140, skinScale: 1.35, verified: true },
  ornn:        { selHeight: 155, gameplay: 80, pathing: 25.7666, selection: 125, skinScale: 0.95, verified: true },
  aatrox:      { selHeight: 180, gameplay: 65, pathing: 35, selection: 135, skinScale: 1.09, verified: true },
  lux:         { selHeight: 85, pathing: 35, selection: 100, skinScale: 1.5, verified: true },
  yasuo:       { selHeight: 180, pathing: 32, selection: 120, skinScale: 0.93, verified: true },
  mordekaiser: { selHeight: 190, gameplay: 80, pathing: 35, selection: 125, skinScale: 1.0, verified: true },
  renekton:    { selHeight: 155, gameplay: 80, pathing: 50, selection: 125, skinScale: 1.61, glbScale: 1.1624, verified: true },
  chogath:     { selHeight: 150, gameplay: 80, pathing: 50, selection: 130, skinScale: 0.8, verified: true },
  ezreal:      { selHeight: 170, pathing: 35, selection: 115, skinScale: 1.1, verified: true },
  ashe:        { selHeight: 155, pathing: 35, selection: 120, skinScale: 1.1, verified: true },
  varus:       { selHeight: 155, pathing: 35, selection: 120, skinScale: 1.55, verified: true },
  ahri:        { selHeight: 135, pathing: 35, selection: 100, skinScale: 1.0, verified: true },
  nilah:       { selHeight: 180, pathing: 32, selection: 120, skinScale: 1.0, verified: true },
  sett:        { selHeight: 100, pathing: 35, selection: 100, skinScale: 1.25, verified: true },
  yone:        { selHeight: 180, pathing: 32, selection: 120, skinScale: 0.93, verified: true },
  vex:         { selHeight: 100, gameplay: 55, pathing: 30, selection: 100, skinScale: 1.0, verified: true },
};
function getChampionUnitSize(championId) {
  return { ...UNIT_SIZE_DEFAULT_LOL, ...(CHAMPION_UNIT_SIZE_LOL[championId] || {}) };
}

/* ============================================================
   0-A00c. GLB SAFETY / DIAGNOSTICS
   ------------------------------------------------------------
   요청("상대팀 포탑을 공격할 때 GLB가 사라지는 버그를 완전히 제거") -
   실제 원인은 이미 찾아서 고쳤다(animate()의 dt NaN 방어 + 포탑/넥서스/
   억제기 GLB material clone 분리, 둘 다 위쪽 섹션에 있음). 이 섹션은
   "혹시 같은 종류 문제가 다른 경로로 재발해도 조용히 넘어가지 않고 바로
   잡히게" 만드는 안전장치다.

   - safeMixerUpdate(): mixer.update()를 부르는 모든 곳이 이 함수 하나를
     거치게 한다. dt가 비정상이면 그 프레임만 건너뛰고 경고를 남긴다(에러를
     숨기는 try/catch가 아니라, 애초에 나쁜 값이 mixer 내부로 못 들어가게
     막는 방식). GLB_DEBUG가 켜져 있을 때만 매 호출마다 transform까지
     검증한다 - 평소엔 진짜로 아무 추가 비용이 없다(운영 최적화 유지).
   - validateGLBTransform()/validateGLBMaterial(): NaN/Infinity 여부만
     확인하는 순수 검사 함수. 매 프레임 전수조사하지 않고, 이벤트(포탑
     피격) 시점에만 호출한다.
   - snapshotTurretGLBState()/compareTurretGLBSnapshots(): "포탑을 때리기
     직전" 상태와 "다음 애니메이션 프레임" 상태를 비교해서 정확히 무엇이
     바뀌었는지(visible/opacity/transform/애니메이션 시간) 콘솔에 남긴다.
   ============================================================ */
const GLB_DEBUG = false; // 요청("안고쳐졌어") - 실제 원인을 스택 트레이스로 잡기 위해 이번 빌드는 켜둔 상태로 드립니다. 확인 끝나면 false로 되돌리세요.

// 요청("안고쳐졌어") - 지난 수정(NaN dt 방어 + material clone)이 실제
// 발생 원인을 못 맞췄다는 뜻이다. 정적으로 코드를 더 훑어서 추측하는
// 대신, ".visible이 실제로 false가 되는 순간"을 코드 레벨에서 가로채서
// 어떤 코드가 그랬는지 콜스택으로 바로 잡아낸다 - THREE.Object3D.prototype
// 의 visible을 getter/setter로 감싸서, true→false로 바뀔 때마다 콘솔에
// 스택 트레이스를 남긴다. GLB_DEBUG일 때만 활성화되고, 끄면 prototype을
// 전혀 건드리지 않아 평소 동작/성능에 영향이 없다.
if (GLB_DEBUG && typeof THREE !== 'undefined' && THREE.Object3D && !THREE.Object3D.prototype._visiblePatched) {
  const proto = THREE.Object3D.prototype;
  const store = new WeakMap();
  Object.defineProperty(proto, 'visible', {
    configurable: true,
    get() { return store.has(this) ? store.get(this) : true; },
    set(v) {
      const prev = store.has(this) ? store.get(this) : true;
      if (window.__TRACE_REAL_VISIBLE_TRANSITIONS__ && prev === true && v === false) {
        console.warn(`[VISIBLE true→false] name="${this.name || '(no name)'}" type=${this.type}`, new Error('call stack').stack);
      }
      store.set(this, v);
    },
  });
  THREE.Object3D.prototype._visiblePatched = true;
}
// 위와 같은 원리로 material.opacity가 0 근처로 떨어지는 순간도 잡는다.
if (GLB_DEBUG && typeof THREE !== 'undefined' && THREE.Material && !THREE.Material.prototype._opacityPatched) {
  const matProto = THREE.Material.prototype;
  const opStore = new WeakMap();
  Object.defineProperty(matProto, 'opacity', {
    configurable: true,
    get() { return opStore.has(this) ? opStore.get(this) : 1; },
    set(v) {
      const prev = opStore.has(this) ? opStore.get(this) : 1;
      if (prev > 0.05 && v <= 0.05) {
        console.warn(`[OPACITY→${v}] material.name="${this.name || '(no name)'}" type=${this.type}`, new Error('call stack').stack);
      }
      opStore.set(this, v);
    },
  });
  THREE.Material.prototype._opacityPatched = true;
}

function safeMixerUpdate(mixer, dt, contextLabel) {
  if (!mixer) return;
  if (!isFinite(dt) || dt < 0) {
    console.warn(`[MIXER SAFETY] ${contextLabel || '(unknown)'} - 비정상 dt(${dt}) 감지, 이번 프레임 mixer.update 건너뜀`);
    return;
  }
  // 탭이 백그라운드에 오래 있다 돌아오는 등 극단적으로 큰 dt가 들어오면
  // 애니메이션이 한 번에 몇 초씩 점프해 보일 수 있어 상한을 둔다(NaN
  // 방어와는 별개 - animate()의 0.05 상한이 이미 대부분 걸러내지만,
  // 개별 엔티티의 누적 dt(예: LOD로 건너뛴 프레임 몫)는 그 상한을 우회할
  // 수 있어 여기서 한 번 더 막는다).
  const safeDt = Math.min(dt, 0.5);
  mixer.update(safeDt);
  if (GLB_DEBUG) validateGLBTransform(mixer.getRoot(), contextLabel);
}

function validateGLBTransform(object3D, label) {
  if (!object3D) return true;
  const p = object3D.position, r = object3D.rotation, q = object3D.quaternion, s = object3D.scale;
  const vals = [p.x, p.y, p.z, r.x, r.y, r.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z];
  const bad = vals.some((v) => !isFinite(v));
  if (bad) {
    console.error(`[GLB TRANSFORM CORRUPTED] ${label || '(unknown)'}`, {
      position: p.toArray(), rotation: [r.x, r.y, r.z], quaternion: q.toArray(), scale: s.toArray(), visible: object3D.visible,
    });
  }
  return !bad;
}
function validateGLBMaterial(object3D, label) {
  if (!object3D) return true;
  let ok = true;
  object3D.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m.opacity != null && (!isFinite(m.opacity) || m.opacity < 0 || m.opacity > 1)) {
        console.error(`[GLB MATERIAL ABNORMAL] ${label || '(unknown)'} - opacity=${m.opacity}, transparent=${m.transparent}, depthWrite=${m.depthWrite}, depthTest=${m.depthTest}`);
        ok = false;
      }
    }
  });
  return ok;
}

// 요청 5: "포탑 공격 이벤트를 기준으로 디버깅" - GLB_DEBUG일 때만 실제로
// 스냅샷을 뜬다(평상시 비용 0). applyDamageToTurret() 시작/끝에서 호출.
function snapshotTurretGLBState(turret, label) {
  if (!GLB_DEBUG || !turret || !turret.mesh) return null;
  return {
    label, time: performance.now(),
    visible: turret.mesh.visible,
    position: turret.mesh.position.toArray(),
    scale: turret.mesh.scale.toArray(),
    quaternion: turret.mesh.quaternion.toArray(),
    mixerTime: turret.mixer ? turret.mixer.time : null,
    actionTime: turret.currentAction ? turret.currentAction.time : null,
    actionWeight: turret.currentAction ? turret.currentAction.getEffectiveWeight() : null,
    clipName: turret.currentClipName,
  };
}
function compareTurretGLBSnapshots(before, after, turret) {
  if (!GLB_DEBUG || !before || !after) return;
  const changed = {};
  for (const key of ['visible', 'position', 'scale', 'quaternion', 'mixerTime', 'clipName']) {
    const a = JSON.stringify(before[key]), b = JSON.stringify(after[key]);
    if (a !== b) changed[key] = { before: before[key], after: after[key] };
  }
  if (Object.keys(changed).length) console.log(`[TURRET DEBUG] ${before.label} → ${after.label} 사이 변경됨:`, changed);
  validateGLBTransform(turret.mesh, `turret:${turret.team}:${turret.type}`);
  validateGLBMaterial(turret.mesh, `turret:${turret.team}:${turret.type}`);
}

const STATE = {
  IDLE:'IDLE', MOVE:'MOVE', ATTACK:'ATTACK', Q_CAST:'Q_CAST', W_CAST:'W_CAST',
  E_CAST:'E_CAST', R_CAST:'R_CAST', CHANNEL:'CHANNEL', RECALL:'RECALL',
  DEAD:'DEAD', RESPAWN:'RESPAWN'
};

const Q_COOLDOWN = 4, W_COOLDOWN = 8, E_COOLDOWN = 6, R_COOLDOWN = 20;
const Q_MANA = 15, W_MANA = 20, E_MANA = 15, R_MANA = 50;
const RECALL_DURATION = 4.0;
const RESPAWN_WAIT = 3.0; // (레벨 표가 없을 때의 기본값)
// 83차: 칼바람 나락 부활 대기 시간은 레벨로만 정해진다(PC 위키 Death/ARAM - 3레벨 11초 … 18레벨 40초).
const ARAM_DEATH_TIMER_BY_LEVEL = [0, 10, 10, 11, 13, 15, 17, 19, 21, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40];
const E_COMBO_WINDOW = 1.2;
// 커스텀(사용자 정의 다중 애니메이션 시퀀스) Q/W/E/R용 비용/데미지 테이블.
// 슬롯 이름으로만 조회하는 범용 테이블이라 어떤 챔피언에도 동일하게 적용된다.
const SKILL_COST = {
  Q: { mana: Q_MANA, cd: Q_COOLDOWN },
  W: { mana: W_MANA, cd: W_COOLDOWN },
  E: { mana: E_MANA, cd: E_COOLDOWN },
  R: { mana: R_MANA, cd: R_COOLDOWN },
};
const CUSTOM_SKILL_DAMAGE = { Q: 18, E: 16, R: 60 }; // W는 데미지 대신 버프(subState 'W')
// 요청 1: AnimationSequencePlayer의 Step 전환 Cross Fade 기본 시간. 이미
// crossFadeTo()가 쓰던 기존 기본값(0.15)을 그대로 재사용한다(새 값 발명 안 함).
const DEFAULT_ANIMATION_FADE_TIME = 0.15;
// 대기·이동 ↔ 평타·스킬 전환의 최소 페이드(초) - 원작 수치가 없어 기존 이동 전환 페이드(0.12)와 같게 정한 연출값.
const MIN_LOCOMOTION_ACTION_FADE = 0.12;

/* ============================================================
   0-A0. COMMON COMBAT MATH (요청 3, 5, 7, 9, 15~17, 21)
   ------------------------------------------------------------
   "여기저기서 직접 계산하지 말고 공통 함수를 사용한다"는 원칙에 따라
   이동속도/공격속도/윈드업/사거리/데미지 계산을 전부 여기 한 곳에
   모은다. CharacterController와 더미 AI, ProjectileSystem이 전부
   이 함수들을 통해서만 관련 수치를 얻는다. 모든 시간 값은 초 단위
   dt 기반이며(프레임 독립적), 여기서 만드는 stats 오브젝트의 기본값은
   기존에 쓰이던 MOVE_SPEED/ATTACK_RANGE 상수를 그대로 시드로 사용해
   기존 체감을 유지한다.
   ============================================================ */
function getHorizontalDistance(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  return Math.hypot(dx, dz);
}

/* ============================================================
   RANGE / DISTANCE SYSTEM (LoL 스타일 거리/사거리/범위 판정)
   ------------------------------------------------------------
   요청: "distance = a.position.distanceTo(b.position)" 하나로 모든
   판정을 처리하지 말 것. Center Distance(중심점 간 거리)와 Effective
   Distance(양쪽 충돌 반경을 뺀 실제 거리)를 분리하고, 기본 공격/논타겟
   스킬 Hit Detection이 이미 쓰던 getHorizontalDistance/isInAttackRange/
   findEnemiesInRadius/findFirstInLine을 전부 이 위에서 재구현해서 공통
   로직이 하나로 합쳐지게 한다 - 새 판정 함수를 병렬로 또 만들지 않는다.
   ============================================================ */
// 엔티티(CharacterController | dummy형 오브젝트 | THREE.Object3D | 순수 좌표)에서
// 월드 좌표를 뽑아낸다. 이 프로젝트는 챔피언 루트를 씬에 직접 붙이고
// GLB Bone을 전투 판정에 쓰지 않으므로 parent-relative 오차가 없지만,
// 혹시 Object3D가 넘어오면 getWorldPosition으로 안전하게 처리한다.
function getWorldPosition(entity) {
  if (!entity) return null;
  if (entity.isObject3D) { const v = new THREE.Vector3(); entity.getWorldPosition(v); return v; }
  if (entity.root && entity.root.position) return entity.root.position; // CharacterController
  if (entity.mesh && entity.mesh.position) return entity.mesh.position; // dummy 등 월드 오브젝트
  return entity.position || entity; // 이미 {x,y,z} 좌표
}
// Collision Radius ≠ Mesh Scale. collisionRadius가 명시적으로 없으면
// 기존에 쓰이던 radius 필드(더미의 bodyRadius 등)로 안전하게 폴백한다.
// 180차: 유닛의 추가 체력(기본 체력 밖의 최대 체력). 챔피언은 bonusHealth 칸이 없어 예전 코드(세트·리 신 R)는 늘 0으로 계산했다.
//   챔피언은 최대 체력 계산(character_controller.js recomputeStats)에 더하는 세 값을 합치고, 허수아비처럼 bonusHealth가 있으면 그 값을 쓴다.
function getUnitBonusHealth(u) {
  if (!u) return 0;
  if (typeof u.bonusHealth === 'number') return Math.max(0, u.bonusHealth);
  return Math.max(0, (u.bonusMaxHp || 0) + (u.itemBonusMaxHp || 0) + (u.runeMaxHp || 0));
}
function getCollisionRadius(entity) {
  if (!entity) return 0;
  if (entity.collisionRadius != null) return entity.collisionRadius;
  if (entity.radius != null) return entity.radius;
  return 0;
}

function isGhosted(entity) {
  // GHOST: 공용 유령화(유닛 충돌 무시) - 마스터 이 R, 가렌 E 등. NILAH_GHOST는 닐라 전용 기존 이름.
  return !!entity && (hasStatus(entity, 'NILAH_GHOST') || hasStatus(entity, 'GHOST'));
}
// A. Center Distance - 두 중심점 사이의 실제 3D 거리(높이 포함).
function getCenterDistance(a, b) {
  const pa = getWorldPosition(a), pb = getWorldPosition(b);
  return Math.hypot(pb.x - pa.x, (pb.y || 0) - (pa.y || 0), pb.z - pa.z);
}
// 엔티티 두 개를 받는 수평 거리 버전(기존 getHorizontalDistance(a,b)는
// 순수 좌표 두 개를 받는 저수준 함수라 그대로 두고, 이건 그 위에 얹은
// "엔티티를 바로 넘겨도 되는" 편의 함수다).
function getHorizontalDistanceOf(a, b) { return getHorizontalDistance(getWorldPosition(a), getWorldPosition(b)); }
// B. Edge Distance(Effective Distance) - 양쪽 Collision Radius를 뺀 실제
// "닿는" 거리. 허수아비를 키워도(collisionRadius 증가) 이 함수를 쓰는 모든
// 판정이 자동으로 더 가까운 거리에서부터 닿는 것으로 처리된다.
function getEffectiveDistance(a, b) {
  return Math.max(0, getHorizontalDistanceOf(a, b) - getCollisionRadius(a) - getCollisionRadius(b));
}
// C/E. Cast Range / Ability Range 판정 - "사거리 안에 있는가"(맞았는가와는 별개 개념, 섹션 14).
// 스킬 사거리는 시전자 자신의 collisionRadius를 사거리에 더하지 않는다.
// 실제 범위 탐색(findEnemiesInRadius/isInCone)과 동일하게
// 중심점 거리 <= 월드 사거리 + 대상 반경으로 통일한다.
// 지정 대상 판정과 비지정 범위 탐색이 동일한 위치에서 서로 다른 결과를 내지 않게 한다.
// 학습용 허수아비는 죽지 않고 최대 체력 2%에서 멈춘다. 이미 그 바닥에 있는
// 허수아비를 계속 때리는 것을 "처치"로 치면 처치 보상(가렌 W 스택, 마스터 이
// 쿨감 등)을 무한히 얻을 수 있어, 처치 판정 쪽에서 이 함수로 걸러낸다.
function isFlooredTrainingDummy(target) {
  return !!(target && target.isTrainingDummy && target.hp <= Math.max(1, Math.round((target.maxHp || 0) * 0.02)));
}
function isInRange(source, target, lolRange) {
  if (!source || !target) return false;
  const centerDistance = getHorizontalDistanceOf(source, target);
  return centerDistance <= lolRangeToWorld(lolRange) + getCollisionRadius(target);
}
// 둘 다 받는다. 대상의 collisionRadius만큼 여유를 더 준다(요청 10).
function isInCircle(target, center, radius) {
  const p = getWorldPosition(target);
  const c = getWorldPosition(center) || center;
  return getHorizontalDistance(p, c) <= radius + getCollisionRadius(target);
}
// 94차: 움직이는 원형 판정(연속 판정) - 이번 프레임에 원이 from → to로 쓸고 지나간 영역(캡슐) 안인가. isInCircle과 같은 기준
// (반지름 + 대상 충돌 반경). 빠르게 날아가는 판정(이즈리얼 R·애쉬 R·야스오 회오리)이 낮은 프레임에서 대상을 건너뛰지 않게 한다.
function isInSweptCircle(target, from, to, radius) {
  const p = getWorldPosition(target);
  if (!p) return false;
  const dx = to.x - from.x, dz = to.z - from.z, lenSq = dx * dx + dz * dz;
  let t = lenSq > 1e-12 ? ((p.x - from.x) * dx + (p.z - from.z) * dz) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = from.x + dx * t, cz = from.z + dz * t;
  return Math.hypot(p.x - cx, p.z - cz) <= radius + getCollisionRadius(target);
}
// Cone(부채꼴) 판정 - 거리 AND 각도를 동시에 확인(요청 12).
function isInCone(target, origin, direction, range, angleDeg) {
  const p = getWorldPosition(target);
  const o = getWorldPosition(origin) || origin;
  const dx = p.x - o.x, dz = p.z - o.z;
  const dist = Math.hypot(dx, dz);
  if (dist > range + getCollisionRadius(target)) return false;
  if (dist < 1e-4) return true;
  const toTarget = new THREE.Vector3(dx, 0, dz).normalize();
  const dir = (direction.clone ? direction.clone() : new THREE.Vector3(direction.x, 0, direction.z)).setY(0).normalize();
  const angle = Math.acos(THREE.MathUtils.clamp(dir.dot(toTarget), -1, 1)) * 180 / Math.PI;
  // 45차: 부채꼴 옆 가장자리에 몸이 걸쳐도 맞는다(대상 반경만큼 각도 여유 - 다른 판정처럼 가장자리 기준).
  const r = getCollisionRadius(target);
  const slack = r > 0 ? Math.asin(Math.min(1, r / dist)) * 180 / Math.PI : 0;
  return angle <= angleDeg + slack;
}
// Linear Skillshot 충돌 - 투사체 반경 + 대상 반경(요청 11).
function isProjectileHit(projectilePos, projectileRadius, target) {
  return getHorizontalDistance(projectilePos, getWorldPosition(target)) <= projectileRadius + getCollisionRadius(target);
}
// 세트 W(강펀치) 전용 사다리꼴 판정 - forwardDistance/lateralDistance를
// 분리해서(요청 17/18), 중앙 직선(고정 폭 centerHalfWidth)에 있으면
// 'CENTER', 그 밖이지만 사다리꼴(centerHalfWidth에서 endHalfWidth로
// 선형으로 넓어짐) 안에 있으면 'SIDE', 완전히 밖이면 null을 반환한다.
// 전부 LoL 원본 수치를 받아 내부에서 world로 변환한다 - 호출부는 변환을
//신경 쓸 필요가 없다. 대상의 collisionRadius도 함께 고려한다(요청 17).
// 79차: opts {startHalfWidth, minRange, circleRadius} - 시작 폭과 끝 폭이 다르고(300→620),
// 시전자 뒤 25부터 시작하며, 반경 720 원과 교집합인 최신 판정. 생략하면 예전 방식.
function isPointInsideSettWTrapezoid(target, origin, forward, lolRange, lolCenterHalfWidth, lolEndHalfWidth, opts) {
  opts = opts || {};
  const p = getWorldPosition(target);
  const r = getCollisionRadius(target);
  const range = lolRangeToWorld(lolRange);
  const centerHalfWidth = lolRangeToWorld(lolCenterHalfWidth);
  const endHalfWidth = lolRangeToWorld(lolEndHalfWidth);
  const startHalfWidth = opts.startHalfWidth != null ? lolRangeToWorld(opts.startHalfWidth) : centerHalfWidth;
  const minRange = opts.minRange != null ? lolRangeToWorld(opts.minRange) : 0;
  const dx = p.x - origin.x, dz = p.z - origin.z;
  const forwardDist = dx * forward.x + dz * forward.z; // 전방 투영 거리
  if (forwardDist < minRange - r || forwardDist > range + r) return null; // 사거리 밖
  if (opts.circleRadius != null && Math.hypot(dx, dz) > lolRangeToWorld(opts.circleRadius) + r) return null; // 원 밖
  const lateralDist = Math.abs(dx * -forward.z + dz * forward.x); // 중심선에서 옆으로 벗어난 거리
  const t = Math.max(0, Math.min(1, (forwardDist - minRange) / Math.max(range - minRange, 1e-6)));
  const widthAtDist = startHalfWidth + (endHalfWidth - startHalfWidth) * t; // 사다리꼴 폭(전방 거리에 비례해 넓어짐)
  if (lateralDist > widthAtDist + r) return null; // 사다리꼴 밖
  if (lateralDist <= centerHalfWidth + r) return 'CENTER'; // 중앙 직선(폭 고정) 안
  return 'SIDE';
}
// 논타겟 스킬의 목적지를 최대 사거리로 clamp(요청 8/16). origin/destination
// 모두 좌표 또는 엔티티 둘 다 받는다.
function clampToRange(origin, destination, range) {
  const o = getWorldPosition(origin) || origin;
  const d = getWorldPosition(destination) || destination;
  const dir = new THREE.Vector3(d.x - o.x, 0, d.z - o.z);
  const dist = dir.length();
  if (dist <= range || dist < 1e-6) return new THREE.Vector3(d.x, d.y || 0, d.z);
  dir.normalize();
  return new THREE.Vector3(o.x, o.y || 0, o.z).addScaledVector(dir, range);
}
function getDirection(source, target) {
  const s = getWorldPosition(source), t = getWorldPosition(target);
  const dir = new THREE.Vector3(t.x - s.x, 0, t.z - s.z);
  return dir.lengthSq() > 1e-8 ? dir.normalize() : new THREE.Vector3(0, 0, 1);
}

// 요청 5/13: 사거리 판정 시 공격자 크기도 함께 뺀다(기존엔 target.radius만
// 뺐고 attacker 쪽은 항상 0 취급이었다). attacker.collisionRadius가 아직
// 없는 호출부(월드 오브젝트 등)는 기존과 동일하게 0으로 안전하게 폴백한다.
// 153차: bonusWorld - 이번 판정에만 더하는 사거리(세트 왼손·다리우스 W). 예전엔 호출하는 쪽이 stats.attackRange를 잠깐 늘렸다 되돌렸다.
function isInAttackRange(attacker, target, bonusWorld = 0) {
  if (!attacker || !target) return false;
  // stats.attackRange는 computeChampionStats()에서 이미 LoL→World로 한 번
  // 변환된 값이므로(생성자 기본값 ATTACK_RANGE도 원래부터 world-scale),
  // 여기서는 isInRange()의 LoL 변환을 거치지 않고 Effective Distance와
  // 직접 비교한다 - 이중 변환을 방지한다.
  // 44차: 레넥톤 R 사거리 +25는 recomputeStats()가 이미 stats.attackRange에 넣는다 - 여기서 또 더해 +50이 되던 것을 뺐다.
  return getEffectiveDistance(attacker, target) <= attacker.stats.attackRange + (bonusWorld > 0 ? bonusWorld : 0);
}

// 44차: 원거리 평타 여부 - 원작 기준 기본 사거리 300 초과. 예전엔 world 단위 stats.attackRange(최대 약 5)를 LoL 단위
// 300과 비교해 모든 챔피언이 근접 취급(애쉬·바루스·이즈리얼·아리·벡스 평타가 투사체 없이 즉시 명중, 포탑에 근접 피해,
// 아이템 근접 수치)이었다.
function isRangedAttacker(unit) {
  if (!unit) return false;
  const cd = unit.championId && typeof CHAMPION_DATA !== 'undefined' ? CHAMPION_DATA[unit.championId] : null;
  const lol = cd && cd.stats && cd.stats.range != null ? cd.stats.range : worldDistanceToLol((unit.stats && unit.stats.attackRange) || 0);
  return lol > 300;
}
// 평타 투사체 속도(LoL 단위/초 - 위키 기본 공격 미사일 속도). 목록에 없으면 2000.
const BASIC_ATTACK_MISSILE_SPEED_LOL = { ashe: 2000, varus: 2000, ezreal: 2000, ahri: 1750, vex: 1600, lux: 1600, lissandra: 2200 }; // 181차: 리산드라 2200은 게임 데이터 LissandraBasicAttack // 207차: 럭스 1600(위키 Module:ChampionData missile_speed)
function basicAttackMissileSpeedWorld(unit) {
  return lolRangeToWorld(BASIC_ATTACK_MISSILE_SPEED_LOL[unit && unit.championId] || 2000);
}

// 치명타 의사 난수(PRD, 원작): N번째 시도의 치명타 확률 = C × N(치명타가 나면 N=1로 초기화).
// C는 평균 확률이 표기 확률 p가 되도록 정한 상수 - 연속 치명타/연속 불발이 순수 무작위보다 적다.
const _prdCache = new Map();
function prdConstant(p) {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const key = Math.round(p * 10000);
  if (_prdCache.has(key)) return _prdCache.get(key);
  const avgFromC = (C) => {
    // 기대 시도 횟수 E = Σ n·P(n번째에 처음 성공) → 평균 확률 = 1/E
    let pPrev = 0, sum = 0, notYet = 1;
    for (let n = 1; notYet > 1e-12 && n < 10000; n++) {
      const pn = Math.min(1, C * n);
      const first = notYet * pn;
      sum += n * first;
      notYet *= (1 - pn);
      if (pn >= 1) break;
    }
    return 1 / sum;
  };
  let lo = 0, hi = p;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (avgFromC(mid) < p) lo = mid; else hi = mid; }
  const C = (lo + hi) / 2;
  _prdCache.set(key, C);
  return C;
}
function applyMoveSpeedSoftCap(ms) {
  if (ms > 490) return 415 + (490 - 415) * 0.8 + (ms - 490) * 0.5;
  if (ms > 415) return 415 + (ms - 415) * 0.8;
  if (ms < 220) return 220 - (220 - ms) * 0.5;
  return ms;
}
// 방어력/마법 저항력 → 피해 배율(원작): 0 이상이면 100/(100+저항), 음수면 2 - 100/(100-저항).
function resistDamageMultiplier(resist) {
  return resist >= 0 ? 100 / (100 + resist) : 2 - 100 / (100 - resist);
}
function getFinalMoveSpeed(stats) {
  let speed = stats.baseMoveSpeed + stats.flatMoveSpeedBonus;
  speed *= 1 + stats.percentMoveSpeedBonus;
  speed *= 1 - Math.min(1, Math.max(0, stats.slowPercent));
  speed *= stats.moveSpeedMultiplier;
  // 이동 속도 소프트캡(원작, LoL 단위): 415 초과분 80%, 490 초과분 50%만 적용, 220 미만은
  // 220과의 차이의 50%만 깎인다. 버그 수정: 예전엔 단순 상/하한만 있어 이속 버프가 무한히 선형으로 쌓였다.
  speed = lolRangeToWorld(applyMoveSpeedSoftCap(worldDistanceToLol(speed)));
  speed = Math.max(stats.minMoveSpeed, speed);
  speed = Math.min(stats.maxMoveSpeed, speed);
  return speed;
}

function getFinalAttackSpeed(stats) {
  // 원작(PC 위키 Attack speed): 총 공속 = 기본 공속 + 추가 공속 × 공속 계수(attackSpeedRatio).
  // 공속 계수는 보통 기본 공속과 같지만 챔피언마다 다를 수 있다(노틸러스 0.612, 야스오 0.67).
  const ratio = stats.attackSpeedRatio || stats.baseAttackSpeed;
  let as = (stats.baseAttackSpeed + ratio * ((stats.levelBonusAttackSpeed || 0) + stats.bonusAttackSpeedPercent)) * stats.attackSpeedMultiplier;
  as = Math.max(stats.minAttackSpeed, Math.min(stats.maxAttackSpeed, as));
  return as;
}
function getAttackInterval(stats) { return 1 / getFinalAttackSpeed(stats); }
// 평타 선딜레이(PC 위키 Attack speed): 선딜 = 기본 선딜 + 보정치 × (현재 공격 시간 × 선딜% − 기본 선딜).
// 기본 선딜 = 선딜% / 기본 공속. 보정치(windupModifier)는 기본 1(가렌/다리우스 0.5 - 공속이 올라도
// 선딜이 덜 줄어든다). 선딜%는 챔피언마다 다르다(대부분 15~30%). 버그 수정: 예전엔 모든 챔피언
// 40% 고정이라 평타가 원작보다 훨씬 늦게 나갔다.
function getWindupDuration(stats) {
  const pct = stats.windupPercent;
  const baseWindup = pct / (stats.baseAttackSpeed || 1);
  const mod = stats.windupModifier == null ? 1 : stats.windupModifier;
  return baseWindup + mod * (getAttackInterval(stats) * pct - baseWindup);
}
function getRecoveryDuration(stats) { return Math.max(0, getAttackInterval(stats) - getWindupDuration(stats)); }

const DAMAGE_TYPE = { PHYSICAL: 'PHYSICAL', MAGICAL: 'MAGICAL', TRUE: 'TRUE' };

// 피해 공격자 결정 - `source`를 넘기지 않은 호출(대부분의 챔피언 스킬)은
// 이 데모의 유일한 챔피언 피해원인 플레이어(전역 controller)로 대체한다.
// 단, 대상이 플레이어 자신이면 절대 대체하지 않는다: 미니언/포탑/우물이
// 플레이어를 때릴 때 source가 없으면 플레이어가 "자기 자신을 공격한
// 것"으로 처리돼, 자신의 흡혈·관통력·치명타 피해·피해 증폭이 자기가
// "받는" 피해에 적용되는 버그가 있었다.
function resolveDamageSource(source, target) {
  if (source) return source;
  const actor = combatPerspective(); // 95차: 적 챔피언 봇의 스킬이면 봇(예전엔 항상 플레이어로 잡혀 봇 피해가 플레이어 것이 됐다)
  if (!actor || target === actor) return null;
  return actor;
}
// 95차: 적 챔피언 봇 목록(world/enemy_bot.js가 채운다) - 메인 루프가 그 파일보다 먼저 시작하므로 여기서 만든다.
const enemyBots = [];
// 192차: 오공 분신(W) 유닛 - 적이 대상으로 잡고 때릴 수 있다(wukong.js). 적 대상 목록·적 봇·미니언·포탑·시야·온라인 식별자가 이 목록을 본다.
const wukongCloneUnits = [];
function liveWukongClones() { return wukongCloneUnits.filter((u) => u && u.hp > 0 && u.mesh && u.mesh.parent); }
// 95차: 지금 판정하는 쪽 - 적 챔피언 봇이 행동 중이면 그 봇(00_game_clock.js의 전투 행위자), 아니면 플레이어(전역 controller).
function combatPerspective() {
  const a = typeof __combatActor !== 'undefined' ? __combatActor : null;
  if (a) return a;
  return typeof controller !== 'undefined' ? controller : null;
}
// 95차: 플레이어 외 챔피언(적 봇)이 행동 중인가 - 플레이어 화면(HUD·대상 표시·알림)을 건드리지 않게 할 때 쓴다.
function isBotActing() {
  const a = typeof __combatActor !== 'undefined' ? __combatActor : null;
  return !!(a && a.isBot);
}
// 95차: 전장의 모든 챔피언(플레이어 + 적 챔피언 봇). 죽은 챔피언도 들어 있다 - 쓰는 쪽이 생존을 본다.
function listChampionUnits() {
  const out = [];
  if (typeof controller !== 'undefined' && controller) out.push(controller);
  if (typeof enemyBots !== 'undefined') for (const b of enemyBots) if (b) out.push(b);
  return out;
}
function isChampionAlive(c) { return !!(c && c.hp > 0 && c.state !== STATE.DEAD && c.state !== STATE.RESPAWN); }

// 요청 16: 방어력/마법저항 공식 100/(100+armor). TRUE 데미지는 저항 무시.
// 요청 17: 치명타는 호출부(Release 시점)에서 이미 확정되어 isCritical로
// 넘어온다 - 여기서 다시 굴리지 않는다(같은 공격 인스턴스의 결과가 명중
// 시점에 바뀌면 안 되므로).
function calculateDamage({ rawDamage, damageType = DAMAGE_TYPE.PHYSICAL, isCritical = false, critMultiplier = 1, target, source, armorPenPercent, magicPenPercent = 0, bonusArmorIgnorePercent = 0, isBasicAttack = false, isStatusTick = false, isUltimate = false, isItemEffect = false }) {
  // 무한의 대검(치명타 피해량 +30%) - 각 챔피언 스킬이 저마다 다른
  // critMultiplier를 넘기므로(공용 필드가 아님), 공격자의 아이템 보너스를
  // 여기서 한 곳에서 더해 넣는다 - 치명타가 아니면 critMultiplier 자체가
  // 안 쓰이므로 영향이 없다.
  const critAtk = resolveDamageSource(source, target);
  const critBonus = (critAtk && critAtk.itemBonusCritDamagePercent) || 0;
  // 83차: 치명타 피해 보정(요네 ×0.9 등)은 기본 배율 + 대검 보너스 "합계"에 곱한다. critMultiplier는 이미 보정이 들어간
  // 값(요네 1.575)이라 보정 전 값으로 되돌린 뒤 더하고 다시 곱한다.
  const critMod = (critAtk && critAtk.stats && critAtk.stats.critDamageModifier) || 1;
  const critTotal = critMod !== 1 ? (critMultiplier / critMod + critBonus) * critMod : critMultiplier + critBonus;
  let dmg = Math.max(0, rawDamage) * (isCritical ? Math.max(1, critTotal) : 1);
  // 91차: 적중 효과를 줄여서 적용하는 스킬(마스터 이 Q 75%) - 그 스킬이 부른 아이템 적중 효과 피해에만 곱한다.
  if (isItemEffect && critAtk && critAtk._itemOnHitEffectiveness != null) dmg *= critAtk._itemOnHitEffectiveness;
  if (damageType === DAMAGE_TYPE.PHYSICAL) {
    let armor = (target && (target.armor ?? target.stats?.armor)) || 0;
    // 83차: 원작 순서 - 방어력 감소(고정 → %) → 방어구 관통력(%) → 추가 방어구 관통(%, 추가 방어력 몫에만) → 물리 관통력(고정).
    // % 감소·% 관통은 방어력이 양수일 때만 적용된다(음수 방어력에 % 감소를 곱하면 오히려 0 쪽으로 올라가던 버그).
    const baseArmor0 = target ? (target.baseArmor ?? target.stats?.baseArmor ?? armor) : armor;
    const bonusShare = armor > 0 ? Math.max(0, Math.min(1, (armor - baseArmor0) / armor)) : 0; // 현재 방어력 중 추가 방어력 비율
    if (typeof getArmorShredFlat === 'function') armor -= getArmorShredFlat(target); // 고정 방어력 감소(음수로도 내려감)
    // 기획안 8절 ARMOR_SHRED(예: 가렌 E 6회 피격 시 방어력 25% 감소) 반영.
    if (armor > 0 && typeof getArmorShredPercent === 'function') armor *= (1 - getArmorShredPercent(target));
    const atkP = resolveDamageSource(source, target);
    // 벼락폭풍검(창공)의 "4초간 물리 관통력 획득"은 영구 스탯(itemBonusArmorPenFlat)과 별개의 임시 버프(itemTempArmorPenFlat).
    const flatArmorPen = ((atkP && atkP.itemBonusArmorPenFlat) || 0) + ((atkP && atkP.itemTempArmorPenFlat) || 0);
    // 91차: % 방어구 관통(다리우스 E 패시브·닐라 Q 패시브)은 공격자 능력치라 넘기지 않은 피해(출혈 등 지속 피해 틱)에도
    // 공격 챔피언의 값을 쓴다. 예전엔 출혈 틱에 관통이 빠졌다. 0을 직접 넘긴 경우(억제기)는 그대로 0.
    if (armorPenPercent === undefined) armorPenPercent = (atkP && typeof atkP.championId === 'string' && atkP.armorPenPercent) || 0;
    if (armor > 0) armor *= (1 - Math.max(0, Math.min(1, armorPenPercent))); // 다리우스 E 패시브 방어구 관통 등
    // 경계(빛과 어둠 - 어둠)의 임시 방어구 관통력(최대 30%) - 영구 곱연산 필드와 별개로 곱한다.
    if (armor > 0 && atkP && atkP.itemTempArmorPenPercent > 0) armor *= (1 - Math.max(0, Math.min(1, atkP.itemTempArmorPenPercent)));
    // 아이템 패시브(최후의 속삭임 - 방어구 관통력) - 영구 곱연산.
    if (armor > 0 && atkP && atkP.itemBonusArmorPenMultiplier < 1) armor *= atkP.itemBonusArmorPenMultiplier;
    // 추가 방어구 관통(야스오 R 등) - % 감소·% 관통 뒤 남은 방어력 중 "추가 방어력 몫"에만 적용(83차, 예전엔 맨 앞에 적용).
    if (armor > 0 && bonusArmorIgnorePercent > 0) armor -= armor * bonusShare * Math.min(1, bonusArmorIgnorePercent);
    armor = armor > 0 ? Math.max(0, armor - flatArmorPen) : armor; // 고정 관통은 맨 마지막(관통으로는 0 아래로 못 내림)
    dmg *= resistDamageMultiplier(armor);
  } else if (damageType === DAMAGE_TYPE.MAGICAL) {
    // 버그 수정: 지금까지 MAGICAL 분기에는 관통력을 반영할 파라미터 자체가
    // 없었다 - 모데카이저 E 패시브("마법 관통력을 얻습니다")가 magicPenPercent를
    // 세팅만 하고 실제로 아무 데도 쓰이지 않아 완전히 무효과였다. PHYSICAL의
    // armorPenPercent와 동일한 방식으로 마법저항력에 반영한다.
    let mr = (target && (target.magicResist ?? target.stats?.magicResist)) || 0;
    // 아이템 패시브(악의 "증오안개" - 마법 저항력 10 감소, MR_SHRED 상태이상) -
    // ARMOR_SHRED(칠흑의양날도끼)와 동일한 자리(관통 적용 전)에서 먼저 깎는다.
    // 고정 감소는 원작처럼 마법 저항력을 음수로도 만들 수 있다(관통과 달리). 예전엔 0에서 멈췄다.
    if (typeof getMrShredFlat === 'function') mr = mr - getMrShredFlat(target);
    // 아이템 패시브(마법사의 신발 - 고정 마법 관통력) - 원작 순서대로 마법 저항력
    // 감소 → % 마법 관통 → 고정 마법 관통(맨 마지막)으로 적용한다. `source`가
    // 없는 호출(대부분의 스킬 피해 호출)은 흡혈/영광 처치 훅과 동일한
    // 이유로 전역 `controller`(이 데모의 유일한 챔피언 피해원)로 대체한다.
    const atk = resolveDamageSource(source, target);
    const flatMagicPen = (atk && atk.itemBonusMagicPenFlat) || 0;
    // (고정 마법 관통은 아래 % 관통 뒤에 적용 - 원작 순서)
    // 경계(빛과 어둠 - 어둠)의 임시 마법 관통력(최대 30%) - PHYSICAL 분기의
    // itemTempArmorPenPercent와 동일한 자리.
    const tempMagicPenPercent = (atk && atk.itemTempMagicPenPercent) || 0;
    // 아이템 패시브(역병의 보석/공허의지팡이 - 퍼센트 마법 관통력) - 최후의
    // 속삭임(itemBonusArmorPenMultiplier)과 동일한 자리/원칙의 영구 곱연산 관통력.
    const itemMagicPenMultiplier = (atk && atk.itemBonusMagicPenMultiplier < 1) ? atk.itemBonusMagicPenMultiplier : 1;
    // % 관통/고정 관통은 저항이 양수일 때만 적용되고 0 아래로 내리지 못한다.
    const effectiveMr = mr > 0 ? Math.max(0, mr * (1 - Math.max(0, Math.min(1, magicPenPercent))) * (1 - Math.max(0, Math.min(1, tempMagicPenPercent))) * itemMagicPenMultiplier - flatMagicPen) : mr;
    dmg *= resistDamageMultiplier(effectiveMr);
  }
  // TRUE: 방어 수치를 그대로 무시
  dmg = Math.max(0, dmg);
  // 피해 감소(DAMAGE_REDUCTION / 마법 피해 감소): 피격 처리 함수(takeDamage)가 있는 대상은
  // 그쪽에서 한 번만 적용한다. 버그 수정: 예전엔 여기서도 마법 피해 감소를 곱해, 플레이어가
  // 받는 마법 피해에 감소가 두 번 들어갔다(가렌 W 30%가 마법 피해엔 51%처럼 작동). 반대로
  // takeDamage가 없는 대상(허수아비)은 물리/고정 피해에 피해 감소가 아예 적용되지 않았다.
  if (target && typeof target.takeDamage !== 'function') {
    let red = typeof getDamageReductionPercent === 'function' ? getDamageReductionPercent(target, source) : 0;
    if (damageType === DAMAGE_TYPE.MAGICAL && typeof getMagicDamageReductionPercent === 'function') red = getMagicDamageReductionPercent(target, source);
    dmg *= 1 - Math.max(0, Math.min(1, red));
  }
  // 아이템 패시브(쇼진의창 "집중된 의지" - 스택당 피해량 증폭) - 실제
  // LoL처럼 모든 피해 계산이 끝난 뒤 최종 피해에 곱하는 증폭으로 적용한다.
  // 원문대로 "챔피언 스킬과 기본 지속 효과 피해량"만 증폭한다 - 기본
  // 공격(isBasicAttack)은 제외한다.
  const ampSource = resolveDamageSource(source, target);
  if (!isBasicAttack && ampSource && ampSource.itemSpellDamageAmpPercent > 0) dmg *= (1 + ampSource.itemSpellDamageAmpPercent);
  // 아이템 패시브(피의 노래 "약점 노출" - 대상이 받는 피해량 증가) - 공격자
  // 기준 증폭(itemSpellDamageAmpPercent, 위)과 반대로 "대상"이 받는 모든
  // 피해(물리/마법/고정 전부)에 적용되는 VULNERABLE 상태이상이다.
  if (typeof getVulnerablePercent === 'function') dmg *= (1 + getVulnerablePercent(target));
  // 71차: 심연의 가면(받는 마법 피해 증가), 실체화 장비(강화 중 스킬 피해 증가)
  if (damageType === DAMAGE_TYPE.MAGICAL && typeof getMagicVulnerablePercent === 'function') dmg *= (1 + getMagicVulnerablePercent(target));
  if (typeof getItemExtraOutgoingAmp === 'function') dmg *= (1 + getItemExtraOutgoingAmp(ampSource, isBasicAttack));
  if (typeof riftOutgoingAmp === 'function') dmg *= (1 + riftOutgoingAmp(ampSource)); // 253차: 화학공학 드래곤 영혼
  // 36차: 소환사 주문 탈진 - 탈진에 걸린 공격자가 입히는 모든 피해 감소(summoner_spells.js).
  if (typeof getOutgoingDamageReductionPercent === 'function') dmg *= 1 - getOutgoingDamageReductionPercent(ampSource);
  // 83차: 칼바람 나락 규칙(챔피언 → 챔피언 피해에만).
  if (typeof isAramRulesActive === 'function' && isAramRulesActive() && ampSource && target && ampSource !== target && (ampSource.isChampion || typeof ampSource.championId === 'string') && target.isChampion) {
    // (1) 챔피언별 밸런스 보정 - 26.15부터 스킬·평타·아이템 피해 모두에 적용.
    if (typeof getAramBalance === 'function') {
      const bs = getAramBalance(ampSource), bt = getAramBalance(target);
      if (bs && bs.dmgDealt) dmg *= 1 + bs.dmgDealt;
      if (bt && bt.dmgTaken) dmg *= 1 + bt.dmgTaken;
    }
    // (2) 칼바람 오라 - 1000보다 먼 적 챔피언에게 받는 피해 15%(1000)~30%(2000) 감소. 지속 피해·궁극기는 제외.
    if (!isStatusTick && !isUltimate && typeof getWorldPosition === 'function') {
      const ps = getWorldPosition(ampSource), pt = getWorldPosition(target);
      if (ps && pt) {
        const dLol = worldDistanceToLol(getHorizontalDistance(ps, pt));
        if (dLol > 1000) dmg *= 1 - (0.15 + 0.15 * Math.min(1, (dLol - 1000) / 1000));
      }
    }
  }
  return dmg;
}

// 데미지 적용 공통 진입점: CharacterController(플레이어)든 더미든 동일하게
// 이 함수 하나로 처리한다. 플레이어는 takeDamage()가, 더미는 damageEnemy()가
// 실제 HP 차감을 담당하고, 이 함수는 그 앞단의 "얼마나 깎일지" 계산만 맡는다.
function canDamageStructuresWith(result) {
  if (!result) return false;
  if (result.isBasicAttack || result.canDamageStructures || result.isItemEffect) return true;
  const src = result.source;
  if (src && typeof src.championId !== 'string' && !src.isChampion) return true; // 포탑·미니언 등 챔피언이 아닌 공격자
  return false;
}
function applyDamage(target, result) {
  if (!target) return 0;
  if (target.isJunglePlant) return 0; // 254차: 식물은 스킬·피해를 받지 않는다(Special_UntargetableBySpells) - 기본 공격만 junglePlantHit()
  if (target.isWard) return 0; // 32차: 와드는 스킬 피해를 받지 않는다 - 기본 공격만 wardSystem.hitWard()로 체력 1씩(원작)
  // 요청 문서 20절(챔피언↔미니언/구조물 상호작용) - 미니언/포탑/억제기/
  // 넥서스는 각자 전용 피해 처리 함수를 갖고 있다(방패/이중갑옷/요새화,
  // 골드·경험치·사망 처리 등이 챔피언 피해와 다르게 갈라져 있음). 모든
  // 스킬이 결국 applyDamage() 하나를 공용 진입점으로 거치므로, 여기서
  // 대상 종류만 보고 전용 함수로 넘겨주면 지금까지 만든 모든 챔피언의
  // 모든 스킬(직선/범위/AOE)에 새 대상 종류가 자동으로 적용된다 - 개별
  // 스킬 코드를 하나도 건드릴 필요가 없다(요청 20-C와 동일한 원칙).
  if (target.isJungleMonster) return applyDamageToJungleMonster(target, result); // 248차: 협곡 정글 몬스터
  if (target.isMinion) return applyDamageToMinion(target, result, true); // applyDamage()는 항상 챔피언(플레이어) 스킬/공격 경로에서만 호출됨
  // 59차: 원작처럼 챔피언 스킬 피해는 구조물(포탑·억제기·넥서스)에 들어가지 않는다 - 기본 공격(과 그 적중 효과)만 들어간다.
  // 예전엔 범위 스킬이 전부 이 공용 진입점을 거쳐 포탑까지 깎았다. 예외는 피해 정보에 canDamageStructures를 붙인 효과
  // (람머스 R처럼 원작에서도 구조물을 치는 스킬, 기본 공격에 붙는 마스터 이 E 고정 피해 등)와 아이템 효과, 챔피언이 아닌
  // 공격자(포탑·미니언)다.
  if ((target.isTurret || target.isInhibitor || target.isNexus) && !canDamageStructuresWith(result)) return 0;
  if (target.isTurret) {
    const turretDmgSource = resolveDamageSource(result.source, target);
    const turretFinalDmg = applyDamageToTurret(target, result, { source: turretDmgSource });
    // 마법의 영약("챔피언이나 포탑에 피해를 입히면 25의 추가 고정 피해") -
    // 포탑 전용 좁은 훅(itemOnDamageDealtToTurret)만 호출한다. 기존
    // itemOnDamageDealt()(그리버스/카탈리스트/운명의 재/여신의 눈물)를
    // 그대로 포탑에도 열면 "포탑 대상"을 전혀 고려하지 않고 만들어진 그
    // 효과들이 의도치 않게 영향을 받을 위험이 있어(예: target.isMinion이
    // false인 포탑에 운명의 재 챔피언 등급 발화가 그대로 걸리는 등), 이미
    // 검증된 기존 훅은 건드리지 않고 이번에 필요한 효과 하나만 분리했다.
    if (typeof itemOnDamageDealtToTurret === 'function' && turretDmgSource && typeof turretDmgSource.championId === 'string') {
      itemOnDamageDealtToTurret(turretDmgSource, target, turretFinalDmg);
    }
    if (typeof riftOnStructureDamaged === 'function' && turretFinalDmg > 0) riftOnStructureDamaged(turretDmgSource, target, result); // 253차: 공허의 손길
    return turretFinalDmg;
  }
  if (target.isInhibitor) return applyDamageToInhibitor(target, result);
  if (target.isNexus) return applyDamageToNexus(target, result);
  // 90차(QA): 비대상 상태이거나 죽은 대상은 피해를 받지 않는다 - 예전엔 takeDamage가 막아도 그 전에 "마지막으로 받은 피해"·
  // "피해 받은 시각"(워모그 등 비전투 타이머)과 공격자의 흡혈·아이템 효과가 먼저 처리됐다. 이미 걸린 지속 피해(점화 등)는 원작처럼 계속 들어간다.
  if ((target.isUntargetable && !result.isStatusTick) || (typeof target.takeDamage === 'function' && typeof STATE !== 'undefined' && target.state === STATE.DEAD)) return 0;
  if (typeof shenRefugeBlocks === 'function' && shenRefugeBlocks(target, result)) return 0; // 105차: 쉔 W(영혼의 피난처) 안의 아군은 기본 공격을 막는다
  if (typeof gwenMistBlocksDamage === 'function' && gwenMistBlocksDamage(target, result)) return 0; // 107차: 그웬 W 안개 안의 그웬은 안개 밖 적(포탑 제외)의 피해를 받지 않는다
  const finalDmg = calculateDamage({ ...result, target });
  target._lastDamageTakenAmount = finalDmg;
  // 워모그의 갑옷(워모그의 심장) - "챔피언이 아닌 대상에게는 3초"처럼
  // 공격자 종류와 무관하게 "피해를 받은 적 없는 시간"이 필요한 효과를
  // 위한 범용 타임스탬프(챔피언 전용인 _itemLastTookChampionDamageAt과
  // 별개 - 미니언/몬스터 등 비챔피언 공격자에게 맞았을 때도 갱신된다).
  if (typeof target._itemLastTookAnyDamageAt !== 'undefined') target._itemLastTookAnyDamageAt = performance.now();
  // 아이템 패시브 공용 훅(item_system.js) - 모든 피해 흡혈(도란의 검/활),
  // "챔피언에게 피해를 입힌/입은 시각" 타임스탬프(도란의 반지/방패), 마나순환
  // (여신의 눈물)은 구조물이 아닌 챔피언/더미 피해 경로에서만 다룬다.
  // 버그 수정: `result.source`는 야스우/바루스/이즈리얼/아리/애쉬/요네 정도만
  // 채워 넣고(가렌/다리우스/렉사이 등 대부분의 챔피언 스킬 피해 호출은
  // `source`를 넘기지 않음 - 기본 공격 `attackResult`도 마찬가지) 나머지는
  // 전부 undefined라서, 그 챔피언들로는 흡혈 아이템이 전혀 발동하지 않는
  // 상태였다. 이 데모는 애초에 "조작 중인 플레이어 하나만 챔피언/더미에
  // 피해를 줄 수 있는" 구조(적 AI가 챔피언을 공격하는 기능 자체가 없음)이므로,
  // `result.source`가 없으면 전역 `controller`(플레이어 자신)로 안전하게
  // 대체한다(미니언 경로의 `applyDamageToMinion()`이 이미 쓰던 것과 동일한
  // 원칙 - killMinion()의 전역 controller 참조 참고).
  const dmgSource = resolveDamageSource(result.source, target);
  // 59차 도움 요청: 적 챔피언이 아군 챔피언(허수아비 포함)에게 피해를 주면 근처 포탑·미니언이 그 챔피언을 노린다.
  // 192차: 오공 분신(isWukongClone)은 대상 지정상 챔피언이지만 실제 챔피언이 아니다 - 도움 요청·처치 관여·처치 효과를 일으키지 않는다.
  if (target.isChampion && !target.isWukongClone && dmgSource && dmgSource !== target && (dmgSource.isChampion || typeof dmgSource.championId === 'string')
      && typeof notifyChampionAttackedChampion === 'function') notifyChampionAttackedChampion(dmgSource, target);
  if (target.isChampion && !target.isWukongClone && typeof recordChampionContribution === 'function') recordChampionContribution(target, dmgSource); // 95차: 처치·어시스트 관여
  // 83차: 흡혈은 대상의 피해 감소까지 적용된 피해(보호막 흡수 전) 기준. takeDamage가 있는 대상(플레이어)은 피해 감소를
  // takeDamage 안에서 곱하므로 여기서 같은 비율로 맞춘다(예전엔 감소 전 피해로 흡혈해 과다 회복).
  let vampBase = finalDmg;
  if (typeof target.takeDamage === 'function') {
    const dt0 = result.damageType || DAMAGE_TYPE.PHYSICAL;
    const red = dt0 === DAMAGE_TYPE.MAGICAL ? (typeof getMagicDamageReductionPercent === 'function' ? getMagicDamageReductionPercent(target, result.source) : 0) : (typeof getDamageReductionPercent === 'function' ? getDamageReductionPercent(target, result.source) : 0);
    vampBase = finalDmg * (1 - Math.max(0, Math.min(1, red)));
  }
  if (dmgSource && typeof dmgSource.championId === 'string') {
    if (typeof applyItemVamp === 'function') applyItemVamp(dmgSource, vampBase, { target, isStatusTick: !!result.isStatusTick, isAoE: !!result.isAoE, isPet: !!result.isPet });
    const dealtDamageType = result.damageType || DAMAGE_TYPE.PHYSICAL; // calculateDamage()의 기본값과 동일하게 맞춘다
    if (typeof applyItemPhysicalVamp === 'function') applyItemPhysicalVamp(dmgSource, vampBase, dealtDamageType, !!result.isBasicAttack);
    if (target.isChampion) dmgSource._itemLastDealtChampionDamageAt = performance.now();
    if (typeof target._itemLastTookChampionDamageAt !== 'undefined') target._itemLastTookChampionDamageAt = performance.now();
    if (typeof itemOnDamageDealt === 'function') itemOnDamageDealt(dmgSource, target, vampBase, dealtDamageType, { isBasicAttack: !!result.isBasicAttack, isStatusTick: !!result.isStatusTick, isItemEffect: !!result.isItemEffect, isAbility: result.isAbility, isOnHitBonus: !!result.isOnHitBonus });
  }
  // 83차: 처치(처형) 판정은 피해를 "실제로 적용한 뒤"에 한다 - 예전엔 적용 전 hp <= 피해로 판정해, 보호막·피해 감소·수호 천사
  // 때문에 살아남아도 처치 효과(아리 패시브·암흑의 인장·가렌 W·바루스)가 발동했다. 학습용 허수아비는 죽지 않고 2% 바닥에
  // 멈추므로 "이번 타격으로 처음 바닥에 닿은 경우"를 처치로 친다(바닥에서 계속 때려도 새 처치가 아니다).
  const hpBefore = target.hp, wasFloored = isFlooredTrainingDummy(target);
  // 피해 출처 메타(스킬/평타/도트 틱) - 무효화(주문 방어막)처럼 "스킬만" 반응해야 하는 피격 효과가 쓰도록 takeDamage()에 넘긴다.
  if (typeof target.takeDamage === 'function') target.takeDamage(finalDmg, result.source || null, result.damageType || DAMAGE_TYPE.PHYSICAL, { isBasicAttack: !!result.isBasicAttack, isStatusTick: !!result.isStatusTick, isItemEffect: !!result.isItemEffect, isAbility: result.isAbility, isCritical: !!result.isCritical });
  else damageEnemy(target, finalDmg, result);
  if (typeof _evDamage === 'function') _evDamage(dmgSource, target, finalDmg, result); // 93차: 게임 이벤트(보호막 흡수 전 피해, 적용 뒤 체력)
  if (typeof leesinOmnivampOnDamage === 'function') leesinOmnivampOnDamage(dmgSource, target, vampBase, result); // 94차: 리 신 W2 모든 피해 흡혈
  if (typeof aatroxOnDamageDealt === 'function') aatroxOnDamageDealt(dmgSource, target, vampBase, result); // 107차: 아트록스 E 기본 지속(챔피언 피해 회복)
  const lethal = hpBefore > 0 && (target.hp <= 0 || (target.isTrainingDummy && !wasFloored && isFlooredTrainingDummy(target) && finalDmg >= hpBefore));
  if (lethal && !target.isWukongClone) {
    markExecute(target, finalDmg);
    // 아리 패시브(정기 흡수) 챔피언 처치 관여 회복 + R 재사용 횟수 회복.
    if (result.source && result.source.championId === 'ahri' && typeof result.source._ahriOnChampionTakedown === 'function') result.source._ahriOnChampionTakedown(target);
    // 암흑의 인장(영광) - 챔피언 처치 관여 시 중첩.
    if (dmgSource && typeof itemOnChampionTakedown === 'function') itemOnChampionTakedown(dmgSource);
    // 가렌 W(용기) 패시브 - 처치 시 방어력/마법 저항력 영구 증가(미니언 처치는 killMinion에서).
    if (dmgSource && dmgSource.championId === 'garen' && typeof dmgSource._garenOnTakedown === 'function') dmgSource._garenOnTakedown();
    // 바루스 패시브(살아있는 복수) - 챔피언 처치 관여(미니언 처치는 killMinion에서).
    if (target.isChampion && dmgSource && dmgSource.championId === 'varus' && typeof dmgSource._varusOnKill === 'function') dmgSource._varusOnKill(target, true);
  }
  return finalDmg;
}
// 처형 판정 시 콘솔 로그 + 화면 시각 효과(네임플레이트 붉은 섬광). 새
// UI 시스템을 만들지 않고 기존 labelDiv에 CSS 클래스만 잠깐 붙인다.
function markExecute(target, dmg) {
  console.log(`[EXECUTE] ${unitLabel(target)} 처형 판정 - 피해량 ${dmg.toFixed(1)} (남은 체력 ${Math.max(0, target.hp).toFixed(1)} 이하)`);
  if (target.labelDiv) {
    target.labelDiv.classList.add('executeFlash');
    setTimeout(() => { if (target.labelDiv) target.labelDiv.classList.remove('executeFlash'); }, 600);
  }
}
// 처형 가능 구간(요청): 대상 체력이 낮아 "지금 큰 스킬 한 방이면 죽는다"는
// 것을 화면에서 미리 확인할 수 있게, 일반적인 LoL 처형기 발동 구간(약
// 20~25%)에 맞춰 HP 바 위에 기준선을 표시한다. 실제 판정에 쓰이는 값이
// 아니라 순수 시각적 보조선이다(요청 12/13과 동일한 원칙 - 새 판정을
// 만들지 않고 기존 hp/maxHp만 읽어서 그린다).
const EXECUTE_ZONE_PERCENT = 25;

// 83차: 챔피언 크기 효과 통합. 원작처럼 크기 효과는 서로 "더해진다"(예: 강철심장 +12%와 모데카이저 R +10% → +22%).
// 예전엔 강철심장·레넥톤 R·모데카이저 R이 각자 root.scale을 덮어써서 겹치면 하나가 사라졌다.
// key별 배율(1 = 효과 없음)을 모아 scaleWrapper(모델)만 키우고, 체력바 높이는 머리 위 여유(약 0.5)를 뺀 키만큼 비례해 올린다.
function setUnitSizeMod(ctrl, key, mul) {
  if (!ctrl) return;
  if (!ctrl._sizeMods) ctrl._sizeMods = {};
  if (mul == null || Math.abs(mul - 1) < 1e-6) delete ctrl._sizeMods[key];
  else ctrl._sizeMods[key] = mul;
  applyUnitSize(ctrl);
}
function getUnitSizeTotal(ctrl) {
  let total = 1;
  const mods = (ctrl && ctrl._sizeMods) || {};
  for (const k in mods) total += mods[k] - 1;
  return Math.max(0.1, total);
}
function applyUnitSize(ctrl) {
  const total = getUnitSizeTotal(ctrl);
  ctrl._sizeScale = total;
  const wrapper = ctrl._scaleWrapper || (ctrl.model && ctrl.model.parent);
  if (wrapper && wrapper.scale && typeof championBaseScaleMultiplier !== 'undefined') {
    wrapper.scale.setScalar(championBaseScaleMultiplier * (typeof modelScaleMultiplier !== 'undefined' ? modelScaleMultiplier : 1) * total);
  }
  if (ctrl.root && ctrl.root.scale && ctrl.root.scale.x !== 1) ctrl.root.scale.setScalar(1); // 예전 방식(root 배율)의 흔적 정리
  if (ctrl._hpLabel3d && ctrl._hpLabelBaseY != null) {
    const gap = Math.min(0.5, ctrl._hpLabelBaseY);
    ctrl._hpLabel3d.position.y = gap + (ctrl._hpLabelBaseY - gap) * total;
  }
}
