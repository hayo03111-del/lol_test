/* ============================================================
   248차: 소환사의 협곡 정글 몬스터(중립 몬스터 캠프)
   ------------------------------------------------------------
   원작 자료(어디서 왔는지):
   - 능력치: CommunityDragon latest game/data/characters/<몬스터>/<몬스터>.bin CharacterRecords/Root
     (baseHP·baseDamage·armor·MR·이동 속도·공격 사거리·공격 속도·selection/gameplay 반경·healthBarHeight·minionScoreValue·
      basicAttack mAttackCastTime/mAttackDelayCastOffsetPercent), skins/skin0.bin skinScale.
   - 레벨 성장·골드·경험치·첫 생성/재생성 시간·추적 범위(leash): 공식 위키(V26.01) 몬스터 정보 상자와 Template:Jungle_monster_stat
     (게임 데이터에서 옮긴 값) - 체력 ×1.0(1~2레벨), ×1.2~2.0(3~11), ×2.05~2.35(12~18) / 공격력 ×1, 1.1, 1.15 … 3.0 /
     경험치 ×1, 1, 1.25 … 1.5(8레벨까지). 버프 몬스터 체력은 2300 + 230/레벨(3레벨부터).
   - 캠프 위치·바라보는 방향: LeagueSandbox GameServer Maps/Map11/NeutralMinionSpawn.cs(같은 원작 좌표계, 247차 이동 격자와 같은 판).
     지금 패치 구성(파랑·빨강 버프 1마리, 칼날부리 1+5, 돌거북 고대+일반)에 맞춰 옛 캠프의 작은 몬스터는 뺐고, 칼날부리 두 마리는
     같은 캠프 다른 작은 칼날부리 자리를 큰 칼날부리 기준으로 돌려 놓았다[근사 - 원작 자리 공개 자료 없음].
   - 메시·텍스처: tools/fetch_sr_jungle.py가 원작 .skn(CommunityDragon OBJ, 묶인 자세)과 skin0.bin 텍스처를 assets/jungle로 옮긴 것.
   265차: 드래곤·내셔 남작, 268차: 협곡의 전령·공허 유충·진드기, 270차: 나머지 정글 몬스터와 식물은 원작 뼈대·동작을 쓴다(epic_anim.js).
   원작 동작 파일을 못 받으면 정적 메시로 그리고 대기 숨쉬기·걷기 흔들림·공격 몸 숙임·죽음 가라앉기를 몸 전체로 흉내 낸다(_jungleAnimate).
   바위게는 두 둥지 사이 강을 천천히 오간다(원작 경로 공개 자료 없음).
   ============================================================ */

