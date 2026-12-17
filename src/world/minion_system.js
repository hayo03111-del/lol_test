/* ============================================================
   MINION SYSTEM (칼바람 나락 미니언) - 사용자 제공 명세 기준
   ------------------------------------------------------------
   이 데모는 실제 챔피언 대 챔피언 2팀 대결 구조가 아니라 "플레이어 1명
   vs 이미 만들어둔 포탑 라인"이라, 명세의 "아군/적" 개념을 그대로
   이식하면 앞뒤가 안 맞는다(포탑이 전부 플레이어의 적이면, 미니언도
   플레이어의 적으로 두면 미니언이 공격해야 할 "적 포탑"이 존재하지
   않게 된다). 그래서 이렇게 정했다:

   - 미니언은 포탑의 적이다(포탑을 공격 대상으로 삼는다 - 명세 0/4/14/36
     절이 실제로 의미를 가지려면 이게 맞다). 포탑도 미니언을 공격한다
     (이미 만들어둔 findMeleeMinionsNear 등 TODO 스텁을 여기서 채운다).
   - 미니언은 플레이어를 먼저 공격하지 않는다(명세의 "아군 챔피언"에
     대응하는 실제 상대 챔피언이 이 데모엔 없다) - 다만 플레이어가 먼저
     미니언을 공격하면 그 미니언은 반격한다(생존을 위한 최소한의 규칙,
     플레이어도 미니언을 때려서 잡을 수 있어야 하므로).
   - 우선순위 1~3순위(적 챔피언/적 미니언이 아군을 공격 중)는 이
     프레이밍에서 "적 챔피언·적 미니언" 자체가 존재하지 않아 항상 빈
     결과로 폴백한다(포탑 시스템의 소환수/샤코 상자 TODO와 동일한 패턴) -
     실제로 2팀 대결 구조가 추가되면 그 지점만 채우면 된다.
   ============================================================ */
