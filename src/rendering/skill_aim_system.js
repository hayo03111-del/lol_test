/* ============================================================
   SKILL AIM SYSTEM (스킬 조준 + 사거리 표시)
   ------------------------------------------------------------
   원작의 세 가지 시전 방식:
   - 일반 시전(normal): 키를 누르면 조준 표시가 뜨고, 좌클릭으로 시전한다. 우클릭·Esc는 조준을 취소한다.
   - 표시기 사용 빠른 시전(indicator): 키를 누르고 있는 동안 조준 표시, 떼면 그 자리로 시전한다.
   - 빠른 시전(quick): 키를 누르는 즉시 커서 자리로 시전한다(이 프로젝트의 예전 방식).
   대상·방향이 필요 없는 스킬(자기 강화·자기 중심 범위)은 어느 방식이든 즉시 시전한다.
   대상 지정 스킬은 시전 순간 커서 아래의 적(아군 대상 스킬은 아군)을 대상으로 잡는다.

   조준 모양·폭·반경은 "그 스킬의 실제 판정 코드가 쓰는 값"을 그대로 쓴다(챔피언 파일·controller_casting.js의
   findEnemiesInLine / findFirstInLine / findEnemiesInRadius 인자와 사거리 처리). 지점 스킬은 판정 코드처럼
   사거리 밖 커서를 최대 사거리로 당겨서 그린다. 표시만 할 뿐 판정은 바꾸지 않는다.
   ============================================================ */
