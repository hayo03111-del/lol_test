/* ============================================================
   0-A0Y. 기획안 기준 챔피언 데이터 (레벨/스킬레벨 스케일링)
   ------------------------------------------------------------
   가렌/다리우스: 기획안.txt 수치를 그대로 데이터화하고 실제 전투
   로직(_castQ/_castW/_castE/_castR, _beginAttackSwing, 패시브 틱)에
   연결한다. 세트/모데카이저/노틸러스는 이번 1차 작업에서는 "기본
   스탯/성장/패시브 설명"까지만 데이터로 반영해 레벨업/스탯창이
   정상 동작하게 하고, 스킬 실전 로직(Q/W/E/R 세부 판정)은 다음
   단계에서 이어서 구현한다(섹션 19 STEP 10 순서를 따름). 기획안에
   없는 수치는 절대 임의로 만들어 넣지 않는다(섹션 3/18 원칙).
   ============================================================ */
function growLinear(base, growth, level) { return base + growth * (level - 1); }
function growPercent(base, growthPercent, level) { return base * (1 + (growthPercent / 100) * (level - 1)); }
// 챔피언 "기본 스탯" 성장 공식(원작): 기본 + 성장 × (레벨-1) × (0.7025 + 0.0175 × (레벨-1)).
// 18레벨 값은 단순 직선과 같지만 중간 레벨에서는 더 낮다. 버그 수정: 예전엔 스탯에도
// growLinear(단순 직선)를 써서 2~17레벨 체력/공격력/방어력 등이 원작보다 높았다.
// (growLinear는 아리 패시브 회복처럼 "레벨에 정비례"하는 스킬 수치용으로 그대로 둔다.)
function statGrowthFactor(level) { const n = Math.max(0, (level || 1) - 1); return n * (0.7025 + 0.0175 * n); }
function growStat(base, growth, level) { return base + (growth || 0) * statGrowthFactor(level); }