// 몬스터 종류별 원작 값(LoL 단위). hp/ad: 1레벨 값, hpBuff: 버프 몬스터 체력식(2300 + 230/레벨, 3레벨부터)
const JUNGLE_UNIT_DATA = {
  sru_blue:          { name: '푸른 파수꾼',   hp: 2300, hpBuff: true, ad: 66, as: 0.493, range: 100, armor: 42, mr: 42, ms: 275, gold: 90, exp: 95, cs: 4, sel: 120, col: 131, selH: 190, bar: 128, cast: 0.567, large: true, buff: 'blue' },
  sru_red:           { name: '붉은 덩굴정령', hp: 2300, hpBuff: true, ad: 66, as: 0.493, range: 200, armor: 42, mr: 42, ms: 275, gold: 90, exp: 95, cs: 4, sel: 145, col: 120, selH: 100, bar: 90, cast: 0.53, large: true, buff: 'red', currentHpBonusPct: 0.05 },
  sru_gromp:         { name: '심술두꺼비',    hp: 2050, ad: 70, as: 0.425, range: 150, armor: 42, mr: 42, ms: 330, gold: 80, exp: 120, cs: 4, sel: 155, col: 120, selH: 120, bar: 80, castOffset: -0.12, large: true },
  sru_murkwolf:      { name: '내셔 늑대',     hp: 1600, ad: 30, as: 0.625, range: 175, armor: 42, mr: 42, ms: 525, gold: 55, exp: 50, cs: 2, sel: 100, col: 80, selH: 120, bar: 65, cast: 0.5, large: true },
  sru_murkwolfmini:  { name: '늑대',          hp: 630, ad: 10, as: 0.625, range: 175, armor: 20, mr: 20, ms: 525, gold: 15, exp: 15, cs: 1, sel: 80, col: 50, selH: 100, bar: 48, cast: 0.5 },
  sru_razorbeak:     { name: '칼날부리 대장', hp: 1200, ad: 17, as: 0.667, range: 200, armor: 42, mr: 42, ms: 450, gold: 35, exp: 20, cs: 2, sel: 70, col: 75, selH: 100, bar: 67, cast: 0.3, large: true },
  sru_razorbeakmini: { name: '칼날부리',      hp: 500, ad: 7, as: 1.0, range: 125, armor: 20, mr: 20, ms: 525, gold: 8, exp: 10, cs: 0.4, sel: 80, col: 50, selH: 100, bar: 38, cast: 0.4 },
  sru_krug:          { name: '고대 돌거북',   hp: 1350, ad: 57, as: 0.613, range: 150, armor: 42, mr: 42, ms: 250, gold: 15, exp: 15, cs: 2, sel: 100, col: 100, selH: 120, bar: 79, cast: 0.6, large: true, split: { kind: 'sru_krugminimini', count: 4 } },
  sru_krugmini:      { name: '돌거북',        hp: 650, ad: 20, as: 0.613, range: 110, armor: 20, mr: 20, ms: 350, gold: 10, exp: 10, cs: 0.5, sel: 60, col: 50, selH: 120, bar: 61, castOffset: 0.11, split: { kind: 'sru_krugminimini', count: 2 } },
  sru_krugminimini:  { name: '작은 돌거북',   hp: 60, ad: 13, as: 0.613, range: 110, armor: 20, mr: 20, ms: 400, gold: 14, exp: 16, cs: 0.25, sel: 50, col: 25, selH: 55, bar: 30, castOffset: 0.11, mesh: 'sru_krugmini' },
  // 253차 에픽 몬스터: CharacterRecords(체력·공격력 레벨당 성장, 공속, 사거리, 방어/마저 34+8·32+4) + 위키 시작 레벨·보상.
  // start: 시작 레벨(그보다 낮게 생기지 않는다), hpPer/adPer/armorPer/mrPer: 레벨당 성장, teamGold/teamExp: 처치 팀 다른 챔피언 몫.
  sru_dragon_fire:     { name: '화염 드래곤',   epic: 'dragon', start: 6, hp: 3625, hpPer: 375, ad: 70, as: 0.5, range: 500, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 330, gold: 75, exp: 160, expPer: 20, cs: 4, sel: 200, col: 125, selH: 250, bar: 0, cast: 0.8, large: true, missile: { time: 0.34 } },
  sru_dragon_earth:    { name: '대지 드래곤',   epic: 'dragon', start: 6, hp: 4200, hpPer: 430, ad: 105, as: 0.25, range: 500, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 330, gold: 75, exp: 160, expPer: 20, cs: 4, sel: 200, col: 125, selH: 250, bar: 0, cast: 0.8, large: true, missile: { time: 0.34 } },
  sru_dragon_water:    { name: '바다 드래곤',   epic: 'dragon', start: 6, hp: 3625, hpPer: 375, ad: 70, as: 0.5, range: 500, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 330, gold: 75, exp: 160, expPer: 20, cs: 4, sel: 200, col: 125, selH: 250, bar: 0, cast: 0.8, large: true, missile: { time: 0.34 } },
  sru_dragon_air:      { name: '바람 드래곤',   epic: 'dragon', start: 6, hp: 3625, hpPer: 375, ad: 35, as: 1.0, range: 500, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 330, gold: 75, exp: 160, expPer: 20, cs: 4, sel: 200, col: 125, selH: 250, bar: 0, cast: 0.8, large: true, missile: { time: 0.34 } },
  sru_dragon_hextech:  { name: '마법공학 드래곤', epic: 'dragon', start: 6, hp: 3625, hpPer: 375, ad: 47, as: 0.75, range: 500, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 330, gold: 75, exp: 160, expPer: 20, cs: 4, sel: 200, col: 125, selH: 250, bar: 0, cast: 0.8, large: true },
  sru_dragon_chemtech: { name: '화학공학 드래곤', epic: 'dragon', start: 6, hp: 3625, hpPer: 375, ad: 47, as: 0.5, range: 500, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 330, gold: 75, exp: 160, expPer: 20, cs: 4, sel: 200, col: 125, selH: 250, bar: 0, cast: 0.8, large: true, missile: { time: 0.34 } },
  sru_dragon_elder:    { name: '장로 드래곤',   epic: 'elder', start: 13, hp: 11500, hpPer: 575, ad: 150, as: 0.5, range: 500, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 330, gold: 100, teamGold: 150, exp: 650, teamExp: 650, cs: 4, sel: 200, col: 125, selH: 250, bar: 0, cast: 0.8, large: true, missile: { speed: 700 } },
  sru_baron:           { name: '내셔 남작',     epic: 'baron', start: 11, hp: 16300, hpPer: 170, ad: 175, adPer: 20, as: 0.625, range: 900, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 300, gold: 100, teamGold: 150, exp: 650, teamExp: 650, cs: 4, sel: 180, col: 105, selH: 350, bar: 260, cast: 0.283, large: true, immobile: true, missile: { speed: 1300, frontOnly: true } },
  sru_riftherald:      { name: '협곡의 전령',   epic: 'herald', start: 9, hp: 7000, hpPer: 700, ad: 121.5, adPer: 14.17, as: 0.4, range: 250, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 325, gold: 100, exp: 240, cs: 4, sel: 120, col: 110, selH: 250, bar: 0, cast: 0.5, large: true },
  sru_horde:           { name: '공허 유충',     epic: 'grub', start: 7, hp: 1300, hpPer: 200, ad: 12, adPer: 2, as: 0.5, range: 500, armor: 34, armorPer: 8, mr: 32, mrPer: 4, ms: 350, gold: 30, exp: 65, cs: 2, sel: 80, col: 70, selH: 120, bar: 0, cast: 0.6, large: true },
  // 254차 정글 식물: CharacterRecords(baseHP 1, selectionRadius 60, selectionHeight, healthBarHeight, unitTags "Ward | Plant |
  // Special_UntargetableBySpells") + 위키(유닛 반경 80). 보상 없음 - 처치로 세지 않는다.
  sru_plant_satchel: { name: '폭발 꽃',     plant: 'blast',  hp: 1, ad: 0, as: 1, range: 0, armor: 0, mr: 0, ms: 0, gold: 0, exp: 0, cs: 0, sel: 60, col: 80, selH: 20, bar: 42, peaceful: true, immobile: true },
  sru_plant_health:  { name: '꿀열매',       plant: 'honey',  hp: 1, ad: 0, as: 1, range: 0, armor: 0, mr: 0, ms: 0, gold: 0, exp: 0, cs: 0, sel: 60, col: 80, selH: 150, bar: 62, peaceful: true, immobile: true },
  sru_plant_vision:  { name: '정찰 식물',   plant: 'scryer', hp: 1, ad: 0, as: 1, range: 0, armor: 0, mr: 0, ms: 0, gold: 0, exp: 0, cs: 0, sel: 60, col: 80, selH: 77, bar: 77, peaceful: true, immobile: true },
  // 255차 공허 진드기(유충의 "무리"): sru_horde_mini CharacterRecords(체력 180+30/레벨, 공격력 1.8+0.3/레벨, 공속 2.0, 사거리 125,
  // 이동 속도 420, 선택 반경 70, 길찾기 반경 30, 골드 1, 경험치 0)
  sru_horde_mini:    { name: '공허 진드기', start: 1, hp: 180, hpPer: 30, ad: 1.8, adPer: 0.3, as: 2.0, range: 125, armor: 0, mr: 0, ms: 420, gold: 1, exp: 0, cs: 0, sel: 70, col: 30, selH: 50, bar: 45, cast: 0.3 },
  sru_crab:          { name: '협곡 바위게',   hp: 1550, ad: 35, as: 0.638, range: 300, armor: 42, mr: 42, ms: 255, gold: 55, exp: 100, cs: 4, sel: 110, col: 50, selH: 100, bar: 61, castOffset: -0.12, large: true, peaceful: true },
};
// skin0.bin skinScale(사용 메시 기준) - 작은 돌거북은 돌거북 메시를 0.475로 쓴다
const JUNGLE_SKIN_SCALE = { sru_blue: 1.37, sru_red: 2.075, sru_gromp: 1.0, sru_murkwolf: 1.2, sru_murkwolfmini: 0.95, sru_razorbeak: 1.4, sru_razorbeakmini: 0.8,
  sru_krug: 1.15, sru_krugmini: 0.75, sru_krugminimini: 0.475, sru_crab: 0.75, sru_crabward: 0.75,
  sru_dragon_fire: 1.25, sru_dragon_earth: 1.25, sru_dragon_water: 1.25, sru_dragon_air: 1.25, sru_dragon_hextech: 1.25, sru_dragon_chemtech: 1.25, sru_dragon_elder: 1.75,
  sru_baron: 0.9, sru_riftherald: 0.8, sru_horde: 1.0,
  sru_plant_satchel: 0.7, sru_plant_health: 0.7, sru_plant_vision: 0.5, sru_horde_mini: 0.4 }; // 254차: 식물 skin0 skinScale
const JUNGLE_TEXTURE = { sru_blue: 'sru_blue_golem_v2', sru_red: 'sru_red', sru_gromp: 'sru_gromp_base_tx_cm', sru_murkwolf: 'sru_murkwolf', sru_murkwolfmini: 'sru_murkwolfmini',
  sru_razorbeak: 'sru_razorbeak_tx_cm', sru_razorbeakmini: 'sru_razorbeak_mini_tx_cm', sru_krug: 'sru_krug_base_tx_cm', sru_krugmini: 'sru_krugmini_base_tx_cm', sru_crab: 'sru_crab_tx_cm',
  // 249차 우물 소품(원작 .skn + 스킨0 텍스처)
  sruap_turret_order5: 'sruap_turret_pali5', sru_storekeepersouth: 'sru_storekeepersouth_tx_cm', sru_storekeepernorth: 'sru_storekeepernorth_tx_cm',
  // 253차 에픽 몬스터(원작 .skn + 스킨0 텍스처)
  sru_dragon_fire: 'sru_dragon_fire_tx_cm', sru_dragon_earth: 'sru_dragon_earth_tx_cm_2', sru_dragon_water: 'sru_dragon_water_tx_cm', sru_dragon_air: 'sru_dragon_air_tx_cm',
  sru_dragon_hextech: 'sru_dragon_hextech_tx_cm', sru_dragon_chemtech: 'sru_dragon_chemtech_tx_cm', sru_dragon_elder: 'sru_dragon_elder_tx_cm',
  sru_baron: 'baron_base_tx_cm', sru_riftherald: 'sru_riftherald_base_main_tx_cm', sru_horde: 'sru_horde_base_tx_cm',
  // 254차 정글 식물(원작 .skn + 스킨0 텍스처)
  sru_plant_satchel: 'sru_plant_satchelbase_tx_cm', sru_plant_health: 'sru_plant_health_tx_cm', sru_plant_vision: 'sru_plant_vision_tx_cm',
  sru_horde_mini: 'sru_horde_mini_base_tx_cm', // 255차
  turretovergrowth: 'turretovergrowth_skin48_tx_cm' }; // 258차: 포탑 수정 과성장