const CAST_MODES = ['normal', 'indicator', 'quick'];
// 114차: 원작 조준 표시 텍스처(게임 파일 assets/spells/textures - CommunityDragon)로 그린다. 검은 바탕 그림이라 더하기 섞기.
//  사거리 원 circularrangeindicator(원 테두리가 그림 반경 0.97), 부채꼴 conicrangeindicator(꼭짓점 아래 가운데, 반각 약 27.5°, 반경 0.98),
//  지점 범위 aoe(0.98), 스킬샷 skillshot_rectangle_base/tip(몸통 128px 중 테두리 15~112px, 머리 512px 중 64~449px),
//  다리우스 Q darius_cleave_outside(바깥 0.97). 텍스처가 없는 모양(사다리꼴·벽 등)은 원작과 같은 청록색 도형으로 그린다.
const SKILL_AIM_TEX = 'assets/spells/textures/';
const SKILL_AIM_TEXGEO = { ring: 0.97, aoe: 0.98, cleave: 0.97, coneHalfDeg: 27.5, coneRadius: 0.98, rectBaseInner: 97 / 128, rectTipInner: 385 / 512 };
// 스킬샷 그림 한 벌: 몸통·머리 파일, 그림 폭 중 판정 폭 비율, 밝기, 머리와 몸통이 겹치는 비율, 높이(어두운 직선은 밝은 직선 아래).
// 몸통 채움이 아주 어두운 그림이라 기본은 밝힌다. locallinemissile 그림은 테두리가 그림 양 끝(0~511px)에 있다.
const SKILL_AIM_DEFAULT_LINE = { base: 'skillshot_rectangle_base_r01_v01.png', tip: 'skillshot_rectangle_tip_r01_v01.png', baseInner: 97 / 128, tipInner: 385 / 512, baseGain: 2.2, tipGain: 1.6, tipOverlap: 0.5, y: 0.05 };
const SKILL_AIM_DARK_LINE = { base: 'locallinemissilebase_dark.png', tip: 'locallinemissiletarget_dark.png', baseInner: 1, tipInner: 1, baseGain: 1.6, tipGain: 1.6, tipOverlap: 0.5, y: 0.048 };
const SKILL_AIM_STYLE = {
  fill: 0x1fd8e8, fillOpacity: 0.22,     // 114차: 원작 조준 청록색(텍스처 없는 모양)
  edge: 0x6ff6ff, edgeOpacity: 0.85,     // 테두리
  range: 0x58e6f2, rangeOpacity: 0.55,   // 사거리 링(텍스처를 못 쓸 때)
  bad: 0xff5a5a,                         // 대상이 사거리 밖
  ringLol: 8,                            // 링 두께(LoL 단위 - 화면 표시용)
};
// 스킬별 조준 정의. 값은 숫자(LoL 단위), 레벨별 배열, 또는 (c, d, lvl) => 값 함수(d = CHAMPION_DATA[챔피언][슬롯]).
// type: instant(즉시) | line(고정 길이 직선) | lineToPoint(커서까지, 사거리로 당김) | circleAt(지점 원) |
//       rectAtPoint(지점에서 시전자 쪽으로 직사각형) | cone | trapezoid | dash(고정 거리 돌진) | blink(지점 이동) |
//       wall(야스오 W) | unit(적 대상) | ally(아군 대상, 없으면 자기 시전) | selfAim(자기 중심 원 + 방향) | charge(바루스 Q)
// instantIf(c): 재시전 등으로 지금은 조준 없이 바로 나가는 상태.
// aimFirst: 205차 - 일반 시전에서도 바로 쏘지 않고 조준 표시 → 좌클릭(거리를 골라 쓰는 스킬, 올라프 Q).
// 107차: 아트록스 Q 다음 시전 단계(1~3) - 조준·사거리 표시가 단계별 모양을 따른다.
// 126차: 오른 R 재시전(박치기) 창인가 - ornn.js 없이도(테스트) 돈다
function ornnAimRecast(c) { return !!(c && c._ornn && c._ornn.r && c._ornn.r.recastable); }
function aatroxAimStage(c) {
  const q = c && c._aatrox && c._aatrox.q;
  return q && performance.now() < (q.windowUntil || 0) ? Math.min(3, q.stage || 1) : 1;
}
const SKILL_AIM = {
  garen: { Q: { type: 'instant' }, W: { type: 'instant' }, E: { type: 'selfCircle', radius: (c, d) => d.range, tex: 'circularrangeindicator.png' }, // 231차: 원작 GarenE TargeterDefinitionRange(원은 판정 반경 325 - bin 표시값 660은 기본값)
   R: { type: 'unit', range: (c, d) => d.range } },
  darius: {
    Q: { type: 'selfCircle', radius: (c, d) => d.range, tex: 'darius_cleave_outside.png' }, W: { type: 'instant' }, // 114차: 원작 Q 범위 표시(키를 누르는 동안)
    E: { type: 'cone', range: (c, d) => d.range, angleDeg: (c, d) => d.coneAngleDeg },             // findEnemiesInRadius(cone)
    R: { type: 'unit', range: (c, d) => d.range },
  },
  sett: {
    Q: { type: 'instant' },
    W: { type: 'trapezoid', range: (c, d) => d.range, centerHalfWidth: (c, d) => d.centerHalfWidth, startHalfWidth: (c, d) => d.startHalfWidth ?? d.centerHalfWidth, endHalfWidth: (c, d) => d.endHalfWidth },
    E: { type: 'selfAim', radius: (c, d) => d.range, depth: (c, d) => d.width || 0 },                 // 84차: 좌우 사거리 × 앞뒤 폭 직사각형, 커서 방향 기준 좌우로 나눔
    R: { type: 'unit', range: (c, d) => d.range },
  },
  renekton: {
    W: { type: 'instant' }, R: { type: 'instant' },
    Q: { type: 'selfCircle', radius: (c, d) => d.range + (c._renekton && c._renekton.rActive ? (d.rRangeBonus || 0) : 0), tex: 'circularrangeindicator.png' }, // 231차: 원작 RenektonCleave Range
    E: { type: 'dash', range: (c, d) => d.range, width: (c, d) => 2 * ((d.halfWidth || 45) + (c._renekton && c._renekton.rActive ? (d.rHalfWidthBonus || 0) : 0)) }, // _renektonFindLineHits 반폭(데이터)
  },
  yasuo: {
    Q: { type: 'line', range: (c, d) => (yasuoAimTornado(c) ? d.tornadoRange : d.range), width: (c, d) => (yasuoAimTornado(c) ? d.tornadoWidth : d.width),
      instantIf: (c) => c.currentActionKey === 'yasuoE' && c.currentPhase === 'ACTIVE' }, // 45차: E 돌진 중 Q(EQ)는 조준 없이 바로 - 돌진 끝에 주변 원형
    W: { type: 'wall', width: (c, d, lvl) => skillVal(d.width, lvl) },                              // 앞쪽 350 지점(80차), 길이 width
    E: { type: 'unit', range: (c, d) => d.range },
    R: { type: 'unit', range: (c, d) => d.range, approach: false },                                  // 공중에 뜬 적(걸어가서 시전하지 않음 - 띄운 적이 사거리 안에 있을 때만)
  },
  yone: {
    Q: { type: 'line', range: (c, d) => (yoneAimEmpowered(c, d) ? d.missileRange : d.range), width: (c, d) => d.width,
      segments: (c, d) => (yoneAimEmpowered(c, d) ? [{ len: d.dashRange, width: d.dashAoEWidth }, { len: d.missileRange - d.dashRange, width: d.missileWidth }] : null) },
    W: { type: 'cone', range: (c, d) => d.range, angleDeg: (c, d) => d.angleDeg || 80 },
    E: { type: 'dash', range: (c, d) => d.range, instantIf: (c) => !!(c._yone && c._yone.eSpirit) },
    R: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
  },
  nilah: {
    Q: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.impactRadius },                 // 45차: 원작처럼 고정 길이 600 직선(폭 impactRadius)
    W: { type: 'instant' },
    R: { type: 'selfCircle', radius: (c, d) => d.damageRadius, tex: 'circularrangeindicator.png' }, // 231차: 원작 NilahR Range(피해 반경 450). NilahW 표시(150)는 몸 크기라 뺐다
    E: { type: 'unit', range: (c, d) => d.range },
  },
  mordekaiser: {
    Q: { type: 'line', range: (c, d) => d.aimRange || 600, width: (c, d) => d.aimWidth || 90 },        // 219차: 원작 mTargeterDefinitions(TargeterDefinitionLine 길이 600·폭 90 - CommunityDragon mordekaiser.bin)
    W: { type: 'instant' },
    E: { type: 'rectAtPoint', range: (c, d) => d.range, length: (c, d) => d.areaLength || 800, width: (c, d) => d.areaWidth || 200, farExtra: (c, d) => d.areaFarExtra || 0, holdAim: true, showRange: true }, // 216차: 원작 - 누르고 있는 동안 최대 사거리 원+범위, 떼면 시전
    R: { type: 'unit', range: (c, d) => d.range },
  },
  nautilus: {
    Q: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    W: { type: 'instant' }, E: { type: 'selfCircle', radius: (c, d) => d.radius, tex: 'circularrangeindicator.png' }, // 231차: 원작 NautilusSplashZone Range
    R: { type: 'unit', range: (c, d) => d.range },
  },
  masteryi: { Q: { type: 'unit', range: (c, d) => d.range }, W: { type: 'instant' }, E: { type: 'instant' }, R: { type: 'instant' } },
  lux: { // 47차 - 범위·폭은 데이터(함수로 읽는다 - 사용자 확장은 숫자를 넣어 표시가 데이터와 따로 놀았다)
    Q: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    W: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    E: { type: 'circleAt', range: (c, d) => d.range, radius: (c, d) => d.radius, path: true, instantIf: (c) => !!(c._lux && c._lux.zone) }, // 재사용은 바로 터뜨림
    R: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
  },
  shen: { // 105차 - E 판정 폭(halfWidth)·최대 사거리는 데이터, R은 전 맵 아군(커서에 가장 가까운 아군)
    Q: { type: 'instant' },
    W: { type: 'selfCircle', radius: (c, d) => d.radius, center: (c) => (typeof c._shenBladePos === 'function' ? c._shenBladePos() : null), tex: 'aoe.png' }, // 231차: 원작 ShenW Aoe 350 - 판정처럼 검 자리 중심
    E: { type: 'dash', range: (c, d) => d.rangeMax, width: (c, d) => 2 * d.halfWidth },
    R: { type: 'ally', range: () => 25000, pickLol: 3000 },
  },
  gwen: { // 107차 - Q 사다리꼴(앞 465), W 즉시(재사용 포함), E 지점 돌진(350), R 직선 1350(뒤 100에서)
    Q: { type: 'trapezoid', range: (c, d) => d.length - d.backOffset, centerHalfWidth: (c, d) => d.nearWidth / 2, startHalfWidth: (c, d) => d.nearWidth / 2, endHalfWidth: (c, d) => d.farWidth / 2 },
    W: { type: 'selfCircle', radius: (c, d) => d.radius, tex: 'aoe.png' }, // 231차: 원작 GwenW Aoe(자기 자리)
    E: { type: 'blink', range: (c, d) => d.range },
    R: { type: 'line', range: (c, d) => d.range - d.backOffset, width: (c, d) => d.width },
  },
  aatrox: { // 107차 - Q는 단계별 모양(1타 직선 625×180, 2타 사다리꼴, 3타 앞 200 원 300), W 직선 825, E 돌진 300, R 즉시
    Q: { type: 'line', range: (c, d) => aatroxAimStage(c) === 3 ? d.q3.offset + d.q3.radius : aatroxAimStage(c) === 2 ? d.q2.front : d.q1.length,
      width: (c, d) => aatroxAimStage(c) === 2 ? d.q2.frontWidth : aatroxAimStage(c) === 3 ? d.q3.radius * 2 : d.q1.width },
    W: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    E: { type: 'blink', range: (c, d) => d.range },
    R: { type: 'selfCircle', radius: (c, d) => d.fearRadius, tex: 'circularrangeindicator.png' }, // 231차: 원작 AatroxR Range 600
  },
  rammus: { // 38차
    Q: { type: 'instant' }, W: { type: 'instant' },
    E: { type: 'unit', range: (c, d) => d.range },
    R: { type: 'circleAt', range: (c) => (typeof c._rammusRRangeLol === 'function' ? c._rammusRRangeLol() : 800), radius: (c, d) => d.radius },
  },
  olaf: { // 185차 - W·R 즉시, E 적 대상 325
    // 205차: Q는 원작처럼 원하는 거리로 던진다 - 커서까지 직선(폭 180), 떨어지는 거리 = 최소 425·목표 +50·최대 1000(olaf.js와 같은 규칙),
    //   끝에 떨어질 때 판정 원(100). 206차: 원작처럼 사거리 원은 최대 사거리(1000)가 아니라 지금 던질 거리에 띄운다(rangeAtLand)
    Q: { type: 'lineToPoint', range: (c, d) => d.range, width: (c, d) => d.width, landLol: (c, d, want) => (typeof olafQLandDistLol === 'function' ? olafQLandDistLol(d, want) : Math.min(d.range, Math.max(d.minRange || 0, want))), endRadius: (c, d) => d.impactRadius || 0, rangeAtLand: true, aimFirst: true },
    W: { type: 'instant' },
    E: { type: 'unit', range: (c, d) => d.range },
    R: { type: 'instant' },
  },
  lissandra: { // 181차 - Q 얼음창 725×75 직선, W 즉시(자기 주변 450), E 갈퀴 1025×125 직선(날아가는 동안은 재사용 순간이동), R 적 챔피언(550) 또는 자신
    Q: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    W: { type: 'selfCircle', radius: (c, d) => d.radius, tex: 'circularrangeindicator.png' }, // 231차: 원작 LissandraW Range 450
    E: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width, instantIf: (c) => !!(c._liss && c._liss.claw) },
    R: { type: 'unit', range: (c, d) => d.range, approach: false }, // 커서 근처 적이 없으면 자신에게(lissandra.js _lissPickRTarget)
  },
  wukong: { // 186차 - Q 즉시(다음 평타 강화), W 커서 방향 돌진 300, E 적 대상(650 - 걸어가서 쓴다), R 즉시(자기 주변 315)
    // 231차: 원작 MonkeyKingDoubleAttack Range(평타 사거리 + Q 추가 사거리), MonkeyKingSpinToWin Range(원은 판정 반경 315)
    Q: { type: 'selfCircle', radius: (c, d, lvl) => worldDistanceToLol((c.stats && c.stats.attackRange) || 0) + skillVal(d.rangeBonusByLevel, lvl), tex: 'circularrangeindicator.png' },
    W: { type: 'line', range: (c, d) => d.range, width: () => 60 },
    E: { type: 'unit', range: (c, d) => d.range },
    R: { type: 'selfCircle', radius: (c, d) => d.radius, tex: 'circularrangeindicator.png' },
  },
  diana: { // 260차 - Q 지점(900, 곡선으로 날아가 목표 지점 폭발), W 즉시(자기 보호막·구체), E 적 대상(825), R 즉시(자기 주변 475)
    Q: { type: 'circleAt', range: (c, d) => d.range, radius: (c, d) => d.explosionRadius, path: true },
    W: { type: 'instant' },
    E: { type: 'unit', range: (c, d) => d.range },
    R: { type: 'selfCircle', radius: (c, d) => d.radius, tex: 'circularrangeindicator.png' },
  },
  blitzcrank: { // 175차 - Q 로켓 손 1079×140 직선, W·E 즉시 자기 강화, R 반경 600 자기 주변
    Q: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    W: { type: 'instant' }, E: { type: 'instant' },
    R: { type: 'selfCircle', radius: (c, d) => d.radius, tex: 'circularrangeindicator.png' }, // 231차: 원작 StaticField Range 600
  },
  ornn: { // 126차 - Q 균열 750×130, W 불꽃 500×175, E 돌진 650(폭 350), R 정령 2500 직선(재시전: 박치기 450)
    Q: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    W: { type: 'line', range: (c, d) => d.length, width: (c, d) => d.width },
    E: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.dashWidth },
    // 129차: 정령은 겨눈 방향 최대 사거리(2500)에서 나와 오른 쪽으로 온다 - 그 길을 직선으로 보여 준다(재시전: 박치기 450)
    R: { type: 'line', range: (c, d) => (ornnAimRecast(c) ? d.recastDashRange : d.range), width: (c, d) => (ornnAimRecast(c) ? 160 : d.width) },
  },
  chogath: {
    Q: { type: 'circleAt', range: (c, d) => d.range, radius: (c, d) => d.radius },
    W: { type: 'cone', range: (c, d) => d.range, angleDeg: (c, d) => d.coneAngleDeg },
    E: { type: 'instant' },
    R: { type: 'unit', range: (c, d) => d.rangeBase + Math.min(d.rangeBonusCap ?? Infinity, d.rangePerStack * ((c._chogath && c._chogath.predationStacks) || 0)) },
  },
  leesin: {
    Q: { type: 'line', range: (c, d) => d.range1, width: (c, d) => d.width,                            // 음파 폭(데이터) - 투사체 line 판정과 같다
      instantIf: (c) => !!(c._leesin && c._leesin.qMarkTarget && performance.now() < c._leesin.qMarkExpiresAt) },
    W: { type: 'ally', range: (c, d) => d.range1, pickLol: 150, instantIf: (c) => !!(c._leesin && performance.now() < c._leesin.wMarkReadyUntil) },
    E: { type: 'selfCircle', radius: (c, d) => d.range, tex: 'circularrangeindicator.png', instantIf: (c) => !!(c._leesin && c._leesin.eMarkHits && c._leesin.eMarkHits.length && performance.now() < c._leesin.eMarkExpiresAt) }, // 231차: 원작 LeeSinEOne Range 450(두 번째 시전은 표시 없음)
    R: { type: 'unit', range: (c, d) => d.range },
  },
  vex: {
    Q: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width,
      segments: (c, d) => [{ len: d.accelerationDistance, width: d.width }, { len: d.range - d.accelerationDistance, width: d.widthAfterAccel }] },
    W: { type: 'selfCircle', radius: (c, d) => d.range, tex: 'circularrangeindicator.png' }, // 231차: 원작 VexW Range 475
    E: { type: 'circleAt', range: (c, d) => d.range, radiusAt: (c, d, lvl, frac) => d.radiusMin + (d.radiusMax - d.radiusMin) * frac }, // 거리에 비례해 커짐
    R: { type: 'line', range: (c, d, lvl) => skillVal(d.range, Math.min(3, lvl)), width: (c, d) => d.width || 260,          // 28차: 방향 스킬샷
      instantIf: (c) => !!(c._vex && !c._vex.dashActive && c._vex.recastTarget && performance.now() < c._vex.recastReadyUntil) },
  },
  ezreal: {
    Q: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    W: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    E: { type: 'blink', range: (c, d) => d.range },
    R: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
  },
  ahri: {
    Q: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    W: { type: 'selfCircle', radius: (c, d) => d.range, tex: 'circularrangeindicator.png' }, // 231차: 원작 AhriW Range 600
    E: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
    R: { type: 'blink', range: (c, d) => d.dashDistance },                                           // 46차: 지정 위치로 돌진(최대 500)
  },
  varus: {
    // 228차: 원작 VarusQ mTargeterDefinitions(varus.bin) - 사거리 원이 1.5초 동안 1000 → 1600으로 커지고(최대 자리엔 어두운 원
    //   circularrangeindicator_dark), 직선 뒤에 최대 길이까지 어두운 직선(locallinemissilebase/target_dark)을 미리 깐다.
    //   직선 길이는 판정과 같은 minRange~maxRange(895~1595 - 원작 표시 925~1550과 30~45 차이)를 쓴다.
    Q: { type: 'charge', minRange: (c, d) => d.minRange, maxRange: (c, d) => d.maxRange, chargeSec: (c, d) => d.rangeChargeDuration || 1.5, width: (c, d) => d.width,
      ringMin: (c, d) => d.aimRingMin || 1000, ringMax: (c, d) => d.aimRingMax || 1600 },
    W: { type: 'instant' },
    // 228차: 원작 VarusE - 사거리 원(925) + 커서 자리 범위 원(aoe.tex, 사거리로 당김). 누르고 있는 동안 표시, 떼면 시전(모데카이저 E와 같은 holdAim)
    E: { type: 'circleAt', range: (c, d) => d.range, radius: (c, d) => d.radius, holdAim: true },
    R: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
  },
  ashe: {
    Q: { type: 'instant' },
    W: { type: 'cone', range: (c, d) => d.range, angleDeg: (c, d, lvl) => skillVal(d.coneAngleDegByLevel, lvl) },
    E: { type: 'circleAt', range: (c, d) => d.range, radius: (c, d) => d.visionRadius, path: true }, // 매가 날아가 시야를 밝히는 자리
    R: { type: 'line', range: (c, d) => d.range, width: (c, d) => d.width },
  },
};
function yasuoAimTornado(c) { return !!(c._yasuo && c._yasuo.qStacks >= 2); }
function yoneAimEmpowered(c, d) { return !!(c._yone && c._yone.qStacks >= (d.maxStacks || 2)); }
// 화면에 그릴 최대 길이(월드) - 글로벌 스킬(애쉬 R 20000, 이즈리얼 R 25000)은 화면 밖까지 그리지 않는다. 판정은 그대로.
const SKILL_AIM_MAX_DRAW_LOL = 5000;

