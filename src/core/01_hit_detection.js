/* ============================================================
   0-A0X2. 논타겟 스킬 공통 Hit Detection (Skill Shot / Self-centered Area)
   ------------------------------------------------------------
   버그: 다리우스 Q(자기중심 범위)/E(직선 스킬샷), 가렌 E(자기중심 채널)
   같은 논타겟 스킬들이 실제 좌표 판정 대신 "지금 currentTarget으로 잠긴
   적이 있는가"만 확인하고 있었다. 그 결과 (1) 조준이 완전히 빗나가도
   currentTarget이 남아있으면 피해가 들어가고, (2) 애초에 타겟을 클릭해
   고정한 적이 없으면(논타겟 스킬은 원래 그럴 필요가 없다) 실제로 맞았어도
   피해가 전혀 들어가지 않았다. 아래 함수들은 실제 위치 기반으로 적중
   대상을 찾기만 하고, 피해 계산 자체는 그대로 기존 DamageSystem
   (calculateDamage/applyDamage)에 위임한다 - 새 데미지 계산을 만들지 않는다.
   ============================================================ */
// 이 데모의 적 목록. 지금은 단일 더미 하나뿐이지만, 이후 다중 대상을
// 추가할 때 이 배열에만 추가하면 아래 findEnemies*()가 전부 그대로 동작한다.
function getAllEnemyUnits(ignoreRealm = false) { // ignoreRealm: 죽음의 세계 격리 없이 전체 목록(바깥 유닛 혼령 표시용)
  // 버그 수정(모데카이저 R "죽음의 세계" 명세 9/24절 - "R 대상 이외의 일반
  // 적이 전투에 영향을 주면 안 된다 / 외부 적의 피해가 R 내부 전투에
  // 적용되면 안 된다"): 이 뷰어는 캐릭터를 한 번에 하나만 조작하는
  // 싱글플레이 구조라, "전투 공간을 물리적으로 분리하는" 대신(그러려면
  // 별도 아레나 씬/카메라 시스템이 필요해 이번 범위 밖 - 게임로직 TODO)
  // 모든 논타겟 판정(findEnemiesInRadius/findFirstInLine/평타 등)이 공통으로
  // 거치는 이 함수 한 곳에서 "지금 조작 중인 챔피언이 죽음의 세계 안이면
  // 적 목록을 R 대상 하나로만 좁힌다"로 동일한 효과를 낸다 - 개별 스킬마다
  // 격리 로직을 따로 넣지 않고 이 공용 진입점 하나만 수정해서 Q/E/평타
  // 전부에 자동으로 적용되게 한다(요청 21 "같은 기능의 새 시스템을 중복으로
  // 만들지 마라"와 일치). 모데카이저가 아니거나 죽음의 세계 상태가 아니면
  // 기존 동작 그대로다 - 다른 챔피언에는 전혀 영향 없음.
  // 95차: "누구의 적인가"는 지금 판정하는 챔피언(플레이어 또는 행동 중인 적 챔피언 봇 - combatPerspective) 기준이다.
  const me = typeof combatPerspective === 'function' ? combatPerspective() : (typeof controller !== 'undefined' ? controller : null);
  if (!ignoreRealm && me && me.championId === 'mordekaiser' && me._morde && me._morde.isInDeathRealm) {
    const t = me._morde.rTarget;
    // 구조물은 모든 세계에 존재한다(PC 위키) - 안에서도 구조물은 칠 수 있다.
    return [...((t && t.hp > 0) ? [t] : []), ...getAllEnemyUnits(true).filter((u) => u.isStructure)];
  }
  const myTeam = (me && me.team) || PLAYER_TEAM;
  const foe = (u) => (u.team || ENEMY_TEAM) !== myTeam; // 팀이 없던 시절의 허수아비는 적 팀으로 친다
  const list = [];
  // 연습용 허수아비(가운데 dummy + 직접 놓은 placedDummies)는 적 팀(RED) - 플레이어에게만 적이고, 적 봇에게는 아군이다.
  if (typeof dummy !== 'undefined' && dummy && dummy.hp > 0 && foe(dummy)) list.push(dummy);
  if (typeof placedDummies !== 'undefined') {
    for (const d of placedDummies) if (d && d.hp > 0 && foe(d)) list.push(d);
  }
  // 아군 더미(플레이어 팀)는 적 봇의 적이다.
  if (myTeam !== PLAYER_TEAM && typeof placedAllies !== 'undefined') {
    for (const a of placedAllies) if (a && a.hp > 0 && foe(a)) list.push(a);
  }
  // 챔피언(플레이어·적 챔피언 봇): 살아 있고 팀이 다르면.
  if (typeof listChampionUnits === 'function') {
    for (const c of listChampionUnits()) if (c !== me && foe(c) && isChampionAlive(c) && !(typeof gwenMistHides === 'function' && gwenMistHides(c, me))) list.push(c); // 107차: 그웬 안개 밖에서는 대상으로 못 잡는다
  }
  // 192차: 오공 분신 - 대상 지정상 챔피언(위키 Decoy "targeting = Champion")이라 적이 고르고 때릴 수 있다.
  if (typeof liveWukongClones === 'function') for (const u of liveWukongClones()) if (foe(u)) list.push(u);
  // 아군/적군/플레이어 시스템 - 적 진영 미니언/포탑/억제기/넥서스("team이 다르면 적" - isEnemyUnit과 같은 원칙).
  // 아군(같은 팀) 미니언/구조물은 후보에 들어가지 않으므로 "아군은 공격 불가"(요청 20-B)가 자동으로 만족된다.
  if (typeof turrets !== 'undefined') {
    for (const t of turrets) if (t.team && t.team !== myTeam && !t.destroyed && !t.isUntargetable) list.push(t);
  }
  if (typeof inhibitorBuildings !== 'undefined') {
    for (const i of inhibitorBuildings) if (i.team && i.team !== myTeam && !i.destroyed) list.push(i);
  }
  if (typeof nexusBuildings !== 'undefined') {
    for (const n of nexusBuildings) if (n.team && n.team !== myTeam && !n.destroyed) list.push(n);
  }
  if (typeof minions !== 'undefined') {
    for (const m of minions) if (m.team && m.team !== myTeam && !m.isDead) list.push(m);
  }
  if (typeof jungleMonsters !== 'undefined') for (const u of jungleMonsters) if (!u.isDead) list.push(u); // 248차: 정글 몬스터(중립 - 누구에게나 공격 대상)
  return list;
}
// 시야 시스템(vision_system.js) 연동 - "실제로 보이는" 적만 타게팅/
// 클릭/논타겟 스킬 판정 대상으로 쓴다. getAllEnemyUnits() 자체는 건드리지
// 않는다(VisionSystem.update()가 "누가 보여야 하는가"를 판정할 때
// getAllEnemyUnits()의 원본(가공 전) 목록을 그대로 써야 하므로 - 이미
// 걸러진 목록을 입력으로 받으면 한 번 시야 밖으로 나간 유닛은 다시 시야
// 안에 들어와도 영원히 걸러져 나오지 못하는 순환 참조 버그가 생긴다).
// 대신 이 함수 하나를 "플레이어가 실제로 타게팅할 수 있는 적" 전용
// 진입점으로 따로 두고, 아래 findEnemiesInRadius/findFirstInLine과
// global_system_instances.js의 클릭 타게팅(getEnemyHit)만 이 함수를
// 쓴다 - 그 외 챔피언 전용 커스텀 로직(바루스 R 확산, 아리 매혹 우선순위
// 탐색, 이즈리얼 R 관통 등)은 각자 getAllEnemyUnits()를 직접 쓰므로 이번
// 시야 시스템 추가 범위에는 포함되지 않는다(명시적 한계 - README 참고).
function getTargetableEnemyUnits() {
  const all = getAllEnemyUnits();
  // 96차: 봇이 대상을 고를 때는 봇 팀 시야(isVisibleTo)를 본다 - 예전엔 시야 제한 없이 안개·부쉬 속 플레이어를 대상 스킬로 골랐다.
  if (typeof isBotActing === 'function' && isBotActing()) {
    const me = combatPerspective();
    if (typeof visionSystem === 'undefined' || !visionSystem || !visionSystem.enabled || typeof visionSystem.isVisibleTo !== 'function') return all;
    return all.filter((u) => visionSystem.isVisibleTo(me.team, u));
  }
  if (typeof visionSystem === 'undefined' || !visionSystem || !visionSystem.enabled) return all;
  return all.filter((u) => visionSystem.isVisible(u));
}
// 자기중심 범위(Self-centered Area) 판정 - 다리우스 Q, 가렌 E 등.
// forward/maxAngleDeg를 주면 부채꼴(정면 기준 각도 제한)로도 쓸 수 있다.
// (Range/Distance 시스템의 isInCircle/isInCone 위에서 동작 - 판정 로직
// 자체는 그쪽 한 곳에만 존재하고, 여기는 "모든 적 중 걸리는 것들을
// 모아서 반환"하는 편의 래퍼다.)
function findEnemiesInRadius(center, lolRadius, { forward = null, maxAngleDeg = null } = {}) {
  const radius = lolRangeToWorld(lolRadius); // 버그 수정: 지금까지 LoL 원본 반경(예: 900)을 그대로 world 반경으로 썼다
  const hits = [];
  for (const u of getAllEnemyUnits()) { // 94차: 범위·스킬샷 판정은 시야와 무관(원작 - 덤불·안개 속 적도 맞는다). 시야 필터는 클릭 대상 고르기 전용
    const inShape = (forward && maxAngleDeg != null) ? isInCone(u, center, forward, radius, maxAngleDeg) : isInCircle(u, center, radius);
    if (!inShape) continue;
    hits.push({ unit: u, distance: getHorizontalDistance(getWorldPosition(u), center) });
  }
  return hits;
}
// 240차: 원작 투사체 충돌 - 투사체는 반지름 w(게임 데이터 mMissileWidth, 위키 "폭"의 절반)인 원이 직선으로 날아간다.
// 이번 프레임에 그 원이 prev → cur(출발점에서 잰 거리)를 지나는 동안 대상 원(판정 반경 r)과 겹치면 맞는다 = 대상 중심과 그 선분의
// 거리 ≤ w + r. 돌려주는 값은 처음 닿은 진행 거리(겹치지 않으면 -1). 예전엔 "진행 방향 [prev − r, cur + r] × 옆 (w + r)" 사각형으로 봐서
// ① 사거리 끝에서 정면으로 w만큼 덜 닿았고(이즈리얼 Q: 원작 1200 + 60 + 65 = 1325까지, 예전 1265) ② 앞모서리에서는 원작보다 먼저 닿았으며
// ③ 한 프레임에 둘이 걸리면 옆으로 비껴 있는 대상의 닿는 순서를 틀리게 셌다.
function missileSweepContact(rx, rz, dirX, dirZ, prev, cur, radius) {
  const along = rx * dirX + rz * dirZ, lateral = Math.abs(rx * dirZ - rz * dirX);
  if (lateral > radius) return -1;
  const half = Math.sqrt(Math.max(0, radius * radius - lateral * lateral));
  const enter = along - half, exit = along + half;
  if (exit < prev || enter > cur) return -1;
  return Math.max(0, prev, enter);
}
// 직선형 스킬샷(Skill Shot) 판정 - 다리우스 E 등. origin에서 range까지
// 뻗은 선분에 대해, 대상 원이 폭(halfWidth) 이내로 스치면서 가장 먼저
// (가까운) 걸리는 대상 하나를 찾는다. Collision Radius는 getCollisionRadius()로
// 통일해서 읽는다(허수아비 크기를 키워도 자동 반영). range는 LoL 원본
// 사거리, halfWidth는 이미 world 단위의 판정 폭(스킬 데이터가 아니라 이
// 엔진이 정한 시각적 두께이므로 변환하지 않는다).
function findFirstInLine(origin, dir, lolRange, halfWidth, filter = null) { // filter(u): 걸러낼 대상(예: 챔피언만) - 28차
  const range = lolRangeToWorld(lolRange); // 버그 수정: LoL 원본 사거리를 그대로 world 거리로 썼다
  let best = null;
  for (const u of getAllEnemyUnits()) { // 94차: 범위·스킬샷 판정은 시야와 무관(원작 - 덤불·안개 속 적도 맞는다). 시야 필터는 클릭 대상 고르기 전용
    if (filter && !filter(u)) continue;
    const p = getWorldPosition(u);
    const r = getCollisionRadius(u);
    const toTarget = new THREE.Vector3(p.x - origin.x, 0, p.z - origin.z);
    const along = toTarget.dot(dir); // 진행 방향으로의 투영 거리
    if (along < -r || along > range + r) continue; // 사거리 밖
    const lateralSq = Math.max(0, toTarget.lengthSq() - along * along);
    if (Math.sqrt(lateralSq) > halfWidth + r) continue; // 선폭 밖
    if (!best || along < best.along) best = { unit: u, along };
  }
  return best ? best.unit : null;
}
// 일정 폭 직선(사각형) 범위 안의 "모든" 적 - 야스오 Q1/Q2처럼 관통하는 직선 스킬용.
// lolRange/lolWidth는 LoL 원본 단위(전체 폭). 대상 충돌 반경만큼 여유를 준다.
function findEnemiesInLine(origin, dir, lolRange, lolWidth) {
  const range = lolRangeToWorld(lolRange);
  const halfWidth = lolRangeToWorld(lolWidth) * 0.5;
  const out = [];
  for (const u of getAllEnemyUnits()) { // 94차: 범위·스킬샷 판정은 시야와 무관(원작 - 덤불·안개 속 적도 맞는다). 시야 필터는 클릭 대상 고르기 전용
    const p = getWorldPosition(u);
    if (!p) continue;
    const r = getCollisionRadius(u);
    const toTarget = new THREE.Vector3(p.x - origin.x, 0, p.z - origin.z);
    const along = toTarget.dot(dir);
    if (along < -r || along > range + r) continue;
    const lateral = Math.sqrt(Math.max(0, toTarget.lengthSq() - along * along));
    if (lateral > halfWidth + r) continue;
    out.push(u);
  }
  return out;
}
// 113차: 유닛 객체를 통째로 콘솔에 넘기지 않는다 - 브라우저가 콘솔 기록(개발자 도구를 열면 보이는 이전 로그)을 위해 그 객체를 붙잡아,
// 지운 봇의 모델·애니메이션 전체가 메모리에 남았다(leak_probe: 봇 4명 전투를 되풀이할 때마다 JS 힙 약 20~30MB 증가). 짧은 설명만 남긴다.
function _debugUnitLabel(unit) {
  if (!unit) return '-';
  const kind = unit.championId || (unit.isMinion ? 'minion' : unit.isTurret ? 'turret' : unit.isTrainingDummy ? 'dummy' : unit.isStructure ? 'structure' : 'unit');
  return `${kind}(${unit.team || '?'}) hp ${Math.round(unit.hp || 0)}/${Math.round(unit.maxHp || 0)}`;
}
function debugSkillHit(label, unit, extra) {
  let ex = '';
  if (extra) { try { ex = JSON.stringify(extra, (k, v) => (v && typeof v === 'object' && (v.isObject3D || v.root || v.mesh) ? '[obj]' : v)); } catch (e) { ex = '[extra]'; } }
  console.log(`[SKILL HIT] ${label} → ${_debugUnitLabel(unit)}`, ex);
}
function debugSkillMiss(label, reason) {
  console.log(`[SKILL MISS] ${label} - ${reason}`);
  showSkillToast(`${label}: ${reason}`);
}
// 콘솔을 안 열어봐도 "왜 스킬이 안 나가는지" 화면에서 바로 보이도록 하는
// 토스트. [SKILL BLOCKED]/[SKILL MISS] 두 종류 모두 여기로 모은다.
function showSkillToast(message) {
  if (typeof isBotActing === 'function' && isBotActing()) return; // 95차: 적 챔피언 봇 차례에는 플레이어 화면을 건드리지 않는다
  const el = document.getElementById('skillToast');
  if (!el) return;
  const msg = document.createElement('div');
  msg.className = 'toastMsg';
  msg.textContent = message;
  el.appendChild(msg);
  setTimeout(() => msg.remove(), 1700);
  while (el.children.length > 3) el.removeChild(el.firstChild); // 화면이 로그로 뒤덮이지 않게 최근 3개만 유지
}
function isSilenced(target) { return hasStatus(target, 'SILENCE'); }
// 요청(CC 시스템 확장): KNOCKUP(에어본)/SUPPRESSION(제압)도 STUN/ROOT와
// 동일하게 이동/공격/스킬을 막는 CC다 - 이 함수 하나에서 전부 인식하면
// moveTo/castAbility/_tryEngageTarget 등 이 함수를 참조하는 모든 곳에
// 자동으로 반영된다(호출부를 일일이 고칠 필요 없음).
// 버그 수정(원작 규칙): 속박(ROOT)은 "이동/돌진"만 막고 기본 공격·스킬은 막지 않는다.
// 예전엔 여기에 ROOT가 들어 있어 속박된 허수아비가 반격하지 못하고, 속박을 기절처럼 다뤘다.
// 이동 제한은 isRooted()로 따로 확인한다(moveTo 등).
function isStunned(target) {
  // 공포(FEAR, 벡스 패시브)도 매혹처럼 행동을 막고 강제로 이동시킨다(시전자에게서 멀어짐).
  // 83차: 도발(TAUNT)은 여기서 뺐다 - 원작에서 도발된 유닛은 시전자를 "기본 공격"한다(스킬·아이템·자유 이동만 막힘).
  // 153차: 상태 목록을 한 번만 훑는다(예전엔 종류마다 한 번씩 6번).
  const list = target && target.statusEffects;
  if (!list || !list.length) return false;
  const now = performance.now();
  for (let i = 0; i < list.length; i++) { const e = list[i]; if (e.expiresAt > now && STUN_LIKE_STATUS[e.type]) return true; }
  return false;
}
const STUN_LIKE_STATUS = { STUN: true, STASIS: true, KNOCKUP: true, SUPPRESSION: true, CHARM: true, FEAR: true };
function isRooted(target) { return hasStatus(target, 'ROOT'); }
function isTaunted(target) { return hasStatus(target, 'TAUNT'); }
// 도발한 시전자(살아 있으면). 도발된 유닛의 공격 대상은 이것으로 고정된다.
function getTauntSource(target) {
  if (!target || !target.statusEffects) return null;
  const now = performance.now();
  for (const e of target.statusEffects) if (e.type === 'TAUNT' && e.expiresAt > now && e.source && e.source.hp > 0) return e.source;
  return null;
}
// CC(기절/속박류)로 이동/행동이 실제로 막히는지 - 사용처: moveTo/castAbility/_tryEngageTarget. 도발도 자유 행동은 막는다.
function isCrowdControlled(target) { return isStunned(target) || isTaunted(target); }
// 83차: 유닛의 현재 이동 속도(world/초) - 둔화·이속 증가·소프트 캡 반영. 강제 이동(매혹·공포)과 미니언 이동이 쓴다.
// 예전엔 미니언이 고정 속도로만 걸어 둔화가 전혀 먹지 않았고, 매혹·공포는 전역 MOVE_SPEED로 걸었다.
function getUnitMoveSpeedWorld(u) {
  if (!u) return 0;
  if (u.stats && typeof getFinalMoveSpeed === 'function' && u.stats.baseMoveSpeed != null) return getFinalMoveSpeed(u.stats);
  const baseLol = u.moveSpeedLol || (u.moveSpeedWorld ? worldDistanceToLol(u.moveSpeedWorld) : 345);
  const sideLol = u.isMinion && typeof srSidelaneBonusLol === 'function' ? srSidelaneBonusLol(u) : 0; // 258차: 협곡 측면 라인 가속
  const buff = typeof getMoveSpeedBuffPercent === 'function' ? getMoveSpeedBuffPercent(u) : 0;
  const slow = typeof getSlowPercent === 'function' ? getSlowPercent(u) : 0;
  return lolRangeToWorld(applyMoveSpeedSoftCap((baseLol + sideLol) * (1 + buff) * (1 - Math.min(1, slow))));
}
// 매 프레임 상태이상을 갱신(DOT 틱 적용 + 만료 제거)
function tickStatusEffects(target, dt) {
  if (!target || !target.statusEffects || !target.statusEffects.length) return;
  const now = performance.now();
  for (const e of target.statusEffects) {
    if (e.type === 'DOT') {
      const tickInterval = e.tickInterval || 1.0;
      const totalTicks = Math.max(1, Math.round(e.duration / tickInterval));
      e._ticksFired = e._ticksFired || 0;
      e._tickAccum = (e._tickAccum || 0) + dt;
      // 총 예정 틱 수(totalTicks)를 기준으로 카운트해서, 프레임 타이밍이
      // 만료 시각과 정확히 겹치는 경계 케이스에도 마지막 틱이 누락되지
      // 않게 한다(지속시간/실시간 오차에 안전).
      while (e._tickAccum >= tickInterval - 1e-6 && e._ticksFired < totalTicks) {
        e._tickAccum -= tickInterval;
        e._ticksFired += 1;
        const perTick = e.totalDamage / totalTicks;
        // 시전자(source)를 넘겨 관통력/피해 증폭/흡혈이 실제 시전자 기준으로 계산되게 한다.
        if (target.hp > 0) applyDamage(target, { rawDamage: perTick, damageType: e.damageType || DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, isStatusTick: true, source: e.source || undefined });
      }
    }
  }
  // 아리 E(매혹) - 매혹된 대상은 지속시간 동안 시전자 쪽으로 걸어간다(공식
  // 설명 "매혹된 적은 아리 쪽으로 이동"). 상태이상 레코드에 담긴 source(캐스트
  // 시점의 아리 CharacterController)를 향해 대상의 실제 좌표를 매 프레임
  // 이동시킨다 - KNOCKUP이 target._yasuoAirborne로 Y좌표를 직접 갱신하는 것과
  // 동일한 방식으로 XZ좌표를 직접 갱신한다(새 이동 시스템을 만들지 않음).
  // 이 뷰어의 "적"은 전부 더미/미니언(mesh.position만 있음)이라 target.mesh만
  // 확인하면 충분하다 - 실제 플레이어 챔피언은 아리의 대상이 될 수 없다.
  // PC 위키(Types of Crowd Control): 매혹·공포는 시전자가 죽으면 풀린다.
  for (const e of target.statusEffects) {
    if ((e.type === 'CHARM' || e.type === 'FEAR' || e.type === 'TAUNT') && e.expiresAt > now && e.source && (e.source.hp <= 0 || e.source.isDead)) e.expiresAt = now;
  }
  // 94차: 기절·정지·속박·공중에 뜸·제압 중이거나 끌려가는 중에는 매혹·도발·공포로 걷지 않는다(원작 - 더 강한 행동 제한이 이긴다).
  // 예전엔 속박+기절+도발이 함께 걸린 허수아비가 1초에 3.45 걸어갔고, 공중에 뜬 채 매혹으로 걸었다.
  const forcedWalkBlocked = !!target._pullState || ['STUN', 'STASIS', 'ROOT', 'KNOCKUP', 'SUPPRESSION'].some((t) => hasStatus(target, t));
  for (const e of (forcedWalkBlocked ? [] : target.statusEffects)) {
    // 83차: 도발은 여기서 걷기만 하지 않는다 - 미니언·허수아비는 시전자를 공격 대상으로 고정하고 평소처럼 다가가 평타한다(사거리 밖이면 다가감).
    if (e.type === 'TAUNT' && e.expiresAt > now && e.source && target.mesh?.position) {
      const sp = getWorldPosition(e.source), tp0 = target.mesh.position;
      const reach = (target.attackRange || 0) + getCollisionRadius(e.source);
      if (sp && (target.isMinion || getHorizontalDistance(sp, tp0) <= reach)) continue; // 미니언은 자기 이동·공격 루프가 처리, 사거리 안이면 멈춰서 공격
    }
    if ((e.type !== 'CHARM' && e.type !== 'TAUNT') || e.expiresAt <= now || !e.source || !target.mesh?.position) continue;
    const srcPos = getWorldPosition(e.source);
    if (!srcPos) continue;
    const toSrc = new THREE.Vector3(srcPos.x - target.mesh.position.x, 0, srcPos.z - target.mesh.position.z);
    const dist = toSrc.length();
    const stopDistance = (getCollisionRadius(target) + getCollisionRadius(e.source)) * 0.8;
    if (dist > stopDistance) {
      // PC 위키: 매혹된 대상은 이동 속도가 줄어든 채 시전자 쪽으로 걷는다(아리 E: 65% 둔화 → 0.35배).
      // 83차: 대상 자신의 현재 이동 속도(둔화 포함)에 매혹 감속을 곱한다(예전엔 전역 MOVE_SPEED 고정).
      const walkSpeed = getUnitMoveSpeedWorld(target) * (1 - (e.type === 'TAUNT' ? 0 : (e.charmSlow ?? 0.65)));
      toSrc.multiplyScalar(1 / dist);
      target.mesh.position.addScaledVector(toSrc, Math.min(dist - stopDistance, walkSpeed * dt));
      if (typeof constrainUnitPosition === 'function') constrainUnitPosition(target, target.mesh.position); // 지형·죽음의 세계 경계 통과 불가
    }
  }
  // 벡스 패시브(파멸) 공포: 시전자에게서 멀어지는 쪽으로 걷는다. 공포 중 둔화(value=둔화 비율, 시전자에게서 멀수록 큼)를 이동 속도에 반영.
  for (const e of (forcedWalkBlocked ? [] : target.statusEffects)) {
    if (e.type !== 'FEAR' || e.expiresAt <= now || !e.source || !target.mesh?.position) continue;
    const srcPos = getWorldPosition(e.source);
    if (!srcPos) continue;
    const away = new THREE.Vector3(target.mesh.position.x - srcPos.x, 0, target.mesh.position.z - srcPos.z);
    const dist = away.length();
    if (dist < 1e-6) away.set(0, 0, 1); else away.multiplyScalar(1 / dist);
    const slow = typeof e.fearSlowAt === 'function' ? e.fearSlowAt(dist) : 0.6;
    target.mesh.position.addScaledVector(away, getUnitMoveSpeedWorld(target) * Math.max(0, 1 - slow) * dt); // 83차: 자기 이동 속도 기준
    if (typeof constrainUnitPosition === 'function') constrainUnitPosition(target, target.mesh.position);
  }
  if (target._yasuoAirborne && target.mesh?.position) {
    const a = target._yasuoAirborne;
    a.elapsed += dt;
    const t = Math.min(1, a.elapsed / a.duration);
    // 상승 → 정점 → 하강의 간단한 포물선. 더미도 실제 월드 Y좌표가 움직이므로
    // KNOCKUP이 화면에서 보이는 에어본으로 동작한다.
    // 버그 수정(요청 - "궁 맞는 적이 야스오와 같은 높이에 떠있다가 끝날 때
    // 쾅 떨어져야 함"): a.hold가 켜져 있으면(현재 야스오 R 전용) 일반
    // 포물선(오르락내리락) 대신 지속시간 내내 높이를 고정한다 - 새 CC
    // 시스템을 만들지 않고 기존 _yasuoAirborne 파라미터에 옵션 필드 하나만
    // 추가했다. 지속시간이 끝나는 순간에는 기존 로직 그대로 baseY로 즉시
    // 스냅(=쾅 떨어짐)한다.
    const arc = a.hold ? 1 : 4 * t * (1 - t);
    target.mesh.position.y = a.baseY + a.height * arc;
    if (t >= 1) { target.mesh.position.y = a.baseY; target._yasuoAirborne = null; }
  }
  // 83차: 만료되는 지속 피해(DOT)는 아직 안 들어간 틱을 먼저 마저 넣는다(프레임 오차로 마지막 틱이 빠지던 문제).
  for (const e of target.statusEffects) {
    if (e.type !== 'DOT' || e.expiresAt > now) continue;
    const tickInterval = e.tickInterval || 1.0, totalTicks = Math.max(1, Math.round(e.duration / tickInterval));
    while ((e._ticksFired || 0) < totalTicks && target.hp > 0) {
      e._ticksFired = (e._ticksFired || 0) + 1;
      applyDamage(target, { rawDamage: e.totalDamage / totalTicks, damageType: e.damageType || DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, isStatusTick: true, source: e.source || undefined });
    }
  }
  const before = target.statusEffects;
  target.statusEffects = before.filter((e) => e.expiresAt > now);
  if (target.statusEffects.length !== before.length) {
    for (const e of before) {
      if (e.expiresAt <= now && CC_TYPES.has(e.type)) { console.log(`[CC END]\nTarget: ${unitLabel(target)}\nType: ${e.type}`); if (e.type === 'KNOCKUP' && target._yasuoAirborne && target.mesh?.position) { target.mesh.position.y = target._yasuoAirborne.baseY; target._yasuoAirborne = null; } }
    }
    refreshUnitCcTags(target);
  }
}