// 위키 Template:Jungle_monster_stat - 몬스터 레벨별 배율(인덱스 = 레벨 1~18)
const JUNGLE_HP_MULT = [0, 1, 1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0, 2.05, 2.1, 2.15, 2.2, 2.25, 2.3, 2.35];
const JUNGLE_AD_MULT = [0, 1, 1, 1.1, 1.15, 1.2, 1.25, 1.35, 1.45, 1.55, 1.65, 1.8, 1.95, 2.1, 2.25, 2.4, 2.6, 2.8, 3.0];
const JUNGLE_EXP_MULT = [0, 1, 1, 1.25, 1.3, 1.35, 1.4, 1.45, 1.5];
// 캠프(LoL 좌표). spawn: 첫 생성(게임 시각 초), respawn: 마지막 몬스터가 죽은 뒤(초), leash: 추적 범위(위키)
// units: [종류, [x, z], [바라보는 x, z]]
const SR_JUNGLE_CAMPS = [
  { id: 'blueBlue', name: '파랑 팀 푸른 파수꾼', spawn: 55, respawn: 300, leash: 650, units: [['sru_blue', [3871.49, 7901.05], [3420.61, 8190.70]]] },
  { id: 'blueWolves', name: '파랑 팀 늑대', spawn: 55, respawn: 135, leash: 650, units: [['sru_murkwolf', [3780.63, 6443.98], [3700.63, 6385.98]], ['sru_murkwolfmini', [3980.63, 6443.98], [3758.92, 6225.84]], ['sru_murkwolfmini', [3730.63, 6593.98], [3540.37, 6472.31]]] },
  { id: 'blueRaptors', name: '파랑 팀 칼날부리', spawn: 55, respawn: 135, leash: 650, units: [['sru_razorbeak', [6706.68, 5521.04], [6958.63, 5460.98]], ['sru_razorbeakmini', [6929.63, 5647.93], [6949.26, 5549.06]], ['sru_razorbeakmini', [7060.46, 5499.27], [6958.63, 5460.98]], ['sru_razorbeakmini', [6914.72, 5325.35], [6989.54, 5328.87]],
    ['sru_razorbeakmini', [6800.0, 5700.0], [6949.26, 5549.06], 'approx'], ['sru_razorbeakmini', [6780.0, 5340.0], [6989.54, 5328.87], 'approx']] },
  { id: 'blueRed', name: '파랑 팀 붉은 덩굴정령', spawn: 55, respawn: 300, leash: 650, units: [['sru_red', [7862.24, 4111.19], [7622.39, 3947.19]]] },
  { id: 'blueKrugs', name: '파랑 팀 돌거북', spawn: 67, respawn: 135, leash: 650, units: [['sru_krugmini', [8323.47, 2754.95], [8319.63, 2641.98]], ['sru_krug', [8532.47, 2737.95], [8569.63, 2633.98]]] },
  { id: 'blueGromp', name: '파랑 팀 심술두꺼비', spawn: 67, respawn: 135, leash: 450, units: [['sru_gromp', [2090.63, 8427.98], [2338.02, 8448.13]]] },
  { id: 'redBlue', name: '빨강 팀 푸른 파수꾼', spawn: 55, respawn: 300, leash: 650, units: [['sru_blue', [10931.73, 6990.84], [11428.63, 6740.70]]] },
  { id: 'redWolves', name: '빨강 팀 늑대', spawn: 55, respawn: 135, leash: 650, units: [['sru_murkwolf', [11008.15, 8387.41], [11127.63, 8502.98]], ['sru_murkwolfmini', [11058.15, 8217.41], [11285.83, 8381.71]], ['sru_murkwolfmini', [10808.15, 8387.41], [11024.73, 8585.54]]] },
  { id: 'redRaptors', name: '빨강 팀 칼날부리', spawn: 55, respawn: 135, leash: 650, units: [['sru_razorbeak', [7987.00, 9471.39], [7901.63, 9479.98]], ['sru_razorbeakmini', [7887.00, 9312.39], [7901.63, 9479.98]], ['sru_razorbeakmini', [7757.00, 9451.39], [7795.70, 9491.01]], ['sru_razorbeakmini', [7854.39, 9610.47], [7849.23, 9644.08]],
    ['sru_razorbeakmini', [7780.0, 9300.0], [7901.63, 9479.98], 'approx'], ['sru_razorbeakmini', [7920.0, 9640.0], [7849.23, 9644.08], 'approx']] },
  { id: 'redRed', name: '빨강 팀 붉은 덩굴정령', spawn: 55, respawn: 300, leash: 650, units: [['sru_red', [7016.87, 10775.55], [7257.23, 11071.28]]] },
  { id: 'redKrugs', name: '빨강 팀 돌거북', spawn: 67, respawn: 135, leash: 650, units: [['sru_krugmini', [6317.09, 12146.46], [6365.63, 12226.98]], ['sru_krug', [6547.09, 12156.46], [6517.63, 12232.98]]] },
  { id: 'redGromp', name: '빨강 팀 심술두꺼비', spawn: 67, respawn: 135, leash: 450, units: [['sru_gromp', [12703.63, 6443.98], [12323.83, 6272.77]]] },
  // 253차 에픽 캠프(위키 V26.01): 드래곤 5:00·재생성 5:00(장로 6:00), 공허 유충 8:00(14:45에 사라짐, 전투 중 14:55), 전령 15:00(19:45에 사라짐),
  // 바론 20:00·재생성 6:00. 드래곤·바론 자리: LeagueSandbox Map11 좌표. 유충 세 마리는 바론 자리 둘레[근사]. 추적 범위 1200[근사].
  // 드래곤 원소는 rift_systems.js(riftCampUnits)가 정한다(아래 종류는 자리 표시용).
  { id: 'dragon', name: '드래곤', spawn: 300, respawn: 300, leash: 1200, epic: 'dragon', units: [['sru_dragon_fire', [9866.15, 4414.01], [9400.0, 4900.0]]] },
  { id: 'grubs', name: '공허 유충', spawn: 480, respawn: Infinity, despawnAt: 885, despawnCombatAt: 895, leash: 1200, epic: 'grub',
    units: [['sru_horde', [4850.0, 10600.0], [5300.0, 10100.0], 'approx'], ['sru_horde', [5110.0, 10620.0], [5400.0, 10200.0], 'approx'], ['sru_horde', [4880.0, 10340.0], [5300.0, 10000.0], 'approx']] },
  { id: 'herald', name: '협곡의 전령', spawn: 900, respawn: Infinity, despawnAt: 1185, despawnCombatAt: 1195, leash: 1200, epic: 'herald', units: [['sru_riftherald', [4993.14, 10471.08], [5400.0, 10000.0]]] },
  { id: 'baron', name: '내셔 남작', spawn: 1200, respawn: 360, leash: 1200, epic: 'baron', units: [['sru_baron', [4993.14, 10471.08], [5400.0, 10000.0]]] },
  { id: 'crabBot', name: '아래쪽 바위게', spawn: 175, respawn: 150, leash: 650, crab: true, units: [['sru_crab', [10500.0, 5170.0], [9830.0, 5780.0]]] },
  { id: 'crabTop', name: '위쪽 바위게', spawn: 175, respawn: 150, leash: 650, crab: true, units: [['sru_crab', [4400.0, 9600.0], [5240.0, 8950.0]]] },
];
const JUNGLE_TEAM = 'NEUTRAL';
const JUNGLE_COMBAT_TIMEOUT_SEC = 8; // 대상을 8초 동안 때리지 못하면 초기화(위키 Monster "patience" - 근사값)