function skillAimSpec(championId, slot) {
  return (SKILL_AIM[championId] && SKILL_AIM[championId][slot]) || null;
}
function skillAimValue(v, c, d, lvl, extra) {
  if (typeof v === 'function') return v(c, d, lvl, extra);
  if (Array.isArray(v)) return skillVal(v, lvl);
  return v;
}
// 229차: 누르고 있는 동안 사거리 원과 떨어질 자리·범위를 보여 주고 떼면 시전하는 스킬(원작: 지점 지정 스킬은 키를 누르는 동안
//   최대 사거리 원 + 범위가 뜬다). 지점·이동 지점·거리를 고르는 직선·지점 직사각형은 시전 방식 설정과 상관없이 이렇게 동작한다.
// 230차: 원작처럼 조준 표시가 있는 스킬은 전부(직선 스킬샷·부채꼴·사다리꼴·돌진·벽·자기 중심 범위·대상 지정) 일반 시전·표시기 사용
//   빠른 시전에서 누르는 동안 표시하고 떼면 시전한다(짧게 톡 누르면 바로 나가는 것과 같다). 빠른 시전(quick)은 지점 지정형만 표시한다.
//   충전형(바루스 Q)은 따로 처리하고, 즉시 스킬은 표시가 없다.
const SKILL_AIM_HOLD_TYPES = { circleAt: 1, blink: 1, lineToPoint: 1, rectAtPoint: 1 };
function skillAimHolds(spec, mode) {
  if (!spec || spec.type === 'instant' || spec.type === 'charge') return false;
  if (spec.holdAim || SKILL_AIM_HOLD_TYPES[spec.type]) return true;
  return mode !== 'quick';
}
// 조준이 필요 없는(지금 바로 시전하는) 스킬인가.
function skillAimIsInstant(c, slot, forPlayerInput = false) {
  const spec = c && skillAimSpec(c.championId, slot);
  if (!spec || spec.type === 'instant') return true;
  if (spec.type === 'selfCircle' && !forPlayerInput) return true; // 114차: 자기 중심 범위 미리 보기 - 플레이어가 표시기 방식으로 누를 때만 표시, 봇·판정에는 즉시 스킬
  return !!(spec.instantIf && spec.instantIf(c));
}
// 조준 기하(월드 좌표, 순수 계산 - 단위 테스트 대상). point = 커서 지면 좌표.
function computeSkillAim(c, slot, point) {
  const spec = skillAimSpec(c.championId, slot);
  if (!spec) return null;
  const cd = c._champData ? c._champData() : null;
  const d = (cd && cd[slot]) || {};
  const lvl = Math.max(1, (c.skillLevels && c.skillLevels[slot]) || 1);
  const V = (k, extra) => skillAimValue(spec[k], c, d, lvl, extra);
  const o = c.root.position;
  const to = point ? new THREE.Vector3(point.x - o.x, 0, point.z - o.z) : new THREE.Vector3(0, 0, 1).applyQuaternion(c.root.quaternion);
  const rawDist = Math.hypot(to.x, to.z);
  const dir = rawDist > 1e-6 ? to.clone().multiplyScalar(1 / rawDist) : new THREE.Vector3(0, 0, 1).applyQuaternion(c.root.quaternion).setY(0).normalize();
  const W = (lol) => lolRangeToWorld(lol || 0);
  const aim = { type: spec.type, origin: new THREE.Vector3(o.x, 0, o.z), dir, rangeWorld: 0 };
  switch (spec.type) {
    case 'selfCircle': { aim.radiusWorld = W(V('radius')); aim.tex = spec.tex; const ctr = spec.center ? spec.center(c) : null; if (ctr) aim.center = new THREE.Vector3(ctr.x, 0, ctr.z); break; } // 231차: center - 검 자리(쉔 W)
    case 'line': {
      aim.rangeWorld = W(V('range'));
      const segs = spec.segments ? V('segments') : null;
      aim.segments = segs ? segs.map((s) => ({ len: W(s.len), width: W(s.width) })) : [{ len: aim.rangeWorld, width: spec.widthWorld != null ? spec.widthWorld : W(V('width')) }];
      break;
    }
    case 'lineToPoint': {
      aim.rangeWorld = W(V('range'));
      // 205차: 실제로 떨어지는 거리를 그대로 그린다 - landLol(c, d, 커서 거리 LoL)이 있으면 그 값(올라프 Q: 최소 425, +50, 최대 1000)
      const lenWorld = spec.landLol ? W(spec.landLol(c, d, worldDistanceToLol(rawDist))) : Math.min(rawDist, aim.rangeWorld);
      aim.segments = [{ len: lenWorld, width: W(V('width')) }];
      if (spec.endRadius) { aim.center = aim.origin.clone().addScaledVector(dir, lenWorld); aim.radiusWorld = W(V('endRadius')); }
      aim.showRange = !!spec.showRange;
      if (spec.rangeAtLand) aim.ringWorld = lenWorld; // 206차: 사거리 원을 최대 사거리가 아니라 지금 던질 거리에(올라프 Q 원작)
      break;
    }
    case 'charge': {
      const q = c._varus && c._varus.qCharge;
      const frac = q ? Math.max(0, Math.min(1, (performance.now() - q.startedAt) / (V('chargeSec') * 1000))) : 0;
      const lol = V('minRange') + (V('maxRange') - V('minRange')) * frac;
      aim.rangeWorld = W(V('maxRange'));
      aim.charging = !!q; aim.chargeFrac = frac;
      aim.segments = [{ len: W(lol), width: W(V('width')) }];
      aim.arrow = true; // 28차: 충전할수록 늘어나는 사거리 끝에 화살촉
      if (spec.ringMax) { // 228차: 원작 커지는 사거리 원 + 최대 자리 어두운 원 + 최대 길이 어두운 직선
        aim.ringWorld = W(V('ringMin') + (V('ringMax') - V('ringMin')) * frac);
        aim.ringMaxWorld = W(V('ringMax'));
        aim.ghost = { len: aim.rangeWorld, width: W(V('width')) };
      }
      break;
    }
    case 'circleAt': case 'blink': {
      aim.rangeWorld = W(V('range'));
      const dist = Math.min(rawDist, aim.rangeWorld);
      aim.center = aim.origin.clone().addScaledVector(dir, dist);
      const frac = aim.rangeWorld > 0 ? dist / aim.rangeWorld : 1;
      aim.radiusWorld = spec.type === 'blink' ? (c.collisionRadius || W(65)) : W(spec.radiusAt ? V('radiusAt', frac) : V('radius'));
      aim.path = !!spec.path || spec.type === 'blink';
      break;
    }
    case 'rectAtPoint': {
      aim.rangeWorld = W(V('range'));
      const dist = Math.min(rawDist, aim.rangeWorld) + (spec.farExtra ? W(V('farExtra')) : 0), len = W(V('length')); // 81차: 끝이 지정 지점 + farExtra
      aim.segments = [{ start: dist - len, len, width: W(V('width')) }];                      // 지정 지점에서 시전자 쪽으로 length
      aim.showRange = !!spec.showRange;
      break;
    }
    case 'cone': aim.rangeWorld = W(V('range')); aim.angleDeg = V('angleDeg'); break;
    case 'trapezoid': aim.rangeWorld = W(V('range')); aim.centerHalfWidth = W(V('centerHalfWidth')); aim.startHalfWidth = W(V('startHalfWidth')); aim.endHalfWidth = W(V('endHalfWidth')); break;
    case 'dash': {
      aim.rangeWorld = W(V('range'));
      aim.segments = [{ len: aim.rangeWorld, width: spec.width ? W(V('width')) : 2 * (c.collisionRadius || W(65)) }]; // 판정 폭이 없는 돌진은 몸 폭
      aim.arrow = true;
      break;
    }
    case 'wall': {
      const w = W(V('width'));
      const wd = lolRangeToWorld((d.wallTravel || 350)); // 80차: 장막이 0.6초 뒤 도달하는 거리(350)
      aim.rangeWorld = wd + 0.45;
      aim.wall = { dist: wd, length: w, thickness: 0.9 };                               // projectile_system.js 막기 판정과 같음
      break;
    }
    case 'unit': case 'ally': aim.rangeWorld = W(V('range')); aim.pickWorld = spec.pickLol ? W(spec.pickLol) : 0; break;
    case 'selfAim': aim.radiusWorld = W(V('radius')); aim.rangeWorld = aim.radiusWorld; aim.depthWorld = spec.depth ? W(V('depth')) : 0; break;
    default: return null;
  }
  return aim;
}