// 요청 14: 화면에서도 더미(및 플레이어)의 CC 상태를 바로 확인할 수 있게
// "[STUN 1.3s]" 같은 태그를 붙인다. 더미는 nameplate 라벨에, 플레이어는
// stateLabel 옆에 붙인다.
// 버그 수정: 예전엔 target === dummy(단일 기본 더미)일 때만 태그를
// 갱신했다 - 이후 추가된 "허수아비 설치" 기능으로 생긴 placedDummies는
// labelDiv가 있어도 CC 표시가 전혀 갱신되지 않았다. target이 dummy이든
// 설치된 더미든 labelDiv만 있으면 동일하게 처리하도록 일반화한다(세트 E
// 양쪽 판정 테스트는 더미 2개 이상이 필요해서 이 버그가 특히 중요하다).
function refreshUnitCcTags(target) {
  const now = performance.now();
  const tags = (target.statusEffects || [])
    .filter((e) => CC_TYPES.has(e.type) && e.expiresAt > now)
    .map((e) => `[${e.type} ${((e.expiresAt - now) / 1000).toFixed(1)}s]`)
    .join(' ');
  if (target && target.labelDiv) {
    let tagEl = target.labelDiv.querySelector('.ccTags');
    if (!tagEl) { tagEl = document.createElement('div'); tagEl.className = 'ccTags'; target.labelDiv.appendChild(tagEl); }
    tagEl.textContent = tags;
  }
}