let jungleMonsters = [];
let junglePlants = []; // 254차: 정글 식물(jungle_plants.js) - 스킬·포탑·미니언 대상 목록(getAllEnemyUnits)에는 넣지 않는다
const JUNGLE_PLANT_BUD_SCALE = 0.4; // [근사] 봉오리 크기(원작 봉오리 모델 공개 자료 없음 - 같은 메시를 작게)
let jungleCamps = [];
let _jungleDying = [];
let _jungleSplits = []; // 272차: 던져서 날아가는 작은 돌거북(떨어지면 생긴다)
// 272차: 떨어진 작은 돌거북을 만든다. 캠프가 그 사이 사라졌으면 만들지 않는다.
function _jungleLandSplit(p) {
  const camp = p.camp;
  camp._splitPending = Math.max(0, (camp._splitPending || 0) - 1);
  if (!jungleCamps.includes(camp) || camp.despawned) return;
  const s = createJungleMonster(p.kind, p.lol, p.face, camp, p.level);
  s.home.copy(p.home);
  camp.alive.push(s);
  if (p.killer && isJungleTargetValid(s, p.killer)) { s.aggroTarget = p.killer; s.state = 'combat'; s._combatStartAt = _jungleSimTime; }
  if (typeof epicVfxKrugLand === 'function') epicVfxKrugLand(p.from, s.mesh.position);
}
let _jungleSimTime = 0;
const _jungleAssets = {}; // 메시 이름 → { geometry, material } | 'loading' | 'failed'

function jungleActive() { return typeof GAME_MAP_ID !== 'undefined' && GAME_MAP_ID === 'sr' && typeof srLolToWorld === 'function'; }
function jungleMeshName(kind) { return (JUNGLE_UNIT_DATA[kind] && JUNGLE_UNIT_DATA[kind].mesh) || kind; }

// assets/jungle/<메시>.bin(LJM1) → BufferGeometry. 형식은 tools/fetch_sr_jungle.py 설명.
function parseJungleMesh(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'LJM1') throw new Error('not LJM1');
  const nv = dv.getUint32(4, true), ni = dv.getUint32(8, true);
  const mn = [dv.getFloat32(12, true), dv.getFloat32(16, true), dv.getFloat32(20, true)];
  const mx = [dv.getFloat32(24, true), dv.getFloat32(28, true), dv.getFloat32(32, true)];
  let o = 36;
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = mn[k] + dv.getUint16(o, true) / 65535 * (mx[k] - mn[k]); o += 2; }
  for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) nrm[i * 3 + k] = dv.getInt8(o + k) / 127; o += 4; }
  for (let i = 0; i < nv; i++) { uv[i * 2] = dv.getInt16(o, true) / 4096; uv[i * 2 + 1] = dv.getInt16(o + 2, true) / 4096; o += 4; }
  const idx = nv < 65536 ? new Uint16Array(buf.slice(o, o + ni * 2)) : new Uint32Array(buf.slice(o, o + ni * 4));
  return { pos, nrm, uv, idx, min: mn, max: mx, nv, ni };
}
function loadJungleAsset(meshName) {
  if (_jungleAssets[meshName]) return;
  if (typeof fetch !== 'function' || typeof THREE === 'undefined') { _jungleAssets[meshName] = 'failed'; return; }
  _jungleAssets[meshName] = 'loading';
  fetch(`assets/jungle/${meshName}.bin`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((buf) => {
    const m = parseJungleMesh(buf);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
    g.setIndex(new THREE.BufferAttribute(m.idx, 1));
    g.computeBoundingSphere();
    const tex = new THREE.TextureLoader().load(`assets/jungle/${JUNGLE_TEXTURE[meshName]}.webp`);
    tex.flipY = false; // OBJ v는 원작 .skn 그대로(위가 0)
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0, alphaTest: 0.3, side: THREE.DoubleSide });
    _jungleAssets[meshName] = { geometry: g, material: mat, height: m.max[1] };
    for (const u of jungleMonsters) if (jungleMeshName(u.kind) === meshName && !u.usingRealModel) attachJungleModel(u);
    if (typeof junglePlants !== 'undefined') for (const u of junglePlants) if (jungleMeshName(u.kind) === meshName && !u.usingRealModel) attachJungleModel(u); // 254차
    for (const pr of srFountainProps) if (pr.mesh === meshName && !pr.attached) attachSrPropModel(pr);
  }).catch((err) => { console.warn('[JUNGLE] 메시 로딩 실패', meshName, err && err.message); _jungleAssets[meshName] = 'failed'; });
}
function attachJungleModel(u) {
  if (typeof epicAnimAttach === 'function' && epicAnimSupported(u.kind) && epicAnimAttach(u)) return true; // 265차: 원작 뼈대·동작(드래곤·바론)
  const a = _jungleAssets[jungleMeshName(u.kind)];
  if (!a || typeof a !== 'object') return false;
  if (u._fallback) { u.body.remove(u._fallback); u._fallback = null; }
  const s = lolRangeToWorld(1) * (JUNGLE_SKIN_SCALE[u.kind] || 1) * (u._budScale || 1); // 254차: 식물 봉오리는 작게
  const mesh = new THREE.Mesh(a.geometry, a.material);
  mesh.scale.setScalar(s);
  mesh.castShadow = false;
  u.bodyModel.add(mesh);
  u.modelMesh = mesh;
  u.usingRealModel = true;
  return true;
}

// 249차: 우물 소품. 원작 캐릭터 정의(skinScale)와 .skn 메시 그대로, 자리는 상점(SR_SHOP_LOL)·우물(SR_STRUCTURES_LOL.fountain).
// 빨강 오벨리스크(sruap_turret_chaos5)는 공개 메시가 숨김 메시뿐이라 없다(README 249차).
const SR_FOUNTAIN_PROP_DEFS = [
  { mesh: 'sruap_turret_order5', scale: 1.1, at: () => SR_STRUCTURES_LOL.BLUE.fountain },
  { mesh: 'sru_storekeepersouth', scale: 1.0, at: () => SR_SHOP_LOL.BLUE },
  { mesh: 'sru_storekeepernorth', scale: 1.6, at: () => SR_SHOP_LOL.RED },
];
const srFountainProps = [];
function attachSrPropModel(pr) {
  const a = _jungleAssets[pr.mesh];
  if (!a || typeof a !== 'object') return false;
  const mesh = new THREE.Mesh(a.geometry, a.material);
  mesh.scale.setScalar(lolRangeToWorld(1) * pr.scale);
  pr.group.add(mesh);
  pr.attached = true;
  return true;
}
function clearSrFountainProps() {
  for (const pr of srFountainProps) if (pr.group && pr.group.parent) pr.group.parent.remove(pr.group);
  srFountainProps.length = 0;
}
function spawnSrFountainProps() {
  clearSrFountainProps();
  const parent = (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.group) || (typeof scene !== 'undefined' ? scene : null);
  if (typeof THREE === 'undefined' || !parent) return 0;
  const c = srLolToWorld(SR_CENTER_LOL);
  for (const d of SR_FOUNTAIN_PROP_DEFS) {
    const p = srLolToWorld(d.at());
    const group = new THREE.Group();
    group.position.set(p.x, 0, p.z);
    group.rotation.y = Math.atan2(c.x - p.x, c.z - p.z); // [근사] 맵 가운데를 본다
    group.userData.srFountainProp = d.mesh;
    parent.add(group);
    const pr = { mesh: d.mesh, scale: d.scale, group, attached: false };
    srFountainProps.push(pr);
    if (!attachSrPropModel(pr)) loadJungleAsset(d.mesh);
  }
  return srFountainProps.length;
}