const MINION_TYPE = { MELEE: 'melee', CASTER: 'caster', SIEGE: 'siege', SUPER: 'super' };
const MINION_WAVE_INTERVAL_SEC = 25; // 85차: 칼바람(협곡 30초)
// 85차: 칼바람 웨이브 간격 - 15:00까지 25초, 이후 25:00까지 점점 줄어 13초(PC 위키 ARAM "25-13 (based on minutes)",
// 2019 개발 노트 "15분 뒤부터 선형 감소"). 첫 웨이브는 0:50.
function getMinionWaveIntervalSec(gameTimeSec) {
  if (GAME_MAP_ID === 'sr') return SR_WAVE.WaveSpawnIntervalSecs; // 247차: 협곡 30초(map11.bin BarracksConfig)
  if (gameTimeSec <= 900) return 25;
  return 25 - 12 * Math.min(1, (gameTimeSec - 900) / 600);
}
// 30초 간격 웨이브가 "2:05(125초)"에 정확히 3의 배수 웨이브가 되려면
// 첫 웨이브가 1:05(65초)여야 한다(65, 95, 125=3번째 웨이브) - 명세에
// 첫 웨이브 시각이 명시돼 있지 않지만, 2:05가 30초 간격과 딱 맞아떨어지는
// 유일한 시작점이 65초라 이 값을 채택했다.
const MINION_FIRST_WAVE_SEC = GAME_MAP_ID === 'sr' ? SR_WAVE.InitialSpawnTimeSecs : 50; // 85차: 칼바람 첫 웨이브 0:50. 247차: 협곡 0:30(map11.bin BarracksConfig InitialSpawnTimeSecs)
const MINION_SIEGE_WINDOWS = [
  { fromSec: 125, toSec: 845, everyNWaves: 3 },       // 2:05~14:05: 3웨이브마다
  { fromSec: 845, toSec: 1505, everyNWaves: 2 },      // 14:05~25:05: 2웨이브마다
  { fromSec: 1505, toSec: Infinity, everyNWaves: 1 }, // 25:05~: 매 웨이브
];
// 요청("미니언은 넥서스에서 소환되게 해줘") - 예전엔 라인 중간의 고정
// 좌표(±45)에서 스폰했다. 이제 실제 넥서스 건물의 좌표를 그대로 읽어서
// 그 자리에서 스폰한다(getTeamNexus는 turrets/nexusBuildings 배열에
// 실제로 값이 들어간 "뒤"에만 의미가 있으므로 함수로 만들어 스폰 시점에
// 매번 조회한다 - 모듈 로드 시점의 상수로 만들면 아직 넥서스가 없어
// 항상 폴백만 쓰이게 된다). 넥서스가 아직 없으면(이론상 발생하지 않지만
// 방어적으로) 예전 고정 좌표로 대체한다.
const MINION_SPAWN_POINT_BLUE_FALLBACK = new THREE.Vector3(0, 0, -45);
const MINION_SPAWN_POINT_RED_FALLBACK = new THREE.Vector3(0, 0, 45);
function getMinionSpawnPoint(team, lane) {
  if (GAME_MAP_ID === 'sr' && typeof SR_STRUCTURES_LOL !== 'undefined') return srLolToWorld(SR_STRUCTURES_LOL[team === 'RED' ? 'RED' : 'BLUE'].barracks[lane || 'C']); // 247차: 원작 병영 자리
  const nexus = getTeamNexus(team);
  // 59차: 넥서스 중심은 충돌 원 안이라 거기서 나오면 밀려나며 튄다 - 상대 진영 쪽 넥서스 가장자리 바로 앞에서 나온다.
  if (nexus) return getWorldPosition(nexus).clone().add(new THREE.Vector3(0, 0, (team === 'RED' ? -1 : 1) * ((nexus.collisionRadius || 0) + 0.6)));
  return team === 'RED' ? MINION_SPAWN_POINT_RED_FALLBACK : MINION_SPAWN_POINT_BLUE_FALLBACK;
}
const MINION_SPAWN_POINT = MINION_SPAWN_POINT_BLUE_FALLBACK; // 하위 호환(기존 코드가 참조하던 이름 그대로 유지)
// 이미 만들어둔 포탑 배치 좌표를 그대로 라인 경로(웨이포인트)로 재사용한다
// (요청 "포탑 시스템과 정상적으로 연동" - 새 경로 시스템을 중복으로 만들지 않음).
// 요청(맵 길이 1.5배): 아래 좌표 전부 기존 값의 1.5배로 늘려서 새로 늘어난
// 포탑 배치(30/48/66/84/96)와 정확히 맞췄다.
// BLUE는 -Z(자기 진영)에서 +Z(레드 진영)로 전진한다.
const MINION_LANE_WAYPOINTS_BLUE = [
  new THREE.Vector3(0, 0, -15),
  new THREE.Vector3(0, 0, 7.5),
  new THREE.Vector3(0, 0, 30),
  new THREE.Vector3(0, 0, 48),
  new THREE.Vector3(0, 0, 66),
  new THREE.Vector3(0, 0, 84),
  new THREE.Vector3(0, 0, 94.5),
];
// RED는 BLUE와 정반대 방향(+Z 자기 진영 → -Z 블루 진영)으로 전진한다 -
// 같은 라인 좌표를 Z부호만 뒤집어서 그대로 재사용한다(요청 14: 맵 좌표를
// 임의로 새로 만들지 말고 기존 좌표계를 기준으로 대칭시켜라).
const MINION_LANE_WAYPOINTS_RED = MINION_LANE_WAYPOINTS_BLUE.map((wp) => new THREE.Vector3(wp.x, wp.y, -wp.z));
const MINION_LANE_WAYPOINTS = MINION_LANE_WAYPOINTS_BLUE; // 하위 호환(기존 코드가 참조하던 이름 그대로 유지)
// 59차: 칼바람 나락 맵이 있으면 원작 구조물 좌표(HA_STRUCTURES_LOL)로 라인 경로를 만든다. 예전 고정 좌표(-15~94.5)는
// 이 맵(넥서스 z 약 ±55)보다 훨씬 길어서 미니언이 상대 넥서스를 지나 맵 끝으로 걸어가려 했다. 웨이포인트는 구조물
// "사이" 한가운데(구조물 중심은 충돌 때문에 닿을 수 없다) - 내 넥서스 포탑 → 억제기 → 억제기 포탑 → 외곽 포탑 → 다리
// 가운데 → 상대 쪽 같은 순서 → 상대 넥서스.
let _haLaneWaypointsCache = null;
function buildHowlingAbyssLaneWaypoints() {
  if (typeof HA_STRUCTURES_LOL === 'undefined' || typeof haLolToWorld !== 'function') return null;
  if (typeof howlingAbyssMap === 'undefined' || !howlingAbyssMap || !howlingAbyssMap.group) return null;
  const zOf = (xz) => haLolToWorld(xz).z;
  const side = (team) => {
    const t = HA_STRUCTURES_LOL[team];
    const ntz = (zOf(t.nexusTurrets[0]) + zOf(t.nexusTurrets[1])) / 2;
    return [zOf(t.nexus), ntz, zOf(t.inhibitor), zOf(t.inhibTurret), zOf(t.outer)];
  };
  const b = side('BLUE'), r = side('RED');
  const mids = (arr) => arr.slice(1).map((z, i) => (arr[i] + z) / 2);
  // BLUE 기준 z 순서(넥서스 → 바깥): 사이사이 + 가운데 0 + 레드 쪽 사이사이(바깥 → 넥서스) + 레드 넥서스.
  const blueZ = [...mids(b), 0, ...mids(r).reverse(), r[0]];
  const redZ = [...mids(r), 0, ...mids(b).reverse(), b[0]];
  return { BLUE: blueZ.map((z) => new THREE.Vector3(0, 0, z)), RED: redZ.map((z) => new THREE.Vector3(0, 0, z)) };
}
function getMinionLaneWaypoints(team, lane) {
  if (GAME_MAP_ID === 'sr' && typeof getSrMinionLanePath === 'function') return getSrMinionLanePath(team, lane); // 247차: 원작 3라인 경로
  if (!_haLaneWaypointsCache) _haLaneWaypointsCache = buildHowlingAbyssLaneWaypoints();
  if (_haLaneWaypointsCache) return _haLaneWaypointsCache[team === 'RED' ? 'RED' : 'BLUE'];
  return team === 'RED' ? MINION_LANE_WAYPOINTS_RED : MINION_LANE_WAYPOINTS_BLUE;
}