class SkillAimSystem {
  constructor(scene) {
    this.scene = scene;
    this.mode = 'indicator';
    try { const saved = localStorage.getItem('lolCastMode'); if (CAST_MODES.includes(saved)) this.mode = saved; } catch (e) { /* 저장소를 못 쓰는 환경 */ }
    this.slot = null;       // 지금 조준 중인 슬롯
    this.heldKey = null;    // indicator 방식에서 누르고 있는 키
    this.group = new THREE.Group();
    this.group.renderOrder = 3;
    scene.add(this.group);
    this._meshes = [];
    this._used = 0;
    this.lastAim = null;
    this.hoverUnit = null;
  }
  setMode(mode) {
    if (!CAST_MODES.includes(mode)) return;
    this.mode = mode; this.cancel();
    try { localStorage.setItem('lolCastMode', mode); } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  }
  get aiming() { return this.slot != null; }
  begin(slot, key, owner) { this.slot = slot; this.heldKey = key || null; this.owner = owner || null; }
  cancel() { this.slot = null; this.heldKey = null; this._hideAll(); this.lastAim = null; this.hoverUnit = null; }

  // 지금 커서 아래 대상(적/아군)을 고른다 - unit/ally 스킬용.
  pickUnit(c, slot, point, clientXY) {
    const spec = skillAimSpec(c.championId, slot);
    if (!spec) return null;
    if (spec.type === 'unit') return clientXY && typeof getEnemyHit === 'function' ? getEnemyHit(clientXY.x, clientXY.y) : null;
    if (spec.type === 'ally' && point && typeof getAllyChampions === 'function') {
      let best = null, bestD = Infinity;
      for (const a of getAllyChampions(c)) {
        const p = getWorldPosition(a), dd = getHorizontalDistance(p, point);
        if (dd <= lolRangeToWorld(spec.pickLol || 150) + getCollisionRadius(a) && dd < bestD) { best = a; bestD = dd; }
      }
      return best;
    }
    return null;
  }