function jungleMonsterLevel() {
  const champs = typeof listChampionUnits === 'function' ? listChampionUnits().filter((c) => c && !c.isTrainingDummy) : [];
  if (!champs.length) return 1;
  const avg = champs.reduce((s, c) => s + (c.champLevel || 1), 0) / champs.length;
  return Math.max(1, Math.min(18, Math.floor(avg))); // [근사] 평균 레벨 내림
}
function jungleStatsFor(kind, level) {
  const d = JUNGLE_UNIT_DATA[kind];
  const lv = Math.max(1, Math.min(18, level | 0));
  if (d.start) { // 253차 에픽: 위키 {{gs|값|성장|시작 레벨|18}} - 시작 레벨 값 + 레벨당 성장(시작 레벨보다 낮게 생기지 않는다)
    const L = Math.max(d.start, lv), k = L - d.start;
    return { hp: d.hp + (d.hpPer || 0) * k, ad: d.ad + (d.adPer || 0) * k, armor: d.armor + (d.armorPer || 0) * k, mr: d.mr + (d.mrPer || 0) * k,
      exp: d.exp + (d.expPer || 0) * k, gold: d.gold, level: L };
  }
  const hp = d.hpBuff ? (lv < 3 ? d.hp : d.hp + d.hp * 0.1 * (lv - 1)) : d.hp * JUNGLE_HP_MULT[lv]; // 버프: 2760(3) ~ 6210(18), 230씩
  return { hp, ad: d.ad * JUNGLE_AD_MULT[lv], exp: d.exp * JUNGLE_EXP_MULT[Math.min(8, lv)], gold: d.gold, armor: d.armor, mr: d.mr, level: lv };
}

function createJungleMonster(kind, lolPos, lolFace, camp, level) {
  const d = JUNGLE_UNIT_DATA[kind];
  const st = jungleStatsFor(kind, level);
  const pos = srLolToWorld(lolPos);
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);
  // 옛 스크립트 좌표가 이동 격자(벽) 안이면 가장 가까운 걸을 수 있는 칸으로 옮긴다(파랑 팀 칼날부리 캠프 몇 마리가 1~2칸 안쪽)
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && typeof howlingAbyssMap.clampPosition === 'function') howlingAbyssMap.clampPosition(group.position);
  pos.x = group.position.x; pos.z = group.position.z;
  const body = new THREE.Group(); group.add(body); // 바라보는 방향(yaw)
  const bodyModel = new THREE.Group(); body.add(bodyModel); // 숨쉬기·공격 몸짓
  const modelHeight = lolRangeToWorld((_jungleAssets[jungleMeshName(kind)] && _jungleAssets[jungleMeshName(kind)].height || d.selH) * (JUNGLE_SKIN_SCALE[kind] || 1));
  const u = {
    kind, name: d.name, camp, team: JUNGLE_TEAM, mesh: group, body, bodyModel, modelMesh: null, usingRealModel: false,
    isJungleMonster: true, isMonster: true, isLargeMonster: !!d.large, isEpicMonster: !!d.epic, epicKind: d.epic || null, isMinion: false, isChampion: false, isTurret: false, isStructure: false, isTrainingDummy: false,
    hp: st.hp, maxHp: st.hp, armor: st.armor, magicResist: st.mr, attackDamage: st.ad, attackSpeed: d.as, attackRange: d.range,
    moveSpeedLol: d.ms, moveSpeedWorld: lolRangeToWorld(d.ms), level: st.level || level, expValue: st.exp, goldValue: st.gold, csValue: d.cs,
    radius: lolRangeToWorld(d.col), collisionRadius: lolRangeToWorld(d.col), selectionRadius: lolRangeToWorld(d.sel), selectionHeight: lolRangeToWorld(d.selH),
    modelHeight, home: new THREE.Vector3(pos.x, 0, pos.z), homeYaw: 0, statusEffects: [],
    state: 'idle', aggroTarget: null, attackCooldown: 0, _pendingHit: null, _lastHitBy: null, _lastDamagedAt: -1e9, _lastAttackLandedAt: -1e9,
    isDead: false, destroyed: false, realmId: 'main', _anim: { t: Math.random() * 10, lunge: 0, moving: 0 }, _epicAnimBorn: _jungleSimTime,
  };
  if (d.plant) { u.isJunglePlant = true; u.plantType = d.plant; u.isMonster = false; if (camp && camp.bud) { u._bud = true; u._budScale = JUNGLE_PLANT_BUD_SCALE; u.isUntargetable = true; } }
  const f = srLolToWorld(lolFace);
  u.homeYaw = Math.atan2(f.x - pos.x, f.z - pos.z);
  body.rotation.y = u.homeYaw;
  // 메시를 아직 못 받았으면 몸통 크기 원기둥(받으면 곧바로 원작 메시로 바뀐다)
  const meshName = jungleMeshName(kind);
  loadJungleAsset(meshName);
  if (typeof epicAnimLoad === 'function') epicAnimLoad(kind); // 265차
  if (!attachJungleModel(u)) {
    const r = lolRangeToWorld(d.col) * 0.8, h = lolRangeToWorld(d.selH) * 0.8;
    const fb = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), new THREE.MeshStandardMaterial({ color: 0x5a6b4a, roughness: 0.9 }));
    fb.position.y = h / 2; bodyModel.add(fb); u._fallback = fb;
  }
  if (typeof createBlobShadow === 'function') group.add(createBlobShadow(lolRangeToWorld(d.col) / 0.9 * 0.5));
  if (!d.plant && typeof createMinionHealthBar === 'function' && typeof document !== 'undefined') {
    const headY = lolRangeToWorld((d.bar || 0) * (JUNGLE_SKIN_SCALE[kind] || 1)) + 0.25;
    u.healthBar = createMinionHealthBar(group, 'melee', Math.max(headY, modelHeight + 0.1));
    if (u.healthBar && u.healthBar.el) {
      // 259차: 원작 머리 위 바 종류 - 에픽(용·바론·장로·전령·유충) FHBEpic, 큰 캠프 몬스터 FHBObj(현재 체력 숫자), 작은 몬스터는 미니언 소 바
      const style = d.epic ? 'fhb-epic' : d.large ? 'fhb-obj' : '';
      u.healthBar.el.classList.add('monster'); if (style) u.healthBar.el.classList.add(style);
      if (style) { const v = document.createElement('div'); v.className = 'fhb-val'; u.healthBar.el.appendChild(v); u.healthBar.val = v; }
    }
    if (typeof drawMinionHealthBar === 'function') drawMinionHealthBar(u);
  }
  if (typeof scene !== 'undefined' && scene) scene.add(group);
  if (d.plant && typeof junglePlants !== 'undefined') junglePlants.push(u); // 254차: 식물은 몬스터 목록(스킬·포탑·미니언 대상)에 넣지 않는다
  else jungleMonsters.push(u);
  return u;
}

function initJungleCamps() {
  jungleCamps = SR_JUNGLE_CAMPS.map((c) => ({ def: c, id: c.id, alive: [], nextSpawnAt: c.spawn, everSpawned: false }));
  if (typeof document !== 'undefined') for (const k of Object.keys(JUNGLE_TEXTURE)) loadJungleAsset(k); // 첫 생성 전에 미리 받는다
  if (typeof document !== 'undefined' && typeof EPIC_ANIM_PRELOAD !== 'undefined') for (const k of EPIC_ANIM_PRELOAD) epicAnimLoad(k); // 270차: 원작 동작도
}
function spawnJungleCamp(camp) {
  const lv = jungleMonsterLevel();
  const units = (typeof riftCampUnits === 'function' && riftCampUnits(camp)) || camp.def.units; // 253차: 드래곤 원소·장로
  camp.alive = units.map(([kind, p, f]) => createJungleMonster(kind, p, f, camp, lv));
  camp.everSpawned = true;
  camp.nextSpawnAt = Infinity;
  if (camp.def.crab) for (const u of camp.alive) { u._crabA = srLolToWorld(camp.def.units[0][1]); u._crabB = srLolToWorld(camp.def.units[0][2]); u._crabToB = true; }
  if (typeof emitGameEvent === 'function') emitGameEvent('campSpawn', { camp: camp.id });
}