// 하나의 중앙 데이터 정의(요청 38 MINION_STATS). 시간 성장 관련 필드는
// 타입마다 실제로 주어진 형태가 달라서(전사 HP는 "가속 등차수열"까지
// 완전히 명시, 원거리/공성/슈퍼는 구간 범위나 검증 체크포인트만 given)
// 아래에서 타입별로 다르게 해석한다 - 각 선택의 근거는 getMinionStats()
// 주석에 적어둔다.
// 85차: 칼바람 나락 미니언(PC 위키 Minion·각 미니언 문서·ARAM 패치 기록, 25.S1.1 이후 - 검색 요약 대조).
// 칼바람은 첫 웨이브(0:50) 뒤 60초마다 강화된다(협곡 90초). 강화 단계 n = floor((게임 시간 - 50) / 60).
// 범위(최소→최대)는 위키 값, 단계별 증가량은 근거리 체력 가속 수열(기존 구조)·공성 체력 +85(위키)를 빼면 최대치까지 일정하게 나눴다.
// 골드는 칼바람 값(근거리 20 / 원거리 17 / 공성·슈퍼 45, 90초마다 +0.125 / +0.35)이고 "게임 시간" 기준이다.
const MINION_UPGRADE_START_SEC = GAME_MAP_ID === 'sr' ? 0 : 50, MINION_UPGRADE_STEP_SEC = GAME_MAP_ID === 'sr' ? SR_WAVE.UpgradeIntervalSecs : 50; // 247차: 협곡은 90초마다(map11.bin UpgradeIntervalSecs) // 118차: 위키 ARAM "Minion health upgrades changed to every 50 seconds"(예전 60)
const MINION_STATS = {
  [MINION_TYPE.MELEE]: {
    hpBase: 465, hpMax: 1500, hpStepBase: 22, hpStepAccel: 0.3,
    adBase: 11, adMax: 80, adStep: 3.4,
    armorMax: 20, armorEveryUpgrades: 3,
    mr: 0, attackSpeed: 1.25, range: 110, gold: 20, goldPer90: 0.125, xp: 61.75, turretDamagePercent: 0.45,
  },
  [MINION_TYPE.CASTER]: {
    hpBase: 284, hpMax: 600, adBase: 21, adMax: 125, linearUpgrades: 35, // 35단계(약 35분)에 걸쳐 최대치
    mr: 0, attackSpeed: 0.667, range: 550, gold: 17, goldPer90: 0.125, xp: 30.4, turretDamagePercent: 0.70,
    minionOnHitCurrentHpPercent: 0.035, // 원거리 미니언 평타는 미니언에게 현재 체력 3.5% 추가(25.S1.1 4% → 3.5%)
  },
  [MINION_TYPE.SIEGE]: {
    hpBase: 835, hpMax: 5850, hpStep: 85, adBase: 37.5, adMax: 126, adStep: 1.5,
    mr: 0, attackSpeed: 1.0, range: 300, // 공속 1.0(PC 위키, 예전 0.667)
    gold: 45, goldPer90: 0.35, xp: 95, turretDamagePercent: 0.14,
  },
  [MINION_TYPE.SUPER]: {
    hpBase: 1600, hpMax: 7500, hpStep: 100, adBase: 215, adMax: 510, adStep: 5,
    armor: 100, mr: -30, attackSpeed: 0.850, range: 170,
    gold: 45, goldPer90: 0.35, xp: 75, turretDamagePercent: 0.07,
  },
};
// 이동속도는 4종 전부 공통(요청 10) - 게임 전체 타이머 기준 구간표.
const MINION_MOVE_SPEED_BREAKPOINTS = [[0, 325], [600, 350], [900, 375], [1200, 400], [1500, 425]];
// 258차: 협곡(2026 시즌) 미니언 - 원작 캐릭터 정의(sru_orderminion*.bin: 체력·공격력·골드·경험치·이동 속도 350)와 PC 위키 성장식.
// 강화(upgrade)는 0:30에 첫 번째, 그 뒤 90초마다(위키 Stats mechanics). 공식은 각 미니언 위키 문서 그대로다.
const SR_MINION_STATS = {
  melee:  { hp: 430, hpPer: 35, hpCap: 1550, ad: 11, adPer: 3, adFlatUntil: 5, adCap: 80, gold: 20, goldPer: 0, xp: 62 },
  caster: { hp: 275, hpPer: 9, hpCap: 600, ad: 19.5, adPerEarly: 1.5, adPer: 4, adFlatUntil: 5, adCap: 125, gold: 14, goldPer: 0, xp: 31 },
  siege:  { hp: 750, hpPer: 85, hpCap: 5850, ad: 36, adPer: 1.5, adPerLate: 4, adCap: 126, gold: 49, goldPer: 1, xp: 75 },
  super:  { hp: 1500, hpPer: 100, hpCap: 7500, ad: 180, adPer: 5, adCap: 480, gold: 49, goldPer: 1, xp: 75 },
};
// 위키: 기본 이동 속도 350, 11·16·21·26분에 +25(최대 450).
const SR_MINION_MOVE_SPEED_BREAKPOINTS = [[0, 350], [660, 375], [960, 400], [1260, 425], [1560, 450]];
function srMinionUpgradeCount(gameTimeSec) { return gameTimeSec < 30 ? 0 : Math.floor((gameTimeSec - 30) / 90) + 1; }
function srMinionStats(type, gameTimeSec) {
  const d = SR_MINION_STATS[type];
  const n = srMinionUpgradeCount(gameTimeSec);
  const maxHp = Math.min(d.hp + d.hpPer * n, d.hpCap);
  let ad, armor = type === MINION_TYPE.SUPER ? 100 : 0;
  if (type === MINION_TYPE.MELEE) {
    ad = Math.min(d.ad + d.adPer * Math.max(0, n - d.adFlatUntil), d.adCap);
    armor = n <= 5 ? 0 : Math.min(20, 0.085 * (n - 6) / 2 * (n - 5));
  } else if (type === MINION_TYPE.CASTER) {
    ad = Math.min(d.ad + d.adPerEarly * Math.min(n, d.adFlatUntil) + d.adPer * Math.max(0, n - d.adFlatUntil), d.adCap);
  } else if (type === MINION_TYPE.SIEGE) ad = Math.min(d.ad + d.adPer * Math.min(n, 14) + d.adPerLate * Math.max(0, n - 14), d.adCap); // 259차: 위키 "+4 instead at wave 15+"
  else ad = Math.min(d.ad + d.adPer * n, d.adCap);
  return { hp: maxHp, maxHp, ad, armor, magicResist: MINION_STATS[type].mr, attackSpeed: MINION_STATS[type].attackSpeed, range: MINION_STATS[type].range, moveSpeedLol: getMinionMoveSpeedLol(gameTimeSec) };
}
// 위키 Sidelane Speed: 첫 웨이브 뒤 ~14:00 전 위·아래 라인 미니언은 나올 때 추가 이동 속도를 받는다. 두 번째 웨이브 111에서 웨이브마다 4.5씩 줄고,
// 7초·7초·7초·4초 네 단계가 끝날 때마다 15씩 줄다가 25초 뒤 사라진다.
function srSidelaneBonusLol(u) {
  if (typeof GAME_MAP_ID === 'undefined' || GAME_MAP_ID !== 'sr' || !u || !u.isMinion || (u.lane !== 'L' && u.lane !== 'R')) return 0;
  const wave = u.spawnWaveIndex || 0;
  if (wave < 2 || !(u.spawnedAt < 840)) return 0;
  const now = typeof getTurretGameTimeSec === 'function' ? getTurretGameTimeSec() : 0;
  if (u._srSideT == null) u._srSideT = now;
  const age = now - u._srSideT;
  if (age >= 25) return 0;
  return Math.max(0, 111 - 4.5 * (wave - 2) - 15 * Math.min(3, Math.floor(age / 7)));
}
// 259차(위키 Minion "Minion Pushing", 협곡): 평균 챔피언 레벨이 높은 팀의 미니언은 상대 미니언에게 주는 피해가
// (5% + 5% × 그 라인 포탑 우위) × 레벨 우위만큼 늘고, 상대 미니언에게 받는 피해는 1 + 포탑 우위 × 레벨 우위로 나뉜다.
// 레벨 우위 = 두 팀 (정수) 레벨 평균의 차(최대 3), 포탑 우위 = 그 라인에서 상대 팀이 잃은 라인 포탑 수 - 우리 팀이 잃은 수(0 미만 없음,
// 넥서스 포탑 제외). 3:30부터 적용되고, 이미 나간 미니언도 그때그때 값이 바뀐다.
const SR_MINION_PUSH_START_SEC = 210;
function srTeamAvgLevel(team) {
  let sum = 0, n = 0;
  const seen = new Set();
  const list = [...(typeof listChampionUnits === 'function' ? listChampionUnits() : []), ...(typeof placedAllies !== 'undefined' ? placedAllies : [])];
  for (const c of list) {
    if (!c || seen.has(c) || c.isTrainingDummy || !(c.champLevel > 0) || (c.team || PLAYER_TEAM) !== team) continue;
    seen.add(c); sum += Math.floor(c.champLevel); n++;
  }
  return n ? sum / n : 0;
}
function srLaneTurretsLost(team, lane) {
  if (typeof turrets === 'undefined') return 0;
  const lanes = [TURRET_TYPE.OUTER1, TURRET_TYPE.OUTER2, TURRET_TYPE.INHIBITOR];
  return turrets.filter((t) => t.team === team && t.lane === lane && t.destroyed && lanes.includes(t.type)).length;
}
function srMinionPushingFactors(attacker, target, gameTimeSec) {
  const none = { damageMult: 1, damageDiv: 1 };
  if (typeof GAME_MAP_ID === 'undefined' || GAME_MAP_ID !== 'sr' || !attacker || !target || !attacker.isMinion || !target.isMinion) return none;
  if (attacker.team === target.team || !(gameTimeSec >= SR_MINION_PUSH_START_SEC)) return none;
  const lane = target.lane || attacker.lane;
  const adv = (team, foe) => {
    const lv = Math.min(3, srTeamAvgLevel(team) - srTeamAvgLevel(foe));
    if (!(lv > 0)) return null;
    return { lv, tur: Math.max(0, srLaneTurretsLost(foe, lane) - srLaneTurretsLost(team, lane)) };
  };
  const a = adv(attacker.team, target.team);
  if (a) return { damageMult: 1 + (0.05 + 0.05 * a.tur) * a.lv, damageDiv: 1 };
  const d = adv(target.team, attacker.team);
  if (d) return { damageMult: 1, damageDiv: 1 + d.tur * d.lv };
  return none;
}
function getMinionMoveSpeedLol(gameTimeSec) {
  if (GAME_MAP_ID === 'sr') { let v = 350; for (const [t, val] of SR_MINION_MOVE_SPEED_BREAKPOINTS) if (gameTimeSec >= t) v = val; return v; }
  let v = 325;
  for (const [t, val] of MINION_MOVE_SPEED_BREAKPOINTS) if (gameTimeSec >= t) v = val;
  return v;
}
function minionGrowthTicks(gameTimeSec, startSec, capSec, stepSec) {
  if (gameTimeSec < startSec) return 0;
  const maxTicks = capSec != null ? Math.floor((capSec - startSec) / stepSec) : Infinity;
  return Math.min(maxTicks, Math.floor((gameTimeSec - startSec) / stepSec));
}
// B/38 - getMinionStats(minionType, gameTime): 능력치 계산 하나로 통합.
// 버그 방지 노트: 스탯은 "스폰 시점의 게임 시간" 기준으로 딱 한 번만
// 계산해서 그 미니언의 수명 동안 고정한다(중간에 성장 구간을 다시
// 계산하지 않음) - 실제 LoL도 이미 필드에 나가 있는 미니언이 매 프레임
// 눈에 띄게 강해지진 않고, 이 데모의 미니언 수명(대개 90초 성장 주기보다
// 훨씬 짧음)을 감안하면 차이가 미미해 불필요한 복잡도를 줄였다.
function minionUpgradeCount(gameTimeSec) { return Math.max(0, Math.floor((gameTimeSec - MINION_UPGRADE_START_SEC) / MINION_UPGRADE_STEP_SEC)); }
function getMinionStats(type, gameTimeSec) {
  if (GAME_MAP_ID === 'sr' && SR_MINION_STATS[type]) return srMinionStats(type, gameTimeSec); // 258차
  const d = MINION_STATS[type];
  const n = minionUpgradeCount(gameTimeSec);
  let maxHp, ad, armor = d.armor || 0;
  if (type === MINION_TYPE.MELEE) {
    maxHp = Math.min(d.hpBase + n * d.hpStepBase + d.hpStepAccel * n * (n - 1) / 2, d.hpMax); // 가속 등차수열
    ad = Math.min(d.adBase + n * d.adStep, d.adMax);
    armor = Math.min(Math.floor(n / d.armorEveryUpgrades), d.armorMax);
  } else if (type === MINION_TYPE.CASTER) {
    const f = Math.min(1, n / d.linearUpgrades);
    maxHp = d.hpBase + (d.hpMax - d.hpBase) * f;
    ad = d.adBase + (d.adMax - d.adBase) * f;
  } else {
    maxHp = Math.min(d.hpBase + n * d.hpStep, d.hpMax);
    ad = Math.min(d.adBase + n * d.adStep, d.adMax);
  }
  return { hp: maxHp, maxHp, ad, armor, magicResist: d.mr, attackSpeed: d.attackSpeed, range: d.range, moveSpeedLol: getMinionMoveSpeedLol(gameTimeSec) };
}
// 85차: 칼바람 미니언 골드 = 기본 + 90초마다 증가분(게임 시간 기준). 예전엔 협곡 값에, 공성·슈퍼는 "스폰 뒤 지난 웨이브/시간" 기준이었다.
function getMinionGoldValue(minion, gameTimeSec) {
  if (GAME_MAP_ID === 'sr' && SR_MINION_STATS[minion.type]) { const g = SR_MINION_STATS[minion.type]; return g.gold + g.goldPer * srMinionUpgradeCount(Math.max(0, minion.spawnedAt != null ? minion.spawnedAt : gameTimeSec)); } // 258차: 공성·슈퍼 49 + 강화당 1(위키 50 + 1)
  const d = MINION_STATS[minion.type];
  if (!d) return 0;
  return d.gold + (d.goldPer90 || 0) * Math.floor(Math.max(0, gameTimeSec) / 90);
}