// 기본 스탯/쿨다운/비용/사거리는 라이엇 공식 Data Dragon 16.20.1(PC 최신)과 전수 대조했다
// (tools/ddragon_compare.js 결과 - 레벨당 공격력은 Data Dragon이 0으로 내보내는 알려진 문제로 제외).
const CHAMPION_DATA = {
  yasuo: {
    displayName: '야스오',
    stats: {
      hp: 590, hpGrowth: 110, hpRegen: 6.5, hpRegenGrowth: 0.9,
      ad: 60, adGrowth: 2.5, attackSpeed: 0.697, attackSpeedGrowthPercent: 3.5,
      armor: 32, armorGrowth: 4.6, mr: 32, mrGrowth: 2.05,
      range: 175, moveSpeed: 345, mana: 0, manaGrowth: 0, manaRegen: 0, manaRegenGrowth: 0,
      // PC 위키 기본 스탯: 평타 선딜 22%, 공속 계수 0.67
      windupPercent: 0.22, attackSpeedRatio: 0.67,
    },
    passive: {
      name: '낭인의 길',
      // 의지(Intent): 다른 모든 출처의 치명타 확률 2배(V14.10에 2.5→2), 100% 초과분
      // 1%당 추가 공격력 0.5. 91차: 치명타 피해 감소는 26.1에 -10%로 다시 생겼고 26.17에 -5%로 줄었다
      // → 총 치명타 피해(기본 175% + 무한의 대검) × 0.95.
      // 예전 구조는 아이템이 없어도 치명타 확률을 항상 100%로 고정했다.
      critChanceMultiplier: 2.0, overcapCritToAd: 0.5, critDamage: 1.6625, critDamageModifier: 0.95,
      // 결의(Resolve): 이동한 거리 59/52.5/46(레벨 구간) 유닛마다 기류 1, 100에서
      // 챔피언/몬스터에게 피해를 받으면 1초 동안 보호막 125~600(레벨 비례).
      // 레벨 구간 1/7/13 확인(PC 위키 + 공략 "based on level 1 / 7 / 13").
      flowMax: 100, shieldBase: 125, shieldPerLevel: 27.941, shieldDurationSec: 1,
      flowUnitsPerStack: { breakpoints: [1, 7, 13], values: [59, 52.5, 46] },
    },
    Q: {
      // 쿨다운 4초·시전 시간 0.35초는 스킬 레벨과 무관한 고정 기준값이다(요네와 동일 -
      // 요네.bin YoneQ 수치와 champion_data 요네 주석 참고). 예전 [4,3.33,…,1.33]/
      // [0.4,…,0.13]은 "추가 공속에 따라 줄어드는 범위"를 레벨별 값으로 잘못 옮긴 것이었다.
      // 추가 공속 1%당 쿨다운 0.6%(최대 66.67%), 시전 시간 0.41667%(최대 50%) 감소.
      // 75차: 사거리 475 → 450(PC 위키 Template:Data Yasuo/Steel Tempest "Edge range 450", 폭 80 / 회오리 1150·180).
      name: '강철 폭풍', cooldown: [4, 4, 4, 4, 4], range: 450, width: 80,
      damageByLevel: [20,45,70,95,120], totalAdRatio: 1.0, // 241차: 게임 데이터 YasuoQ1Wrapper ADRatio 1.0
      stackDuration: 6, knockupDuration: 1, tornadoRange: 1100, circleRadius: 215, // 45차: EQ 원형 반경 215(PC 효과 반경 - riftpatchnotes/WR 위키). 375는 초창기 값
      castTime: [0.35, 0.35, 0.35, 0.35, 0.35],
      cdReductionPerBonusAs: 0.6, cdReductionMax: 0.6667, castReductionPerBonusAs: 0.41667, castReductionMax: 0.5,
      tornadoWidth: 180, tornadoSpeed: 1200, // 게임 데이터: TornadoRange 1100(이동 거리), YasuoQ3Mis 반지름 90(폭 180), 속도 1200
      damageType: 'PHYSICAL',
    },
    W: {
      name: '바람 장막', cooldown: [25,23,21,19,17], range: 400,
      width: [320,390,460,530,600], duration: 4, damageType: 'NONE',
      wallTravel: 350, wallTravelSec: 0.6, wallDrift: 50, // 80차: 0.6초 동안 350까지 나아간 뒤 남은 시간 동안 50 더 밀려남(PC 위키 Template:Data Yasuo/Wind Wall)
      castTimeSec: 0.013, // PC 위키(야스오 문서): 시전 시간 0.013초, 시전 중 이동 가능
    },
    E: {
      // 대상을 "관통해" 고정 거리(475)만큼 돌진, 돌진 속도 750 + 이동 속도의 60%.
      name: '질풍검', cooldown: [0.5,0.4,0.3,0.2,0.1], range: 475, dashDistance: 475, dashSpeedBase: 750, dashSpeedMsRatio: 0.6,
      damageMin: [70,85,100,115,130], damageMax: [140,170,200,230,260],
      bonusAdRatioMin: 0.2, bonusAdRatioMax: 0.4, apRatioMin: 0.6, apRatioMax: 1.2,
      targetCooldown: [10,9,8,7,6], stackDuration: 5, stackBonusPercent: 25, maxStacks: 4,
      damageType: 'MAGICAL',
    },
    R: {
      name: '최후의 숨결', cooldown: [70,50,30], range: 1400,
      // 대상(공중에 뜬 적 챔피언) 주변 400 안의 공중에 뜬 적 챔피언 전부를 1초 동안 띄운다(PC 위키).
      // 피해 계수는 "추가" 공격력 150%.
      damageByLevel: [200,350,500], bonusAdRatio: 1.5, knockupDuration: 1, targetRadius: 400,
      armorIgnoreBonusPercent: 0.60, buffDuration: 15, damageType: 'PHYSICAL',
    },
  },
  // 요네: LoL 공식 위키(wiki.leagueoflegends.com/en-us/Yone, V26.10 최종 수정
  // 기준) + 나무위키(요네 문서)를 기준으로 반영한 수치. 야스오와 형제
  // 챔피언이며 Q/패시브 치명타 배율/공속비례 쿨감(1.67% 공속당 1% 감소)
  // 수치가 야스오와 "완전히 동일"하다는 것이 나무위키에 명시돼 있어
  // 그 부분은 야스오 로직/공식을 그대로 재사용한다. 야스오와 달리
  // 요네에게는 이동 누적형 패시브 보호막(낭인의 길의 Flow)이 없다 -
  // 요네의 "Flow" 자원은 전혀 다른 용도(E 영혼해방 지속시간 타이머,
  // 최대 500 = 5.00초를 센티초 단위로 표시)이므로 야스오의
  // _yasuoGainFlowFromMovement/_yasuoOnTakeDamage 패시브 보호막 로직을
  // 요네에 이식하지 않는다(원작에 없는 효과를 만들어 넣지 않는다는 원칙).
  yone: {
    displayName: '요네',
    stats: {
      hp: 620, hpGrowth: 105, hpRegen: 7.5, hpRegenGrowth: 0.75,
      ad: 62, adGrowth: 2, attackSpeed: 0.625, attackSpeedGrowthPercent: 3.5,
      armor: 33, armorGrowth: 4.6, mr: 32, mrGrowth: 2.05,
      range: 175, moveSpeed: 345, mana: 0, manaGrowth: 0, manaRegen: 0, manaRegenGrowth: 0,
      // PC 위키 기본 스탯: 평타 선딜 22%
      windupPercent: 0.22,
    },
    passive: {
      name: '사냥꾼의 길',
      // Way of the Hunter: 다른 모든 출처의 치명타 확률이 2배로 적용되고,
      // 100%를 초과하는 치명타 확률 1%당 추가 공격력 0.5를 얻는다. 치명타
      // 피해량은 감소한다.
      // 수치 출처 갱신(요네.bin 실데이터, YonePassive.CritDamageMod=0.95):
      // 전역 기본 치명타 배율(critDamageMultiplier=2.0, CharacterRecord)에
      // CritDamageMod(0.95)를 곱해 190%가 된다. 이전에는 리그 오브 레전드
      // 위키 문서 텍스트("180%")를 그대로 반영했으나, 실제 게임 bin
      // 수치를 우선한다는 원칙(프로젝트 공통 원칙 - 닐라 등에서도 이미
      // 적용된 선례)에 따라 bin 값(190%)으로 교체한다. 무한의 검 보너스
      // (+27%p)는 위키에 나온 그대로 가산한다: 190%+27%=217%.
      // 업데이트(PC 패치 기록 대조): 위 190%는 "기본 치명타 피해 200%" 시절 기준이었다.
      // 현재 PC 기본 치명타 피해는 175%이고 요네는 치명타 피해 10% 감소(V14.20에서 -20%→-10%)
      // → 175% × 0.9 = 157.5%. 91차: 26.17에 감소가 -10% → -5%(175% × 0.95 = 166.25%).
      // 무한의 대검 보너스는 감소 전에 더한다((1.75 + 대검) × 0.95, calculateDamage/Q 계산).
      critChanceMultiplier: 2.0, overcapCritToAd: 0.5,
      critDamage: 1.6625, critDamageModifier: 0.95,
      // Steel and Spirit: 평타가 강철 검/아자카나의 검을 번갈아 사용하며,
      // 아자카나의 검 공격은 물리 50% + 마법 50%로 나뉘어 들어간다.
      // (요네.bin YonePassive.MagicDamageSplit=0.5로 재확인됨)
      azakanaSwordSplitRatio: 0.5,
    },
    Q: {
      name: '필멸의 검',
      // 공식 수치(요네.bin YoneQ 실데이터로 재확인):
      // QBaseCastTime=0.35, QAttackSpeedCastReductionPercent/Max=0.41667/0.5
      // (시전시간 최대 50% 감소 -> 0.175), QAttackSpeedCDPercent/Max=0.6/0.6667
      // (쿨다운 최대 66.67% 감소 -> 1.33). 레벨별 배열이 아니라 스킬 레벨
      // 무관 고정 기준값이므로 5칸 배열은 전부 같은 값으로 채운다.
      cooldown: [4,4,4,4,4], castTime: [0.35,0.35,0.35,0.35,0.35],
      range: 450, width: 80,
      // 2중첩(폭풍 구름) 강화 시: 요네 "본체"는 450만 돌진하지만(Q3MaxDistance/
      // MinDistance=450), 돌풍 "투사체"는 그 방향으로 계속 나아가 총 950까지
      // 적을 판정한다(YoneQ3Missile.castRange=950) - 즉 본체 돌진 거리(450)와
      // 돌풍 판정 사거리(950)가 서로 다르다(이전 구현은 이 둘을 혼동해서
      // 본체까지 950 이동시켰다 - bin 데이터로 수정).
      // 75차: 돌풍 폭 80 → 160(PC 위키 Template:Data Yone/Mortal Steel "WIDTH: Edge range 80 / 160" - 3타 돌풍이 160).
      dashRange: 450, missileRange: 1050, /* 120차: 위키 Template:Data Yone/Mortal Steel "Whirlwind total range 1050"(예전 950) */ dashAoEWidth: 200, /* 81차: 돌진 본체 충돌 반경 100 = 폭 200(PC 위키 Template:Data Yone/Mortal Steel "collision radius 100") */ missileWidth: 160,
      dashSpeed: 1500,
      damageByLevel: [25,50,75,100,125], totalAdRatio: 1.05, // 91차: 26.21 공격력 계수 110% → 105%
      stackDuration: 6, maxStacks: 2, knockupDuration: 0.75,
      damageType: 'PHYSICAL',
    },
    W: {
      name: '영혼 가르기',
      cooldown: 14, cooldownFloor: 6, castTime: 0.5, castTimeFloor: 0.19,
      range: 600, angleDeg: 80, // 사거리 700 → 600(가장자리 기준 원뿔 반경) (79차: PC 위키 Template:Data, 검색 요약 대조)
      // 수치 출처 갱신(요네.bin YoneW 실데이터로 재확인):
      // MaxHealthDamage(레벨1~5) = 7/8/9/10/11% (이전에 위키 문서 프로즈를
      // 옮기며 8/9/10/11/12%로 한 칸씩 밀려 잘못 반영했던 것을 수정).
      // 재수정(PC 위키 패치 기록 + RiftPatchNotes 두 출처 일치): 현재 8/9/10/11/12%(V25.8/26.10
      // 하향, 이전 10~14%). 위 "bin 7~11%"는 bin 배열의 0번(0랭크 자리)부터 읽어 한 칸 밀린
      // 것으로 보인다 - 공개 패치 기록 값으로 되돌린다.
      totalMixedDamageByLevel: [10,20,30,40,50], maxHpRatioByLevel: [8,9,10,11,12],
      // WShield 공식(bin GameCalculation): ByCharLevelInterpolation(40 -> 90,
      // 챔피언 레벨 1~18) + 보너스AD*0.65. 이전에 위키 문서의 "95.88"은
      // 오독이었다(bin 원본은 90.0으로 명시) - bin 수치로 교체.
      // 계수 65% 확정(PC 위키 - 75%는 아레나 전용 값이었다).
      shieldBase: 40, shieldGrowth: (90 - 40) / 17, shieldBonusAdRatio: 0.65,
      shieldDuration: 1.5, shieldFirstChampionBonusPercent: 100, shieldPerExtraChampionPercent: 50,
      // MinimumDamageMinions(bin ByCharLevelBreakpoints): 1레벨 30, 이후
      // 레벨당 +10(2~8레벨) -> 9레벨부터 +20/레벨(9~13) -> 14레벨부터
      // +40/레벨(14~18). MonsterDamageCap(bin, 레벨별 명시 배열): 1레벨
      // 140부터 레벨당 +10. 위키 프로즈("40-490"/"150-340")는 부정확한
      // 요약이었음 - bin 원본 수치로 교체하고 계단 규칙 자체를 저장한다.
      minDamageVsMinionBreakpoints: { level1: 30, steps: [{ fromLevel: 2, perLevel: 10 }, { fromLevel: 9, perLevel: 20 }, { fromLevel: 14, perLevel: 40 }] },
      maxDamageVsMonsterBase: 140, maxDamageVsMonsterPerLevel: 10,
      damageType: 'MIXED_PHYSICAL_MAGIC',
    },
    E: {
      name: '영혼해방',
      cooldown: [22,19,16,13,10], range: 300, dashSpeed: 1200,
      spiritFormDuration: 5, recastMinDelay: 0.5,
      recastCastTimeSec: 0.225, // PC 위키: 재시전 시전 시간 0.225초(최초 돌진은 시전 시간 없음)
      moveSpeedBonusMin: 0.10, moveSpeedBonusMax: 0.30, // bin StartingMS=0.10, MovementSpeed=0.30로 재확인
      markPercentByLevel: [25,27.5,30,32.5,35], // bin DeathmarkPercent(레벨1~5)로 재확인 - 명칭은 내부적으로 공유되는 스크립트 잔재(탈론류)이지만 수치 자체는 위키와 정확히 일치
      damageType: 'TRUE',
    },
    R: {
      name: '운명봉인',
      // bin YoneR로 재확인: BlinkDistanceBehindTarget=200(기존 가정과 일치),
      // ADRatio=0.8은 mStatFormula=2(보너스 스탯) 기준 - 총 AD가 아니라
      // 보너스 AD에 곱한다(기존 구현과 일치).
      cooldown: [120,100,80], castTime: 0.75, range: 1000, width: 225,
      totalMixedDamageByLevel: [200,400,600], bonusAdRatio: 0.80,
      stunDuration: 1, knockupDuration: 0.75, pullSpeed: 3000, blinkDistanceBehindTarget: 200,
      damageType: 'MIXED_PHYSICAL_MAGIC',
    },
  },
  renekton: {
    displayName: '레넥톤',
    stats: {
      hp: 660, hpGrowth: 111, hpRegen: 8, hpRegenGrowth: 0.75,
      ad: 69, adGrowth: 4.15, attackSpeed: 0.665, attackSpeedGrowthPercent: 2.75, // 112차: 공격력 성장 3.1 → 4.15(위키 Module:ChampionData·패치 기록 3.1 → 3.75 → 4.15)
      armor: 35, armorGrowth: 5.2, mr: 28, mrGrowth: 2.05,
      range: 125, moveSpeed: 345, mana: 0, manaGrowth: 0, manaRegen: 0, manaRegenGrowth: 0,
      // PC 위키 기본 스탯: 평타 선딜 17.73%
      windupPercent: 0.1773,
    },
    // PC 위키: 평타당 분노 5, 체력 50% 미만이면 분노 획득 50% 증가, 12초 비전투 후 0.25초마다 1씩(초당 4) 감소.
    passive: { name: '분노의 지배', rageMax: 100, empoweredThreshold: 50, lowHpThreshold: 0.5, lowHpMultiplier: 1.5, combatExitSec: 12, rageDecayInterval: 0.25, rageDecayAmount: 1 },
    Q: {
      // 반경 325 → 400, 강신(R) 중 480 (78차: PC 위키 Template:Data, 검색 요약 대조)
      name: '양떼 도륙', cooldown: 7, mana: 0, range: 400, damageByLevel: [60,90,120,150,180], bonusAdRatio: 1.0,
      rRangeBonus: 80, // R(강신) 중 Q 반경 400 → 480
      healNonChampion: [2,3,4,5,6], healNonChampionAdRatio: 0.02,
      healChampion: [12,20,28,36,44], healChampionAdRatio: 0.17, healChampionCap: [50,75,100,125,150],
      empoweredDamageByLevel: [90,135,180,225,270], empoweredBonusAdRatio: 1.4, // PC 위키: 5레벨 270(예전 275)
      empoweredHealNonChampion: [6,9,12,15,18], empoweredHealNonChampionAdRatio: 0.06,
      empoweredHealChampion: [36,60,84,108,132], empoweredHealChampionAdRatio: 0.51,
      empoweredHealChampionCap: [200,300,400,500,600], nonChampionRage: 2.5, championRage: 10, maxRageGenerated: 30,
      damageType: 'PHYSICAL'
    },
    W: {
      name: '무자비한 포식자', cooldown: [16,14,12,10,8], mana: 0, range: 175,
      damageByLevel: [10,40,70,100,130], totalAdRatio: 1.5, hits: 2, stunDuration: 0.75,
      empoweredDamageByLevel: [15,60,105,150,195], empoweredTotalAdRatio: 2.25, empoweredHits: 3, empoweredStunDuration: 1.5,
      bonusChampionRage: 10, empowerWindowSec: 7, damageType: 'PHYSICAL', // PC 위키: 7초 안의 다음 평타 강화
      castTimeSec: 0.2, postHitLockSec: 0.528, // PC 위키: 강화 평타 시전 0.2초, 이후 0.528초 이동·Q·E 불가(R로 해제)
    },
    E: {
      name: '자르고 토막내기', cooldown: [16,14.5,13,11.5,10], mana: 0, range: 450, // Data Dragon: 돌진 450(예전 550)
      dashSpeedBase: 760, dashSpeedMsRatio: 1.0, // 80차: 돌진 속도 760 + 이동 속도 100%(PC 위키 Template:Data)
      halfWidth: 45, rHalfWidthBonus: 50, // 돌진 경로 판정 반폭, R 중 +50 - 출처 확인 못 함(추정, 45차에 코드에서 데이터로 옮김)
      damageByLevel: [40,70,100,130,160], bonusAdRatio: 0.9,
      empoweredDamageByLevel: [70,115,160,205,250], empoweredBonusAdRatio: 1.35,
      armorShredByLevel: [25,27.5,30,32.5,35], armorShredDuration: 4,
      firstRageNonChampion: 2, firstRageChampion: 10, damageType: 'PHYSICAL'
    },
    R: {
      name: '강신', cooldown: [120,100,80], mana: 0, range: 375, // 반경 350 → 375 (79차: PC 위키 Template:Data, 검색 요약 대조)
      castTime: 0.125, duration: 15,
      bonusMaxHp: [300,500,700], immediateRage: 20, ragePerSecond: 5,
      sizeIncreasePercent: 20, // 28차: PC 위키 Dominus - 크기 20% 증가(Unit size 표: 판정 반경 80 → 96)
      damagePerSecond: [60,150,240], bonusAdRatio: 0.1, apRatio: 0.1, tickSec: 0.5, bonusAttackRange: 25, damageType: 'MAGICAL' // PC 위키: 0.5초마다 30/75/120(+추가 AD 5%+AP 5%), 사거리 +25
    },
  },
  garen: {
    displayName: '가렌',
    stats: {
      hp: 690, hpGrowth: 98, hpRegen: 8, hpRegenGrowth: 0.5,
      ad: 69, adGrowth: 4.5, attackSpeed: 0.625, attackSpeedGrowthPercent: 3.65,
      armor: 38, armorGrowth: 4.2, mr: 32, mrGrowth: 1.55,
      range: 175, moveSpeed: 340, mana: 0, manaGrowth: 0, manaRegen: 0, manaRegenGrowth: 0,
      // PC 위키 기본 스탯: 평타 선딜 18% (보정 0.5)
      windupPercent: 0.18, windupModifier: 0.5,
    },
    passive: {
      name: '인내심',
      desc: '8초 동안 피해를 입지 않거나 적 스킬에 맞지 않으면 5초마다 최대 체력의 일정 비율만큼 회복한다.',
      noDamageWindow: 8, tickInterval: 5,
      healPercentByLevel: [1.5, 1.7, 1.9, 2.1, 2.3, 2.5, 3.3, 4.1, 4.9, 5.7, 6.5, 7.3, 8.1, 8.5, 8.9, 9.3, 9.7, 10.1],
    },
    Q: {
      name: '결정타', cooldown: 8, mana: 0,
      moveSpeedBonusPercent: 35, moveSpeedDurationByLevel: [1.4, 1.95, 2.5, 3.05, 3.6],
      // 위키: "추가 물리 피해 30/60/90/120/150 (+ 공격력 50%)" - 평타 피해(공격력 100%)에
      // "더해지는" 값이다(합계 = 30~150 + 공격력 150%). 예전 adRatio: 1.5는 합계 계수를
      // 추가 피해 계수 자리에 넣어 평타 피해까지 AD 100%가 이중으로 들어갔다.
      damageByLevel: [30, 60, 90, 120, 150], adRatio: 0.5, silenceDuration: 1.5, enhancedWindow: 4.5,
      damageType: 'PHYSICAL',
    },
    W: {
      name: '용기', cooldown: [22, 19.5, 17, 14.5, 12], mana: 0,
      damageReductionPercentByLevel: [25, 29, 33, 37, 41], reductionDuration: 4,
      // 보호막 계수는 "추가 체력"의 18%(위키 "+ 18% bonus health") - 최대 체력 전체가 아니다.
      // 같은 0.75초 동안 강인함 60%도 함께 얻는다.
      shieldBaseByLevel: [65, 85, 105, 125, 145], shieldBonusHpPercent: 18, shieldDuration: 0.75,
      tenacityPercent: 60, tenacityDuration: 0.75,
      // 패시브: 유닛(미니언/몬스터/챔피언)을 "처치"할 때마다 방어력/마법 저항력 0.2, 최대 30.
      onTakedownArmor: 0.2, onTakedownMr: 0.2, onTakedownCap: 30,
    },
    E: {
      name: '심판', cooldown: [9, 8.25, 7.5, 6.75, 6], mana: 0, range: 325, spinDuration: 3, baseHits: 7,
      perHitDamageByLevel: [4, 7, 10, 13, 16], adRatioByLevel: [0.4, 0.43, 0.46, 0.49, 0.52],
      nearestBonusPercent: 25, critMultiplier: 1.3, nonChampionDamagePercent: 75, // PC 위키: 미니언·몬스터 75%
      armorShredPercent: 25, armorShredDuration: 6, armorShredHitsNeeded: 6,
      damageType: 'PHYSICAL',
    },
    R: {
      name: '데마시아의 정의', cooldown: [120, 100, 80], mana: 0, range: 400, castTime: 0.435,
      // 91차: 26.14에 고정 피해 150/250/350 → 125/200/275 (+ 대상 잃은 체력의 25/30/35%는 그대로).
      baseDamageByLevel: [125, 200, 275], missingHpPercentByLevel: [25, 30, 35],
      damageType: 'TRUE',
    },
  },
  darius: {
    displayName: '다리우스',
    stats: {
      hp: 652, hpGrowth: 114, hpRegen: 10, hpRegenGrowth: 0.95,
      ad: 64, adGrowth: 5, attackSpeed: 0.625, attackSpeedGrowthPercent: 1,
      armor: 37, armorGrowth: 5.2, mr: 32, mrGrowth: 2.05,
      range: 175, moveSpeed: 340, mana: 263, manaGrowth: 58, manaRegen: 6.6, manaRegenGrowth: 0.35,
      // PC 위키 기본 스탯: 평타 선딜 20% (보정 0.5)
      windupPercent: 0.20, windupModifier: 0.5,
    },
    passive: {
      name: '과다출혈',
      desc: '기본 공격/공격 스킬이 대상에게 5초에 걸친 물리 피해 출혈을 남긴다(최대 5중첩). 몬스터에는 250% 피해.',
      // PC 위키: 중첩당 1.25초마다 3.25~7.5(+추가 공격력 7.5%) = 5초간 4틱(예전 1초 간격은 오류).
      maxStacks: 5, dotDuration: 5, dotTickInterval: 1.25,
      // 1중첩 총 피해 13~30(레벨당 +1) + 0.3 추가AD, 최대(5)중첩 총 피해 65~150(레벨당 +5) + 1.5 추가AD
      oneStackBase: 13, oneStackGrowth: 1, oneStackBonusAdRatio: 0.3,
      maxStackBase: 65, maxStackGrowth: 5, maxStackBonusAdRatio: 1.5,
      empoweredDuration: 5, monsterMultiplier: 2.5,
      // 공격력증가량(최대 중첩 시 5초 AD버프): 30~230(PC 위키·패치 기록), 10렙까지 +5, 13렙까지 +10, 이후 +25.
      // (예전 주석의 "280"은 오래된 템플릿 값 - 아래 계산 결과는 원래부터 230이었다.)
      empoweredAdByLevel: (() => {
        const arr = [30];
        for (let lvl = 2; lvl <= 18; lvl++) {
          let step = lvl <= 10 ? 5 : (lvl <= 13 ? 10 : 25);
          arr.push(arr[lvl - 2] + step);
        }
        return arr;
      })(),
    },
    Q: {
      name: '학살', cooldown: [9, 8, 7, 6, 5], manaByLevel: [25, 30, 35, 40, 45],
      range: 460, handleRange: 240, prepDuration: 0.75, // 바깥 460 / 손잡이(안쪽) 240 (79차: PC 위키 Template:Data, 검색 요약 대조)
      bladeDamageByLevel: [50, 80, 110, 140, 170], bladeAdRatioByLevel: [1.0, 1.1, 1.2, 1.3, 1.4],
      handleDamageByLevel: [17.5, 28, 38.5, 49, 59.5], handleAdRatioByLevel: [0.35, 0.385, 0.42, 0.455, 0.49],
      healPercentOfLostHp: 17, healCapPercent: 51, damageType: 'PHYSICAL',
    },
    W: {
      // 원작 위키: "4초 안의 다음 기본 공격이 사거리 +25, 추가 물리 피해, 대상 90% 둔화(1초)".
      // 예전 slowPercent 40은 E(포획) 둔화 값과 혼동된 것으로 보인다.
      name: '마비의 일격', cooldown: 5, mana: 40, rangeBonus: 25, empowerWindow: 4,
      bonusAdRatioByLevel: [0.4, 0.45, 0.5, 0.55, 0.6], slowPercent: 90, slowDuration: 1,
      killManaRefundPercent: 90, killCdrPercent: 50, damageType: 'PHYSICAL',
    },
    E: {
      name: '포획', cooldown: [26, 23.5, 21, 18.5, 16], manaByLevel: [70, 60, 50, 40, 30],
      // 전방 부채꼴(50°, 반경 535) 안의 모든 적을 끌어온다.
      range: 535, castTime: 0.25, slowPercent: 40, slowDuration: 1, coneAngleDeg: 50, // PC 위키 Template:Data Darius/Apprehend: 각도 50°
      armorPenPercentByLevel: [20, 25, 30, 35, 40],
    },
    R: {
      name: '녹서스의 단두대', cooldown: [120, 100, 80], manaByLevel: [100, 100, 0],
      range: 475, castTime: 0.36, recastWindow: 20, // 사거리 460 → 475 (78차: PC 위키 Template:Data, 검색 요약 대조)
      minDamageByLevel: [125, 250, 375], maxDamageByLevel: [250, 500, 750],
      minAdRatio: 0.75, maxAdRatio: 1.5, perStackBonusPercent: 20,
      fearDuration: 1.5, damageType: 'TRUE',
    },
  },
  // 세트/모데카이저/노틸러스: 기본 스탯+패시브 설명만 우선 반영(다음 단계에서 Q/W/E/R 실전 로직 추가 예정)
  sett: {
    displayName: '세트',
    stats: {
      hp: 670, hpGrowth: 114, hpRegen: 7, hpRegenGrowth: 0.5,
      ad: 60, adGrowth: 4, attackSpeed: 0.625, attackSpeedGrowthPercent: 1.75,
      armor: 33, armorGrowth: 4.7, mr: 28, mrGrowth: 2.05,
      range: 125, moveSpeed: 340, mana: 0, manaGrowth: 0, manaRegen: 0, manaRegenGrowth: 0,
      // PC 위키 기본 스탯: 평타 선딜 21.429%
      windupPercent: 0.21429,
    },
    passive: {
      name: '투기장의 투지',
      desc: '왼손-오른손 번갈아 기본 공격(오른손이 추가 물리피해 + 8배 공격속도로 즉시 이어짐). 왼손 이후 2초 안에 오른손이 안 나가면 다시 왼손부터.',
      // [교차 검증] PC 위키 Template:Data Sett/Pit Grit: 오른손 추가 피해 "5 + (90-5)/17×(레벨-1)"(1→18 선형, 18레벨 90) + 추가 AD 55%.
      // 112차: 예전 100은 같은 공식을 20레벨까지 늘린 표의 끝값(20레벨)이었다 → 18레벨 90. 곡선도 위키 공식대로 선형(추정 아님).
      rightPunchDamageAtLevel1: 5, rightPunchDamageAtLevel18: 90, rightPunchBonusAdRatio: 0.55,
      rightHandAttackSpeedMultiplier: 8, leftHandTimeoutSec: 2,
      // [교차 검증] 잃은 체력 5%당 초당 추가 체력 재생 - 위키 0.5초마다 0.075/0.25/0.5/1(1/6/11/16레벨) → 초당 2배.
      // 112차: 위키 표의 5·6번째 값(1.025·1.05)은 19·20레벨 칸이다(18레벨까지만 오르는 협곡에선 쓰이지 않음). 예전엔 17·18레벨로 추정했다.
      // V25.17 패치 기록(초당 0.15/0.5/1/2, 1/6/11/16레벨)과도 같다.
      regenByLevelBreakpoints: { breakpoints: [1, 6, 11, 16], values: [0.15, 0.5, 1, 2] },
      aramRegenMissingHpStep: 10, // 180차: 칼바람 나락은 잃은 체력 10%당(원작 SettPassive DataValuesModeOverride.ARAM MissingHealthUnit 0.02)
    },
    Q: {
      name: '주먹다짐', cooldown: [9, 8, 7, 6, 5], mana: 0,
      moveSpeedBonusPercent: 30, moveSpeedDuration: 1.5, leftHandRangeBonus: 50,
      // PC 위키 Template:Data Sett/Knuckle Down: 10~50 + 대상 최대 체력의 (1% + 공격력 100당 1/1.5/2/2.5/3%).
      // 버그 수정: 예전엔 "공격력 100당 %"를 공격력 × 0.01~0.03 고정 피해로 계산했고, 기본 체력 비율도
      // 1~3%로 들어가 있었다(V14.5부터 전 레벨 1%).
      perHitFlatByLevel: [10, 20, 30, 40, 50], perHitMaxHpPercent: 1, perHitMaxHpPercentPer100AdByLevel: [1, 1.5, 2, 2.5, 3],
      enhancedWindow: 4, monsterCapPerHit: 400, // 180차: 원작 sett.bin SettQ Duration 4, MonsterCap 400(타격당)
      damageType: 'PHYSICAL',
    },
    W: {
      name: '강펀치', cooldown: [18, 16.5, 15, 13.5, 12], mana: 0,
      gritMaxHpPercent: 50, gritDecayDelay: 4, gritDecayPercentPerSec: 30, shieldDuration: 3,
      aram: { gritMaxHpPercent: 35, gritSpendPercent: 20 }, // 178차: 칼바람 나락 전용 값(원작 SettW DataValuesModeOverride.ARAM: StoredHealth 0.35, DamageConversionBase 0.20)
      strongGritPercent: 80, // 178차: 투지 바 80% 이상이면 강한 동작(Spell2_Strong)·강한 이펙트 - 원작 애니메이션 bin(Spell2 ConditionFloat ParBarPercent 0.8)
      shieldDecayDelaySec: 0.75, // PC 위키: 보호막 3초, 0.75초 뒤부터 감소
      // PC 위키 Template:Data Sett/Haymaker: 80~160 + 소모한 투지의 (25% + 추가 공격력 100당 25%).
      // 버그 수정: 예전엔 추가 공격력 25%를 고정 피해로 더했다(투지 비율에 붙는 계수였음).
      damageBaseByLevel: [80, 100, 120, 140, 160], gritSpendPercent: 25, gritSpendPercentPer100BonusAd: 25,
      range: 720, minRange: -25, damageType: 'TRUE', // 사거리 790 → 720(뒤쪽 25부터, 반경 720 원과 교집합) (79차: PC 위키 Template:Data, 검색 요약 대조)
      // 버그 수정(공식 수치 확인함 - League Wiki Sett/Patch_history:
      // "Target Range: 790. Width: 805 / 180. Angle: 27°."): 예전엔
      // 공식 발표치를 못 찾아서 "전방으로 갈수록 넓어지는 사다리꼴"이라는
      // 서술만으로 근사했는데, 실제 폭은 원거리(끝) 805 / 근거리(중심) 180
      // 였다 - half-width로 환산하면 끝=402.5, 중심=90. 예전 근사값
      // (중심 55, 끝 220)은 실제 폭의 절반 정도로 너무 좁았다.
      // 79차: 최신 Template:Data는 시작 폭 300 → 끝 폭 620, 중앙(고정 피해) 띠 70.
      // (예전 805/180은 출시 당시 값이고 27° 각도와도 맞지 않았다 - 300→620/720은 약 25°.)
      startHalfWidth: 150, centerHalfWidth: 35, endHalfWidth: 310,
    },
    E: {
      // 사거리 490 → 450 (78차: PC 위키 Template:Data, 검색 요약 대조)
      name: '안면강타', cooldown: [16, 14.5, 13, 11.5, 10], mana: 0, range: 450, width: 280, // 폭 280(앞뒤 140) (79차: PC 위키 Template:Data, 검색 요약 대조)
      damageByLevel: [50, 70, 90, 110, 130], adRatio: 0.6, slowPercent: 70, slowDuration: 0.5, stunDuration: 1,
      monsterBonusDamageMin: 125, monsterBonusDamageMax: 250, // 챔피언 레벨(1~18)에 선형 보간, 몬스터 전용
      damageType: 'PHYSICAL',
    },
    R: {
      name: '대미 장식', cooldown: [120, 100, 80], mana: 0, range: 400,
      maxDamageByLevel: [200, 300, 400], bonusAdRatio: 1.2, bonusHpPercentByLevel: [40, 50, 60],
      // 버그 수정(공식 수치 확인함 - League Wiki/공략 사이트 교차 확인):
      // "Enemies within the epicenter take [center] damage, and other
      // enemies hit by the shockwave take damage reduced by up to 75%
      // based on proximity" - 실제 수치(50/75/100, +30% 보너스 AD,
      // +10/12.5/15% 보너스체력)를 확인해보니 center 값의 정확히 25%다
      // (50/200=75/300=100/400=0.25, 1.2*0.25=0.3, 40*0.25=10 등 전부
      // 정확히 일치) - 즉 "충격파" 감쇠는 착지 중심에서 100% -> Effect
      // Radius 끝에서 25%로 선형 감소하는 하나의 공식이다. 별도의
      // shockwave 전용 계수를 새로 만들지 않고 falloff 비율(0.25~1.0)만
      // center 공식에 곱해서 구현한다.
      shockwaveFalloffFloor: 0.25,
      carryDistance: 600, slideDistance: 250, impactRadius: 600, // 공식 확인: "carry forward 600 units", "quickly sliding forward 250 units", "Effect Radius: 600"
      slowPercent: 99, slowDuration: 1, damageType: 'PHYSICAL',
    },
  },
  nilah: {
    displayName: '닐라',
    stats: {
      hp: 570, hpGrowth: 101, hpRegen: 6, hpRegenGrowth: 0.9,
      ad: 58, adGrowth: 2, attackSpeed: 0.697, attackSpeedRatio: 0.67, attackSpeedGrowthPercent: 1.25, // 112차: 공속 계수 0.67(위키 Module:ChampionData as_ratio - 예전엔 기본 공속 0.697을 계수로 썼다)
      armor: 27, armorGrowth: 4.2, mr: 32, mrGrowth: 2.05,
      range: 225, moveSpeed: 340, mana: 350, manaGrowth: 35, manaRegen: 8.2, manaRegenGrowth: 0.7,
      // PC 위키 기본 스탯: 평타 선딜 22%
      windupPercent: 0.22,
    },
    passive: {
      name: '영원한 기쁨',
      xpLostCompensationPercent: 50,
      allyHealBonusPercent: 7.5, allyShieldBonusPercent: 15,
      sharedShieldMaxDuration: 4,
      qOverhealShieldDuration: 4,
      rOverhealShieldDuration: 6,
    },
    Q: {
      name: '무형의 검', cooldown: 4, mana: 30, range: 600,
      // 데이터 수정(실제 bin 확인): Q의 실제 판정 폭은 150이 아니라 80이다
      // (NilahQ의 mLineWidth=80, 그리고 화면 표시용 TargeterDefinitionLine의
      // lineWidth도 레벨별로 전부 80으로 일치 - 두 값이 서로 다른 소스에서
      // 같은 숫자로 확인됨). 예전 150은 정확한 근거 없이 들어간 값이었다.
      // E 돌진 중 Q(웨이브)는 완전히 다른 오브젝트(NilahEQMis)라 폭도
      // 다르다 - mLineWidth=125, mMissileSpec.mMissileWidth도 125로 확인.
      // 76차: 폭 80 → 150. 원작 위키(Nilah "WIDTH: Edge range 150")가 기준이다 - 위 bin 값 80은 반폭에 가까운 값으로 보인다
      // (가장자리 기준 전체 폭 150의 반 75 + 여유). E 중 Q(웨이브) 125는 위키 수치를 찾지 못해 그대로 둔다.
      impactRadius: 150, waveImpactRadius: 125, coneAngleDeg: 60,
      // 데이터 수정(현재 패치 기준 실제 값 확인): 패시브의 크리티컬 확률 기반
      // 방어구 관통/생명흡수는 출시 초기 수치(30%/20%)가 그대로 남아있었다.
      // 여러 차례 밸런스 패치를 거쳐 현재는 방어구 관통 0~33%, 생명흡수 0~15%
      // (크리티컬 확률에 비례)로 확정되어 있다.
      // V26.01: 방어구 관통 0~33% → 0~30%. 흡혈(챔피언 대상 회복)은 현재 0~20%(PC 위키).
      armorPenFromCritPercent: 30, lifestealFromCritPercent: 20,
      damageBaseByLevel: [0,10,20,30,40], totalAdRatio: 1.0,
      critMultiplier: 1.7, critMultiplierIE: 1.91,
      rangeBonus: 125, empoweredDuration: 4,
      attackSpeedStartPercent: 10, attackSpeedPerChampionLevelPercent: 2.941, attackSpeedMaxPercent: 60,
      // 닐라 Q 공격 속도 증가는 스킬 랭크가 아니라 챔피언 레벨에 따라 10%에서 시작해
      // 레벨당 +2.941%씩 증가하며 최대 60%에서 제한한다.
      extraConeTotalAdRatio: 1.0, coneDuration: 4,
      // 91차: 감소 배율과 처형은 Q 칼날이 아니라 강화 평타 원뿔의 "주 대상 외" 비챔피언에만 적용된다(PC 위키 현행).
      // 미니언 33%, 몬스터 100%(25.17에 10% → 100%), 원뿔에 맞고 체력 20 이하로 남은 미니언은 처형. 예전엔 Q 칼날에 걸려 있었다.
      coneMinionDamageMultiplier: 0.33, coneMonsterDamageMultiplier: 1.0, coneExecuteMinionHp: 20,
    },
    W: {
      name: '승리의 장막', cooldown: [26,25,24,23,22], mana: [60,45,30,15,0],
      duration: 2.25, allyDuration: 1.5, range: 150, moveSpeedPercent: [15,17.5,20,22.5,25],
      magicDamageReductionPercent: 25,
      // 데이터 추가(실제 bin 확인 - ExtensionBonus 구현): 아군과 효과를
      // 공유하는 판정 범위. duration(2.25) - allyDuration(1.5) =
      // ExtensionBonus(0.75)가 정확히 일치해서, "이 범위 안에 머무는 동안은
      // 공유 지속시간이 닐라 본인 지속시간까지 늘어난다"는 의도로 해석했다.
      areaTriggerSize: 150,
    },
    E: {
      name: '급류', cooldown: 0.5,
      // 데이터 수정: E 마나 비용이 40으로 되어 있었는데, 현재 패치 기준
      // 실제 값은 30이다(위키 3곳 이상 교차 확인).
      mana: 40, range: 550, maxCharges: 2, // Data Dragon 16.20.1: 40(예전 30)
      dashDistance: 450, // 81차: 대상 지정 사거리 550, 돌진은 대상 방향 고정 거리 450(PC 위키 Template:Data Nilah/Slipstream "range 450")
      // 데이터 수정: 재충전 시간 [26,22.5,19,15.5,12]는 출시 초반 상향
      // 이후의 값(12.13 패치에서 강화 시간이 늘어난 값)이 그대로 남아있던
      // 것으로 보인다 - 이후 다시 조정되어 현재는 [22,19.5,17,14.5,12]다.
      rechargeTime: [22,19.5,17,14.5,12], damageByLevel: [60,70,80,90,100], bonusAdRatio: 0.2,
      // 데이터 수정(실제 bin 확인): E의 실제 판정 폭은 50이다(NilahE의
      // mLineWidth=50, 그리고 화면 표시용 TargeterDefinitionLine의
      // lineWidth도 레벨별로 전부 50 - 두 소스가 일치해서 신뢰도가 높다).
      // 예전 0.28(world 단위, 약 27.8 LoL 단위 상당)은 근사치였는데,
      // 실제 값(25, =50의 절반)으로 정확히 환산해서 대체한다.
      dashDuration: 0.16, pathHalfWidthWorld: lolRangeToWorld(25),
    },
    R: {
      name: '환희', cooldown: [110,95,80], mana: 100, damageRadius: 450, healRadius: 1500,
      channelDuration: 1, tickInterval: 0.25,
      // 버그 수정: 틱(0.25초×4회)마다 총합값(60/100/140 + 40%)을 넣어 4배 피해가 들어갔다.
      // PC 위키: 틱당 15/25/35 + 추가 AD 10%(총 60/100/140 + 40%).
      tickDamageByLevel: [15,25,35], tickBonusAdRatio: 0.1,
      finalDamageByLevel: [125,225,325], finalBonusAdRatio: 1.0,
      healBasePercent: 20, healCritPercentPerCrit: 0.3, nonChampionHealMultiplier: 0.10,
      shieldDuration: 6,
      // 데이터 추가(실제 bin 확인): 지금까지는 "초과 회복량을 보호막으로
      // 전환"만 구현되어 있었는데, 실제 스펠 데이터에 이것과는 별개로
      // ShieldCalc(ShieldBase + 100% 보너스AD)라는 확정 보호막 공식이 따로
      // 있다. ShieldBase 배열([15,65,115,165,215,265,315])은 인덱스 0이
      // 아니라 1/2/3번째가 실제 랭크 1/2/3 값이다 - DamageBase 배열도 같은
      // 구조([-10,0,10,20,30,40,50])이고 그 인덱스 1/2/3(0,10,20 -> 아니,
      // 정확히는 인덱스 순서 확인: 실제로 이미 검증된 finalDamageByLevel
      // [125,225,325]와 DamageBase 인덱스 1~3이 정확히 일치한다) - 그래서
      // ShieldBase도 같은 규칙으로 인덱스 1~3인 [65,115,165]를 실제 랭크
      // 1/2/3 값으로 사용한다.
      // 예전 "시전 즉시 고정 보호막(ShieldBase + 추가 AD 100%)"은 PC 위키 어디에도 없어 제거 - 원작 R의
      // 보호막은 초과 회복량 전환(6초)뿐이다.
      // 미구현이었던 부분 추가: 원작 R은 "각 타격마다 대상을 10% 슬로우
      // (3초, 다시 맞으면 갱신)"시킨다 - 지금까지 데미지/끌어당기기만
      // 구현되어 있고 슬로우 자체가 완전히 빠져 있었다.
      slowPercent: 10, slowDuration: 3,
    },
  },
  mordekaiser: {
    displayName: '모데카이저',
    stats: {
      hp: 645, hpGrowth: 104, hpRegen: 5, hpRegenGrowth: 0.75,
      ad: 61, adGrowth: 4, attackSpeed: 0.625, attackSpeedGrowthPercent: 1,
      armor: 37, armorGrowth: 4.2, mr: 32, mrGrowth: 2.05,
      range: 175, moveSpeed: 335, mana: 0, manaGrowth: 0, manaRegen: 0, manaRegenGrowth: 0,
      // PC 위키 기본 스탯: 평타 선딜 21.133%
      windupPercent: 0.21133,
    },
    passive: {
      name: '암흑 탄생',
      desc: '기본 공격에 주문력 40% 추가 마법 피해. 기본 스킬/공격 3회 적중 시 4초간 오라 피해+이동속도(적중마다 갱신).',
      apRatio: 0.4, hitsForAura: 3, auraDuration: 4,
      // [교차 검증] PC 위키 Template:Data Mordekaiser/Darkness Rise: 초당 5(+주문력 30%)(+대상 최대 체력 "1 to 5", 레벨 선형 - 위키 pplevel 공식).
      auraDamagePerSec: 5, auraApRatio: 0.3, auraTargetMaxHpPercentAtLevel1: 1, auraTargetMaxHpPercentAtLevel18: 5,
      auraTickSec: 0.25, // 피해는 짧은 틱으로 나눠 들어감(원작 0.125초 단위 - 여기선 0.25초)
      // 이동 속도 3/6/9%(레벨 비례): V10.1에 3% 고정으로 내려갔다가 V12.8에 3/6/9%로 복구(PC 위키).
      // [교차 검증] 112차: 위키 Template:Data의 레벨 구간 표기 "3 to 18 | 1;6;11;19;24;30" - 협곡(18레벨까지)에선 1/6/11레벨 3/6/9%(추정 표시 해제).
      auraMoveSpeedByLevel: { breakpoints: [1, 6, 11], values: [3, 6, 9] }, auraRange: 375,
      stackDuration: 4, // 중첩은 챔피언/대형 몬스터 적중마다 1, 4초 지속(적중 시 갱신), 최대 3
    },
    Q: {
      // PC 위키: 사거리 625(가장자리 22.5~625), 폭 90~150의 전방 직사각형 판정. 예전 575 + 지점 원형 판정은 근거 없음.
      name: '말살', cooldown: [8, 7, 6, 5, 4], mana: 0, range: 625, width: 320, widthStart: 320, widthEnd: 320, // 220차: 원작 mordekaiser.bin DataValues RectangleWidth 160(반폭) → 폭 320 직사각형(예전 79차 위키 값 90→150은 공식 영상의 이펙트 폭 ≈360보다 훨씬 좁았다)
      damageByLevel: [80, 115, 150, 185, 220], bonusAdRatio: 1.2, apRatio: 0.7,
      // 챔피언 레벨(스킬 레벨과 별개) 보너스 고정 피해: 10레벨부터 매
      // 레벨 +5, 18레벨에 45로 최대(요청 그대로 "0~45(10레벨부터 5씩 증가)").
      // 단일 대상 적중 시 보너스%까지 함께 곱해진다(사용자가 준 "최대
      // 마법피해" 수치의 +67.5 = 45×1.5와 정확히 일치 - Node로 검증 완료).
      // V26.20: 0~45 → 0~63(레벨 비례). 10레벨부터 레벨당 +7로 18레벨 63(예전 +5×9=45와 같은 구조로 추정).
      levelBonusDamage: { startLevel: 10, perLevel: 7, maxLevel: 18 },
      singleTargetBonusPercentByLevel: [30, 35, 40, 45, 50], damageType: 'MAGICAL',
    },
    W: {
      name: '불멸', cooldown: [12, 11, 10, 9, 8], mana: 0,
      dealtDamageBankPercent: 45, takenDamageBankPercent: 7.5, nonChampionBankPercent: 25, // 챔피언 아닌 유닛 피해는 75% 감소 흡수 = 25%만 반영
      minShieldMaxHpPercent: 5, maxShieldMaxHpPercent: 30, shieldDecayDuration: 4, // PC 위키: 보호막 4초(감소) - 예전 6초
      recastHealPercentByLevel: [35, 37.5, 40, 42.5, 45],
      recastMinDelaySec: 0.5, // PC 위키(Indestructible 템플릿): 첫 시전 0.5초 뒤 재시전 가능
    },
    E: {
      // PC 위키: 시전 사거리 700, 판정 직사각형 길이 800·폭 200, 0.5초 뒤 250 유닛 끌어당김.
      name: '죽음의 손아귀', cooldown: [16, 14, 12, 10, 8], mana: 0, range: 700, areaLength: 800, areaWidth: 200, pullDistance: 250,
      areaFarExtra: 200, // 81차: 위키 사거리 "700 / 900" - 판정 끝이 지정 지점 + 200(최대 900)
      magicPenPercentByLevel: [5, 7.5, 10, 12.5, 15],
      damageByLevel: [60, 80, 100, 120, 140], apRatio: 0.45, pullDelay: 0.5, damageType: 'MAGICAL',
    },
    R: {
      name: '죽음의 세계', cooldown: [120, 110, 100] /* Data Dragon 16.20.1 */, mana: 0, range: 650, castTime: 0.5,
      duration: 7, statStealPercent: 10, sizeStealPercent: 10, /* 83차: 크기 ±10%(0.25초에 걸쳐, 대상은 끝나면 즉시 복귀) */ // PC 위키 V26.15(13% → 10%): 대상 현재 체력·공격력·주문력·공속·방어력·마저 10%, 크기 ±10%
      realmRadius: 1200, // PC 위키: 일반 맵 지형을 그대로 가진 반경 1200 경기장(중심은 커뮤니티 자료 - mordekaiser_death_realm.js)
    },
  },
  nautilus: {
    displayName: '노틸러스',
    stats: {
      hp: 646, hpGrowth: 100, hpRegen: 8.5, hpRegenGrowth: 0.55,
      ad: 58, adGrowth: 3.3, attackSpeed: 0.706, attackSpeedGrowthPercent: 1,
      armor: 39, armorGrowth: 4.95, mr: 32, mrGrowth: 2.05,
      range: 175, moveSpeed: 325, mana: 400, manaGrowth: 47, manaRegen: 8.65, manaRegenGrowth: 0.5,
      // PC 위키 기본 스탯: 평타 선딜 30.637%, 공속 계수 0.612
      windupPercent: 0.30637, attackSpeedRatio: 0.612,
    },
    // 수치 출처: 사용자 원본 자료에는 노틸러스 스킬 수치가 없다(패시브 설명만
    // 있음). 공개 LoL 자료를 웹 검색 스니펫으로 교차 확인한 값을 쓰고, 확인하지
    // 못한 값은 옆에 "미확인"으로 표시했다 - 원문을 받으면 그 값만 바꾸면 된다.
    passive: {
      name: '강력한 일격', desc: '첫 공격이 추가 물리 피해 + 속박(동일 대상 6초 1회).',
      // [교차 검증] PC 위키 Template:Data Nautilus/Staggering Blow: "14 + (116-14)/17×(레벨-1)" → 1→18 선형 14~116.
      // 112차: 91차의 128은 같은 공식을 20레벨까지 늘린 표의 끝값(20레벨)이었다 → 116(V13.3 패치 기록과도 같다).
      bonusDamageAtLevel1: 14, bonusDamageAtLevel18: 116,
      rootByLevel: { breakpoints: [1, 6, 11, 16], values: [0.75, 1.0, 1.25, 1.5] }, // [교차 검증] 112차: 위키 "0.75 to 1.5 for 4 | 1 to 16" = 1/6/11/16레벨(V9.12 패치 기록도 같다) - 미확인 표시 해제
      sameTargetCooldownSec: 6, // 91차: 소환사의 협곡 6초(V9.6부터 전 레벨 6초, Leaguepedia·위키 현행). 5초는 아레나 값
    },
    Q: {
      // 사거리 1150 → 1122 (78차: PC 위키 Template:Data, 검색 요약 대조)
      name: '닻줄 견인', cooldown: [14, 13, 12, 11, 10], mana: 60, range: 1122,
      damageByLevel: [85, 125, 165, 205, 245], apRatio: 0.9, damageType: 'MAGICAL', // 26.18 피해 조정 반영, AP 계수 90%
      missileSpeed: 2000, width: 180, // PC 위키 Template:Data Nautilus/Dredge Line: 속도 2000, 폭 180(가장자리)
      castTimeSec: 0.25, // PC 위키: 시전 시간 0.25
      pullDurationSec: 0.9, stunDurationSec: 1, // 28차: PC 위키 - 적 명중 시 서로 0.9초에 걸쳐 끌려가고 대상 1초 기절(30차: 0.9초 = 최대 사거리 기준으로 해석, 가까우면 더 빨리)
      terrainRefundPercent: 50, // 지형에 맞으면 재사용 대기시간·마나 50% 환급
    },
    W: {
      name: '타이탄의 분노', cooldown: 12, mana: 60, durationSec: 6,
      shieldByLevel: [50, 60, 70, 80, 90], shieldMaxHpPercentByLevel: [8, 9, 10, 11, 12],
      onHitDamageByLevel: [30, 40, 50, 60, 70], onHitApRatio: 0.4, onHitSecondHalfDelaySec: 1.25, splashRadius: 250, // 91차: 절반 즉시 + 절반 1.25초 뒤(예전 2초 지속 피해) // 주변 피해 반경 350 → 250 (79차: PC 위키 Template:Data, 검색 요약 대조)
      damageType: 'MAGICAL',
    },
    E: {
      // 바깥 반경 600 → 590(세 번의 파동 0~350 / 215~465 / 350~590) (78차: PC 위키 Template:Data, 검색 요약 대조)
      name: '역류', cooldown: [7, 6.5, 6, 5.5, 5], mana: [50, 60, 70, 80, 90], radius: 590,
      damageByLevel: [55, 90, 125, 160, 195], apRatio: 0.5, damageType: 'MAGICAL',
      // PC 위키: 폭발 3회(의도된 간격 0.25초), 두 번째 이후 폭발은 50% 피해, 둔화는 1.5초에 걸쳐 감쇠(2→1.5초 패치).
      explosionCount: 3, subsequentDamagePercent: 50,
      explosionIntervalSec: 0.25,
      waveRings: [[0, 350], [215, 465], [350, 590]], // 80차: 파동마다 고리 범위(가까이 있으면 첫 파동만) (80차: PC 위키 Template:Data, 검색 요약 대조)
      // PC 위키(노틸러스 문서): 시전 시간 0.25초. 폭발은 시전이 끝난 뒤 0 / 0.297 / 0.561초(의도는 0.25 간격, 위키 실측 유효 시각).
      castTimeSec: 0.25, explosionOffsetsSec: [0, 0.297, 0.561],
      slowPercentByLevel: [30, 35, 40, 45, 50], slowDecaySec: 1.5,
      monsterBonusByLevel: [125, 165, 205, 245, 285], monsterBonusApRatio: 0.5, // 204차(공식 위키): 몬스터에게 첫 파동 추가 마법 피해
      waveForwardOffset: 25, // 204차(공식 위키): 첫 파동은 노틸러스 중심, 둘째·셋째 파동은 시전 위치에서 앞쪽 25 중심(시전 뒤 움직여도 그 자리)
      explosionFxCounts: [8, 9, 10], // 204차(공식 위키): 폭발 그림 8·9·10개, 하나는 바라보는 방향에서 시작
    },
    R: {
      name: '폭뢰', cooldown: [120, 100, 80], mana: 100, range: 825,
      damageByLevel: [150, 275, 400], apRatio: 0.8,
      pathDamageByLevel: [125, 175, 225], pathApRatio: 0.4,
      stunByLevel: [1, 1.5, 2], // 204차(공식 위키): 경로·주 대상 모두 이 시간만큼 기절, 주 대상은 같은 시간 에어본(경로는 1초 에어본)
      pathKnockupSec: 1, // PC 위키: 경로 폭발에 맞은 적은 1초 공중에 뜸(0.5초 → 1초 패치). 예전 0.75는 근거 없던 값
      // PC 위키(노틸러스 문서·Depth Charge 템플릿): 경로는 0.264초마다 충격파 위치에서 반경 225 폭발(예전엔 미확인 폭 300의 연속 판정).
      pathEruptionRadius: 225, pathEruptionIntervalSec: 0.264, finalEruptionRadius: 300, // 81차: 대상 위치 마지막 폭발 반경 300
      // PC 위키 Template:Data Nautilus/Depth Charge: 시전 0.46초, 충격파 속도 275에서 초당 +466.67 가속.
      shockwaveSpeed: 275, shockwaveAccelPerSec: 466.67,
      castTimeSec: 0.46,
      damageType: 'MAGICAL',
      maxChaseDist: 3000, // 204차(공식 위키): 대상이 충격파에서 3000 넘게 멀어지면 그 자리에서 마지막 폭발. 대상이 죽어도 쫓기를 멈추지 않는다(마지막 위치까지)
    },
  },
  rammus: {
    displayName: '람머스',
    // 38차. 수치 출처: 기본 스탯·재사용 대기시간·마나·사거리는 Data Dragon 16.20.1(GitHub 미러). 스킬 수치는 25.12 개편
    // (+25.13) 패치 노트·위키 패치 기록 요약을 검색으로 교차 확인한 값. 확인하지 못한 값은 "추정"으로 표시했다.
    stats: {
      hp: 645, hpGrowth: 100, hpRegen: 8, hpRegenGrowth: 0.55,
      ad: 65, adGrowth: 2.75, attackSpeed: 0.7, attackSpeedRatio: 0.625, attackSpeedGrowthPercent: 2.215, /* 83차: 공속 계수 0.625(PC 위키) */ // adGrowth: Data Dragon이 0으로 내보내는 알려진 문제 - 2.75는 추정
      armor: 35, armorGrowth: 4.5, mr: 32, mrGrowth: 2.05,
      range: 125, moveSpeed: 335, mana: 310, manaGrowth: 33, manaRegen: 7.85, manaRegenGrowth: 0.5,
      windupPercent: 0.2292, // 39차: LeagueSandbox Rammus.json(4.20) AttackDelayCastOffsetPercent -0.0708 → 0.3 - 0.0708
    },
    passive: {
      name: '가시박힌 껍질', desc: '총 방어력과 총 마법 저항력의 15%만큼 추가 공격력을 얻습니다.',
      armorToAdPercent: 15, mrToAdPercent: 15, // 25.12: 평타 추가 마법 피해 → 총 방어력·마저 15% 추가 공격력
    },
    Q: {
      name: '대회전', cooldown: [12, 10.5, 9, 7.5, 6], mana: 60, damageType: 'MAGICAL', collisionRadius: 75, // 재사용 대기시간은 구르기가 끝난 뒤부터 돈다. 81차: 충돌 반경 75(PC 위키)
      damageByLevel: [80, 120, 160, 200, 240], apRatio: 1.0, // 25.12: 80~200 → 80~240. AP 100%
      rollDurationSec: 6, recastLockSec: 1, // 최대 6초, 1초 뒤부터 재사용으로 끝낼 수 있다
      msPercentPerSecAt1: 25, msPercentPerSecAt18: 39.17, msPercentCapAt1: 150, msPercentCapAt18: 235, // [교차 검증] 112차: 위키 "150 + (235-150)/17×(레벨-1)" → 18레벨 235%(초당 235/6). 예전 245는 20레벨 칸 값에 가까운 옛 값
      impactRadius: 250, knockbackDistance: 125, knockbackSec: 0.15, stunSec: 0.4, // [추정] knockbackSec(밀려나는 시간)은 공개 수치 없음, stunSec 0.4도 위키에 "Estimated"로 표시
      slowPercentByLevel: [40, 50, 60, 70, 80], slowDurationSec: 1,
      // 공 회전 속도 - 수치 공개 없음(연출 추정). 원작은 람머스 모습이 안 보일 만큼 빨리 돈다(43차):
      // 제자리에서도 초당 spinBaseRevPerSec 바퀴 + 실제 굴러간 거리 회전 × spinRollMult(시작 약 8 → 최고 약 13바퀴/초).
      // 회전이 spinBlurFromRev~spinBlurFullRev 바퀴/초로 빨라지는 동안 번진 껍데기(모션 블러 대용)가 spinBlurMaxOpacity까지 덮는다.
      spinBaseRevPerSec: 5, spinRollMult: 3, spinBlurFromRev: 2, spinBlurFullRev: 4.5, spinBlurMaxOpacity: 0.92,
    },
    W: {
      name: '몸 말아 웅크리기', cooldown: 7, mana: 40, durationSec: 7, recastLockSec: 1, // 25.12: 6 → 7초. 112차: 재사용 1초 뒤부터(위키 "can be recast after 1 second" - 예전 0.5초 추정)
      // 112차: V26.21 추가 방어력 27~47 → 25~45, V26.01 핫픽스 추가 마법 저항력 27~47 → 20~40(위키 패치 기록).
      bonusArmorByLevel: [25, 30, 35, 40, 45], bonusMrByLevel: [20, 25, 30, 35, 40],
      // 112차: V26.21 총 방어력·총 마법 저항력 비례 30~60% → 30~50%(위키 패치 기록·Template:Data).
      armorPercentByLevel: [30, 35, 40, 45, 50], mrPercentByLevel: [30, 35, 40, 45, 50],
      // 91차: 반사 피해 15 + 총 방어력 10% + 총 마법 저항력 10%(PC 위키 Template:Data Rammus/Defensive Ball Curl, 레벨 무관).
      // 예전 값(15~55 + 추가 방어력 10%)은 옛 버전 수치였다.
      returnDamage: 15, returnArmorRatio: 0.1, returnMrRatio: 0.1, damageType: 'MAGICAL',
    },
    E: {
      name: '광란의 도발', cooldown: 12, mana: 50, range: 325,
      tauntDurationByLevel: [1.2, 1.4, 1.6, 1.8, 2.0], // 위키 Template:Data Rammus/Frenzying Taunt(1.2~2초) - 111차: "추정" 표시를 지웠다
    },
    R: {
      name: '지진 폭격', cooldown: [120, 105, 90], mana: 100, damageType: 'MAGICAL',
      damageByLevel: [150, 250, 350], apRatio: 0.6, structureDamageMultiplier: 2, // 25.12: 100~250 → 150~350. 구조물 2배(위키)
      slowPercentByLevel: [30, 40, 50], slowDurationSec: 1.5, aftershockCount: 3, aftershockDurationSec: 3.5, // 여진은 둔화만(25.12에서 여진 피해 삭제)
      powerballKnockupSec: 0.75, // 대회전 중 사용 시 중앙 적 공중에 뜸 + 대회전 피해. 112차: 0.75초(위키 Template:Data Rammus/Soaring Slam - 예전 1초 추정)
      radius: 400, centerRadius: 200, rangeBase: 800, // 반경 300 → 400, 중앙 150 → 200 (78차: PC 위키 Template:Data, 검색 요약 대조)
      rangeMsRatio: 1.5, // 81차: 사거리 max(800, 이동 속도 150%). 91차: 멀리 뛸수록 중앙 피해가 늘던 효과(최대 +50%)는 원작에서 삭제됨 - 거리와 무관하게 같은 피해
      jumpSec: 0.75, // 도약 시간(800 기준 약 1067/초 - 위키 속도 범위 900~2000 안)
    },
  },
  lux: {
    displayName: '럭스',
    // 47차(사용자가 만든 럭스 확장을 저장소 구조로 옮김). 기본 스탯·재사용 대기시간·마나·사거리는 Data Dragon 16.20.1.
    // 피해·보호막·둔화 수치는 사용자 확장 값(위키 일부 대조 - 패치마다 달라 "추정"으로 본다).
    stats: {
      hp: 580, hpGrowth: 99, hpRegen: 5.5, hpRegenGrowth: 0.55,
      ad: 54, adGrowth: 3.3, attackSpeed: 0.669, attackSpeedGrowthPercent: 3, // 207차: 공격력 성장 3.3(위키 Module:ChampionData 현재 dam_lvl 3.3 - 112차의 3은 예전 패치 값)
      armor: 21, armorGrowth: 5.2, mr: 30, mrGrowth: 1.3,
      range: 550, moveSpeed: 330, mana: 440, manaGrowth: 23.5, manaRegen: 9, manaRegenGrowth: 0.8,
      windupPercent: 0.15625, attackSpeedRatio: 0.625, // LeagueSandbox Lux.json AttackDelayCastOffsetPercent -0.14375 → 0.3 - 0.14375
    },
    passive: {
      name: '광채', desc: '공격 스킬에 맞은 적에게 6초간 빛을 남기고, 기본 공격이나 최후의 섬광으로 터뜨려 추가 마법 피해를 줍니다.',
      durationSec: 6, base: 20, perLevel: 10, apRatio: 0.35, // 레벨 1~18: 30~200(+AP 35% - 207차 위키)
      windupRefreshSec: 0.25, // 207차(위키): 곧 끝날 표식이 있는 대상에게 평타 선딜을 시작하면 표식을 0.25초로 늘린다
    },
    Q: {
      // 사거리 1175 → 1240 (78차: PC 위키 Template:Data, 검색 요약 대조)
      name: '빛의 속박', cooldown: 10, mana: 50, range: 1240, width: 140, missileSpeed: 1200, castTimeSec: 0.25, maxTargets: 2, // 폭·속도: PC 위키
      damageByLevel: [80, 120, 160, 200, 240], apRatio: 0.75 /* 207차 위키 */, rootDurationSec: 2, damageType: 'MAGICAL', // 처음 맞은 둘 모두 피해·속박
    },
    W: {
      // 사거리 1150 → 1175 (78차: PC 위키 Template:Data, 검색 요약 대조)
      name: '프리즘 보호막', cooldown: [12, 11.5, 11, 10.5, 10], mana: [60, 65, 70, 75, 80], range: 1175, width: 220, missileSpeed: 2400, castTimeSec: 0.25,
      shieldByLevel: [40, 55, 70, 85, 100], shieldApRatio: 0.4, /* 111차: 위키 V26.23 주문력 35% → 40% */ shieldDurationSec: 2.5, // 나갈 때·돌아올 때 각각 보호막(같은 양)
      maxStacks: 2, // 207차(위키): 대상마다 최대 2번 겹치고(앞 보호막에 더해 지속시간 갱신) 그 뒤 통과는 효과 없음
      returnRadius: 110, // 207차(위키): 돌아온 자리 주변 아군 중심 판정(지팡이 폭 220의 반)
      speedOutMul: [1.3, 0.7], speedBackMul: [0.7, 1.3], speedBackAccelSec: 0.5, // 207차(위키: 나갈 때 느려지고 돌아올 때 빨라진다) - 배율은 추정(평균 2400)
    },
    E: {
      name: '광휘의 특이점', cooldown: [10, 9.5, 9, 8.5, 8], mana: [70, 80, 90, 100, 110], range: 1100, radius: 310, missileSpeed: 1200, castTimeSec: 0.25,
      zoneDurationSec: 5, damageByLevel: [65, 115, 165, 215, 265], apRatio: 0.8, damageType: 'MAGICAL',
      slowPercentByLevel: [25, 30, 35, 40, 45], slowLingerSec: 1, // 영역 안 둔화, 터진 뒤 1초 더(Data Dragon 툴팁)
    },
    R: {
      // 사거리 3340 → 3400 (78차: PC 위키 Template:Data, 검색 요약 대조)
      name: '최후의 섬광', cooldown: [60, 50, 40], mana: 100, range: 3400, width: 200, castTimeSec: 1, revealSec: 1.5,
      damageByLevel: [300, 400, 500], apRatio: 1.2, damageType: 'MAGICAL', // 위키: 300/400/500(+AP 120%), 맞은 적 1.5초 드러남
      markRefreshBelowSec: 1, markRefreshSec: 1.25, markRefreshRange: 5000, // 207차(위키): 시전하면 1초 미만 남은 표식(5000 안)을 1.25초로
    },
  },
  masteryi: {
    displayName: '마스터 이',
    stats: {
      hp: 640, hpGrowth: 105, hpRegen: 7.5, hpRegenGrowth: 0.65,
      ad: 65, adGrowth: 2.5, attackSpeed: 0.679, attackSpeedGrowthPercent: 2.5,
      armor: 33, armorGrowth: 5, mr: 32, mrGrowth: 2.05,
      range: 175, moveSpeed: 355, mana: 251, manaGrowth: 42, manaRegen: 7.25, manaRegenGrowth: 0.45,
      // PC 위키 기본 스탯: 평타 선딜 24.375%
      windupPercent: 0.24375,
    },
    passive: {
      name: '2연속 공격',
      desc: '매 4번째 기본 공격마다 2연속 공격(2번째 타격은 0.5 공격력의 추가 물리피해, 치명타 적용 가능).',
      everyNAttacks: 4, secondHitAdRatio: 0.5,
    },
    Q: {
      name: '일격필살', cooldown: [20, 19.5, 19, 18.5, 18], manaByLevel: [50, 55, 60, 65, 70], range: 600,
      // PC 위키 Template:Data Master Yi/Alpha Strike: 20~100 + 총 공격력 60%(111차: V26.23에서 70% → 60%, 한 대상 최대 105%), 몬스터 추가 60~160
      // (V25.16), 치명타는 일반 치명타 배율(V25.16에 치명타 추가 피해 계수 75%→100%).
      baseDamageByLevel: [20, 40, 60, 80, 100], adRatio: 0.6,
      monsterBonusDamageByLevel: [60, 85, 110, 135, 160],
      extraHitPercent: 25, hitCount: 4, hitIntervalSec: 0.2, basicAttackCdrSec: 1,
      damageType: 'PHYSICAL',
      // Alpha Strike 상태머신 전용 설정(요청 문서 1, 섹션 32 "숫자를 코드
      // 곳곳에 흩어지지 않게 한 곳에 모은다"). onHitModifier는 라이브 수치
      // (75%) 그대로.
      //
      // 버그 수정(월드 거리 시스템 통합): 예전에는 이 프로젝트가 사거리를
      // LoL 원본 그대로 저장하면서도(range 600) 실제 판정 함수는 그 숫자를
      // world 거리로 잘못 취급해서, 재등장 거리/추적 거리 같은 값을
      // "target.collisionRadius × 3.2" 같은 스킬 전용 임시 근사치로
      // 우회해야 했다. 이제 lolRangeToWorld()가 프로젝트 전체에서 LoL→World
      // 변환을 통일해서 처리하므로, 원작 그대로의 LoL 원본 수치를 데이터에
      // 그대로 적고 소비하는 쪽에서 lolRangeToWorld()만 거치면 된다.
      onHitModifier: 0.75,
      reappearDistance: 75, // 원작 그대로: primaryTarget 기준 75 units 앞(LoL 단위)
      // 재등장 위치 문서 섹션 10/11: 원작은 주 대상 이동을 최대 2000 units
      // 까지 따라가고, 그보다 멀어지면(순간이동 등) 더 이상 추적하지 않는다
      // - 이제 실제 LoL 원본 수치(2000)를 그대로 쓴다.
      maxPrimaryTargetFollowDistance: 2000,
      // 벽 충돌 문서 섹션 16: 75 -> 60 -> 45 -> 30 -> 15 units처럼 점진적으로
      // 거리를 줄여가며 안전한 위치를 찾는다. reappearDistance(75) 기준
      // 배율(1.0~0.2)로 근사 - 실제 거리는 소비하는 쪽에서
      // lolRangeToWorld(reappearDistance * step)로 계산한다.
      reappearDistanceShrinkSteps: [1.0, 0.8, 0.6, 0.4, 0.2],
    },
    W: {
      name: '명상', cooldown: 10, manaFlat: 40, manaPercentMaxPerSec: 6, channelDuration: 4,
      healPerSecByLevel: [30, 50, 70, 90, 110], totalHealByLevel: [120, 200, 280, 360, 440],
      healApRatio: 1.0, healMissingHpBonusMaxPercent: 100,
      burstReductionPercent: 70, burstReductionDuration: 0.5,
      sustainedReductionByLevel: [45, 47.5, 50, 52.5, 55],
    },
    E: {
      name: '우주류 검술', cooldown: 14, mana: 0, buffDuration: 5,
      trueDamageByLevel: [20, 25, 30, 35, 40], bonusAdRatio: 0.35, damageType: 'TRUE',
    },
    R: {
      name: '최후의 전사', cooldown: 85, mana: 100, duration: 7, takedownExtendSec: 7,
      attackSpeedPercentByLevel: [25, 45, 65], moveSpeedPercentByLevel: [35, 45, 55],
    },
  },
  chogath: {
    displayName: '초가스',
    stats: {
      hp: 644, hpGrowth: 94, hpRegen: 9, hpRegenGrowth: 0.85,
      ad: 69, adGrowth: 4.2, attackSpeed: 0.658, attackSpeedRatio: 0.625, attackSpeedGrowthPercent: 1.44, /* 83차: 공속 계수 0.625(PC 위키) */
      armor: 38, armorGrowth: 4.5, mr: 32, mrGrowth: 2.05,
      range: 125, moveSpeed: 345, mana: 270, manaGrowth: 60, manaRegen: 7.2, manaRegenGrowth: 0.45,
      // PC 위키 기본 스탯: 평타 선딜 21.9%
      windupPercent: 0.219,
    },
    passive: {
      name: '육식', desc: '유닛 처치 시 체력/마나 회복(레벨 비례).',
      healBase: 16, healPerLevel: 2, manaBase: 4.44, manaPerLevel: 0.28,
    },
    Q: {
      // V25.23: 80/140/200/260/320 → 80/135/190/245/300. 마나 50(Data Dragon), 폭발 반경 250, 지연 0.627초(PC 위키).
      name: '파열', cooldown: 6 /* Data Dragon 16.20.1 */, mana: 50, range: 950, castTime: 0.5 /* PC 위키(예전 0.25) */, impactDelay: 0.627, radius: 250,
      damageByLevel: [80, 135, 190, 245, 300], apRatio: 1.0,
      knockupDuration: 1, slowPercent: 60, slowDuration: 1.5, damageType: 'MAGICAL',
    },
    W: {
      // V25.23: 80/135/190/245/300 → 80/130/180/230/280. 마나 70~90(Data Dragon).
      name: '흉포한 울부짖음', cooldown: [11, 10.5, 10, 9.5, 9] /* Data Dragon 16.20.1 */, mana: [70, 75, 80, 85, 90],
      range: 650, coneAngleDeg: 60, castTime: 0.5, // PC 위키 시전 0.5초(예전 0.25초 고정 타이머)
      damageByLevel: [80, 130, 180, 230, 280], apRatio: 0.7,
      silenceDurationByLevel: [1.6, 1.7, 1.8, 1.9, 2.0], damageType: 'MAGICAL',
    },
    E: {
      // 사거리 500 → 650 (78차: PC 위키 Template:Data, 검색 요약 대조)
      name: '날카로운 가시', cooldown: [8, 7, 6, 5, 4], mana: 30, charges: 3, rangeMax: 650,
      // 81차: 가시 폭은 추가 크기(0~100%)에 따라 단계별로 바뀐다(위키 "340 – 500 (based on bonus size)", 단계마다 +30, 3번째만 +10).
      widthBySizeStep: [340, 370, 400, 410, 440, 470, 500], // 공격 방향 직선 전체 적중(79차)
      perHitDamageByLevel: [30, 50, 70, 90, 110], apRatio: 0.3, // V26.17: 20~100 → 30~110
      perHitMaxHpPercentByLevel: [2.5, 2.85, 3.2, 3.55, 3.9], perStackMaxHpPercent: 0.5,
      slowPercentByLevel: [30, 35, 40, 45, 50], slowDuration: 1.5, damageType: 'MAGICAL',
    },
    R: {
      name: '포식', cooldown: [80, 70, 60], mana: 100, castTime: 0.25 /* PC 위키(예전 즉시) */, rangeBase: 175, rangePerStack: 2.5, rangeBonusCap: 25, /* 80차: 중첩당 +2.5, 10중첩 +25에서 상한(최대 200) */ // 버그 수정: 175가 맞음(Leaguepedia 패치 기록 "RANGE: 150 ⇒ 175" 확인) - 200은 잘못된 값이었음
      championDamageByLevel: [300, 475, 650], championApRatio: 0.5, championBonusHpRatio: 0.1,
      nonChampionDamage: 1200, nonChampionApRatio: 0.5, nonChampionBonusHpRatio: 0.1,
      hpGrowthByLevel: [80, 120, 160], nonEpicStackCap: 6,
      bonusSizePercentPerStackByLevel: [6, 8, 10], bonusSizeCapPercent: 100, // 81차: 중첩당 크기 6/8/10%, 최대 100%(PC 위키)
      bonusAttackRangePerStackByLevel: [4.7, 6.2, 7.7], bonusAttackRangeCap: 75, // 81차: 중첩당 평타 사거리 4.7/6.2/7.7, 최대 +75(14.2~) damageType: 'TRUE',
    },
  },
  shen: {
    displayName: '쉔',
    // 105차. 수치 출처: 리그 오브 레전드 위키 Shen 문서(마지막 변경 V26.22) - 기본 스탯·패시브·Q·W·E·R 전부 그 문서 값.
    // 위키에 없는 값(검 가속 정도 등)만 "추정"으로 표시했다.
    stats: {
      hp: 610, hpGrowth: 99, hpRegen: 8.5, hpRegenGrowth: 0.75,
      ad: 64, adGrowth: 3, attackSpeed: 0.751, attackSpeedRatio: 0.651, attackSpeedGrowthPercent: 3,
      armor: 34, armorGrowth: 4.2, mr: 32, mrGrowth: 2.05,
      range: 125, moveSpeed: 340,
      // 쉔은 마나 대신 기력(에너지) - 리 신과 같이 mana 칸을 고정 기력 풀로 쓴다(5초당 50 = 초당 10).
      mana: 400, manaGrowth: 0, manaRegen: 50, manaRegenGrowth: 0,
      windupPercent: 0.17361,
    },
    passive: {
      name: '기 보호막',
      desc: '스킬 효과가 끝나면 2.5초 동안 보호막(47~128.59 + 추가 체력 13%). 스킬이 다른 챔피언에게 영향을 주면 재사용 대기시간 4~8.25초 감소.',
      shieldAt1: 47, shieldAt18: 128.59, bonusHpRatio: 0.13, durationSec: 2.5, cooldownSec: 11,
      cdReduceAt1: 4, cdReduceAt18: 8.25,
      bladeLeashRange: 2000, // 영혼의 검은 쉔이 너무 멀어지면 쉔 곁으로 옮겨 온다(위키 - 거리는 공개되지 않아 2000은 추정)
    },
    Q: {
      name: '황혼의 습격', cooldown: [8, 7.25, 6.5, 5.75, 5], energy: [140, 130, 120, 110, 100],
      bladeSpeedMin: 2000, bladeSpeedMax: 5000, bladeAccel: 6000, bladeHalfWidth: 80, // 속도 2000~5000·폭 160(위키), 가속 정도는 추정
      attacks: 3, durationSec: 8, bonusRange: 75, // 검이 도착하면 다음 평타 3회(8초 안) + 사거리 75
      flatAt1: 10, flatAt18: 40, // 추가 마법 피해 10~40(레벨 비례) + 대상 최대 체력의 %
      maxHpPercentByLevel: [2, 2.5, 3, 3.5, 4], maxHpPercentPer100Ap: 1.5,
      empoweredMaxHpPercentByLevel: [5, 5.5, 6, 6.5, 7], empoweredMaxHpPercentPer100Ap: 2, empoweredAttackSpeedPercent: 50, // 검이 적 챔피언을 맞히면
      slowPercentByLevel: [25, 30, 35, 40, 45], slowDurationSec: 2, // 적 챔피언(원작은 쉔에게서 멀어질 때만 - 여기서는 항상)
      damageType: 'MAGICAL',
    },
    W: {
      name: '영혼의 피난처', cooldown: [16, 14.5, 13, 11.5, 10], energy: 40,
      radius: 350, primeSec: 2, durationSec: 1.75, // 2초 뒤(또는 쉔·아군 챔피언이 들어오면) 1.75초 동안 포탑이 아닌 기본 공격을 막는다
    },
    E: {
      name: '그림자 돌진', cooldown: [18, 16, 14, 12, 10], energy: 150,
      rangeMax: 600, rangeMin: 300, dashSpeedBase: 800, dashSpeedMsRatio: 1, halfWidth: 60, endRadius: 150, // 충돌 반경 60 · 끝 150
      tauntSec: 1.5, damageByLevel: [60, 85, 110, 135, 160], bonusHpRatio: 0.11, damageType: 'PHYSICAL',
      energyRestoreByLevel: { breakpoints: [1, 7, 13], values: [30, 40, 50] }, // Q·E로 피해를 주면 기력 회복(30/40/50 - 레벨 구간은 리 신과 같은 1/7/13으로 해석)
    },
    R: {
      name: '단결된 의지', cooldown: [200, 180, 160], energy: 0,
      shieldByLevel: [120, 220, 320], shieldApRatio: 1.35, shieldBonusHpRatio: 0.15, // 최소치. 대상이 잃은 체력에 따라 최대 +60%(192/352/512 + AP 216% + 추가 체력 24%)
      missingHpAmpMax: 0.6, shieldDurationSec: 5, channelSec: 3,
      placeDistance: 175, enemySearchRange: 2000, // 가장 가까운 적 챔피언(2000 안) 쪽으로 아군에게서 175
    },
  },
  gwen: {
    displayName: '그웬',
    // 107차. 수치 출처: 리그 오브 레전드 위키(Module:ChampionData의 Gwen, Template:Data Gwen/* - 마지막 변경 V26.16).
    // "{{ap|a to b}}"는 랭크별 균등 분할, "{{pplevel|a to b}}"는 1~18레벨 선형으로 풀었다. 위키에 없는 값만 "추정".
    stats: {
      hp: 620, hpGrowth: 115, hpRegen: 9, hpRegenGrowth: 0.9,
      ad: 63, adGrowth: 3, attackSpeed: 0.69, attackSpeedRatio: 0.69, attackSpeedGrowthPercent: 2.25,
      armor: 39, armorGrowth: 4.9, mr: 32, mrGrowth: 2.05,
      range: 150, moveSpeed: 340,
      mana: 330, manaGrowth: 40, manaRegen: 7.5, manaRegenGrowth: 0.7,
      windupPercent: 0.19672, // 평타 시전 0.3초 / 전체 1.525초(위키 attack_cast_time·attack_total_time)
    },
    passive: {
      name: '가위 난도질',
      desc: '기본 공격(적중 시)·Q 가운데·R 바늘이 대상 최대 체력의 1%(+주문력 100당 0.6%) 추가 마법 피해. 챔피언에게 준 피해의 67%만큼 회복(한 번에 12~40 + 주문력 7%까지).',
      maxHpPercent: 1, maxHpPercentPer100Ap: 0.6,
      healPercentVsChampions: 67, healCapAt1: 12, healCapAt18: 40, healCapApRatio: 0.07,
      minionLowHpThreshold: 0.4, minionBonusAt1: 8, minionBonusAt18: 30, // 체력 40% 미만 미니언에게 추가 마법 피해 8~30
    },
    Q: {
      name: '싹둑싹둑!', cooldown: [6.5, 5.75, 5, 4.25, 3.5], mana: 40, range: 450,
      maxStacks: 4, stackDurationSec: 6, // 기본 공격 적중마다 가위질 중첩(최대 4, 6초 - 다시 치면 갱신)
      snipDamageByLevel: [10, 14, 18, 22, 26], snipApRatio: 0.05,
      finalDamageByLevel: [60, 85, 110, 135, 160], finalApRatio: 0.35,
      trueDamageConversion: 0.5, minionDamageMultiplier: 0.8, minionExecuteThreshold: 0.2,
      castTimeSec: 0.5, firstSnipSec: 0.13, bonusSnipTimesSec: [0.45, 0.4, 0.35, 0.23], // 첫 가위질 0.13초, 마지막은 시전 끝(0.5초)
      backOffset: 50, length: 515, nearWidth: 75, farWidth: 360, centerWidth: 25, circleRadius: 515, // 사다리꼴(그웬 뒤 50 ~ 앞 465) ∩ 원(뒤 50 중심, 515)
      damageType: 'MAGICAL',
    },
    W: {
      name: '신성한 안개', cooldown: [22, 21, 20, 19, 18], mana: 60, // 재사용 대기시간은 효과가 끝난 뒤 돈다
      radius: 480, durationSec: 4, recastDelaySec: 0.5, mistSpeed: 2000, recastOvershoot: 75, teleportBeyond: 1000, // 1000: 멀리 순간 이동하면 안개도 순간 이동(거리 추정)
      bonusResistByLevel: [22, 24, 26, 28, 30], bonusResistApRatio: 0.07,
    },
    E: {
      name: '돌격가위', cooldown: [13, 12.5, 12, 11.5, 11], mana: 35,
      range: 350, dashSpeed: 800, dashSpeedMsRatio: 1, // 위키에 없어 CommunityDragon(gwen.bin GwenE DashSpeed 800) + 이동 속도(해석 - GLB 돌진 동작 0.27초와 맞는다)
      buffDurationSec: 4, onHitDamage: 15, onHitApRatio: 0.2, bonusRange: 75,
      bonusAttackSpeedPercentByLevel: [30, 42.5, 55, 67.5, 80], cdRefundPercentByLevel: [25, 35, 45, 55, 65],
    },
    R: {
      name: '바느질', cooldown: [120, 100, 80], mana: 100,
      recastWindowSec: 8, recastLockoutSec: 1, // 8초 안에 2번 더(재시전마다 창 갱신), 재시전 사이 고정 1초
      damageByLevel: [30, 50, 70], apRatio: 0.1, // 바늘 하나당 + 가위 난도질
      slowPercentByLevel: [40, 50, 60], subsequentSlowPercentByLevel: [15, 20, 25], slowDurationSec: 1.5,
      range: 1350, backOffset: 100, missileSpeed: 1800, width: 240, widthEnd: 30, // 폭은 0.5초 날아갈 때마다 140씩 준다(240 → 30)
      castTimeFirstSec: 0.25, castTimeRecastSec: 0.5,
      needleDelaysSec: [[0.25], [0.25, 0.35, 0.45], [0.25, 0.3125, 0.375, 0.4375, 0.5]], // 1·3·5개
      needleVisualOffsetsLol: [[0], [0, -70, 70], [0, -70, 70, -110, 110]], // 보이는 바늘만 옆으로(판정은 가운데 직선 - 위키)
      damageType: 'MAGICAL',
    },
  },
  aatrox: {
    displayName: '아트록스',
    // 107차. 수치 출처: 리그 오브 레전드 위키(Module:ChampionData의 Aatrox, Template:Data Aatrox/* - 마지막 변경 V26.19).
    // 자원 없음(피의 샘은 표시만 - 원작도 비용 없음). 위키에 없는 값만 "추정".
    stats: {
      hp: 650, hpGrowth: 114, hpRegen: 3, hpRegenGrowth: 0.5,
      ad: 60, adGrowth: 5, attackSpeed: 0.651, attackSpeedRatio: 0.651, attackSpeedGrowthPercent: 2.5,
      armor: 38, armorGrowth: 4.8, mr: 32, mrGrowth: 2.05,
      range: 175, moveSpeed: 345, mana: 0, manaGrowth: 0, manaRegen: 0, manaRegenGrowth: 0,
      windupPercent: 0.19737, // 평타 시전 0.3초 / 전체 1.52초
    },
    passive: {
      name: '사신 태세',
      desc: '주기적으로 다음 기본 공격이 사거리 +50, 대상 최대 체력 4~10% 추가 마법 피해, 준 추가 피해만큼 회복(미니언 25%). 챔피언에게 평타·스킬을 맞히면 재사용 대기시간 2초(Q 강타 지점 4초) 감소.',
      cooldownAt1: 22, cooldownAt18: 10, bonusRange: 50, maxHpPercentAt1: 4, maxHpPercentAt18: 10,
      minionHealRatio: 0.25, cdReduceOnHitSec: 2, cdReduceSweetspotSec: 4,
    },
    Q: {
      name: '다르킨의 검', cooldown: [14, 12, 10, 8, 6], // 마지막 시전부터 돈다(위키 "재시전마다 다시 시작")
      recastWindowSec: 4, recastLockoutSec: 1, castTimeSec: 0.6,
      damageByLevel: [10, 25, 40, 55, 70], adRatioByLevel: [0.6, 0.675, 0.75, 0.825, 0.9], castDamageStep: 0.25, // 2·3번째 +25%·+50%
      sweetspotMultiplier: 1.75, knockupSec: 0.25,
      minionDamagePercent: { breakpoints: [1, 6, 11, 16], values: [55, 60, 65, 70] },
      // 강타 지점은 따로 있는 "대상 중심" 판정 영역과 겹치는 곳(위키 Aatrox hitbox areas 그림에서 잰 값 - 1타 450부터·폭 약 370,
      // 2타 300부터·폭 약 545 → 620). 108차: 예전엔 먼 끝 150으로 추정했다.
      q1: { length: 625, width: 180, sweetFrom: 450, sweetTo: 752, sweetWidth: 370 },
      q2: { back: 100, front: 475, backWidth: 300, frontWidth: 500, sweetFrom: 300, sweetTo: 614, sweetWidthFrom: 545, sweetWidthTo: 620 },
      q3: { offset: 200, radius: 300, sweetRadius: 180 },
      range: 625, damageType: 'PHYSICAL',
    },
    W: {
      name: '지옥사슬', cooldown: [18, 16.5, 15, 13.5, 12],
      range: 825, missileSpeed: 1800, width: 160, castTimeSec: 0.25,
      damageByLevel: [30, 40, 50, 60, 70], adRatio: 0.4, minionMultiplier: 2,
      slowPercentByLevel: [25, 27.5, 30, 32.5, 35], slowDurationSec: 1.5,
      tetherSec: 1.5, pullSec: 0.3, // [추정] 끌려가는 시간은 위키·게임 데이터에 없다
      // 112차: 영역은 사다리꼴(게임 텍스처 aatrox_base_w_indicator.png 모양 - 좁은 변:넓은 변:길이 = 180:410:435). 아트록스 쪽이 좁다.
      // 방향은 사슬이 맞은 순간 아트록스 → 대상(위키 메모). 가운데(끌어오는 곳)는 대상보다 아트록스 쪽으로 50(위키 "조금 더 아트록스 쪽").
      // [추정] 실제 크기는 공개 자료·게임 데이터 어디에도 없다 - 넓은 변을 예전 원형 지름(600)에 맞춰 텍스처 비율로 정했다.
      zoneNearWidth: 265, zoneFarWidth: 600, zoneLength: 635, zoneCenterTowardAatrox: 50,
      damageType: 'PHYSICAL',
    },
    E: {
      name: '파멸의 돌진', cooldown: [9, 8, 7, 6, 5],
      range: 300, rangeMin: 75, dashSpeed: 800,
      healPercent: 16, healPercentPer100BonusHp: 1.3, // 기본 지속: 챔피언에게 준 피해(지속 피해 제외)의 16%(+추가 체력 100당 1.3%) 회복
    },
    R: {
      name: '세계의 종결자', cooldown: [120, 100, 80], durationSec: 10, castTimeSec: 0.25,
      fearRadius: 600, fearSec: 3, fearMaxSlow: 0.99, // 주변 미니언 3초 공포(둔화가 99%까지 점점)
      bonusMsPercentByLevel: [60, 80, 100], msDecayPerTick: 0.1, msDecayTickSec: 0.25, // 0.25초마다 남은 추가 이동 속도의 10%씩 준다
      bonusAdPercentByLevel: [20, 30, 40], healAmpPercentByLevel: [50, 75, 100], sizeBonus: 0.05, takedownExtendSec: 5,
    },
  },
  ornn: {
    displayName: '오른',
    // 126차. 수치 출처: CommunityDragon 게임 데이터(latest, characters/ornn/ornn.bin - 기본 능력치·스킬 DataValues·재사용 대기시간·
    // 사거리·투사체 속도·폭)와 Data Dragon ko_KR(마나·설명). 위키는 이 작업 환경에서 열리지 않아 대조하지 못했다.
    // 게임 데이터 배열은 0번이 0랭크라 1~5번(궁극기 1~3번)을 옮겼다. "mLineWidth"는 반폭이라 폭은 두 배로 적었다.
    // 게임 데이터·설명에 없는 값만 "[추정]"으로 표시했다.
    stats: {
      hp: 660, hpGrowth: 109, hpRegen: 9, hpRegenGrowth: 0.9,
      ad: 69, adGrowth: 3.5, attackSpeed: 0.625, attackSpeedRatio: 0.625, attackSpeedGrowthPercent: 2,
      armor: 33, armorGrowth: 5.2, mr: 32, mrGrowth: 2.05,
      range: 175, moveSpeed: 335, mana: 341, manaGrowth: 65, manaRegen: 8, manaRegenGrowth: 0.6,
      windupPercent: 0.21875, // 평타 시전 0.35초 / 전체 1.6초(게임 데이터 mAttackCastTime·mAttackTotalTime)
    },
    passive: {
      name: '간이 대장간',
      desc: '추가 방어력·추가 마법 저항력 10% 증가. 전투 중이 아니면 기지 밖에서도 소모품이 아닌 아이템을 살 수 있다. 13레벨부터 자기 전설급 아이템 2개를 걸작으로 강화한다(강화마다 패시브 증가량 +4%).',
      bonusResistAmp: 0.10, // 게임 데이터 OrnnP BaseStatAmp 0.1
      // 130차: 걸작 강화 - 게임 데이터 OrnnP: MasterworkLevel 13, AdditionalMythicStatAmp 0.04(강화 하나당), UpgradeTotalGoldValue 1000(강화 하나가 주는
      //   능력치의 골드 가치), Upgrade*Eff(능력치 1당 골드: 공격력 35·주문력 20·체력 2.66·방어력 20·마저 18·스킬 가속 31.25·공격 속도 1%당 30).
      //   [추정] 자기 강화 개수 2개(커뮤니티 자료 - 위키는 이 환경에서 열리지 않음), 아이템이 원래 가진 능력치 비율대로 1000골드어치를 나눠 더함.
      masterworkLevel: 13, masterworkSelfMax: 2, masterworkStatAmpPer: 0.04, masterworkGoldValue: 1000,
      masterworkGoldPerStat: { attackDamage: 35, abilityPower: 20, maxHp: 2.66, armor: 20, magicResist: 18, abilityHaste: 31.25, attackSpeedPercent: 3000 },
      forgeOutOfCombatSec: 5, // [추정] "전투 중이 아님"의 기준 시간 - 게임 데이터에 없다(챔피언에게 피해를 주거나 받은 뒤 5초)
    },
    Q: {
      name: '용암 균열', cooldown: [9, 8.5, 8, 7.5, 7], mana: 45,
      range: 750, missileSpeed: 1800, width: 130, castTimeSec: 0.3, // 항상 끝까지 간다(게임 데이터 mProjectTargetToCastRange)
      damageByLevel: [20, 45, 70, 95, 120], adRatio: 1.1, slowPercent: 40, slowDurationSec: 2,
      pillarDurationSec: 4, pillarRadius: 100, // [추정] 기둥 반경은 게임 데이터에서 찾지 못했다
      pillarDelaySec: 1.25, // 127차: 균열이 끝에 닿고 기둥이 솟기까지(그동안 용암 표식) - 공식 스킬 영상(ability_0516_Q1)에서 잰 값
      damageType: 'PHYSICAL',
    },
    W: {
      name: '불꽃 풀무질', cooldown: [12, 11.5, 11, 10.5, 10], mana: [45, 50, 55, 60, 65],
      durationSec: 0.75, ticks: 5, length: 500, finalLength: 560, width: 175,
      maxHpPercentPerTickByLevel: [2.4, 2.6, 2.8, 3.0, 3.2], minDamagePerTickByLevel: [16, 26, 36, 46, 56], // 합계 12~16%, 최소 80~280
      selfSlowPercent: 35, // 게임 데이터 MovementSpeedReduction 0.35 - 불꽃을 뿜으며 이동 속도 35% 줄어든 채 앞으로 걷는 것으로 해석했다
      brittleDurationSec: 3, damageType: 'MAGICAL',
    },
    brittle: { // W·R이 거는 "불안정"
      durationExtendPercent: 30, maxHpPercentAt1: 9, maxHpPercentAt18: 17, // 이동 불가 효과 지속 +30%, 최대 체력 9~17%(오른 레벨) 마법 피해
      knockbackDistance: 175, knockbackSec: 0.25, // [추정] 오른 평타의 밀어내기 거리·시간은 게임 데이터에 없다
    },
    E: {
      name: '화염 돌진', cooldown: [14, 13.5, 13, 12.5, 12], mana: [35, 40, 45, 50, 55],
      range: 650, dashSpeed: 1600, dashWidth: 350, castTimeSec: 0.35, wallLeniency: 150, // 끝에서 150 안에 지형이 있어도 부딪힌 것으로 본다
      damageByLevel: [80, 125, 170, 215, 260], bonusArmorRatio: 0.4, bonusMrRatio: 0.4,
      shockwaveRadius: 360, knockupSec: 1.25, damageType: 'PHYSICAL',
    },
    R: {
      name: '대장장이 신의 부름', cooldown: [140, 120, 100], mana: 100, castTimeSec: 0.5,
      range: 2500, travelByLevel: [3500, 4250, 5000], // 정령이 가는 거리(게임 데이터 OrnnRWave 사거리)
      speedStart: 450, speedMax: 1200, accel: 500, width: 500, // [추정] 가속도 - 게임 데이터 RMissileAccelerationBase 100의 단위를 몰라 0.2초당 100으로 해석
      damageByLevel: [125, 175, 225], apRatio: 0.2,
      slowPercentByLevel: [40, 50, 60], slowDurationSec: 2, brittleDurationSec: 3,
      recastDashRange: 450, recastDashSpeed: 1500, // [추정] 박치기 돌진 속도는 게임 데이터에 없다(거리 450은 OrnnRCharge 표시 사거리)
      wave2Speed: 1650, wave2Width: 400, wave2Travel: 3500, // [추정] 방향이 바뀐 정령이 가는 거리(OrnnRWave2 사거리 1랭크 값)
      stunFirstSec: 1, stunOtherSec: 0.5, damageType: 'MAGICAL',
    },
  },
  blitzcrank: {
    displayName: '블리츠크랭크',
    // 175차. 수치 출처: CommunityDragon 게임 데이터(latest, characters/blitzcrank/blitzcrank.bin - 기본 능력치·스킬 DataValues·
    // 재사용 대기시간·사거리·투사체 속도·폭·시전 시간)와 Data Dragon ko_KR(마나·설명). 위키는 이 작업 환경에서 열리지 않아 대조하지 못했다.
    // 게임 데이터 배열은 0번이 0랭크라 1~5번(궁극기 1~3번)을 옮겼다. "mLineWidth"는 반폭이라 폭은 두 배로 적었다.
    // 게임 데이터·설명에 없는 값만 "[추정]"으로 표시했다.
    stats: {
      hp: 600, hpGrowth: 109, hpRegen: 7.5, hpRegenGrowth: 0.75,
      ad: 62, adGrowth: 3.5, attackSpeed: 0.625, attackSpeedRatio: 0.625, attackSpeedGrowthPercent: 1.13, // 공격력 성장 3.5는 게임 데이터(Data Dragon은 0으로 적혀 있다)
      armor: 37, armorGrowth: 4.7, mr: 32, mrGrowth: 2.05,
      range: 125, moveSpeed: 325, mana: 267, manaGrowth: 40, manaRegen: 8.5, manaRegenGrowth: 0.8,
      windupPercent: 0.27, // 게임 데이터 mAttackDelayCastOffsetPercent -0.03 → 0.3 - 0.03
    },
    passive: {
      name: '마나 보호막',
      desc: '체력이 30% 아래로 떨어지면 현재 마나의 35%만큼 10초 동안 보호막을 얻는다(재사용 대기시간 90초).',
      hpThreshold: 0.30, manaPercent: 0.35, shieldDurationSec: 10, cooldownSec: 90, // 게임 데이터 ManaBarrierIcon: HealthThreshold·ManaPercent·ShieldDuration·Cooldown
    },
    Q: {
      name: '로켓 손', cooldown: [20, 19, 18, 17, 16], mana: 100,
      range: 1079, missileSpeed: 1800, width: 140, castTimeSec: 0.25, // 항상 사거리 끝까지 간다(게임 데이터 mProjectTargetToCastRange), 오른손 뼈(R_hand)에서 출발
      damageByLevel: [110, 160, 210, 260, 310], apRatio: 1.2, damageType: 'MAGICAL',
      // 178차: 끌어오는 속도는 게임 데이터·설명에 없다. 공식 Q1 영상을 프레임 단위로 재 보니 손이 나가는 데 약 0.33초, 끌려오는 데 약 0.3초로
      //   같은 거리를 거의 같은 속도로 오간다 - 나가는 속도(1800)와 같게 둔다([추정], 영상 측정).
      pullSpeed: 1800,
      returnSpeed: 1800, // [추정] 빗나간 손이 돌아오는 속도(영상에 빗나가는 장면이 없다)
      stunSec: 0.65, // [추정] 178차: 공식 Q1 영상에서 기절 표시가 맞은 순간부터 약 0.65초 보인다(끌려오는 시간 포함). 게임 데이터·설명에 값이 없다
      selfLockAfterHitSec: 0.25, // 178차: 위키(검색 결과 요약) - 손이 날아가는 동안과 맞힌 뒤 0.25초는 움직이거나 공격할 수 없다
    },
    W: {
      name: '폭주', cooldown: 15, mana: 75, durationSec: 5,
      moveSpeedPercentByLevel: [60, 65, 70, 75, 80], moveSpeedMinPercent: 10, moveSpeedDecaySec: 2.5, // 2.5초에 걸쳐 10%까지 줄고 남은 시간은 10%
      attackSpeedPercentByLevel: [30, 40, 50, 60, 70],
      endSlowPercent: 30, endSlowSec: 1.5,
      // 게임 데이터에 PercentHealthDamage 0.01도 있지만 설명(Data Dragon)·계산식(mSpellCalculations)에 쓰이지 않아 넣지 않았다(178차 다시 확인).
    },
    E: {
      name: '강철 주먹', cooldown: [7, 6.5, 6, 5.5, 5], mana: 25,
      totalAdRatio: 2.0, apRatio: 0.25, knockupSec: 1, damageType: 'PHYSICAL', // 평타 피해 = 총 공격력 200% + 주문력 25%(게임 데이터 TotalDamage)
      durationSec: 5, // [추정] 강화가 유지되는 시간 - 게임 데이터·설명에 없다. 예전 설명 글(검색 결과)에 "5초 안의 다음 공격"이라고 적혀 있어 그대로 둔다
    },
    R: {
      name: '정전기장', cooldown: [60, 40, 20], mana: 100, castTimeSec: 0.25, radius: 600,
      damageByLevel: [275, 400, 525], apRatio: 1.0, silenceSec: 0.5, damageType: 'MAGICAL', // 맞은 적의 보호막을 없앤다
      passiveDamageByLevel: [50, 100, 150], passiveApRatioByLevel: [0.3, 0.4, 0.5], passiveMaxManaRatio: 0.02, passiveDelaySec: 1,
      // 기본 지속 효과의 마나 계수: 게임 데이터 계산식(PassiveDamage)은 최대 마나 × 0.02를 직접 적고(AbilityResourceByCoefficient), DataValue
      //   PassiveManaRatio 0.05는 어느 계산식도 읽지 않는다(178차 확인) - 실제로 쓰이는 0.02를 따른다.
    },
  },
  lissandra: {
    displayName: '리산드라',
    // 181차. 수치 출처: CommunityDragon 게임 데이터(latest, characters/lissandra/lissandra.bin - 기본 능력치·스킬 DataValues·계산식·
    // 재사용 대기시간·마나·사거리·투사체 속도·폭·시전 시간)와 Data Dragon ko_KR(이름·설명), 영어 설명(lol.stringtable).
    // 위키 본문은 이 환경에서 열리지 않아 검색 결과 요약으로만 일부 대조했다. 게임 데이터 배열은 0번이 0랭크라 1~5번(궁극기 1~3번)을
    // 옮겼다(마나는 0번이 1랭크). 게임 데이터·설명에 없는 값만 "[추정]"으로 표시했다.
    stats: {
      hp: 620, hpGrowth: 110, hpRegen: 7, hpRegenGrowth: 0.55, // 게임 데이터 초당 1.4·0.11 = 5초당 7·0.55
      ad: 55, adGrowth: 2.7, attackSpeed: 0.656, attackSpeedRatio: 0.625, attackSpeedGrowthPercent: 1.5, // 공격력 성장 2.7은 게임 데이터(Data Dragon은 0)
      armor: 22, armorGrowth: 4.2, mr: 30, mrGrowth: 1.3,
      range: 550, moveSpeed: 325, mana: 475, manaGrowth: 30, manaRegen: 8, manaRegenGrowth: 0.4,
      windupPercent: 0.1875, // 게임 데이터 mAttackDelayCastOffsetPercent -0.1125 → 0.3 - 0.1125
    },
    passive: {
      name: '냉기의 지배',
      desc: '리산드라 근처에서 적 챔피언이 죽으면 얼음 노예가 된다. 얼음 노예는 살아 있는 적을 쫓아가며 주변 적을 25% 둔화시키고, 4초 뒤 부서져 주변에 마법 피해를 준다.',
      rangeLol: 1350, explosionDelaySec: 4, radius: 450, slowPercent: 25, // 게임 데이터 LissandraPassive: Range·ExplosionDelay·Radius·MoveSpeedMod
      damageLevel1: 120, damagePerLevel: 20, damageBreakLevel: 13, damagePerLevelAfterBreak: 30, apRatio: 0.5, damageType: 'MAGICAL', // 레벨 1~18: 120~520(+주문력 50%)
      slowRadius: 450, // [추정] 둔화 범위 - 게임 데이터에 따로 없어 폭발 반경과 같게 두었다
      thrallSpeedStart: 150, thrallSpeedEnd: 350, // [추정] 노예 이동 속도 - "시간이 지날수록 빨라진다"(위키 검색 요약)만 있고 값이 없다
    },
    Q: {
      name: '얼음 파편', cooldown: [7, 6, 5, 4, 3], mana: [55, 60, 65, 70, 75],
      range: 725, width: 150, missileSpeed: 2200, castTimeSec: 0.25, // 사거리 725(게임 데이터 표시값·Data Dragon), 폭·속도는 LissandraQMissile. 240차: 게임 데이터 mMissileWidth 75는 반지름 → 폭 150(예전 75로 반만 맞았다)
      damageByLevel: [80, 115, 150, 185, 220], apRatio: 0.75, damageType: 'MAGICAL',
      slowPercentByLevel: [20, 24, 28, 32, 36], slowSec: 1.5,
      shardWidth: 180, shardSpeed: 2200, // 처음 맞은 적에게서 부서진 파편(LissandraQShards 반지름 90 → 폭 180, 240차·속도 2200)이 뒤쪽 적에게 같은 피해·둔화
      shardTotalRange: 1050, // [추정] 파편이 닿는 거리(리산드라에서) - 게임 데이터의 LissandraQShards 사거리 1650은 쓰임을 확인하지 못했다
    },
    W: {
      name: '서릿발', cooldown: [10, 9.5, 9, 8.5, 8], mana: 40, radius: 450, // 게임 데이터 castRange 450(자기 중심)
      damageByLevel: [70, 105, 140, 175, 210], apRatio: 0.7, rootSecByLevel: [1.25, 1.35, 1.45, 1.55, 1.65], damageType: 'MAGICAL',
      // 즉시 시전(시전 시간 없음)으로 다뤘다 - 게임 데이터 spellCastTime 0.25는 동작 길이 기준으로 보인다[추정]
    },
    E: {
      name: '얼음갈퀴 길', cooldown: [24, 21, 18, 15, 12], mana: [80, 85, 90, 95, 100],
      range: 1025, width: 250, missileSpeed: 850, castTimeSec: 0.25, // 사거리 1025(위키 검색 요약·LissandraEMissile), 폭 250(LissandraEMissile 반지름 125 - 240차), 속도 850(LissandraE)
      damageByLevel: [70, 105, 140, 175, 210], apRatio: 0.6, damageType: 'MAGICAL',
      // 갈퀴가 날아가는 동안 다시 쓰면 갈퀴 자리로 순간이동한다(비용·시전 시간 없음)
    },
    R: {
      name: '얼음 무덤', cooldown: [120, 100, 80], mana: 100, range: 550, castTimeSec: 0.25, // 사거리 550(Data Dragon·위키 검색 요약)
      enemyStunSec: 1.5, selfStasisSec: 2.5,
      healByLevel: [100, 150, 200], healApRatio: 0.55, healMissingHpPerPercent: 1, // 잃은 체력 1%당 회복량 1% 증가(최대 +100%)
      damageByLevel: [150, 250, 350], apRatio: 0.75, damageType: 'MAGICAL',
      iceRadius: 550, iceDurationSec: 3, slowPercentByLevel: [45, 60, 75], // 검은 얼음 반경 550(위키 검색 요약 - 게임 데이터 castRadius 690/710은 쓰임 미확인)
      pickLol: 200, // 커서 근처의 적 챔피언을 대상으로 잡는 여유 거리(조작용) - 없으면 자신에게 쓴다
    },
  },
  olaf: {
    displayName: '올라프',
    // 185차. 수치 출처: CommunityDragon 게임 데이터(latest, characters/olaf/olaf.bin - 기본 능력치·스킬 DataValues·계산식·
    // 재사용 대기시간·마나·사거리·투사체 속도·폭·시전 시간)와 CommunityDragon ko_kr 챔피언 설명(이름·설명). 게임 데이터 배열은
    // 0번이 0랭크라 1~5번(궁극기 1~3번)을 옮겼다(마나는 0번이 1랭크). 게임 데이터·설명에 없는 값만 "[추정]"으로 표시했다.
    stats: {
      hp: 645, hpGrowth: 119, hpRegen: 6.5, hpRegenGrowth: 0.6, // 게임 데이터 초당 1.3·0.12 = 5초당 6.5·0.6
      ad: 68, adGrowth: 4.7, attackSpeed: 0.72, attackSpeedRatio: 0.694, attackSpeedGrowthPercent: 2.7,
      armor: 35, armorGrowth: 4.2, mr: 32, mrGrowth: 2.05,
      range: 125, moveSpeed: 350, mana: 316, manaGrowth: 50, manaRegen: 7.5, manaRegenGrowth: 0.6, // 마나 재생 초당 1.5·0.12
      windupPercent: 0.234375, // 게임 데이터 mAttackDelayCastOffsetPercent -0.065625 → 0.3 - 0.065625
    },
    passive: {
      name: '광전사의 분노',
      desc: '잃은 체력에 비례해 공격 속도와 생명력 흡수를 얻는다. 체력이 30% 이하일 때 최대(공격 속도 50~100%, 생명력 흡수 8~25% - 레벨에 따라).',
      maxAttackSpeedStart: 0.5, maxAttackSpeedEnd: 1.0, maxLifeStealStart: 0.08, maxLifeStealEnd: 0.25, // 계산식 MaxAttackSpeed·MaxLifeSteal(레벨 1→18, 능력치 성장 곡선)
      maxStatsThreshold: 0.3, // 체력 30% 이하에서 최대
      // 잃은 체력에 "선형"으로 비례한다고 보았다[추정] - DataValue AttackSpeedPerMissingHPPerc 0.009는 어느 계산식도 읽지 않는다.
    },
    Q: {
      name: '역류', cooldown: 9, mana: [50, 55, 60, 65, 70],
      range: 1000, minRange: 425, width: 180, missileSpeed: 1600, castTimeSec: 0.25, // 커서가 425보다 가까워도 425까지 날아간다(MinimumRange). 202차: 폭 180(공식 위키 Missile width - 게임 데이터 90은 반폭)
      landExtraDist: 50, impactRadius: 100, // 202차(공식 위키): 최대 사거리보다 가깝게 던지면 목표보다 약 50 더 날아간다, 떨어질 때 반경 100 추가 판정(날아가며 맞은 대상 제외)
      monsterBonusByLevel: [20, 45, 70, 95, 120], // 202차(공식 위키): 몬스터 추가 물리 피해
      damageByLevel: [70, 120, 170, 220, 270], bonusAdRatio: 1.0, damageType: 'PHYSICAL', // TotalDamage = BaseDamage + 추가 공격력 100%
      slowPercentByLevel: [30, 35, 40, 45, 50], slowMinSec: 1, slowMaxSec: 3, slowMinDist: 400, slowStepDist: 75, slowStepSec: 0.25, // 202차(공식 위키): 1초 + 400 넘어 75 날아갈 때마다 0.25초(1000에서 3초)
      shredPercent: 20, shredSec: 4, // 맞은 적 챔피언 방어력 20% 감소 4초
      pickupCooldownSec: 2.5, // 도끼를 주우면 재사용 대기시간이 "떨어진 뒤 2.5초"로 줄어든다(이미 지났으면 바로)
      pickupRadius: 250, // 202차(공식 위키 Axe retrieval radius 250)
      // 202차(공식 위키): 도끼는 "떨어진 뒤" Q 재사용 대기시간만큼 땅에 남는다. 줍기는 떨어진 뒤 지난 시간 기준으로 2.5초. 땅에 도끼가 있어도 다시 던질 수 있다.
    },
    W: {
      name: '버티기', cooldown: [16, 15, 14, 13, 12], mana: 50, durationSec: 5,
      attackSpeedPercentByLevel: [40, 50, 60, 70, 80],
      shieldByLevel: [10, 40, 70, 100, 130], shieldMissingHpRatio: 0.175, shieldSec: 2.5, shieldMaxThreshold: 0.3, // 잃은 체력의 17.5%(체력 30% 이하면 최대 - 잃은 체력 70%로 계산)
      // 평타 초기화(게임 데이터 Trait_AttackReset). 시전 시간 없이 바로 쓴다(블리츠크랭크 W와 같은 처리)
    },
    E: {
      name: '무모한 강타', cooldown: [11, 10, 9, 8, 7], mana: 0, range: 325,
      castTimeSec: 0.25, castTimeMinSec: 0.175, castTimeAsCap: 1.25, // 추가 공격 속도 125%까지 시전 시간이 0.175초로 줄어든다(선형으로 보았다[추정])
      damageByLevel: [70, 115, 160, 205, 250], adRatio: 0.5, damageType: 'TRUE', // TotalDamage = BaseDamage + 총 공격력 50%
      healthCostPercent: 0.4, // 체력 소모 = 피해량의 40%, 대상을 처치하면 돌려받는다
      attackRefreshSec: 1, monsterRefreshSec: 2, // 기본 공격 시 재사용 대기시간 1초(몬스터 2초) 감소
    },
    R: {
      name: '라그나로크', cooldown: [100, 90, 80], mana: 100, castTimeSec: 0,
      passiveResistByLevel: [10, 15, 20], // 기본 지속 효과: 방어력·마법 저항력
      durationSec: 3, extendSec: 2.5, // 평타·무모한 강타로 챔피언을 맞히면 남은 시간이 2.5초까지 늘어난다(공식 위키 "by and up to 2.5" - 계속 쌓이지 않는다)
      flatAdByLevel: [10, 20, 30], totalAdRatio: 0.25, // 활성 중 공격력 = 10/20/30 + 총 공격력 25%
      hasteSec: 1, hastePercentByLevel: [20, 45, 70], hasteRange: 2000, // 처음 1초 동안 2000 안의 적 챔피언 쪽으로 이동할 때 이동 속도
      sizePercent: 10, // 202차(공식 위키): 활성 중 크기 10% 증가
      // 시전 시 이동 불가·방해 효과(기절·속박·침묵·매혹·공포·도발·공중에 뜸·제압)를 지우고 지속 동안 면역. 둔화는 막지 않는다[추정 - 설명의 분류를 따름].
    },
  },
  wukong: {
    displayName: '오공',
    // 186차. 수치 출처: CommunityDragon 게임 데이터(latest, characters/monkeyking/monkeyking.bin - 기본 능력치·스킬 DataValues·계산식·
    // 재사용 대기시간·마나·사거리)와 Data Dragon ko_KR(이름), 영어 설명(lol.stringtable). 게임 데이터 배열은 0번이 0랭크라 1~5번(궁극기 1~3번)을
    // 옮겼다(마나는 0번이 1랭크). 게임 데이터·설명에 없는 값만 "[추정]"으로 표시했다.
    stats: {
      hp: 610, hpGrowth: 99, hpRegen: 5.5, hpRegenGrowth: 0.65, // 게임 데이터 초당 1.1·0.13 = 5초당 5.5·0.65
      ad: 66, adGrowth: 3.5, attackSpeed: 0.69, attackSpeedRatio: 0.658, attackSpeedGrowthPercent: 3, // 공격력 성장 3.5는 게임 데이터(Data Dragon은 0)
      armor: 31, armorGrowth: 4.7, mr: 28, mrGrowth: 2.05,
      range: 175, moveSpeed: 340, mana: 330, manaGrowth: 65, manaRegen: 8, manaRegenGrowth: 0.8, // 마나 재생 초당 1.6·0.16
      windupPercent: 0.2083, // 게임 데이터 mAttackDelayCastOffsetPercent -0.0917 → 0.3 - 0.0917
    },
    passive: {
      name: '바위 피부',
      desc: '방어력이 늘고 5초마다 최대 체력의 일부를 회복한다. 오공이나 분신이 평타·스킬로 적 챔피언을 맞힐 때마다 5초 동안 효과가 100%씩 커진다(최대 5중첩).',
      armorLevel1: 4.5, armorLevel18: 10, // 게임 데이터 BonusArmor(레벨 1~18 사이 보간)
      hpPercentPer5: 0.0035, stackMultiplier: 1, maxStacks: 5, stackDurationSec: 5, // HealthPercentPer5·StackMultiplier·MaxStacks·StackDuration
      fallOffSec: 1, // 192차: FallOffRate 1 - 지속시간이 끝나면 1초마다 1중첩씩 사라진다(위키 Stone Skin "expire one by one every second").
      // 192차: 피해를 줄 때마다(R 틱 하나하나 포함) 1중첩 - 위키 "damaging an enemy champion or monster with basic attacks or abilities".
    },
    Q: {
      name: '파쇄격', cooldown: [8, 7.5, 7, 6.5, 6], mana: 20,
      bonusDamageByLevel: [20, 45, 70, 95, 120], bonusAdRatio: 0.5, damageType: 'PHYSICAL', // 추가 공격력 50%(계산식 mStatFormula 2 = 추가)
      rangeBonusByLevel: [135, 145, 155, 165, 175], armorShredByLevel: [10, 15, 20, 25, 30], shredSec: 3,
      buffDurationSec: 6, cdReducePerHitSec: 0.5, // 오공·분신이 평타·스킬로 적을 맞힐 때마다 재사용 대기시간 0.5초 감소
    },
    W: {
      name: '분신 전사', cooldown: [22, 21, 20, 19, 18], mana: [60, 55, 50, 45, 40],
      range: 300, minRange: 100, dashSpeed: 900, stealthSec: 1, cloneSec: 4, // RangeClamp 300·MinRange 100·DashSpeed 900·StealthDuration·CloneDuration
      cloneDamageByLevel: [35, 40, 45, 50, 55], // 분신의 피해(오공 피해의 %)
      // 192차: 분신(위키 Pets - Decoy): 사거리 275, 처치 골드 25·경험치 44, 체력 = 시전 때 오공의 "현재" 체력, 방어력·마법 저항력 = 오공의 값,
      // 대상 지정상 챔피언(적이 고르고 때릴 수 있다 - 아군은 대상으로 못 잡는다), 포탑 피해에 바로 죽는다, 움직이지 않는다.
      // 평타 대상: 오공이 평타하는 대상 → 오공이 마지막으로 피해를 준 적 → 사거리 안 가장 가까운 유닛.
      cloneRange: 275, cloneGold: 25, cloneExp: 44, cloneRadius: 65,
    },
    E: {
      name: '근두운 급습', cooldown: [10, 9.25, 8.5, 7.75, 7], mana: [30, 35, 40, 45, 50],
      range: 650, dashSpeed: 1050, endOffset: 75, extraTargets: 2, extraTargetRange: 700,
      damageByLevel: [80, 120, 160, 200, 240], apRatio: 1.0, damageType: 'MAGICAL', // 계산식 StatByCoefficient(능력치 지정 없음) - 192차: 위키 "(+100% AP)"로 확인
      attackSpeedByLevel: [40, 45, 50, 55, 60], attackSpeedSec: 5,
    },
    R: {
      name: '회전격', cooldown: [130, 110, 90], mana: 100, // 게임 데이터(Data Dragon 130/120/110과 다르다 - 최신 게임 데이터를 따랐다)
      radius: 315, spinSec: 2, tickSec: 0.25, knockupSec: 0.6, moveSpeedPercent: 20, // 반경 = 게임 데이터 표시 사거리 315
      adRatioPerSec: 1.375, maxHpPercentPerSecByLevel: [4, 6, 8], damageType: 'PHYSICAL', // 2초 동안 총 공격력 275% + 대상 최대 체력 8/12/16%
      // 192차(위키 Cyclone·게임 데이터): 회전 0.5초 뒤부터 다시 누르면 회전이 끝난다. 끝난 뒤 1초가 지나면 첫 사용 8초 안에 두 번째를 쓸 수 있다
      // (두 번째는 비용 없음 - MonkeyKingSpinRecast에 마나 비용이 없다). 처음 0.3초는 다른 스킬을 못 쓰고, 그 뒤 쓰면 회전이 끊긴다(W는 분신에게 넘긴다).
      // 도는 동안 유체화·평타 불가, E 공격 속도 지속시간이 새로 고쳐진다. 공중에 뜸은 같은 사용 안에서 오공·분신 통틀어 대상마다 한 번.
      recastWindowSec: 8, recastLockSec: 1, endRecastAfterSec: 0.5, abilityLockSec: 0.3,
    },
  },
  diana: {
    displayName: '다이애나',
    // 260차. 수치 출처: CommunityDragon 게임 데이터(latest, characters/diana/diana.bin - 기본 능력치·스킬 DataValues·계산식·재사용 대기시간·
    // 마나·사거리·투사체 경로·시전 시간)와 Data Dragon ko_KR(이름·설명), 위키(wiki.leagueoflegends.com Template:Data Diana/* - 동작 설명·반경).
    // 게임 데이터 배열은 0번이 0랭크라 1~5번(궁극기 1~3번)을 옮겼다(마나는 0번이 1랭크). 게임 데이터·위키에 없는 값만 "[추정]"으로 표시했다.
    stats: {
      hp: 640, hpGrowth: 109, hpRegen: 6.5, hpRegenGrowth: 0.85, // 게임 데이터 초당 1.3·0.17 = 5초당 6.5·0.85
      ad: 57, adGrowth: 3, attackSpeed: 0.625, attackSpeedRatio: 0.694, attackSpeedGrowthPercent: 2, // 공격력 성장 3은 게임 데이터·위키(Data Dragon은 0)
      armor: 31, armorGrowth: 4.3, mr: 32, mrGrowth: 2.05,
      range: 150, moveSpeed: 345, mana: 375, manaGrowth: 25, manaRegen: 8, manaRegenGrowth: 0.8, // 마나 재생 초당 1.6·0.16
      windupPercent: 0.2083, // 게임 데이터 mAttackDelayCastOffsetPercent -0.0917 → 0.3 - 0.0917(위키 Windup 20.833%)
    },
    passive: {
      name: '서늘한 달빛 검',
      desc: '추가 공격 속도를 얻고, 스킬을 쓴 뒤 5초 동안 3배가 된다. 3번째 평타마다 주변 적을 베어 추가 마법 피해를 준다.',
      bonusAsLevel1: 15, bonusAsLevel18: 35, empoweredAsMultiplier: 3, empoweredSec: 5, // 계산식 BonusAS(레벨 1~18 보간)·EmpoweredAS(×3)·BuffDuration 5
      // 베기 피해(계산식 CleaveDamage): 레벨 1에 20, 레벨당 +5 → 7레벨부터 +10 → 12레벨부터 +15 → 17레벨부터 +25 (+ 주문력 50%)
      cleaveLevel1: 20, cleaveInitialPerLevel: 5, cleaveBreakpoints: [{ level: 7, perLevel: 10 }, { level: 12, perLevel: 15 }, { level: 17, perLevel: 25 }],
      apRatio: 0.5, radius: 175, monsterMultiplier: 2.7, damageType: 'MAGICAL', // APRatio·MonsterMod 2.7, 반경 175(위키)
      attackCount: 3, stackSec: 5, // AttackCount 3 - 평타 적중마다 중첩(5초, 새로 고침), 2중첩이면 다음 평타가 소모하며 벤다(위키)
    },
    Q: {
      name: '초승달 검기', cooldown: [8, 7.5, 7, 6.5, 6], mana: 50, range: 900, castTimeSec: 0.25,
      damageByLevel: [70, 105, 140, 175, 210], apRatio: 0.7, damageType: 'MAGICAL', moonlightSec: 3, // BaseDamage·APRatio·MoonlightDuration
      // 두 갈래 투사체(DianaQOuterMissile·DianaQInnerMissile): 시작점(시전자 기준 오른쪽 20.9·앞 81.8)에서 목표 지점까지 Hermite 곡선으로
      // 반시계 방향 호를 그린다. 접선 = 계수 × (시작→목표 거리), x = 오른쪽·z = 앞(게임 데이터 mSplineInfo). 속도는 곡선 길이 기준 mSpeed.
      startOffset: [20.888782501220703, 81.77568817138672],
      outer: { speed: 2100, cp1: [1.8616324663162231, -0.003753664204850793], cp2: [-1.3954554796218872, 0.012537208385765553] },
      inner: { speed: 1900, cp1: [1.1648650169372559, 0.01497435662895441], cp2: [-0.886760413646698, -0.04764879122376442] },
      missileRadius: 70, // mMissileWidth 70(리산드라 240차와 같이 반지름으로 읽었다)
      explosionRadius: 185, // [추정] 목표 지점 폭발 반경 - 게임 데이터·위키에 값이 없다
      sightSec: 0.5, // 폭발 자리 시야 0.5초(위키)
    },
    W: {
      name: '은빛 가호', cooldown: [15, 13.5, 12, 10.5, 9], mana: [40, 45, 50, 55, 60],
      shieldByLevel: [45, 60, 75, 90, 105], shieldApRatio: 0.3, shieldBonusHpRatio: 0.14, shieldSec: 5, // ShieldBase·ShieldAPRatio·ShieldBHPRatio(추가 체력)·ShieldDuration
      orbDamageByLevel: [20, 32, 44, 56, 68], orbApRatio: 0.18, damageType: 'MAGICAL', orbs: 3, // OrbDamage·OrbAPRatio, 구체 3개(위키)
      orbitRadius: 200, explosionRadius: 200, orbitRadPerSec: 5.2, orbSec: 5, // 반경 200(위키 "Orbit and explosion"), 각속도 5.2(DianaOrbsMissile CircleMovement)·수명 5
      orbContactLol: 30, // [추정] 구체가 적에 닿았다고 보는 여유(적 충돌 반경에 더한다) - 구체 크기 값이 없다
      // 세 구체가 모두 터지면 같은 보호막을 한 번 더 얹고 지속시간을 새로 고친다. 재사용 대기시간은 구체가 다 터지거나 사라진 뒤 시작(위키 cdstart).
    },
    E: {
      name: '월광 쇄도', cooldown: [22, 20, 18, 16, 14], mana: [40, 45, 50, 55, 60], range: 825,
      damageByLevel: [50, 70, 90, 110, 130], apRatio: 0.6, damageType: 'MAGICAL', moonlightResetSec: 0.25, // BaseDamage·APRatio·CDResetTime
      throughRange: 400, // 대상이 400 안이면 대상 자리를 지나간다(위키)
      dashSpeed: 2500, // [추정] 돌진 속도 - 게임 데이터(스크립트 값)·위키에 없다
      throughLol: 100, // [추정] 가까운 대상을 지나가는 거리
    },
    R: {
      name: '달빛 낙하', cooldown: [100, 90, 80], mana: 100, castTimeSec: 0.25, radius: 475, // castRadius 475
      pullMaxLol: 225, pullSec: 0.5, // 최대 끌어당김 거리 225, 끌려가는 시간 약 0.5초(위키)
      slowPercentByLevel: [40, 50, 60], slowSec: 2, // SlowPotency·SlowDuration
      delaySec: 1, damageByLevel: [200, 300, 400], apRatio: 0.6, damageType: 'MAGICAL', // Delay·Damage·RExplosionDamage 계수 0.6
      perExtraChampByLevel: [35, 60, 85], perExtraChampApRatio: 0.15, // MultihitAmp + 주문력 15% - 끌어당긴 챔피언 2명째부터 한 명마다
      // 적 챔피언을 하나도 끌어당기지 못하면 달빛이 떨어지지 않는다(위키).
    },
  },
  leesin: {
    displayName: '리 신',
    stats: {
      hp: 645, hpGrowth: 108, hpRegen: 7.5, hpRegenGrowth: 0.7,
      ad: 66, adGrowth: 3.4, attackSpeed: 0.651, attackSpeedGrowthPercent: 3,
      armor: 36, armorGrowth: 4.5, mr: 32, mrGrowth: 2.05,
      range: 125, moveSpeed: 345,
      // 리 신은 마나 대신 기력(에너지)을 쓴다 - 레벨에 따라 늘지 않는 고정
      // 자원 풀이라 mana/manaGrowth로 그대로 재사용한다(기존 자원 시스템
      // 확장, 새 자원 시스템을 따로 만들지 않음). manaRegen은 다른 챔피언과 같이
      // "5초당" 회복량으로 해석된다(regenTick이 /5) - 기력 50/5초 = 초당 10(원작과 동일).
      mana: 200, manaGrowth: 0, manaRegen: 50, manaRegenGrowth: 0,
      // PC 위키 기본 스탯: 평타 선딜 19.531%
      windupPercent: 0.19531,
    },
    passive: {
      name: '질풍격',
      desc: '스킬 사용 시 다음 2회 평타 공격속도 +40%. 1타에 기력, 2타에 절반 기력 회복(레벨 구간별).',
      attackSpeedBonusPercent: 40, durationSec: 3,
      energyByLevelBreakpoints1: { breakpoints: [1, 7, 13], values: [20, 30, 40] },
      energyByLevelBreakpoints2: { breakpoints: [1, 7, 13], values: [10, 15, 20] },
    },
    Q: {
      name: '음파/공명의 일격', cooldown: [10, 9, 8, 7, 6], energy1: 50, energy2: 25,
      range1: 1200, range2: 1250, q2LeashRange: 2000, /* 81차: Q2는 1250 안에서만 재시전, 돌진 중 2000 밖으로 벗어나면 피해 없이 끝(PC 위키) */ // 음파 사거리 1100 → 1200 (78차: PC 위키 Template:Data, 검색 요약 대조)
      markDuration: 3, castTimeSec: 0.25, missileSpeed: 1800, width: 120, // 45차: 음파 폭 120(PC 위키) - 예전엔 코드에 월드 단위 1.2(≈139)로 박혀 있었다
      damageByLevel: [60, 90, 120, 150, 180], bonusAdRatio: 0.9,
      maxDamageByLevel: [120, 180, 240, 300, 360], maxBonusAdRatio: 1.8,
      damageType: 'PHYSICAL',
    },
    W: {
      name: '방호/강철의 의지', cooldown: 7, energy1: 50, energy2: 25,
      range1: 700, markDuration: 3,
      // 91차: 26.10에 70/115/160/205/250 → 60/105/150/195/240 (+ 주문력 80%).
      shieldByLevel: [60, 105, 150, 195, 240], shieldApRatio: 0.8, shieldDuration: 2,
      lifestealPercentByLevel: [10, 14, 18, 22, 26], lifestealDuration: 4,
    },
    E: {
      name: '폭풍/무력화', cooldown: 8, energy1: 50, energy2: 25,
      range: 450, markDuration: 3, castTimeSec: 0.25, cripple2Radius: 550, // 무력화(E2)는 리 신 주변 550 안의 표식 대상만 (80차: PC 위키 Template:Data, 검색 요약 대조)
      damageByLevel: [35, 60, 85, 110, 135], adRatio: 0.9,
      slowPercentByLevel: [35, 45, 55, 65, 75], slowDuration: 4, damageType: 'MAGICAL',
    },
    R: {
      name: '용의 분노', cooldown: [110, 85, 60], mana: 0, range: 375, collisionRadius: 160, // 81차: 걷어찬 대상 충돌 반경 160(PC 위키)
      damageByLevel: [175, 400, 625], bonusAdRatio: 2.0,
      // PC 위키: 800 밀어냄(0.8초 동안), 대상 공중에 뜸 1초, 충돌한 적도 공중에 뜸 1초(확인). 예전 1200은 출처 불명.
      knockbackDistance: 800, knockbackSec: 0.8, airborneDuration: 1, castTimeSec: 0.25, collisionAirborneSec: 1,
      collisionBonusHpRatioByLevel: [12, 15, 18], damageType: 'PHYSICAL',
    },
  },
  vex: {
  displayName: '벡스',

     stats: {
     hp: 590, hpGrowth: 104, hpRegen: 6.5, hpRegenGrowth: 0.6,
     ad: 54, adGrowth: 2.75, attackSpeed: 0.669, attackSpeedGrowthPercent: 1,
     armor: 23, armorGrowth: 4.45, mr: 28, mrGrowth: 1.3,
     range: 550, moveSpeed: 335,
     mana: 490, manaGrowth: 32, manaRegen: 6, manaRegenGrowth: 0.8,
      // PC 위키 기본 스탯: 평타 선딜 15.625%, 공속 계수 0.625
      windupPercent: 0.15625, attackSpeedRatio: 0.625,
     },

     passive: {
      name: '파멸과 우울',
      desc: '주기적으로 다음 기본 스킬이 적을 공포에 빠뜨린다,주변 적이 돌진하거나 순간적으로 이동할 때마다 벡스가 적에게 6초 동안 우울 표식을 남깁니다. 벡스의 다음 기본 공격은 우울 상태의 적에게 마법 피해를 추가로 입히며, 이 스킬의 재사용 대기시간이 25% 감소합니다.',
      // PC 위키(Template:Data_Vex/Doom_'n_Gloom) + 공식 패치 노트(14.5, 25.S1.1 - 40% AP는 스위프트플레이 전용으로 판단).
      // 파멸: 정적 재사용 대기시간(스킬 가속 무관), 다음 기본 스킬(Q/W/E)이 적중한 적을 공포. 대기시간은 기본 스킬 시전 시 시작.
      doomCooldownByLevel: { breakpoints: [1, 6, 11, 16], values: [25, 22, 19, 16] },
      // [교차 검증] 112차: 위키 Template:Data의 구간 표기 - 재사용 대기시간 "25 to 16 for 4 | 1;6;11;16", 공포 "0.75 to 1.5 for 4 | 1;6;9;13".
      // 예전엔 공포도 1/6/11/16레벨로 추정했다.
      fearDurationByLevel: { breakpoints: [1, 6, 9, 13], values: [0.75, 1, 1.25, 1.5] },
      // [교차 검증] 공포 중 둔화: 벡스에게서 250 이내 60%, 그 뒤 55마다 +3.9%, 800에서 99%(위키 "60% + 3.9% for every 55 units away").
      // 112차: 예전엔 0~800 사이 선형(800은 추정)이었다.
      fearSlowMin: 0.60, fearSlowMax: 0.99, fearSlowStartDistance: 250, fearSlowStepDistance: 55, fearSlowStepPercent: 0.039, fearSlowFullDistance: 800,
      // 우울: 반경 1600 안에서 돌진/점멸한 적 챔피언·몬스터에 6초 표식. E 적중도 표식. 다음 평타/기본 스킬 적중이 소모.
      gloomRadius: 1600, gloomDuration: 6,
      // [교차 검증] 위키 Template:Data Vex/Doom 'n Gloom: 소모 피해 "40 + (150-40)/17×(레벨-1)" → 1→18 선형 40~150 + 주문력 25%.
      // 112차: 91차의 162.94는 같은 공식을 20레벨까지 늘린 표의 끝값(20레벨)이었다(성장 곡선 아님) → 40~150 선형.
      gloomDamageAtLevel1: 40, gloomDamageAtLevel18: 150, gloomApRatio: 0.25,
      // [교차 검증] 챔피언 이외 대상: 40/45/50/55/60% 피해 - 위키 구간 "1;6;9;13;16"(112차: 예전 1/5/9/13/17은 추정이었다). 재사용 대기시간 10% 환급(챔피언 25%).
      gloomNonChampionPercentByLevel: { breakpoints: [1, 6, 9, 13, 16], values: [40, 45, 50, 55, 60] },
      gloomRefundChampionPercent: 25, gloomRefundNonChampionPercent: 10,
      // E로 처치 시 파멸 재사용 대기시간 환급(V14.5): 챔피언 25%, 그 외 10%.
      eKillRefundChampionPercent: 25, eKillRefundNonChampionPercent: 10,
      },

     Q: {
      name: '오싹한 미사일',
     cooldown: [8, 7, 6, 5, 4], mana: [45, 50, 55, 60, 65], // Data Dragon
     // PC 위키 Template:Data Vex/Mistral Bolt: 시전 0.15초, 속도 600 → 500 유닛 이동 후 3200으로 가속하며
     // 폭이 360 → 160으로 좁아진다(가장자리 기준 전체 폭). 관통.
     range: 1200,speed1: 600, speed2: 3200, castTimeSec: 0.15,
     accelerationDistance: 500, width: 360, widthAfterAccel: 160,
     // V26.13: 기본 피해 70/115/160/205/250(+주문력 70%) - PC 위키.
     damageByLevel: [70, 115, 160, 205, 250],
     apRatio: 0.7, piercesUnits: true,
      damageType: 'MAGICAL',
     //적중한 적에게 우울 소모
     //폭이 넓다가 일정시간 후 폭이 좁아짐
     },

     W: {
      name: '거리 두기', cooldown: [16, 15, 14, 13, 12] /* Data Dragon 16.20.1 */, mana: 75,
      range: 475, dashingRange: 550, /* 81차: 돌진 중인 적에게는 550(PC 위키 Template:Data Vex/Personal Space "475 • 550") */ castTimeSec: 0.25, damageByLevel: [80, 120, 160, 200, 240], // PC 위키: 시전 0.25초(이동 가능), 반경 475
      // PC 위키: 보호막 50/75/100/125/150(+주문력 75%), 2.5초. 예전 50~170은 주문력 80% 시절 기본값.
      apRatio: 0.3, shieldByLevel: [50, 75, 100, 125, 150], shieldApRatio: 0.75, shieldDuration: 2.5,
      damageType: 'MAGICAL',
      //적에게 적중하면 우울을 소모
     },

     E: {
      name: '커지는 안개', cooldown: 12 /* Data Dragon 16.20.1 */, mana: [70, 80, 90, 100, 110], // Data Dragon
      // PC 위키: 시전 0.25초, 지정 지점까지 날아가 폭발 - 반경 200~300(시전 거리 비례). 피해 수치는 최신 PC 출처가
      // 엇갈려 기존 값 유지(미확인). 투사체 속도 1300은 PC 위키(Template:Data_Vex/Looming_Darkness)로 확인.
      // PC 위키 Template:Data_Vex/Looming_Darkness·패치 기록: 50/70/90/110/130(+주문력 40~60%). 예전 60~240(+40%)은 옛 값.
      range: 800, castTimeSec: 0.25, radiusMin: 200, radiusMax: 300, missileSpeed: 1300, damageByLevel: [50, 70, 90, 110, 130],
      apRatioByLevel: [0.4, 0.45, 0.5, 0.55, 0.6], slowPercentByLevel: [30, 35, 40, 45, 50],
      slowDuration: 2, damageType: 'MAGICAL',
      piercesUnits: true,
      //챔피언을 처치하면 파멸과 우울 재사용 대기시간의 25%를 돌려받음
      //적중한 적에게 우울 적용
     },

     R: {
      name: '끝없는 추적', cooldown: [140, 120, 100], mana: 100,
      // 28차: 방향 지정 스킬샷(예전 targetRequired:true는 원작과 달랐다). PC 위키 Template:Data Vex/Shadow Surge:
      // 사거리 2000/2500/3000, 폭 260, 속도 1600(투사체) • 2200(재시전 돌진).
      range: [2000, 2500, 3000], width: 260, missileSpeed: 1600, dashSpeed: 2200, damageByLevel: [75, 125, 175],
      apRatio: 0.2, recastRange: [2000, 2500, 3000],
      recastDamageByLevel: [150, 250, 350], recastApRatio: 0.5,
      recastEnabled: true, resetOnKill: true, resetWindowSec: 8, // 91차: 26.13에 6초 → 8초
      damageType: 'MAGICAL',
      //첫 번째로 적중한 적 챔피언에게 4초 동안 표식을 남김
      //표식이 남은 챔피언이 이 스킬로 피해를 입은 뒤 8초 이내에 사망할 경우, 재사용 대기시간이 초기화됨

    },
   },
  // 이즈리얼: 이 환경에서는 외부 위키/공략 사이트 접근이 네트워크 정책으로
  // 차단돼 있어(wiki.leagueoflegends.com/fandom/mobafire/metabot 전부
  // EGRESS_BLOCKED), 다른 챔피언들처럼 실시간으로 위키 원문을 대조하지는
  // 못했다. 아래 수치는 이즈리얼 킷이 여러 시즌에 걸쳐 유지해 온 잘 알려진
  // 형태(스킬샷 Q/마킹형 W/블링크+유도탄 E/광역 관통 R, 패시브 공속 중첩)를
  // 기준으로 작성한 근사치이며, 최신 패치의 정확한 수치와는 다를 수 있다
  // (섹션 3/18 원칙 - 자료 없는 수치를 확정값처럼 서술하지 않는다는 취지로
  // 이 주석을 남긴다).
  // 이즈리얼: 사용자가 직접 제공한 실제 게임 데이터 파일(ezreal.bin/
  // ezreal.bin.json - CharacterRecord + SpellObject 덤프)로 아래 수치
  // 전부를 재검증했다(이전 버전은 위키 접근이 막혀 있어 킷의 잘 알려진
  // 형태만으로 작성한 근사치였다 - 이번에 실 데이터로 교체).
  // 인덱싱 규칙(수치 배열 해석): DataValues/cooldownTime류 7칸 배열은
  // index0이 사용되지 않는 자리(placeholder)이고 실제 랭크 1~5는
  // index1~5에 들어있다(R의 cooldownTime=[10,120,105,90,10,10,10]에서
  // 채우기 값 10이 앞뒤로 반복되고 실제 3랭크 값(120/105/90)이 index1~3에
  // 있는 것으로 확정 - R은 랭크가 3개뿐이라 index4~6은 그대로 채우기 값).
  // 반면 mana/manaValues류 6칸 배열은 index0부터 바로 랭크1이다(R의
  // mana=[100,100,100,0,0,0]에서 실제 3랭크 값이 index0~2에 있고 나머지가
  // 0으로 채워진 것으로 확정).
  ezreal: {
    displayName: '이즈리얼',
    stats: {
      // CharacterRecords/Root 그대로: baseHPModifiable/hpPerLevelModifiable/
      // baseDamageModifiable/damagePerLevelModifiable/baseArmorModifiable/
      // armorPerLevelModifiable/baseMR/mrPerLevel/baseMoveSpeedModifiable/
      // attackRangeModifiable/attackSpeedModifiable/attackSpeedPerLevelModifiable/
      // primaryAbilityResource(arType=0 마나, 기본 375).
      // hpRegen/hpRegenGrowth와 manaGrowth/manaRegen/manaRegenGrowth는
      // CharacterRecord에 이름 없는 해시 필드로만 들어있어(예:
      // baseStaticHPRegenModifiable=0.8) 이 프로젝트가 쓰는 "HP5" 단위와
      // 직접 대응이 불확실하다 - 다른 챔피언들과 동일한 관례(예: 다리우스
      // hpRegen=10)에 맞춰 커뮤니티에 잘 알려진 근사치를 그대로 둔다.
      hp: 600, hpGrowth: 102, hpRegen: 4, hpRegenGrowth: 0.65,
      ad: 60, adGrowth: 3.75, attackSpeed: 0.625, attackSpeedGrowthPercent: 2.5,
      armor: 24, armorGrowth: 4.2, mr: 33, mrGrowth: 1.1,
      range: 550, moveSpeed: 325, mana: 375, manaGrowth: 70, manaRegen: 8.5, manaRegenGrowth: 1,
      // PC 위키 기본 스탯: 평타 선딜 18.839%
      windupPercent: 0.18839,
    },
    passive: {
      name: '치솟는 마력',
      desc: '스킬로 적을 적중시키면 몇 초간 공격속도가 증가하며, 최대 5중첩까지 쌓인다(적중마다 지속시간 갱신).',
      // EzrealPassive.DataValues 그대로: AttackSpeedPerStack=0.10,
      // StackDuration=6, MaxStacks=5 (전부 랭크 무관 고정값).
      perStackPercent: 10, maxStacks: 5, duration: 6,
    },
    Q: {
      name: '신비의 사격',
      desc: '직선으로 기력탄을 발사해 처음 적중한 대상에게 물리 피해를 입힌다. 적중 시 신비의 사격 자신을 포함한 모든 기본 스킬의 재사용 대기시간이 감소한다(나무위키 이즈리얼 문서: "신비한 화살 자체도 효과를 받으니").',
      // EzrealQ 그대로: cooldownTime(7칸, index1~5)=[5.5,5.25,5.0,4.75,4.5],
      // manaValues(6칸, index0~4)=[28,31,34,37,40], castRange=1200(실제
      // 판정 사거리 - castRangeDisplayOverride 1150은 UI 표시 전용),
      // mLineWidth=60. BaseDamage(index1~5)=[20,45,70,95,120],
      // BaseDamageADRatio=1.30(총 공격력 기준 - mStatFormula 표기가 없어
      // 다른 스킬들과 달리 보너스 공격력이 아니라 "총" 공격력에 곱한다),
      // BaseDamageAPRatio=0.40, CDRefund(적중 시 다른 기본 스킬 쿨다운
      // 감소량)=1.5.
      cooldown: [5.5, 5.25, 5.0, 4.75, 4.5], mana: [28, 31, 34, 37, 40], range: 1200, width: 120, // PC 위키: 폭 120(예전 60), 속도 2000
      damageByLevel: [20, 45, 70, 95, 120], totalAdRatio: 1.3, apRatio: 0.4,
      cdrOnHitSeconds: 1.5, damageType: 'PHYSICAL',
    },
    W: {
      name: '정수의 흐름',
      desc: '직선으로 정수 구체를 발사한다. 챔피언·에픽 몬스터·포탑·억제기·넥서스에 처음 맞은 대상에게는 4초간 표식만 남기며(미니언/일반 몬스터는 그냥 통과), 즉시 피해는 없다. 표식이 남아있는 동안 이즈리얼의 기본 공격이나 다른 스킬이 그 대상을 적중시키면 표식이 터지며 마법 피해를 입힌다. 스킬로 터뜨리면 그 스킬의 마나 소모량 + 60을 돌려받는다.',
      // 정정(나무위키/커뮤니티드래곤 실제 정수의 흐름 명세로 재검증 - 비주얼
      // 업데이트(8.20 패치) 이후 현재까지 유지되는 핵심 메커니즘이다):
      // 이 스킬은 "적중 즉시 피해"가 아니라 "표식 → (기본공격/스킬로) 폭발"
      // 구조다. 예전 버전의 이 프로젝트는 정반대로 - 즉시 피해를 주고
      // "표식엔 폭발 메커니즘이 없다"고 명시적으로 되어 있었는데, 이는
      // bin 덤프의 ManaReturn=60 필드를 "구슬이 빗나갔을 때의 환불"로
      // 잘못 해석한 결과였다. 실제로는 "스킬로 표식을 터뜨렸을 때"의 마나
      // 환불량이 ManaReturn(=60, 그 스킬 자체 마나 소모량에 추가로 더함)이다.
      // cooldownTime 전 랭크 8 고정, manaValues 전 랭크 50 고정,
      // castRange=1200(표시 1150), mLineWidth=60.
      // BaseDamage(index1~5)=[80,135,190,245,300] (+1.0 추가 공격력)
      // (+0.90 주문력) - 이 피해는 폭발(detonate) 시에만 들어간다.
      // DetonationTimeout(표식 지속시간)=4.
      cooldown: 8, mana: 50, range: 1200, width: 160, missileSpeed: 1700, // 45차: PC 위키 폭 160·속도 1700(예전 폭 60·속도 2200은 근거 없음)
      // 111차: 위키 Template:Data Ezreal/Essence Flux(V26.23) - 80~300 + 추가 공격력 115% + 주문력 100%(예전 100%·90%).
      damageByLevel: [80, 135, 190, 245, 300], bonusAdRatio: 1.15, apRatio: 1.0,
      markDuration: 4, manaRefundOnDetonate: 60,
      damageType: 'MAGICAL',
    },
    E: {
      name: '비전 이동',
      desc: '지정한 위치로 순간이동한 뒤, 가장 가까운 적에게 유도탄을 발사해 마법 피해를 입힌다(정기 방출로 표식이 남은 대상을 우선 조준).',
      // EzrealE(블링크 본체) 그대로: cooldownTime(index1~5)=
      // [26,23,20,17,14], manaValues 전 랭크 70 고정, castRangeDisplayOverride
      // =475(실제 블링크 거리 - 내부 castRange 25000은 Location 타겟 스킬
      // 특유의 엔진용 값이라 그대로 쓰면 안 됨). BaseDamage(index1~5)=
      // [80,130,180,230,280], 데미지 공식: 보너스AD*0.6 + EAPRatio(0.75)*AP.
      // 정정(나무위키 능력치 표 - "475/750, 각각 이동 거리와 유도 화살
      // 사거리"): 블링크 사거리(475)와 유도탄 탐색 사거리(750)가 서로
      // 다르다. 이전 버전은 EzrealEMissile의 castRangeDisplayOverride
      // 필드값(1175)을 그대로 boltRange로 썼었는데, Q/W처럼 "표시값 <
      // 실제값" 관례가 E 유도탄에도 그대로 적용된다는 확인 없이 가져온
      // 값이었다 - 나무위키가 명시하는 현재 유도 사거리 750으로 교체.
      cooldown: [26, 23, 20, 17, 14], mana: 70, range: 475,
      boltRange: 750, damageByLevel: [80, 130, 180, 230, 280], bonusAdRatio: 0.6, apRatio: 0.75, revealSec: 1, // 212차(위키): 유도탄 대상 1초 드러남
      damageType: 'MAGICAL',
    },
    R: {
      name: '정조준 사격',
      desc: '집중 시전 후 맵을 가로지르는 광선을 발사해 그 경로에 있는 모든 적에게 마법 피해를 입힌다. 미니언·일반 몬스터는 따로 정해진 낮은 피해를 받는다.', // 111차: 예전 설명(물리 피해·여러 명 맞히면 감소)은 코드·위키와 달랐다
      // EzrealR 그대로: cooldownTime(index1~3)=[120,105,90](랭크 3개뿐),
      // manaValues(index0~2)=[100,100,100], castRange=25000(사실상 맵
      // 전역 - Location 타겟이라 실제로는 이 값 자체가 "제한 없음"에 가까운
      // 엔진용 상한치), mLineWidth=160, spellCastTime=1.0.
      // BaseDamage(index1~3)=[350,550,750], 데미지 공식: 보너스AD*1.0(=
      // StatByCoefficientCalculationPart 계수) + RAPRatio(1.10)*AP.
      // DamageReductionPerHit=0.10(적중당 10%p 감소), MinimumDamagePercent
      // =0.30(최소 30%까지만 감소). BaseDamageMinionMonster(index1~3)=
      // [150,225,300) - 챔피언 대상 BaseDamage 대비 약 40~43% 수준이라
      // minionDamageMultiplier로 그 비율(0.4)만 단순화해서 반영한다(실제
      // 공식은 미니언/몬스터 전용 추가 계수가 하나 더 있지만 이 데모
      // 범위에서는 근사치로 충분).
      // PC 위키: 폭 320, 미니언/일반 몬스터 50% 피해. 예전 "대상마다 10%씩 감소(최소 30%)·미니언 40%"는
      // PC 판에 없는 규칙이라 제거.
      cooldown: [120, 105, 90], mana: 100, range: 25000, width: 320, castTime: 1,
      // 111차: 위키 Template:Data Ezreal/Trueshot Barrage(V26.23) - 350/600/850 + 추가 공격력 110% + 주문력 120%(예전 350/550/750·100%·110%).
      // 미니언·일반 몬스터는 따로 정해진 피해 150/225/300 + 추가 공격력 100% + 주문력 110%(위키 Modified Damage) - 예전 "챔피언 피해의 50%"를 대신한다.
      damageByLevel: [350, 600, 850], bonusAdRatio: 1.1, apRatio: 1.2,
      minionDamageByLevel: [150, 225, 300], minionBonusAdRatio: 1.0, minionApRatio: 1.1,
      // 정정: 나무위키 능력치 표/본문 모두 "마법 피해"로 명시한다
      // ("이즈리얼이 거대한 에너지파를 발사하여 마법 피해를 입힙니다").
      // 이전 값(PHYSICAL)은 잘못된 데이터였다.
      minionDamageMultiplier: 0.5, damageType: 'MAGICAL',
    },
  },
  // 아리: 사용자가 직접 제공한 실제 게임 데이터 파일(ahri.bin/ahri.bin.json -
  // CharacterRecord + SpellObject 덤프)로 검증한 수치. 아리의 각 스킬은
  // "플레이어에게 보이는 캐스트 오브젝트"(AhriQ/AhriW/AhriE/AhriR - 쿨다운/
  // 마나/사거리/애니메이션을 들고 있음)와 "실제 피해를 적용하는 하위
  // 미사일 오브젝트"(AhriQMissile/AhriQReturnMissile/AhriWDamageMissile/
  // AhriEMissile/AhriRMissile - mEffectAmount+mCoefficient로 실제 적용
  // 피해량을 들고 있음)가 분리되어 있다. 두 쪽 수치가 서로 다를 때는
  // CastOnHit/CastOnMovementComplete로 실제 피해를 적용하는 쪽(미사일)을
  // 우선한다(다른 챔피언들과 동일한 원칙 - bin 원본 수치를 그대로 반영).
  // bin의 7칸 배열(cooldownTime/BaseDamage 등)은 index 1~5가 실제 스킬
  // 레벨 1~5(이즈리얼과 동일한 관례), R 계열은 3칸(index 1~3)만 쓰인다.
  ahri: {
    displayName: '아리',
    // CharacterRecords/Root 그대로: baseHPModifiable=590/hpPerLevel=104,
    // baseStaticHPRegen=0.5(+0.12/lvl, 이 프로젝트의 HP5 관례에 맞춰 5배),
    // primaryAbilityResource(마나) 베이스=418(+25/lvl), 마나 재생 필드는
    // 이름 없는 해시({c4ab3550}=1.6,{3a509002}=0.16)였지만 실제 공개된
    // 아리 마나 재생(8, +0.8/lvl - 5배 환산과 정확히 일치)과 대조해
    // 확정했다. baseDamage=53(+3), armor=21(+4.2), MR=30(+1.3),
    // moveSpeed=330, attackRange=550, attackSpeed=0.668(+2.2%/lvl).
    stats: {
      hp: 590, hpGrowth: 104, hpRegen: 2.5, hpRegenGrowth: 0.6,
      ad: 53, adGrowth: 3, attackSpeed: 0.668, attackSpeedGrowthPercent: 2.2,
      armor: 21, armorGrowth: 4.2, mr: 30, mrGrowth: 1.3,
      range: 550, moveSpeed: 330, mana: 418, manaGrowth: 25, manaRegen: 8, manaRegenGrowth: 0.8,
      // PC 위키 기본 스탯: 평타 선딜 20%, 공속 계수 0.625
      windupPercent: 0.20, attackSpeedRatio: 0.625,
    },
    passive: {
      name: '정기 흡수',
      desc: '미니언/몬스터를 9마리 처치할 때마다 체력을 회복한다. 적 챔피언 처치에 관여하면 즉시 더 큰 체력을 회복한다.',
      // AhriPassive.DataValues 그대로: MaxStacks=9(랭크 무관 고정).
      // ChampionHeal/MinionHeal은 ByCharLevelInterpolation(시작값 -> 18레벨
      // 값) + AP 계수 형태라, 이 프로젝트의 growLinear(base, growth, level)
      // 관례에 맞춰 growth = (끝값-시작값)/17로 환산해 그대로 재사용한다
      // (요네 W 보호막 공식과 동일한 변환 방식 - champion_data.js 916행 참고).
      maxStacks: 9,
      minionHealBase: 35, minionHealGrowth: (95 - 35) / 17, minionHealApRatio: 0.2,
      championHealBase: 75, championHealGrowth: (165 - 75) / 17, championHealApRatio: 0.3,
    },
    Q: {
      name: '현혹의 구슬',
      desc: '구슬을 던졌다가 되돌려 받는다. 나갈 때 마법 피해, 돌아올 때 같은 양을 고정 피해로 입힌다.',
      // 2026-08-27 리그 오브 레전드 위키(wiki.leagueoflegends.com/en-us/Ahri, V26.06 기준)
      // 실 데이터로 재검증 - 기존 구현(사용자 제공 bin 원본 해석)은 나갈 때/돌아올 때
      // 피해량과 AP 계수가 서로 다른 비대칭 구조였으나(out 50~170/AP40%,
      // return 55~135/AP60%), 실제 최신 클라이언트 툴팁은 완전히 동일하다:
      // "Damage Per Pass: 35/60/85/110/135 (+50% AP)"로 나가는 패스와 돌아오는
      // 패스가 같은 값이며, "Total Mixed Damage: 70/120/170/220/270 (+100% AP)"는
      // 이 값의 정확히 2배 - 즉 돌아올 때는 나갈 때와 같은 수치를 피해 속성만
      // 마법->고정(진정한 피해)으로 바꿔 그대로 다시 적용하는 구조다.
      // 사거리(RANGE)는 900, 폭(WIDTH)은 200(가장자리 기준)으로 갱신 -
      // 기존 970/100은 예전 패치 값으로 확인됨.
      cooldown: [7, 7, 7, 7, 7], mana: [55, 65, 75, 85, 95], range: 900, width: 200,
      damageByLevel: [35, 60, 85, 110, 135], apRatio: 0.5,
      outDamageType: 'MAGICAL', returnDamageType: 'TRUE',
      // 구슬 이동은 위키에 "SPEED: 1550 • 60 - 2600"로 명시 - 나갈 때는 고정
      // 1550, 돌아올 때는 60에서 시작해 최대 2600까지 가속된다.
      outSpeed: 1550,
      returnSpeed: 60, returnMaxSpeed: 2600, returnAccel: 1900,
    },
    W: {
      name: '여우불', missileSpeed: 1400, // 81차: 여우불 유도탄 속도 1400(PC 위키)
      desc: '짧은 이동 속도 증가 효과를 얻고, 여우불 3개를 소환한다. 여우불은 주변 적을 자동으로 공격한다.',
      // AhriW(캐스트) 그대로: cooldownTime(index1~5)=[9,8,7,6,5], manaValues
      // 전 랭크 30 고정. DataValues: MovementSpeed=0.40(+2초), BaseDamage
      // (index1~5)=[40,60,80,100,120], APRatio=0.40, RepeatDamageMod=0.40
      // (같은 여우불의 2번째 이후 공격은 40%만), MinionBonusDamageMultiplier=2
      // /MinionBonusDamageThreshold=0.20(체력 20% 이하 미니언에게는 2배
      // 피해 - 라스트히트 보정), AcquisitionRange=550(+BonusAcquisitionRange
      // 725, 한 번 물었던 대상은 더 멀리 가도 유지), InitialDelay=0.25/
      // SecondaryDelay=0.4(첫 공격까지/이후 공격 간격), FlameDuration=2.5,
      // OrbitRadius=150(아리 주변을 도는 반지름).
      cooldown: [9, 8, 7, 6, 5], mana: 30, range: 600,
      acquisitionRange: 550, bonusAcquisitionRange: 725,
      moveSpeedPercent: 40, moveSpeedDuration: 2,
      damageByLevel: [40, 60, 80, 100, 120], apRatio: 0.4, repeatDamageMod: 0.4,
      minionBonusMultiplier: 2, minionBonusThresholdPercent: 20,
      initialDelay: 0.25, secondaryDelay: 0.4, flameDuration: 2.5, orbitRadius: 150,
      damageType: 'MAGICAL',
    },
    E: {
      name: '매혹',
      desc: '입맞춤을 날려 적중한 적에게 마법 피해를 입히고 매혹시킨다. 매혹된 적은 이동기가 즉시 중단되며, 지속시간 동안 아리 쪽으로 이동한다.',
      // 2026-08-27 리그 오브 레전드 위키(V26.06 기준)로 재검증 - 기존 구현은
      // 여러 패치 이전의 낡은 수치였다(피해량 80~300/AP90%, 지속시간
      // 1.05~1.65는 현재 값보다 한 단계 낮은 예전 값). 실제 최신 값:
      // COST 60/COOLDOWN 12(고정)/RANGE 1000(중심 기준)/WIDTH 120(가장자리 기준)/
      // SPEED 1550. Magic Damage 80~240(+85% AP, V25.08에서 60%->75%->85%로
      // 인상 확정), Disable Duration 1.2~1.8초(V25.12에서 1.2~2초였던 것이
      // 낮은 레벨 위주로 축소된 값). 나무위키 확인: 매혹 적중 시 3초간
      // 아리의 스킬 피해(현혹의 구슬 귀환 고정 피해 포함) 20% 증가 디버프도
      // 함께 걸린다(스킬 데미지만 증가, 룬/아이템/소환사 주문 제외).
      cooldown: [12, 12, 12, 12, 12], mana: 60, range: 1000, width: 120, speed: 1550,
      damageByLevel: [80, 120, 160, 200, 240], apRatio: 0.85, damageType: 'MAGICAL',
      charmDurationByLevel: [1.2, 1.35, 1.5, 1.65, 1.8],
      // 매혹 대상이 아리 스킬 피해 20%를 더 받던 효과는 리워크로 삭제됨(PC 위키 패치 기록) - 0으로 끔.
      charmSkillDamageAmpPercent: 0, charmSkillDamageAmpDuration: 0,
    },
    R: {
      name: '혼령 질주',
      desc: '지정한 방향으로 돌진하며 주변 적에게 정기 탄환을 발사한다. 기본 3회까지 사용할 수 있으며, 적 챔피언 처치에 관여하면 재사용 횟수를 회복한다.',
      // AhriR(캐스트) 그대로: cooldownTime(index1~3)=[140,120,100], manaValues
      // 전 랭크 100 고정. DataValues: RBaseDamage(index1~3)=[75,125,175],
      // RAPCoefficient=0.35(AP 비율), RMaxTargetsPerCast=3, RMaxCasts=3,
      // RDashDistance=500, RBaseDashSpeed=1200, RRecastWindow=15(초),
      // RAcquisitionRange=600(탄환이 적을 찾는 반경), RResetCasts=1(챔피언
      // 처치 관여 시 돌진 재사용 횟수 +1).
      cooldown: [140, 120, 100], mana: 100,
      damageByLevel: [75, 125, 175], apRatio: 0.35,
      recastLockoutSec: 1, // 28차: PC 위키 - 재시전 사이 1초 고정 대기(스킬 가속 영향 없음)
      dashDistance: 500, dashSpeed: 1200, dashSpeedMsRatio: 1.0, boltSpeed: 1400, /* 81차: 돌진 1200 + 이동 속도 100%, 탄환 속도 1400(PC 위키) */ maxCasts: 3, maxTargetsPerCast: 3,
      recastWindow: 15, acquisitionRange: 600, resetCastsOnTakedown: 1,
      recastWindowExtendOnTakedown: 10,
      damageType: 'MAGICAL',
    },
  },
  // 바루스(Varus): 사용자가 제공한 실제 게임 데이터 파일(varus.bin/
  // varus.bin.json - CharacterRecord + SpellObject 덤프)로 작성한 수치.
  // 이 세션은 네트워크 정책상 wiki.leagueoflegends.com/leagueoflegends.
  // fandom.com/metabot.gg 전부 EGRESS_BLOCKED라(이즈리얼 최초 버전과
  // 동일한 제약) 실시간 위키 원문 전체 대조는 하지 못했고, 대신 웹 검색
  // 스니펫으로 W(오한의 화살통)의 세 수치 - 스택당 최대 체력 비례 피해
  // (3/3.5/4/4.5/5%), 소모 시 잃은 체력 비례 추가 피해(6/8/10/12/14%),
  // 스택당 재사용 대기시간 감소(13%, 최대 39%) - 는 정확히 교차 확인했다.
  // 이 세 값이 검색 결과와 정확히 일치한다는 것은 곧 "7칸 배열은 index0이
  // 사용되지 않는 자리이고 실제 랭크 1~5는 index1~5"라는 이 프로젝트의
  // 기존 인덱싱 관례(이즈리얼/아리 데이터 상단 주석 참고)가 이 bin
  // 파일에도 동일하게 적용된다는 뜻이라, 교차 확인이 안 된 나머지 수치
  // (Q/E/R 피해량·쿨다운 등)도 전부 같은 관례로 해석해 반영했다 - 단,
  // Q의 tADRatioMax처럼 배열 첫 값이 0/음수 sentinel이 아니라 자연스럽게
  // 이어지는 등차수열인 필드는 index0을 그대로 랭크1로 썼다(예: cooldown
  // [17,16,15,14,13,12,11] -> 랭크1~5=17~13). 기본 스탯(HP/마나/방어력/
  // 마저/공격속도 등)은 CharacterRecords/Root의 이름 있는 필드를 그대로
  // 가져왔고(HP5/MP5는 다른 챔피언과 동일한 관례로 원본 초당 재생 필드
  // x5 - baseStaticHPRegen 0.7x5=3.5, arBaseStaticRegen 1.6x5=8 등), 이
  // 값들은 공개적으로 잘 알려진 바루스 기본 스탯과 정확히 일치한다.
  varus: {
    displayName: '바루스',
    stats: {
      hp: 600, hpGrowth: 105, hpRegen: 3.5, hpRegenGrowth: 0.55,
      ad: 59, adGrowth: 3.4, attackSpeed: 0.658, attackSpeedGrowthPercent: 3.5,
      armor: 24, armorGrowth: 4, mr: 33, mrGrowth: 1.1,
      range: 575, moveSpeed: 330, mana: 320, manaGrowth: 40, manaRegen: 8, manaRegenGrowth: 0.8,
      // PC 위키 기본 스탯: 평타 선딜 17.544%
      windupPercent: 0.17544,
    },
    passive: {
      name: '살아있는 복수',
      desc: '유닛을 처치하면 공격 속도가 증가하고(레벨 비례 10/15/20%), 적 챔피언 처치에 관여하면 대신 30%를 얻는다(지속 5/7/9/11초, 레벨 비례). 얻은 추가 공격 속도의 일부만큼 공격력도 증가한다.',
      // PC 위키(V26.02/V26.12 반영): 유닛 처치 시 공속 10/15/20%(레벨 비례), 챔피언 처치 관여 시 30%,
      // 지속 5/7/9/11초(1/6/11/16레벨 - 예전 bin 주석의 ByCharLevelBreakpoints와 일치). 추가 공속의
      // 11%(처치)/33%(관여)만큼 공격력도 얻는다.
      // 버그 수정: 예전 구현은 같은 bin 값(챔피언 50%/그 외 10%, 전환 25/10)을 "같은 대상을 계속 공격하면
      // 공속이 점점 오른다"로 잘못 해석해, 처치와 무관하게 평타만으로 공속이 최대 50%까지 올랐다.
      // [교차 검증] 112차: 위키 Template:Data의 구간 표기 "10 to 20 | 1;7;13" - 처치 공속 1/7/13레벨(추정 표시 해제).
      killAsByLevel: { breakpoints: [1, 7, 13], values: [10, 15, 20] },
      takedownAsPercent: 30,
      durationByLevel: { breakpoints: [1, 6, 11, 16], values: [5, 7, 9, 11] },
      // 112차: V26.21 10월 22일 핫픽스 - 추가 공속의 11% → 14%(처치), 33% → 42%(관여)만큼 공격력·주문력(위키 패치 기록·Template:Data).
      killAdPerBonusAsPercent: 0.14, takedownAdPerBonusAsPercent: 0.42,
    },
    Q: {
      name: '꿰뚫는 화살',
      desc: '충전할수록 사거리(1.5초)와 피해량(1.25초)이 늘어나는 관통 화살을 발사한다. 충전 중에는 20% 느려진 채 움직일 수 있고, 4초 안에 다시 누르지 않으면 취소되며 마나 절반을 돌려받는다. 오한(블라이트) 표식이 있는 대상을 맞히면 표식을 함께 터뜨리며, 이때는 잃은 체력 비례 추가 마법 피해와 재사용 대기시간 감소가 충전량에 비례해 더 크게 붙는다.',
      cooldown: [16, 15, 14, 13, 12], mana: [50, 55, 60, 65, 70],
      // 75차: 사거리 925~1600 → 895~1595, 폭 75 → 140(PC 위키 Template:Data Varus/Piercing Arrow "895 – 1595", "Width 140").
      minRange: 895, maxRange: 1595, chargeDuration: 1.25, minChargeDamageRatio: 1 / 1.7, // 91차: 26.21 충전 피해 증가 최대 50% → 70%(최소 50~230 + 추가 AD 80%)
      // PC 위키: 충전 중 20% 둔화, 최대 4초 유지(넘기면 취소되고 마나 50% 환급), 사거리는 처음 1.5초·효과는 처음 1.25초 동안 증가.
      rangeChargeDuration: 1.5, maxHoldSec: 4, holdTimeoutManaRefundPercent: 50, chargeSelfSlowPercent: 20,
      // 91차: 26.21 최대 85/161.5/238/314.5/391 + 추가 AD 136%(최소 50/95/140/185/230 + 80%의 1.7배). 예전 80~360 + 120%(V26.05).
      // 112차: V26.21 10월 22일 핫픽스 - 최소 기본 피해 50~230 → 50~250 → 최대(×1.7) 85/170/255/340/425(위키 Template:Data Varus/Piercing Arrow).
      damageMaxByLevel: [85, 170, 255, 340, 425], bonusAdRatioMax: 1.36,
      missileSpeed: 1900, width: 140, damageType: 'PHYSICAL', // 투사체 속도 1500 → 1900 (80차: PC 위키 Template:Data, 검색 요약 대조)
    },
    W: {
      name: '오한의 화살통',
      desc: '기본 공격이 추가 마법 피해를 입히고 오한(블라이트)을 남긴다(최대 3중첩, 중첩당 6초). 사용하면 사거리 내 오한이 남은 대상 하나를 골라 오한을 모두 터뜨려 중첩당 대상 최대 체력 비례 마법 피해를 입히고, 자신의 기본 스킬 재사용 대기시간을 중첩당 11%(최대 33%) 감소시킨다. Q로 터뜨리면 잃은 체력 비례 추가 피해와 더 큰 재사용 대기시간 감소가 함께 붙는다.',
      cooldown: 40, range: 750, maxStacks: 3, stackDuration: 6,
      // 91차: 26.21 적중 시 4/10/16/22/28 + 추가 AD 20% + 주문력 30%(예전 4~40 + 주문력 25%).
      onHitDamageByLevel: [4, 10, 16, 22, 28], onHitBonusAdRatio: 0.2, onHitApRatio: 0.3,
      // 112차: V26.21 - 중첩당 최대 체력 3~5% → 2.5~4.5%, 주문력 100당 1.3% → 1.4%(위키 패치 기록·Template:Data Varus/Blighted Quiver).
      detonatePercentMaxHpByLevel: [2.5, 3, 3.5, 4, 4.5], detonatePercentPer100Ap: 1.4,
      // 91차: 26.21 잃은 체력 6~14% → 6~10%, Q 충전 비례 증가 최대 50% → 70%, 재사용 대기시간 감소 중첩당 13% → 11%.
      qConsumeMissingHpPercentByLevel: [6, 7, 8, 9, 10], qConsumeMaxChargeMultiplier: 1.7,
      cdrPerStackPercent: 11, cdrMaxBonusPercentFromCharge: 70,
      damageType: 'MAGICAL',
    },
    E: {
      name: '화살비',
      desc: '지정한 지역에 화살비를 퍼부어 범위 내 적에게 물리 피해를 입힌다. 떨어진 자리는 잠시 저주받은 땅이 되어 적의 이동 속도를 늦추고 자가 회복/재생을 약화시킨다.',
      cooldown: [18, 16, 14, 12, 10], mana: 90, range: 925, radius: 300,
      damageByLevel: [60, 90, 120, 150, 180], bonusAdRatio: 0.9,
      slowPercentByLevel: [30, 35, 40, 45, 50], zoneDuration: 4,
      grievousPercent: 40, grievousDuration: 0.5,
      landDelaySec: 0.5, damageType: 'PHYSICAL', // 81차: 시전 후 0.5초 뒤 착탄(PC 위키). 예전 missileSpeed 1750은 쓰이지 않던 근거 없는 값
    },
    R: {
      name: '속박의 사슬',
      desc: '직선으로 부패의 사슬을 날려 처음 맞힌 적 챔피언에게 마법 피해를 입히고 속박한다. 이후 사슬이 근처의 감염되지 않은 적 챔피언에게도 퍼져나가 닿는 대로 함께 피해를 입히고 속박한다.',
      // 28차(요청 "범위가 이상할 정도로 넓음"): PC 위키(wiki.leagueoflegends.com Varus, Chain of Corruption) 폭 240·
      // 속도 1500·사거리 1370·확산(테더) 반경 650으로 바꿨다. 예전 폭 450·사거리 1300·속도 1200·확산 600은 bin 해석값이었는데
      // 폭이 거의 두 배였다.
      cooldown: [100, 80, 60], mana: 100, range: 1370, width: 240,
      damageByLevel: [150, 250, 350], apRatio: 1.0, rootDuration: 2,
      // 227차: 위키 - 사슬 찾기 반경 650, 벗어나기 반경 600, 2초 버티면 감염(0.25초마다 찾음). 예전 spreadTickInterval·spreadTimeWindow는 쓰지 않는다.
      missileSpeed: 1500, spreadRange: 650, tetherEscapeRange: 600, tetherSec: 2,
      damageType: 'MAGICAL',
    },
  },
  // 애쉬(Ashe): 사용자가 제공한 실제 애쉬.glb(87노드/24클립, 사용자 업로드본)로
  // 모션을 구현했다. 이 세션도 조직 네트워크 정책상 wiki.leagueoflegends.com/
  // leagueoflegends.fandom.com/mobafire.com/공식 KR 챔피언 페이지 전부
  // EGRESS_BLOCKED라 실시간 툴팁 원문 전체 대조는 하지 못했다 - 대신
  // WebSearch 스니펫으로 얻을 수 있었던 조각 정보를 교차 확인해 최대한
  // 반영했고, 그마저도 확인이 안 된 수치는 이 프로젝트의 "수치 임의
  // 발명 금지" 원칙에 따라 명시적으로 근사값임을 밝혀둔다(정확한 최신
  // 패치 수치는 실제 위키 접근이 가능해지면 다시 검증이 필요하다 - README
  // 참고).
  // - 기본 스탯: 오랫동안 거의 변하지 않은 것으로 널리 알려진 애쉬의 표준
  //   스탯(사거리 600 - 원거리 챔피언 중 최장급, 공격속도 성장치가 유독
  //   낮은 것이 특징)을 사용했다. HP5/마나5는 다른 챔피언과 동일한 관례로
  //   "5초당" 수치를 그대로 저장한다.
  // - 패시브(서리 화살): WebSearch 스니펫(Fandom 미러)에서 "5-35%(레벨
  //   비례) 둔화 + 궁사의 집중 활성 중 +20%, 치명타는 추가 피해 대신
  //   40-60%(레벨 비례)의 강화 둔화(1초에 걸쳐 일반 세기로 감쇠)"를
  //   확인했다. 감쇠(decay) 부분은 이 프로젝트의 SLOW 상태이상 시스템이
  //   지속시간 동안 감쇠하는 기능이 아직 없어 고정 세기로 근사한다.
  // - Q(궁사의 집중): WebSearch에서 확인한 현재(리워크 이후) 버전 수치 -
  //   평타 4중첩(공격마다 갱신), 최대 중첩에서 사용하면 6초간 공격속도
  //   20/30/40/50/60%를 얻고, 그 동안의 "첫" 평타가 6발의 화살로 갈라져
  //   나가며 총 132/138/144/150/156%의 물리 피해를 맞은 대상들이 나눠
  //   받는다(대상이 하나뿐이면 그 하나가 전부 받음).
  // - W(일제 사격)/E(매 날리기): 쿨다운/피해량(W)은 WebSearch 스니펫으로
  //   확인했으나 사거리/폭(W)과 사거리/재사용형태(E)는 스니펫마다 다른
  //   패치의 수치가 섞여 나와 신뢰도 높은 확정을 하지 못했다 - 오랫동안
  //   널리 알려진 근사값(사거리 등)을 사용하고 아래 각 필드 주석에 근사
  //   여부를 명시했다. E는 순수 정찰(시야) 스킬인데, 이 프로젝트에 새로
  //   추가한 시야 시스템(src/core/vision_system.js)을 통해 실제로 해당
  //   지점에 실제로 시야를 밝힌다(비행 경로 자체의 실시간 시야까지는
  //   구현하지 않음 - 도착 지점 기준 원형 시야로 근사).
  // - R(마법의 수정화살): 전 맵 사거리(Global) 스킬샷이라는 점, 기절
  //   지속시간이 비행 거리에 비례한다는 점, 주 대상 외 주변 적도 같은
  //   피해를 받지만 기절은 걸리지 않는다는 점을 WebSearch로 확인했다.
  //   "Global" 사거리는 이 프로젝트에서 이미 이즈리얼 R(정조준 사격,
  //   ezreal.js의 _ezrealCastR/range||20000)이 쓰는 관례(20000)를 그대로
  //   재사용한다 - 새로운 "글로벌 사거리" 개념을 따로 만들지 않는다.
  ashe: {
    displayName: '애쉬',
    stats: {
      hp: 610, hpGrowth: 101, hpRegen: 3.5, hpRegenGrowth: 0.55,
      ad: 59, adGrowth: 3.3, attackSpeed: 0.658, attackSpeedGrowthPercent: 3,
      armor: 26, armorGrowth: 4.6, mr: 33, mrGrowth: 1.1,
      range: 600, moveSpeed: 325, mana: 280, manaGrowth: 35, manaRegen: 7, manaRegenGrowth: 0.65,
      // PC 위키 기본 스탯: 평타 선딜 21.93%
      windupPercent: 0.2193,
    },
    passive: {
      name: '서리 화살',
      desc: '애쉬의 기본 공격은 대상을 둔화시킨다. 치명타는 추가 피해 대신 훨씬 강한 둔화를 적용한다(1초에 걸쳐 원래 세기로 감쇠).',
      // PC 위키 Frost Shot: 2초간 20~30%(레벨 비례) 둔화, 치명타는 둔화 2배(40~60%)로 시작해 첫 1초에 걸쳐
      // 원래 세기로 감소. 치명타는 추가 피해가 없고, 대신 평타가 치명타 확률 비례 추가 피해(0~100%, 무한의
      // 대검 +0~30%)를 준다. [교차 검증] 둔화 "20 to 30"은 위키 pplevel 공식(1→18 레벨 선형) - 112차: 추정 표시 해제.
      // 예전 5/15/25/35%·1초·Q 활성 중 +20%(현재 판에서 삭제됨)는 옛 값.
      slowPercentAtLevel1: 20, slowPercentAtLevel18: 30,
      slowDurationSec: 2.0, critSlowMultiplier: 2, critDecaySec: 1.0,
      critChanceBonusDamageRatio: 1.0, critChanceBonusDamageRatioIE: 0.3,
      // 매 기본 공격마다 짧은(1초) 시야를 대상 방향으로 부여 - 공식 설명
      // "기본 공격이 짧은 시야를 부여한다"를 새 시야 시스템(vision_system.js)에
      // 연결한 것. 공식 수치(반경) 미확인이라 근사값.
      attackVisionRadius: 500, attackVisionDurationSec: 1.0,
    },
    Q: {
      name: '궁사의 집중',
      desc: '기본 공격마다 집중 중첩을 얻는다(최대 4중첩, 공격할 때마다 지속시간 갱신). 최대 중첩에서 사용하면 중첩을 모두 소모해 6초간 공격 속도를 얻고, 그 동안의 첫 기본 공격이 강력한 다발 공격(화살 6발)으로 바뀌어 총 피해를 맞은 대상들에게 나누어 입힌다.',
      maxStacks: 4, stackWindowSec: 4.0, buffDurationSec: 6.0,
      // PC 위키: 6초간 공속 20/25/30/35/40%, 그동안 모든 평타가 대상에게 화살 5발(발당 AD 22~26%,
      // 총 110~130%)의 다발 공격으로 바뀐다. 시전 후 첫 다발은 1발 더(6발, 총 132~156%). 화살마다 서리 화살,
      // 적중 시 효과는 다발당 1회. 마나 30(Data Dragon).
      // 버그 수정: 예전 구현은 "시전 후 첫 평타 1번만, 주변 여러 대상에 나눠서"였다.
      attackSpeedPercentByLevel: [20, 30, 40, 50, 60], // 81차: 20~40 → 20~60(PC 위키 Ashe 문서 패치 기록·26.20 가이드)
      flurryArrowCount: 5, firstFlurryBonusArrows: 1,
      flurryArrowAdPercentByLevel: [22, 23, 24, 25, 26],
      flurryMissileSpeed: 3200,
      cooldown: 0, mana: 30,
      damageType: 'PHYSICAL',
    },
    W: {
      name: '일제 사격',
      desc: '전방에 부채꼴로 여러 발의 화살을 발사한다. 화살들은 서로 다른 대상을 노리지만, 한 대상은 한 번만 피해를 입는다.',
      // PC 위키 Template:Data Ashe/Volley: 60/95/130/165/200(+추가 AD 100%), 화살 7~11발, 부채꼴 27.75/37/37/
      // 46.25/46.25°, 사거리 1200. 마나 75~55(Data Dragon).
      cooldown: [18, 14.5, 11, 7.5, 4] /* Data Dragon 16.20.1 */, mana: [75, 70, 65, 60, 55],
      range: 1200, missileSpeed: 1500, spawnOffset: 75, /* 81차: 애쉬 앞 75에서 출발(PC 위키). 240차: 화살 속도 2000 → 1500(최신 게임 데이터 VolleyAttack FixedSpeedMovement mSpeed 1500) */ coneAngleDegByLevel: [27.75, 37, 37, 46.25, 46.25], arrowsByLevel: [7, 8, 9, 10, 11],
      damageByLevel: [60, 95, 130, 165, 200], bonusAdRatio: 1.0,
      castTimeSec: 0.25,
      damageType: 'PHYSICAL',
    },
    E: {
      name: '매 날리기',
      desc: '매의 영혼을 지정한 위치로 보내 경로와 도착 지점의 시야를 밝힌다. 피해를 주지 않는 순수 정찰 스킬이다.',
      // PC 위키/Data Dragon: 충전 2회, 재충전 90/80/70/60/50초, 사용 간격 5초, 마나 없음
      // (예전엔 충전 시스템이 없다며 20~12초 단일 쿨다운·마나 40으로 근사했었다).
      cooldown: 5, mana: 0, maxCharges: 2, rechargeTime: [90, 80, 70, 60, 50],
      // PC 위키 Template:Data_Ashe/Hawkshot: 속도 1400, 시야 반경 1000. 경로 시야는 100 유닛마다 0.5초씩 갱신,
      // 도착 지점 5초. (예전 1700/900, 경로 시야 미구현)
      range: 4000, missileSpeed: 1400,
      visionRadius: 1000, visionDurationSec: 5.0, pathVisionStepLol: 100, pathVisionSec: 0.5,
      castTimeSec: 0.25,
    },
    R: {
      name: '마법의 수정화살',
      desc: '전 맵 사거리로 거대한 얼음 화살을 발사한다. 처음 맞힌 적 챔피언에게 마법 피해를 입히고 기절시키며(비행 거리가 길수록 기절 시간 증가), 주변의 다른 적에게도 같은 피해를 입히지만 기절은 걸지 않는다.',
      cooldown: [100, 80, 60] /* Data Dragon 16.20.1 */, mana: 100, // Data Dragon: 100(예전 150~200)
      range: 20000, // "글로벌" 사거리 - ezreal.js의 R(정조준 사격)과 동일한 관례(20000) 재사용
      missileSpeed: 1500, missileMaxSpeed: 2100, width: 260, // PC 위키: 폭 260
      missileSpeedBySecond: [1500, 1700, 1900, 2100], // PC 위키: 비행 시간(초)에 따라 1500/1700/1900/2100
      damageByLevel: [200, 400, 600], apRatio: 1.2,
      splashDamagePercent: 100, splashRadius: 400, // 주변 적도 같은 피해 + 서리 화살(PC 위키). 반경 400은 6차에 PC 위키로 확인
      // 기절 1~3.5초(비행 거리 비례). 81차: 기절 1~3.5초 체계가 생긴 뒤의 공식 포럼 측정값 - 2800을 날아가야
      // 3.5초(그 뒤 이 수치를 바꾼 패치 기록 없음). 예전 1500은 근거 없는 추정이었다.
      minStunSec: 1.0, maxStunSec: 3.5, maxStunLolDistance: 2800,
      castTimeSec: 0.25, // PC 위키 Template:Data Ashe/Enchanted Crystal Arrow(예전 0.5)
      visionRadius: 350, visionDurationSec: 1.0, // 81차: 비행 경로와 명중 지점 시야 반경 350, 1초(PC 위키 Template:Data, 예전 900·3초 근사)
      damageType: 'MAGICAL',
    },
  },
 };