function jungleUnitsOf(camp) { return camp ? camp.alive.filter((u) => !u.isDead) : []; }
function isJungleTargetValid(u, t) {
  if (!t || t.isDead || t.destroyed || !(t.hp > 0)) return false;
  if (typeof isChampionAlive === 'function' && (t.isChampion || typeof t.championId === 'string') && !isChampionAlive(t)) return false;
  if (t.isUntargetable) return false;
  const tp = getWorldPosition(t);
  if (!tp) return false;
  const leash = lolRangeToWorld(u.camp.def.leash + 300); // 대상이 캠프 추적 범위(+ 공격 여유) 밖이면 놓는다
  return Math.hypot(tp.x - u.home.x, tp.z - u.home.z) <= leash;
}
function jungleAggroCamp(u, attacker) {
  if (!attacker || u.camp.def.crab) return;
  for (const m of jungleUnitsOf(u.camp)) {
    if (m.state === 'reset') continue;
    if (!m.aggroTarget || m.aggroTarget === attacker || !isJungleTargetValid(m, m.aggroTarget)) { m.aggroTarget = attacker; m.state = 'combat'; if (m._combatStartAt == null) m._combatStartAt = _jungleSimTime; }
  }
}
function jungleStartReset(u) {
  u.state = 'reset'; u.aggroTarget = null; u._pendingHit = null; u._combatStartAt = null;
}

// 253차: 사라짐 시각이 된 캠프(공허 유충 14:45, 협곡의 전령 19:45 - 전투 중이면 10초 더)를 보상 없이 치운다.
function despawnJungleCamp(camp) {
  for (const u of jungleUnitsOf(camp)) {
    u.isDead = true; u.destroyed = true; u.hp = 0;
    if (u.healthBar && u.healthBar.sprite) u.healthBar.sprite.visible = false;
    jungleMonsters = jungleMonsters.filter((m) => m !== u);
    if (typeof controller !== 'undefined' && controller && controller.currentTarget === u) { controller.currentTarget = null; if (typeof targetRing !== 'undefined') targetRing.clear(); }
    if (typeof enemyBots !== 'undefined') for (const b of enemyBots) if (b && b.currentTarget === u) { b.currentTarget = null; b.attackOrderActive = false; }
    u._dieAt = _jungleSimTime; _jungleDying.push(u);
  }
  camp.alive = []; camp.nextSpawnAt = Infinity; camp.despawned = true;
}

// 챔피언(또는 스킬)이 몬스터를 때릴 때 - applyDamage()가 이리로 보낸다.
function applyDamageToJungleMonster(u, result) {
  if (!u || u.isDead || !result) return 0;
  const src0 = result.source;
  const champ = (src0 && (src0.isChampion || typeof src0.championId === 'string') && !src0.isTrainingDummy) ? src0
    : (typeof combatPerspective === 'function' ? combatPerspective() : (typeof controller !== 'undefined' ? controller : null));
  let finalDmg = calculateDamage({ ...result, target: u });
  if (u.isEpicMonster && typeof epicDamageTaken === 'function') finalDmg = epicDamageTaken(u, champ, finalDmg, result); // 255차: 시선·전령의 눈
  u.hp = Math.max(0, u.hp - finalDmg);
  u._lastDamagedAt = _jungleSimTime;
  if (champ) {
    u._lastHitBy = champ;
    if (typeof applyItemVamp === 'function') applyItemVamp(champ, finalDmg, { target: u, isBasicAttack: !!result.isBasicAttack, isStatusTick: !!result.isStatusTick, isAoE: !!result.isAoE, isPet: !!result.isPet });
    if (typeof applyItemPhysicalVamp === 'function') applyItemPhysicalVamp(champ, finalDmg, result.damageType || DAMAGE_TYPE.PHYSICAL, !!result.isBasicAttack);
    if (typeof itemOnDamageDealt === 'function') itemOnDamageDealt(champ, u, finalDmg, result.damageType || DAMAGE_TYPE.PHYSICAL, { isBasicAttack: !!result.isBasicAttack, isStatusTick: !!result.isStatusTick, isItemEffect: !!result.isItemEffect, isAbility: result.isAbility, isOnHitBonus: !!result.isOnHitBonus });
    if (typeof leesinOmnivampOnDamage === 'function') leesinOmnivampOnDamage(champ, u, finalDmg, result);
    if (u.state !== 'reset') jungleAggroCamp(u, champ);
  }
  if (typeof _evDamage === 'function') _evDamage(champ, u, finalDmg, result);
  if (typeof drawMinionHealthBar === 'function') drawMinionHealthBar(u);
  if (u.hp <= 0) killJungleMonster(u);
  return finalDmg;
}

function killJungleMonster(u) {
  if (u.isDead) return;
  u.isDead = true; u.destroyed = true; u.hp = 0;
  if (u.healthBar && u.healthBar.sprite) u.healthBar.sprite.visible = false;
  const killer = u._lastHitBy && (u._lastHitBy.isChampion || typeof u._lastHitBy.championId === 'string') ? u._lastHitBy : null;
  if (typeof emitGameEvent === 'function') emitGameEvent('death', { entityId: typeof entityId === 'function' ? entityId(u) : null, kind: 'monster', killerId: killer && typeof entityId === 'function' ? entityId(killer) : null });
  if (killer && !(typeof gameEnded !== 'undefined' && gameEnded)) {
    const at = u.mesh.position.clone().add(new THREE.Vector3(0, (u.modelHeight || 1) + 0.3, 0));
    if (typeof grantGold === 'function') grantGold(killer, u.goldValue, { at });
    if (typeof gainExperience === 'function') gainExperience(killer, u.expValue);
    if (typeof ensureScore === 'function') { const s = ensureScore(killer); if (s) s.cs = (s.cs || 0) + (u.csValue || 1); }
    if (typeof killer._asActor === 'function') killer._asActor(() => {
      if (killer.championId === 'varus' && typeof killer._varusOnKill === 'function') killer._varusOnKill(u, false);
      if (killer.championId === 'garen' && typeof killer._garenOnTakedown === 'function') killer._garenOnTakedown();
    });
  }
  if (typeof riftOnMonsterKilled === 'function' && !(typeof gameEnded !== 'undefined' && gameEnded)) riftOnMonsterKilled(u, killer);
  if (u.kind === 'sru_horde_mini' && typeof epicVfxDeath === 'function') epicVfxDeath(u); // 256차: 진드기 원작 죽음 이펙트
  if (u.isEpicMonster && typeof epicOnDeath === 'function') epicOnDeath(u); // 255차: 유충 방어 수단 // 253차: 문장·드래곤·바론·유충·성소
  // 돌거북: 죽으면 작은 돌거북으로 나뉜다(위키 - 고대 돌거북 4, 돌거북 2). 나뉜 몬스터는 같은 캠프·같은 대상.
  // 272차: 원작 주문(SpawnMiniKrug_Mis·SpawnMiniMiniKrug_Mis)대로 던져서 1.25초 뒤(FixedTimeMovement) 떨어진 곳에 생긴다(CastOnMovementComplete).
  const d = JUNGLE_UNIT_DATA[u.kind];
  if (d.split && u.camp) {
    const T = typeof EPIC_KRUG_THROW !== 'undefined' ? EPIC_KRUG_THROW.travelSec : 1.25;
    for (let i = 0; i < d.split.count; i++) {
      const a = (i / d.split.count) * Math.PI * 2 + 0.4, r = lolRangeToWorld(70);
      const to = { x: u.mesh.position.x + Math.cos(a) * r, z: u.mesh.position.z + Math.sin(a) * r };
      const lol = srWorldToLol(to);
      const face = srWorldToLol({ x: u.mesh.position.x + Math.cos(a) * r * 2, z: u.mesh.position.z + Math.sin(a) * r * 2 });
      _jungleSplits.push({ at: _jungleSimTime + T, from: u.kind, kind: d.split.kind, lol, face, to, camp: u.camp, level: u.level, home: u.home.clone(), killer });
      u.camp._splitPending = (u.camp._splitPending || 0) + 1;
      if (typeof epicVfxKrugThrow === 'function') epicVfxKrugThrow(u, to);
    }
  }
  jungleMonsters = jungleMonsters.filter((m) => m !== u);
  if (typeof controller !== 'undefined' && controller && controller.currentTarget === u) {
    controller.currentTarget = null;
    if (controller.attackOrderActive) { controller.attackOrderAnchor = u; controller.isChasing = false; } else if (typeof targetRing !== 'undefined') targetRing.clear();
  }
  if (typeof enemyBots !== 'undefined') for (const b of enemyBots) if (b && b.currentTarget === u) { b.currentTarget = null; b.attackOrderActive = false; }
  u._dieAt = _jungleSimTime;
  _jungleDying.push(u);
  if (u.camp && !jungleUnitsOf(u.camp).length && !(u.camp._splitPending > 0)) u.camp.nextSpawnAt = (typeof getTurretGameTimeSec === 'function' ? getTurretGameTimeSec() : 0) + (typeof riftCampRespawnSec === 'function' ? riftCampRespawnSec(u.camp) : u.camp.def.respawn);
}