  // 시전: 대상 지정 스킬은 커서 아래 적을 대상으로 잡고 castAbility로 넘긴다(사거리·비용 판정은 각 스킬 코드가 한다).
  // 93차: 화면에서 고른 대상은 ID로 cast 명령에 담고, 실제 시전(대상 지정 + castAbility)은 세션이 한다. 대상 고리 표시는 화면 쪽 일.
  cast(c, slot, point, clientXY) {
    if (!c) return;
    const spec = skillAimSpec(c.championId, slot);
    const u = (spec && spec.type === 'unit') ? this.pickUnit(c, slot, point, clientXY) : null;
    if (u && u !== c.currentTarget && typeof targetRing !== 'undefined') targetRing.attachTo(u);
    if (typeof submitPlayerCommand === 'function') { submitPlayerCommand({ type: 'cast', slot, point: toCommandPoint(point), targetId: u ? entityId(u) : null }); return; }
    if (u && u !== c.currentTarget) c.currentTarget = u; // 세션이 없는 환경(단위 테스트) - 예전 경로
    c.castAbility(slot, point);
  }

  update(c, point, clientXY) {
    this._used = 0; this._texUsed = 0;
    // 챔피언이 바뀌었거나 죽었으면 조준을 끝낸다. 바루스 Q는 충전이 끝나면(발사·취소·시간 초과) 함께 끝난다.
    if (this.slot && (!c || !c.root || c.hp <= 0 || (this.owner && this.owner !== c))) this.cancel();
    if (!this.slot) { this._hideAll(); return; }
    const aim = computeSkillAim(c, this.slot, point);
    this.lastAim = aim;
    if (!aim || (aim.type === 'charge' && !aim.charging)) { this.cancel(); return; }
    const S = SKILL_AIM_STYLE, ringW = lolRangeToWorld(S.ringLol);
    const yaw = Math.atan2(aim.dir.x, aim.dir.z);
    // 114차: 원작은 지점·대상 지정·자기 중심 스킬에만 사거리 원을 띄운다 - 부채꼴·스킬샷·돌진은 그 모양 자체가 사거리다(다리우스 E 영상 대조).
    const ringTypes = { circleAt: 1, blink: 1, unit: 1, ally: 1, selfAim: 1, wall: 1 };
    if ((ringTypes[aim.type] || aim.showRange) && aim.rangeWorld > 0 && aim.rangeWorld <= lolRangeToWorld(SKILL_AIM_MAX_DRAW_LOL)) this._texCircle('circularrangeindicator.png', aim.origin, aim.rangeWorld / SKILL_AIM_TEXGEO.ring, 0.9);
    else if (aim.ringWorld > 0) this._texCircle('circularrangeindicator.png', aim.origin, aim.ringWorld / SKILL_AIM_TEXGEO.ring, 0.9); // 206차
    if (aim.ringMaxWorld > 0) this._texCircle('circularrangeindicator_dark.png', aim.origin, aim.ringMaxWorld / SKILL_AIM_TEXGEO.ring, 1); // 228차: 바루스 Q 최대 사거리
    const maxDraw = lolRangeToWorld(SKILL_AIM_MAX_DRAW_LOL);
    switch (aim.type) {
      case 'line': case 'lineToPoint': case 'charge': case 'dash': case 'rectAtPoint': {
        if (aim.ghost) this._texSkillshot(aim.origin, yaw, 0, Math.min(aim.ghost.len, maxDraw), aim.ghost.width, true, SKILL_AIM_DARK_LINE); // 228차: 최대 길이 어두운 직선
        let z = 0;
        const last = aim.segments.length - 1;
        aim.segments.forEach((s, i) => {
          const z0 = s.start != null ? s.start : z, z1 = Math.min(z0 + s.len, maxDraw);
          this._texSkillshot(aim.origin, yaw, z0, z1, s.width, i === last); // 114차: 원작 스킬샷 몸통·머리
          z = z0 + s.len;
        });
        if (aim.center && aim.radiusWorld > 0) this._texCircle('aoe.png', aim.center, aim.radiusWorld / SKILL_AIM_TEXGEO.aoe, 0.95); // 205차: 떨어지는 자리 판정(올라프 Q 반경 100)
        break;
      }
      case 'circleAt': case 'blink':
        if (aim.path) this._rect(aim.origin, yaw, 0, aim.origin.distanceTo(aim.center), lolRangeToWorld(10));
        this._texCircle('aoe.png', aim.center, aim.radiusWorld / SKILL_AIM_TEXGEO.aoe, 0.95); // 114차: 원작 지점 범위
        break;
      case 'cone': this._texCone(aim.origin, yaw, aim.rangeWorld, aim.angleDeg); break; // 114차: 원작 부채꼴
      case 'selfCircle': this._texCircle(aim.tex || 'aoe.png', aim.center || aim.origin, aim.radiusWorld / SKILL_AIM_TEXGEO.cleave, 0.95); break;
      case 'trapezoid':
        this._trap(aim.origin, yaw, aim.rangeWorld, aim.startHalfWidth || aim.centerHalfWidth, aim.endHalfWidth);
        this._lane(aim.origin, yaw, aim.rangeWorld, aim.centerHalfWidth); // 세트 W 중앙(고정 피해) 띠
        break;
      case 'wall': this._rect(aim.origin, yaw, aim.wall.dist - aim.wall.thickness / 2, aim.wall.dist + aim.wall.thickness / 2, aim.wall.length / 2); break;
      case 'selfAim':
        if (aim.depthWorld > 0) { // 84차: 세트 E - 판정과 같은 직사각형(좌우 ±사거리, 앞뒤 ±폭/2)과 좌우를 가르는 기준선
          this._rect(aim.origin, yaw, -aim.depthWorld / 2, aim.depthWorld / 2, aim.radiusWorld);
          this._rect(aim.origin, yaw, -aim.depthWorld / 2, aim.depthWorld / 2, lolRangeToWorld(6));
          break;
        }
        this._disc(aim.origin, aim.radiusWorld);
        this._ring(aim.origin, aim.radiusWorld, ringW, S.edge, S.edgeOpacity);
        this._rect(aim.origin, yaw, -aim.radiusWorld, aim.radiusWorld, lolRangeToWorld(6));   // 좌우를 가르는 기준선(커서 방향)
        break;
      case 'unit': case 'ally': {
        const u = this.pickUnit(c, this.slot, point, clientXY);
        this.hoverUnit = u;
        if (u) {
          const inRange = isInRange(c, u, worldDistanceToLol(aim.rangeWorld));
          const r = getCollisionRadius(u) + lolRangeToWorld(20);
          this._ring(getWorldPosition(u), r, ringW * 2, inRange ? S.edge : S.bad, 0.95);
        }
        break;
      }
    }
    for (let i = this._used; i < this._meshes.length; i++) this._meshes[i].visible = false;
    if (this._tex) for (let i = this._texUsed; i < this._tex.length; i++) this._tex[i].visible = false;
  }