// 스킬레벨(Q/W/E/R 1~5, R 1~3) 배열에서 값을 꺼낸다. 스칼라면 그대로 반환.
function skillVal(v, skillLevel) {
  if (v == null) return null;
  if (Array.isArray(v)) return v[Math.max(0, Math.min(v.length - 1, skillLevel - 1))];
  return v;
}
// 챔피언 레벨 구간(예: 세트 패시브 "1/6/11/16레벨에 적용")별 값을 꺼낸다.
// level 이하인 가장 마지막 breakpoint의 값을 사용한다.
function valueByBreakpoints({ breakpoints, values }, level) {
  let v = values[0];
  for (let i = 0; i < breakpoints.length; i++) if (level >= breakpoints[i]) v = values[i];
  return v;
}
// 챔피언ID+레벨로 최종 스탯을 계산해 CharacterController.stats/maxHp/maxMp에 반영한다.
function computeChampionStats(championId, level) {
  const cd = CHAMPION_DATA[championId];
  if (!cd) return null;
  const s = cd.stats;
  return {
    maxHp: growStat(s.hp, s.hpGrowth, level),
    hpRegen: growStat(s.hpRegen, s.hpRegenGrowth, level),
    maxMp: growStat(s.mana, s.manaGrowth, level),
    mpRegen: growStat(s.manaRegen || 0, s.manaRegenGrowth || 0, level),
    attackDamage: growStat(s.ad, s.adGrowth, level),
    // 공격 속도: 1레벨 기본값은 그대로 두고, 레벨 성장분은 "추가 공격 속도"로 따로 둔다
    // (원작 공식: 최종 = 기본 × (1 + 레벨 성장% + 아이템/버프 추가%)). 버그 수정: 예전엔
    // 성장분을 기본값에 곱해 넣어 아이템 공속과 곱연산이 됐다(원작은 합산).
    baseAttackSpeed: s.attackSpeed,
    levelBonusAttackSpeed: ((s.attackSpeedGrowthPercent || 0) / 100) * statGrowthFactor(level),
    armor: growStat(s.armor, s.armorGrowth, level),
    magicResist: growStat(s.mr, s.mrGrowth, level),
    // 버그 수정: s.range/s.moveSpeed는 LoL 원본 수치(예: 175, 340)다. 여기서
    // 딱 한 번 WORLD_DISTANCE_SCALE로 변환해서, 이 값을 그대로 받는
    // this.stats.attackRange/baseMoveSpeed는 항상 월드 단위로 일관되게
    // 유지된다(isInAttackRange/getFinalMoveSpeed 등 소비하는 쪽은 그대로
    // 둬도 자동으로 올바르게 동작).
    attackRange: lolRangeToWorld(s.range),
    baseMoveSpeed: lolRangeToWorld(s.moveSpeed),
    // 평타 선딜%/보정치/공속 계수(PC 위키 기본 스탯 상자). 값이 없는 챔피언은 엔진 기본값 유지.
    windupPercent: s.windupPercent,
    windupModifier: s.windupModifier,
    attackSpeedRatio: s.attackSpeedRatio,
  };
}