function _jungleMoveToward(u, tx, tz, dt, speedWorld, stopDist = 0) {
  const p = u.mesh.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d <= stopDist + 1e-4) return true;
  const step = Math.min(d - stopDist, speedWorld * dt);
  p.x += dx / d * step; p.z += dz / d * step;
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && typeof howlingAbyssMap.clampPosition === 'function') howlingAbyssMap.clampPosition(p);
  u.body.rotation.y = Math.atan2(dx, dz);
  u._anim.moving = 1;
  return false;
}
function _jungleSpeed(u) { // 둔화 반영. 255차: 바람 드래곤 이동 속도
  const base = typeof getUnitMoveSpeedWorld === 'function' ? getUnitMoveSpeedWorld(u) : lolRangeToWorld(u.moveSpeedLol);
  return base * (u.isEpicMonster && typeof epicMoveSpeedMult === 'function' ? epicMoveSpeedMult(u) : 1);
}

function updateJungleMonster(u, dt) {
  if (u.isDead) return;
  if (typeof tickStatusEffects === 'function') tickStatusEffects(u, dt);
  if (u.hp <= 0) { killJungleMonster(u); return; }
  u._anim.moving = 0;
  // 255차: 에픽 능력(시전 중이면 평타·이동 없음), 전령·유충·바론은 군중 제어 면역
  if ((u.isEpicMonster || u._miteDecay) && typeof epicTick === 'function' && epicTick(u, dt)) {
    if (!u.isDead) { _jungleAnimate(u, dt); if (typeof updateMinionHealthBarVisibility === 'function') updateMinionHealthBarVisibility(u); }
    return;
  }
  if (u.isDead) return;
  const ccImmune = u.isEpicMonster && typeof epicCcImmune === 'function' && epicCcImmune(u);
  const stunned = !ccImmune && typeof isStunned === 'function' && isStunned(u);
  const rooted = !ccImmune && typeof isRooted === 'function' && isRooted(u);
  if (u._pendingHit && _jungleSimTime >= u._pendingHit.at) { const h = u._pendingHit; u._pendingHit = null; if (!stunned) h.fn(); }
  if (u._missiles && u._missiles.length) { const due = u._missiles.filter((m) => _jungleSimTime >= m.at); if (due.length) { u._missiles = u._missiles.filter((m) => _jungleSimTime < m.at); for (const m of due) m.fn(); } } // 날아가는 평타(쏜 뒤에는 기절해도 맞는다)
  u.attackCooldown = Math.max(0, u.attackCooldown - dt);
  const d = JUNGLE_UNIT_DATA[u.kind];
  const p = u.mesh.position;
  const leashW = lolRangeToWorld(u.camp.def.leash);
  if (u.state === 'combat') {
    const t = u.aggroTarget;
    const farFromHome = Math.hypot(p.x - u.home.x, p.z - u.home.z) > leashW;
    const bored = _jungleSimTime - Math.max(u._lastAttackLandedAt, u._lastDamagedAt, u._combatStartAt || 0) > JUNGLE_COMBAT_TIMEOUT_SEC;
    if (!isJungleTargetValid(u, t) || farFromHome || bored) {
      // 같은 캠프의 다른 몬스터가 다른 대상을 잡고 있으면 그쪽으로, 아니면 초기화
      const other = jungleUnitsOf(u.camp).map((m) => m.aggroTarget).find((x) => x && x !== t && isJungleTargetValid(u, x));
      if (other && !farFromHome && !bored) u.aggroTarget = other; else jungleStartReset(u);
    }
  }
  if (u.state === 'combat' && u.aggroTarget && !d.peaceful) {
    const t = u.aggroTarget, tp = getWorldPosition(t);
    const reach = lolRangeToWorld(u.attackRange) + getCollisionRadius(u) + (getCollisionRadius(t) || 0);
    const dist = Math.hypot(tp.x - p.x, tp.z - p.z);
    if (dist > reach) { if (!stunned && !rooted && !u._pendingHit && !d.immobile) _jungleMoveToward(u, tp.x, tp.z, dt, _jungleSpeed(u), reach * 0.95); }
    else {
      u.body.rotation.y = Math.atan2(tp.x - p.x, tp.z - p.z);
      if (!stunned && u.attackCooldown <= 0 && !u._pendingHit) {
        const total = 1 / (u.attackSpeed * (u.isEpicMonster && typeof epicAttackSpeedMult === 'function' ? epicAttackSpeedMult(u) : 1)); // 255차: 화학공학 드래곤
        u.attackCooldown = total;
        // 원작 시전 시점: mAttackCastTime, 없으면 공격 주기 × (0.3 + mAttackDelayCastOffsetPercent)
        const cast = d.cast != null ? Math.min(d.cast, total * 0.9) : total * (0.3 + (d.castOffset || 0));
        u._anim.lunge = cast; u._anim.lungeT = 0;
        if (u._ska && typeof epicAnimAttack === 'function') epicAnimAttack(u, total, cast); // 265차: 원작 Attack1
        if (u.isEpicMonster && typeof epicVfxAttackStart === 'function') epicVfxAttackStart(u, t, cast); // 256차: 원작 공격 이펙트
        u._pendingHit = { at: _jungleSimTime + cast, fn: () => {
          if (!isJungleTargetValid(u, t)) return;
          const land = () => {
            if (!isJungleTargetValid(u, t)) return;
            let raw = u.attackDamage;
            if (d.currentHpBonusPct) raw += (t.hp || 0) * d.currentHpBonusPct; // 붉은 덩굴정령: 대상 현재 체력 5% 추가 물리 피해(위키)
            if (d.epic && typeof epicOnAttack === 'function') epicOnAttack(u, t); // 255차: 드래곤·바론·전령·유충 공격 효과
            else applyDamage(t, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, isBasicAttack: true, source: u });
            if (u.kind === 'sru_horde_mini' && typeof epicVfxAttackHit === 'function') epicVfxAttackHit(u, t); // 256차
            u._lastAttackLandedAt = _jungleSimTime;
          };
          // 257차: 원작 평타 투사체 - 드래곤 FixedTimeMovement 0.34초, 장로 missileSpeed 700, 바론 FixedSpeedMovement 1300(앞쪽 대상만 - 뒤쪽은 땅 가시)
          const M = d.missile, q = getWorldPosition(t), p2 = u.mesh.position;
          const front = !M || !M.frontOnly || (typeof _epicFacing !== 'function') || ((q.x - p2.x) * _epicFacing(u).x + (q.z - p2.z) * _epicFacing(u).z >= 0);
          if (M && front) {
            const sec = M.time != null ? M.time : Math.hypot(q.x - p2.x, q.z - p2.z) / lolRangeToWorld(M.speed);
            (u._missiles || (u._missiles = [])).push({ at: _jungleSimTime + sec, fn: land });
            if (typeof epicVfxMissile === 'function') epicVfxMissile(u, t, sec);
          } else land();
        } };
      }
    }
  } else if (u.state === 'combat' && d.peaceful) {
    // 바위게: 맞으면 반격하지 않는다(Special_Peaceful) - 제자리에서 버틴다
  } else if (u.state === 'reset') {
    const home = u.home;
    if (!stunned && !rooted && (d.immobile || _jungleMoveToward(u, home.x, home.z, dt, _jungleSpeed(u) * 1.0, 0.02))) {
      u.state = 'idle'; u.hp = u.maxHp; u.body.rotation.y = u.homeYaw; u._lastHitBy = null;
      if (typeof drawMinionHealthBar === 'function') drawMinionHealthBar(u);
    }
  } else if (u.camp.def.crab && !stunned && !rooted) {
    // 바위게 순찰: 두 둥지 사이 강을 천천히(전투 밖 이동 속도 255 - 100 = 155, 위키)
    const g = u._crabToB ? u._crabB : u._crabA;
    if (_jungleMoveToward(u, g.x, g.z, dt, lolRangeToWorld(u.moveSpeedLol - 100), 0.05)) u._crabToB = !u._crabToB;
    u.home.set(p.x, 0, p.z);
  }
  _jungleAnimate(u, dt);
  if (typeof updateMinionHealthBarVisibility === 'function') updateMinionHealthBarVisibility(u);
}
// [근사] 원작 동작 파일이 없어 몸 전체를 움직인다: 대기 숨쉬기, 걸을 때 흔들림, 공격 시전 동안 앞으로 숙였다 돌아오기.
function _jungleAnimate(u, dt) {
  if (u._ska && typeof epicAnimUpdate === 'function') { epicAnimUpdate(u, dt); return; } // 265차: 원작 동작이 있으면 몸 흔들기 대신
  const a = u._anim, m = u.bodyModel;
  if (!m) return;
  a.t += dt;
  let sy = 1 + Math.sin(a.t * 2.2) * 0.015, bob = 0, pitch = 0, fwd = 0;
  if (a.moving) bob = Math.abs(Math.sin(a.t * 9)) * 0.04;
  if (a.lunge > 0) {
    a.lungeT += dt;
    const k = a.lungeT / a.lunge;
    const s = k < 1 ? Math.sin(k * Math.PI * 0.5) : Math.max(0, 1 - (k - 1) * 3);
    pitch = 0.18 * s; fwd = lolRangeToWorld(25) * s;
    if (k > 1.34) a.lunge = 0;
  }
  m.scale.set(1, sy, 1);
  m.position.set(0, bob, fwd);
  m.rotation.x = pitch;
}
function _jungleAnimateDying(u, dt) {
  if (u._ska && typeof epicAnimDying === 'function') return epicAnimDying(u, dt); // 265차: 원작 Death 동작
  const k = (_jungleSimTime - u._dieAt) / 1.2;
  if (u.bodyModel) { u.bodyModel.position.y = -k * (u.modelHeight || 1) * 0.6; u.bodyModel.rotation.z = k * 0.5; }
  return k >= 1;
}