  // ---- 그리기 도우미(메시 재사용) ----
  _mesh(color, opacity) {
    let m = this._meshes[this._used];
    if (!m) {
      m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 3;
      this.group.add(m); this._meshes.push(m);
    }
    this._used++;
    m.material.color.setHex(color); m.material.opacity = opacity;
    m.visible = true; m.rotation.set(0, 0, 0);
    return m;
  }
  _setGeo(m, geo) { m.geometry.dispose(); m.geometry = geo; }
  _flat(points) { // 지면(XZ) 다각형 - points: [[x, z], ...] 볼록 다각형(팬)
    const pos = [];
    for (let i = 1; i < points.length - 1; i++) pos.push(points[0][0], 0, points[0][1], points[i][0], 0, points[i][1], points[i + 1][0], 0, points[i + 1][1]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
  }
  _outline(origin, yaw, pts) {
    const S = SKILL_AIM_STYLE, w = lolRangeToWorld(S.ringLol) / 2;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 1e-6) continue;
      const nx = -dz / L * w, nz = dx / L * w;
      const m = this._mesh(S.edge, S.edgeOpacity);
      this._setGeo(m, this._flat([[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]));
      m.position.set(origin.x, 0.05, origin.z); m.rotation.y = yaw;
    }
  }
  _poly(origin, yaw, pts) {
    const m = this._mesh(SKILL_AIM_STYLE.fill, SKILL_AIM_STYLE.fillOpacity);
    this._setGeo(m, this._flat(pts));
    m.position.set(origin.x, 0.045, origin.z); m.rotation.y = yaw;
    this._outline(origin, yaw, pts);
  }
  _rect(origin, yaw, z0, z1, hw) { if (z1 > z0) this._poly(origin, yaw, [[-hw, z0], [hw, z0], [hw, z1], [-hw, z1]]); }
  _lane(origin, yaw, len, hw) {
    if (!(hw > 0) || !(len > 0)) return;
    const pts = [[-hw, 0], [hw, 0], [hw, len], [-hw, len]];
    const m = this._mesh(0xfff0c8, 0.3);
    this._setGeo(m, this._flat(pts));
    m.position.set(origin.x, 0.05, origin.z); m.rotation.y = yaw;
  }
  _trap(origin, yaw, len, hw0, hw1) { this._poly(origin, yaw, [[-hw0, 0], [hw0, 0], [hw1, len], [-hw1, len]]); }
  _arrow(origin, yaw, z, width) { const h = Math.max(width, lolRangeToWorld(60)); this._poly(origin, yaw, [[-h, z], [h, z], [0, z + h * 1.2]]); }
  _cone(origin, yaw, r, angleDeg) {
    const half = THREE.MathUtils.degToRad(angleDeg / 2), pts = [[0, 0]];
    for (let i = 0; i <= 24; i++) { const a = -half + 2 * half * (i / 24); pts.push([Math.sin(a) * r, Math.cos(a) * r]); }
    this._poly(origin, yaw, pts);
  }
  _disc(center, r) {
    const m = this._mesh(SKILL_AIM_STYLE.fill, SKILL_AIM_STYLE.fillOpacity);
    const g = new THREE.CircleGeometry(r, 48); g.rotateX(-Math.PI / 2);
    this._setGeo(m, g); m.position.set(center.x, 0.045, center.z);
  }
  _ring(center, r, w, color, opacity) {
    const m = this._mesh(color, opacity);
    const g = new THREE.RingGeometry(Math.max(0, r - w / 2), r + w / 2, 72); g.rotateX(-Math.PI / 2);
    this._setGeo(m, g); m.position.set(center.x, 0.05, center.z);
  }
  // ---- 114차: 원작 텍스처 판(메시 재사용, 더하기 섞기). 판의 +Z가 그림 위쪽(조준 방향) ----
  _texQuad(file) {
    if (!this._tex) this._tex = [];
    let m = this._tex[this._texUsed];
    if (!m) {
      const g = new THREE.PlaneGeometry(1, 1); g.rotateX(Math.PI / 2); // 그림 위쪽(+v)이 +Z
      m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.renderOrder = 3; this.group.add(m); this._tex.push(m);
    }
    this._texUsed++;
    const map = typeof texFxTexture === 'function' ? texFxTexture(SKILL_AIM_TEX + file) : null;
    if (m.material.map !== map) { m.material.map = map; m.material.needsUpdate = true; }
    m.material.opacity = 1; m.material.color.setScalar(1); m.visible = true; m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
    return m;
  }
  _texCircle(file, center, halfSize, opacity) {
    const m = this._texQuad(file); m.material.opacity = opacity;
    m.position.set(center.x, 0.05, center.z); m.scale.set(halfSize * 2, 1, halfSize * 2);
  }
  // 부채꼴: 그림 꼭짓점(아래 가운데)을 시전자에, 반각이 다르면 가로로 늘인다.
  _texCone(origin, yaw, r, angleDeg) {
    const G = SKILL_AIM_TEXGEO, h = r / G.coneRadius;
    const w = h * Math.tan(THREE.MathUtils.degToRad(angleDeg / 2)) / Math.tan(THREE.MathUtils.degToRad(G.coneHalfDeg));
    const m = this._texQuad('conicrangeindicator.png'); m.material.color.setScalar(1.8); // 원작 화면처럼 부채꼴 안이 고르게 보이게(그림 끝쪽이 어두워 맵 위에서 흐렸다)
    m.rotation.y = yaw; m.scale.set(w, 1, h);
    m.position.set(origin.x + Math.sin(yaw) * h / 2, 0.05, origin.z + Math.cos(yaw) * h / 2);
  }
  // 스킬샷: 몸통(테두리 선 두 줄 + 채움)을 z0~z1로 늘이고, 끝(head=true)에는 화살 머리 그림.
  // 228차: look - 다른 그림 한 벌(바루스 Q 최대 길이 어두운 직선 locallinemissile*_dark). 없으면 원작 기본 스킬샷.
  _texSkillshot(origin, yaw, z0, z1, width, head, look) {
    if (!(z1 > z0)) return;
    const L = look || SKILL_AIM_DEFAULT_LINE;
    const tipLen = head ? Math.min(z1 - z0, width / L.tipInner) : 0; // 머리 그림은 정사각형
    const bodyEnd = z1 - tipLen * L.tipOverlap; // 머리 아래쪽은 몸통과 겹친다(그림 속 테두리가 이어짐)
    const place = (m, a, b, w, y) => { const len = b - a, mid = (a + b) / 2; m.rotation.y = yaw; m.scale.set(w, 1, len); m.position.set(origin.x + Math.sin(yaw) * mid, y, origin.z + Math.cos(yaw) * mid); };
    if (bodyEnd > z0) { const b = this._texQuad(L.base); b.material.color.setScalar(L.baseGain); place(b, z0, bodyEnd, width / L.baseInner, L.y); }
    if (head) { const t = this._texQuad(L.tip); t.material.color.setScalar(L.tipGain); place(t, z1 - tipLen, z1, width / L.tipInner, L.y); }
  }
  _hideAll() { for (const m of this._meshes) m.visible = false; if (this._tex) for (const m of this._tex) m.visible = false; }
}