// 83차: 칼바람 나락 챔피언별 밸런스 보정(원작 ARAM 전용). dmgDealt/dmgTaken/healing/shielding/attackSpeed/energyRegen = 증감 비율(0.05 = +5%).
// 91차: 26.19~26.20 기준으로 다시 맞췄다(aramnerfs 26.19, u.gg·Mobalytics 26.20 검색 요약 - 위키 직접 접속 불가). 26.15 개편 뒤 값만 썼다.
// 세트·레넥톤·모데카이저·야스오·요네·리 신 보호막/기력 추가, 람머스는 보정 없음(예전 값은 26.15 이전 기록). abilityCooldown = 스킬별 재사용 대기시간 교체.
const ARAM_BALANCE = {
  garen: { dmgTaken: -0.05 },
  darius: { dmgDealt: 0.05 },
  sett: { dmgTaken: 0.10 },
  renekton: { healing: 0.10 },
  mordekaiser: { dmgDealt: -0.05, dmgTaken: 0.02 },              // 신뢰도 중간
  yasuo: { attackSpeed: 0.025, abilityCooldown: { W: [27, 25, 23, 21, 19] } },
  yone: { dmgDealt: 0.05, dmgTaken: -0.03, attackSpeed: 0.025 },
  leesin: { dmgDealt: 0.05, dmgTaken: -0.05, healing: 0.10, shielding: 0.20, energyRegen: 0.20 }, // 기력 재생은 위키 요약에만(신뢰도 중간)
  lux: { dmgDealt: -0.10, dmgTaken: 0.10, shielding: -0.10 },
  shen: { dmgDealt: -0.05, dmgTaken: 0.05 }, // 105차: 위키 Shen 문서 특수 수치
  gwen: { dmgDealt: 0.02 }, // 107차: 위키 Module:ChampionData(aram dmg_dealt 1.02)
  aatrox: { dmgDealt: 0.05 }, // 107차: 위키 Module:ChampionData(aram dmg_dealt 1.05, dmg_taken 1)
  ashe: { dmgDealt: 0.05 },
  ahri: { healing: -0.10 },
  vex: { dmgDealt: -0.05 },
  nautilus: { dmgDealt: -0.05, dmgTaken: 0.10 },
  chogath: { dmgTaken: 0.10 },
};
// 칼바람 규칙(밸런스 보정·원거리 감소·남에게 주는 치유 50%)은 칼바람 맵이 깔렸을 때만 적용한다.
function isAramRulesActive() { return typeof howlingAbyssStructuresSpawned !== 'undefined' && !!howlingAbyssStructuresSpawned; }
// 178차: 세트 W 수치 - 칼바람 나락이면 원작 ARAM 전용 값(투지 상한·투지 비례 피해)을 덮어쓴다
function settWStats(w) { return w && w.aram && isAramRulesActive() ? Object.assign({}, w, w.aram) : w; }
function getAramBalance(unit) {
  if (!isAramRulesActive()) return null;
  const id = unit && typeof unit.championId === 'string' ? unit.championId : null;
  return (id && ARAM_BALANCE[id]) || null;
}