function updateJungle(dt) {
  if (!jungleActive()) return;
  if (!jungleCamps.length) initJungleCamps();
  _jungleSimTime += dt;
  const gt = typeof getTurretGameTimeSec === 'function' ? getTurretGameTimeSec() : 0;
  if (!(typeof gameEnded !== 'undefined' && gameEnded)) for (const c of jungleCamps) {
    const alive = jungleUnitsOf(c);
    if (!alive.length && !(c._splitPending > 0) && gt >= c.nextSpawnAt) {
      if (c.def.despawnAt != null && gt >= c.def.despawnAt) { c.nextSpawnAt = Infinity; continue; } // 사라짐 시각이 지난 캠프는 다시 안 나온다
      spawnJungleCamp(c);
    } else if (alive.length && c.def.despawnAt != null && gt >= c.def.despawnAt) {
      const fighting = alive.some((m) => m.state === 'combat');
      if (!fighting || gt >= (c.def.despawnCombatAt || c.def.despawnAt)) despawnJungleCamp(c);
    }
  }
  if (_jungleSplits.length) { const due = _jungleSplits.filter((p) => _jungleSimTime >= p.at); if (due.length) { _jungleSplits = _jungleSplits.filter((p) => _jungleSimTime < p.at); for (const p of due) _jungleLandSplit(p); } }
  for (const u of [...jungleMonsters]) updateJungleMonster(u, dt);
  if (typeof riftTick === 'function') riftTick(dt); // 253차
  if (typeof junglePlantsTick === 'function') junglePlantsTick(dt, gt); // 254차
  if (_jungleDying.length) {
    const keep = [];
    for (const u of _jungleDying) {
      if (_jungleAnimateDying(u, dt)) { if (typeof disposeMinionHealthBar === 'function') disposeMinionHealthBar(u); if (u.mesh.parent) u.mesh.parent.remove(u.mesh); }
      else keep.push(u);
    }
    _jungleDying = keep;
  }
}
function resetJungle() {
  for (const u of [...jungleMonsters, ..._jungleDying]) {
    if (typeof disposeMinionHealthBar === 'function') disposeMinionHealthBar(u);
    if (u.mesh && u.mesh.parent) u.mesh.parent.remove(u.mesh);
    u.isDead = true; u.destroyed = true;
  }
  jungleMonsters = []; _jungleDying = []; jungleCamps = []; _jungleSimTime = 0; _jungleSplits = [];
  if (typeof riftClear === 'function') riftClear(); // 253차
  if (typeof junglePlantsClear === 'function') junglePlantsClear(); // 254차
}
// 미니맵 아이콘용: 살아 있는 캠프의 대표 위치
function jungleCampMarkers() {
  return jungleCamps.map((c) => ({ id: c.id, alive: jungleUnitsOf(c).length > 0, lol: c.def.units[0][1], large: c.def.units.some(([k]) => JUNGLE_UNIT_DATA[k].buff), epic: c.def.epic || null }));
}

// ---------------- 온라인(방장 → 참가자): 참가자 화면용 겉모습만 ----------------
function netGuestJungleMonster(e, getRec, setRec) {
  const kind = String(e.ty || '').slice(2);
  if (!JUNGLE_UNIT_DATA[kind]) return null;
  const lol = srWorldToLol({ x: e.x || 0, z: e.z || 0 });
  const u = createJungleMonster(kind, lol, [lol[0], lol[1] + 1], { def: { leash: 99999, units: [] }, alive: [], bud: !!e.bd }, 1);
  u._netGuest = true;
  return u;
}
function netGuestJungleRemove(u) {
  if (!u || u.isDead) return;
  u.isDead = true; u.destroyed = true;
  if (u.healthBar && u.healthBar.sprite) u.healthBar.sprite.visible = false;
  jungleMonsters = jungleMonsters.filter((m) => m !== u);
  if (typeof junglePlants !== 'undefined' && u.isJunglePlant) junglePlants = junglePlants.filter((m) => m !== u); // 254차
  if (typeof controller !== 'undefined' && controller && controller.currentTarget === u) { controller.currentTarget = null; if (typeof targetRing !== 'undefined') targetRing.clear(); }
  u._dieAt = _jungleSimTime; _jungleDying.push(u);
}
function netGuestJungleTick(dt) {
  _jungleSimTime += dt;
  if (typeof junglePlants !== 'undefined') for (const u of junglePlants) _jungleAnimate(u, dt); // 254차
  for (const u of jungleMonsters) { _jungleAnimate(u, dt); if (typeof updateMinionHealthBarVisibility === 'function') updateMinionHealthBarVisibility(u); }
  if (_jungleDying.length) _jungleDying = _jungleDying.filter((u) => { if (_jungleAnimateDying(u, dt)) { if (typeof disposeMinionHealthBar === 'function') disposeMinionHealthBar(u); if (u.mesh.parent) u.mesh.parent.remove(u.mesh); return false; } return true; });
}
