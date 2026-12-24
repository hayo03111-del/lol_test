/* ============================================================
   253차: 소환사의 협곡 시스템 - 버프(문장)·드래곤(원소 드래곤·영혼·장로)·공허 유충·협곡의 전령·내셔 남작·바위게 신속의 성소
   ------------------------------------------------------------
   원작 자료(어디서 왔는지):
   - 에픽 몬스터 능력치: CommunityDragon latest game/data/characters/<몬스터>/<몬스터>.bin CharacterRecords/Root
     (baseHP·hpPerLevel·baseDamage·damagePerLevel·attackSpeed·armor·MR·이동 속도·사거리·selection/gameplay 반경·healthBarHeight),
     메시·텍스처·skinScale: skins/skin0.bin(tools/fetch_sr_jungle.py가 assets/jungle로 옮김).
   - 시작 레벨·생성/재생성/사라짐 시각·보상: 공식 위키(V26.01) 몬스터 정보 상자와 둥지 문서
     (Dragon_pit, Baron_pit, Voidgrub_camp, Rift_Herald, Baron_Nashor, Elder_Dragon, Rift_Scuttler_camp).
   - 버프 수치: 위키 Template:Buff_data_<버프>(게임 데이터에서 옮긴 값) - Crest of Insight/Cinders, Hand of Baron,
     Infernal Might·Mountainous Vigor·Oceanic Will·Cloudbringer's Grace·Hextech Prowess·Chemtech Blight,
     6가지 Dragon Soul, Aspect of the Dragon, Touch/Hunger of the Void, Speed Shrine.
   - 강타: 위키 Module:SpellData(Smite) - 600 고정 피해(펫 40), 사거리 500(가장자리), 재사용 15초, 충전 2회·90초.
   근사(원작 자료가 없거나 이번 범위 밖 - README 253차에 같이 적는다):
   - 에픽 몬스터 고유 스킬(드래곤 원소 공격·바론 산성 웅덩이·전령 돌진·유충 공허 진드기 소환)은 없고 기본 공격만 한다.
   - 협곡 변화(Rift Shift 지형)·바론 형태별 지형·공허 오염 지형은 없다. 전령의 눈(전령 소환)·강화된 귀환·강화 미니언·
     공허의 굶주림이 부르는 공허 진드기는 없다(공허의 손길 구조물 화상은 있다).
   - 둥지 안 위치: 드래곤·바론은 LeagueSandbox Map11 좌표, 유충 세 마리는 바론 자리 둘레에 놓았다[근사].
   - 에픽 몬스터 추적 범위 1200(위키 협곡의 전령 값)을 모든 에픽에 쓴다[근사].
   - 붉은 문장 회복·산 영혼 보호막의 "전투 밖"은 챔피언·포탑·에픽 몬스터에게 마지막으로 피해를 받은 뒤 5초로 본다[근사].
   ============================================================ */

const RIFT_DRAGON_ELEMENTS = ['fire', 'earth', 'water', 'air', 'hextech', 'chemtech']; // 원작 메시 이름 sru_dragon_<원소>
const RIFT_ELEMENT_KO = { fire: '화염', earth: '대지', water: '바다', air: '바람', hextech: '마법공학', chemtech: '화학공학' };
const RIFT_BUFF_DATA = {
  // Crest of Insight: 120초, 스킬 가속 10/15/20(1/6/11레벨), 5초마다 최대 마나 5% + 25(0.5초마다 0.5% + 2.5)
  blue: { durationSec: 120, haByLevel: [[1, 10], [6, 15], [11, 20]], manaPctPer5: 0.05, manaFlatPer5: 25 },
  // Crest of Cinders: 120초, 평타 둔화 10/15/25%(원거리 절반) 3초, 화상 고정 피해 15(1~5레벨) +3/레벨(6레벨부터) 3번에 나눠,
  // 전투 밖 5초마다 최대 체력 0.5/1/1.5/3%(1/4/6/11레벨)
  red: { durationSec: 120, slowByLevel: [[1, 0.10], [6, 0.15], [11, 0.25]], slowSec: 3, burnBase: 15, burnPerLevel: 3, burnFromLevel: 6, burnTicks: 3,
    regenByLevel: [[1, 0.005], [4, 0.01], [6, 0.015], [11, 0.03]] },
  // Hand of Baron: 180초, 처치 시각(20~40분, 2분 간격 값 사이를 초 단위로 보간)
  baron: { durationSec: 180, minutes: [20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40],
    ad: [12, 14, 16, 19, 22, 26, 30, 34, 39, 43, 48], ap: [20, 23, 27, 32, 37, 43, 50, 57, 65, 72, 80] },
  // Aspect of the Dragon: 150초, 화상 75→225 고정 피해(25→45분, 2분 간격) 2.25초 동안 3번(0.25·1.25·2.25초), 20% 미만 챔피언 0.5초 뒤 처형
  elder: { durationSec: 150, burnMin: 75, burnMax: 225, burnFromMin: 25, burnToMin: 45, tickAt: [0.25, 1.25, 2.25], executePct: 0.2, executeDelaySec: 0.5, executeLockoutSec: 2 },
  // 드래곤 중첩(중첩당)
  drake: { fire: { adApPct: 0.03 }, earth: { armorMrPct: 0.05 }, water: { missingHpPctPer5: 0.02 }, air: { slowResist: 0.05, oocMsPct: 0.05 },
    hextech: { ah: 5, asPct: 0.05 }, chemtech: { tenacity: 0.06, healShieldPower: 0.06 } },
  soul: {
    fire: { base: 100, bonusAd: 0.225, ap: 0.135, bonusHp: 0.0275, radius: 250, cdSec: 3 },
    earth: { base: 220, bonusAd: 0.16, ap: 0.12, bonusHp: 0.12, idleSec: 5 },
    water: { heal: 150, bonusAd: 0.26, ap: 0.17, bonusHp: 0.07, mana: 100, maxManaPct: 0.035, overSec: 4, nonChampMult: 0.3 },
    air: { msPct: 0.15, rMsPct: 0.60, rSec: 6, rCdSec: 30 },
    hextech: { dmgMin: 25, dmgMax: 50, slowMelee: 0.45, slowRanged: 0.35, chain: 3, chainRadius: 450, slowSec: 2, cdSec: 8 },
    chemtech: { belowPct: 0.5, ampPct: 0.13, drPct: 0.13 },
  },
  // Touch of the Void: 0.5초마다 근접 4/12/16(1/2/3중첩), 원거리 절반, 4초 화상(구조물)
  voidTouch: { perTickMelee: [0, 4, 12, 16], tickSec: 0.5, durationSec: 4, maxStacks: 3 },
  // Speed Shrine: 90초, 반경 500(위키 추정치 표시), 시야 525, 30% 추가 이동 속도 1.5초(5초 안에 피해를 준 챔피언 제외)
  shrine: { durationSec: 90, radius: 500, sight: 525, msPct: 0.30, msSec: 1.5, damageQuietSec: 5 },
};
const RIFT_OOC_SEC = 5; // [근사] 전투 밖 판정

let riftState = null;
let _riftDealing = false; // 협곡 버프가 직접 입히는 피해가 다시 버프를 부르지 않게
const _riftPendingExec = [];

function riftActive() { return typeof jungleActive === 'function' && jungleActive(); }
function riftNow() { return typeof getTurretGameTimeSec === 'function' ? getTurretGameTimeSec() : 0; }
function riftTeamOf(u) { return (u && u.team) || (typeof PLAYER_TEAM !== 'undefined' ? PLAYER_TEAM : 'BLUE'); }
function _riftNewTeam() { return { drakes: [], soul: null, voidStacks: 0, baron: null, elderUntil: 0, elderBurnTotal: 0 }; }
function riftReset() {
  riftState = { teams: {}, dragonHistory: [], riftElement: null, drakesKilled: 0, elderPhase: false, nextDragon: null, shrines: [], burns: [], structBurns: [], tickAcc: 0 };
  _riftPendingExec.length = 0;
  riftApplyShift(null);
}
// 257차: 협곡 원소 변화(Rift Shift) - 협곡 맵이면 원작 원소 지형·이동 격자·풀숲 색·안개 그림으로 바꾼다(summoners_rift.js applyRiftShift).
function riftApplyShift(element) {
  const m = typeof howlingAbyssMap !== 'undefined' ? howlingAbyssMap : null;
  if (m && m.id === 'sr' && typeof m.applyRiftShift === 'function') return m.applyRiftShift(element);
  return false;
}
function riftTeam(team) {
  if (!riftState) riftReset();
  if (!riftState.teams[team]) riftState.teams[team] = _riftNewTeam();
  return riftState.teams[team];
}
function _riftStepValue(table, level) { let v = table[0][1]; for (const [lv, val] of table) if (level >= lv) v = val; return v; }
function _riftLerpTable(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
}
function _riftChampions() { return typeof listChampionUnits === 'function' ? listChampionUnits().filter((c) => c && !c.isTrainingDummy) : []; }
function _riftAlive(c) { return typeof isChampionAlive === 'function' ? isChampionAlive(c) : !!(c && c.hp > 0); }
function _riftIsChamp(u) { return !!(u && (u.isChampion || typeof u.championId === 'string') && !u.isTrainingDummy); }
function _riftBonusAd(c) { return (c.itemBonusAD || 0) + (c.bonusAD || 0) + (c.runeAD || 0); }
function _riftAp(c) { return (c.stats && c.stats.abilityPower) || ((c.itemBonusAP || 0) + (c.bonusAP || 0)); }
function _riftBonusHp(c) { return typeof getUnitBonusHealth === 'function' ? getUnitBonusHealth(c) : (c.itemBonusMaxHp || 0); }
function _riftIsRanged(c) { return typeof _itemIsRanged === 'function' ? _itemIsRanged(c) : false; }
function _riftRecompute(c) { if (typeof recomputeItemStats === 'function') recomputeItemStats(c); }
function _riftAnnounce(text, team) {
  const me = typeof controller !== 'undefined' ? controller : null;
  const tone = me && team ? (team === riftTeamOf(me) ? 'good' : 'bad') : 'good';
  if (typeof announceText === 'function') announceText(text, tone);
  else if (typeof showSkillToast === 'function') showSkillToast(text);
}
function _riftDeal(src, target, raw, type, extra = {}) {
  if (!target || !(target.hp > 0) || !(raw > 0) || typeof applyDamage !== 'function') return 0;
  _riftDealing = true;
  try { return applyDamage(target, { rawDamage: raw, damageType: type, isCritical: false, critMultiplier: 1, source: src, isItemEffect: true, ...extra }) || 0; }
  finally { _riftDealing = false; }
}
function _riftHeal(c, amount) {
  if (!(amount > 0) || !_riftAlive(c)) return;
  const mult = typeof getHealReceivedMultiplier === 'function' ? getHealReceivedMultiplier(c) : 1;
  c.hp = Math.min(c.maxHp, c.hp + amount * mult);
  if (typeof updateBars === 'function') updateBars(c);
}
// 행동 주체(c) 기준 적 - findEnemiesInRadius는 지금 판정 중인 챔피언 기준이라 주체를 맞춘다. 반경은 LoL 단위.
function _riftEnemiesNear(c, pos, lolRadius) {
  if (typeof findEnemiesInRadius !== 'function') return [];
  const run = () => (findEnemiesInRadius(pos, lolRadius) || []).map((h) => h.unit || h).filter((u) => u && !u.isStructure && !u.isTurret);
  return typeof withCombatActor === 'function' ? withCombatActor(c, run) : run();
}
function _riftOutOfCombat(c, nowMs) {
  const t = c.passiveState && c.passiveState.lastDamageTakenAt || 0;
  return (nowMs - t) / 1000 >= RIFT_OOC_SEC && (nowMs - (c._riftLastDealtAt || -1e12)) / 1000 >= RIFT_OOC_SEC;
}
function _riftHolder(c) { if (!c._rift) c._rift = { blueUntil: 0, redUntil: 0, tickAcc: 0, waterSoulPool: 0, waterManaPool: 0, fireCdUntil: 0, hexCdUntil: 0, airRUntil: 0, airRCdUntil: 0, earthBrokenAt: 0 }; return c._rift; }

// ---------------- 드래곤 원소 순서 ----------------
// 위키 Dragon_pit: 첫 드래곤은 무작위, 다음은 아직 안 나온 원소 중 무작위. 두 번째가 처치된 뒤 정해지는 세 번째 원소가
// 협곡 원소(Rift Shift)가 되고, 그 뒤로는 바뀌지 않는다. 한 팀이 네 번째 드래곤을 잡으면 장로 드래곤(6분)으로 바뀐다.
function riftPickNextDragon(rand = Math.random) {
  const st = riftState || (riftReset(), riftState);
  if (st.riftElement) return st.riftElement;
  const left = RIFT_DRAGON_ELEMENTS.filter((e) => !st.dragonHistory.includes(e));
  const el = left[Math.floor(rand() * left.length) % left.length];
  st.dragonHistory.push(el);
  if (st.dragonHistory.length >= 3) st.riftElement = el;
  return el;
}
function riftCampUnits(camp) {
  const ep = camp && camp.def && camp.def.epic;
  if (ep !== 'dragon') return null;
  if (!riftState) riftReset();
  const kind = riftState.elderPhase ? 'sru_dragon_elder' : 'sru_dragon_' + (riftState.nextDragon || riftPickNextDragon());
  riftState.nextDragon = null;
  const [, p, f] = camp.def.units[0];
  return [[kind, p, f]];
}
function riftCampRespawnSec(camp) {
  const ep = camp && camp.def && camp.def.epic;
  if (ep === 'dragon') return riftState && riftState.elderPhase ? 360 : camp.def.respawn;
  return camp.def.respawn;
}
// 생성 시각이 지난 뒤에만 나오는 캠프(사라짐 시각이 지났으면 다시는 안 나온다)
function riftCampCanSpawn(camp, gt) { return !(camp.def.despawnAt != null && gt >= camp.def.despawnAt); }

// ---------------- 처치 보상 ----------------
function riftOnMonsterKilled(u, killer) {
  if (!riftActive() && !(u && u._riftForce)) return;
  if (!riftState) riftReset();
  const d = typeof JUNGLE_UNIT_DATA !== 'undefined' ? JUNGLE_UNIT_DATA[u.kind] : null;
  if (!d) return;
  if (u.kind === 'sru_crab') riftSpawnShrine(u, killer);
  if (!killer) return;
  const team = riftTeamOf(killer);
  if (d.buff === 'blue' || d.buff === 'red') riftGiveCrest(killer, d.buff);
  const members = _riftChampions().filter((c) => riftTeamOf(c) === team);
  if (d.teamGold) for (const c of members) if (c !== killer && typeof grantGold === 'function') grantGold(c, d.teamGold, {});
  if (d.teamExp) for (const c of members) if (c !== killer && typeof gainExperience === 'function') gainExperience(c, d.teamExp);
  if (d.epic === 'dragon') {
    const el = u.kind.replace('sru_dragon_', '');
    const t = riftTeam(team);
    t.drakes.push(el);
    riftState.drakesKilled++;
    _riftAnnounce(`${team === 'BLUE' ? '파랑' : '빨강'} 팀이 ${RIFT_ELEMENT_KO[el]} 드래곤을 처치했습니다`, team);
    if (riftState.drakesKilled === 2 && !riftState.riftElement) {
      riftState.nextDragon = riftPickNextDragon();
      _riftAnnounce(`협곡이 ${RIFT_ELEMENT_KO[riftState.riftElement]} 원소로 변합니다`, null);
      riftApplyShift(riftState.riftElement);
    }
    if (t.drakes.length >= 4 && !t.soul) {
      t.soul = riftState.riftElement || el;
      riftState.elderPhase = true;
      _riftAnnounce(`${team === 'BLUE' ? '파랑' : '빨강'} 팀이 ${RIFT_ELEMENT_KO[t.soul]} 드래곤의 영혼을 얻었습니다`, team);
    }
    for (const c of members) _riftRecompute(c);
  } else if (d.epic === 'elder') {
    const t = riftTeam(team), B = RIFT_BUFF_DATA.elder;
    t.elderUntil = riftNow() + B.durationSec;
    const min = riftNow() / 60;
    t.elderBurnTotal = B.burnMin + (B.burnMax - B.burnMin) * Math.max(0, Math.min(1, Math.floor((min - B.burnFromMin) / 2) * 2 / (B.burnToMin - B.burnFromMin)));
    for (const c of members) if (_riftAlive(c)) { _riftHolder(c).elderUntil = t.elderUntil; if (typeof epicVfxElderBuff === 'function') epicVfxElderBuff(c, B.durationSec); }
    _riftAnnounce(`${team === 'BLUE' ? '파랑' : '빨강'} 팀이 장로 드래곤을 처치했습니다`, team);
  } else if (d.epic === 'baron') {
    const B = RIFT_BUFF_DATA.baron, min = Math.min(40, riftNow() / 60);
    const ad = _riftLerpTable(B.minutes, B.ad, min), ap = _riftLerpTable(B.minutes, B.ap, min);
    const until = riftNow() + B.durationSec;
    for (const c of members) if (_riftAlive(c)) { _riftHolder(c).baron = { until, ad, ap }; _riftRecompute(c); }
    _riftAnnounce(`${team === 'BLUE' ? '파랑' : '빨강'} 팀이 내셔 남작을 처치했습니다`, team);
  } else if (d.epic === 'grub') {
    const t = riftTeam(team);
    const before = t.voidStacks;
    t.voidStacks = Math.min(RIFT_BUFF_DATA.voidTouch.maxStacks, t.voidStacks + 1);
    if (t.voidStacks >= 3 && before < 3) _riftAnnounce(`${team === 'BLUE' ? '파랑' : '빨강'} 팀이 공허의 굶주림을 얻었습니다`, team);
  } else if (d.epic === 'herald') {
    _riftAnnounce(`${team === 'BLUE' ? '파랑' : '빨강'} 팀이 협곡의 전령을 처치했습니다`, team);
  }
}
function riftGiveCrest(c, kind) {
  const h = _riftHolder(c), B = RIFT_BUFF_DATA[kind];
  h[kind + 'Until'] = riftNow() + B.durationSec;
  _riftRecompute(c);
}
// 챔피언이 죽으면 문장·바론·장로 버프를 잃는다. 적 챔피언에게 죽으면 문장은 처치한 챔피언에게 넘어가고 시간이 새로 찬다(위키 Crest).
function riftOnChampionDeath(c) {
  if (!c || !c._rift) return;
  const h = c._rift, now = riftNow();
  const src = c._lastDamageSource;
  const killer = src && _riftIsChamp(src) && riftTeamOf(src) !== riftTeamOf(c) && _riftAlive(src) ? src : null;
  for (const kind of ['blue', 'red']) {
    if (h[kind + 'Until'] > now && killer) riftGiveCrest(killer, kind);
    h[kind + 'Until'] = 0;
  }
  h.baron = null; h.elderUntil = 0; if (typeof epicVfxElderBuffEnd === 'function') epicVfxElderBuffEnd(c);
  _riftRecompute(c);
}

// ---------------- 능력치(recomputeItemStats 끝에서 부른다) ----------------
function riftApplyStats(c) {
  if (!c || !_riftIsChamp(c) || !riftState) return;
  const now = riftNow(), h = c._rift, lv = c.champLevel || 1;
  if (h && h.blueUntil > now) c.itemBonusAbilityHaste += _riftStepValue(RIFT_BUFF_DATA.blue.haByLevel, lv);
  if (h && h.baron && h.baron.until > now) { c.itemBonusAD += h.baron.ad; c.itemBonusAP += h.baron.ap; }
  const t = riftState.teams[riftTeamOf(c)];
  if (!t) return;
  const n = (el) => t.drakes.filter((x) => x === el).length;
  const D = RIFT_BUFF_DATA.drake;
  const base = (c.championId && typeof computeChampionStats === 'function') ? computeChampionStats(c.championId, lv) : null;
  if (n('fire')) {
    const k = D.fire.adApPct * n('fire');
    const totalAd = ((base && base.attackDamage) || 0) + (c.itemBonusAD || 0) + (c.bonusAD || 0) + (c.runeAD || 0);
    c.itemBonusAD += totalAd * k;
    c.itemBonusAP += ((c.itemBonusAP || 0) + (c.bonusAP || 0) + (c.runeAP || 0)) * k;
  }
  if (n('earth')) {
    const k = D.earth.armorMrPct * n('earth');
    c.itemBonusArmor += (((base && base.armor) || 0) + (c.itemBonusArmor || 0)) * k;
    c.itemBonusMr += (((base && base.magicResist) || 0) + (c.itemBonusMr || 0)) * k;
  }
  if (n('air')) c.itemSlowResistPercent = 1 - (1 - (c.itemSlowResistPercent || 0)) * (1 - D.air.slowResist * n('air'));
  if (n('hextech')) { c.itemBonusAbilityHaste += D.hextech.ah * n('hextech'); c.itemBonusAttackSpeedPercent += D.hextech.asPct * n('hextech'); }
  if (n('chemtech')) {
    c.itemTenacityPercent = 1 - (1 - (c.itemTenacityPercent || 0)) * (1 - D.chemtech.tenacity * n('chemtech'));
    c.itemHealingReceivedBonusPercent = (c.itemHealingReceivedBonusPercent || 0) + D.chemtech.healShieldPower * n('chemtech');
    c.itemShieldReceivedBonusPercent = (c.itemShieldReceivedBonusPercent || 0) + D.chemtech.healShieldPower * n('chemtech');
  }
  if (t.soul === 'air') c.itemBonusMoveSpeedPercent += RIFT_BUFF_DATA.soul.air.msPct;
}

// ---------------- 적중·피해 훅 ----------------
function riftOnBasicAttackHit(c, target) {
  if (!c || !target || !c._rift || target.isStructure || target.isTurret || !riftState) return;
  const now = riftNow(), h = c._rift, B = RIFT_BUFF_DATA.red;
  if (h.redUntil > now && target.hp > 0) {
    const lv = c.champLevel || 1;
    const slow = _riftStepValue(B.slowByLevel, lv) * (_riftIsRanged(c) ? 0.5 : 1);
    if (typeof applyStatus === 'function') applyStatus(target, { id: 'riftRedSlow', type: 'SLOW', duration: B.slowSec, value: slow, source: c });
    const total = B.burnBase + B.burnPerLevel * Math.max(0, lv - B.burnFromLevel + 1);
    // 첫 번째는 바로, 나머지는 1초마다(위키 - 3번)
    riftState.burns = riftState.burns.filter((b) => !(b.target === target && b.kind === 'red' && b.src === c));
    _riftDeal(c, target, total / B.burnTicks, DAMAGE_TYPE.TRUE, { isStatusTick: true });
    riftState.burns.push({ kind: 'red', src: c, target, per: total / B.burnTicks, at: [now + 1, now + 2] });
  }
}
function riftOnDamageDealt(c, target, finalDmg, damageType, meta) {
  if (_riftDealing || !c || !target || !_riftIsChamp(c) || !riftState || !(finalDmg > 0)) return;
  if (target.team && target.team === c.team) return;
  const now = riftNow(), nowMs = performance.now();
  c._riftLastDealtAt = nowMs;
  const h = c._rift, t = riftState.teams[riftTeamOf(c)];
  const S = RIFT_BUFF_DATA.soul;
  // 장로: 화상 + 처형
  if (h && h.elderUntil > now && t && target.hp >= 0) {
    const B = RIFT_BUFF_DATA.elder;
    riftState.burns = riftState.burns.filter((b) => !(b.target === target && b.kind === 'elder'));
    const per = (t.elderBurnTotal || B.burnMin) / 3;
    riftState.burns.push({ kind: 'elder', src: c, target, per, at: B.tickAt.map((x) => now + x) });
    if (typeof epicVfxElderBurn === 'function') epicVfxElderBurn(target); // 257차: 원작 SRX_Elder_Drake_Burn
    if (target.isChampion && target.hp > 0 && target.hp < target.maxHp * B.executePct && !(target._riftExecLockUntil > now)) {
      target._riftExecLockUntil = now + B.executeLockoutSec;
      _riftPendingExec.push({ src: c, target, at: now + B.executeDelaySec });
    }
  }
  if (!t || !t.soul || meta && meta.isStatusTick) return;
  if (t.soul === 'fire' && !(h && h.fireCdUntil > now)) {
    _riftHolder(c).fireCdUntil = now + S.fire.cdSec;
    const raw = S.fire.base + S.fire.bonusAd * _riftBonusAd(c) + S.fire.ap * _riftAp(c) + S.fire.bonusHp * _riftBonusHp(c);
    const type = typeof runeAdaptiveIsAP === 'function' && runeAdaptiveIsAP(c) ? DAMAGE_TYPE.MAGICAL : DAMAGE_TYPE.PHYSICAL;
    const tp = typeof getWorldPosition === 'function' ? getWorldPosition(target) : null;
    const foes = tp ? _riftEnemiesNear(c, tp, S.fire.radius) : [];
    for (const e of new Set([target, ...(foes || [])])) _riftDeal(c, e, raw, type);
  } else if (t.soul === 'water') {
    const k = target.isChampion ? 1 : S.water.nonChampMult;
    const hh = _riftHolder(c);
    hh.waterSoulPool = (S.water.heal + S.water.bonusAd * _riftBonusAd(c) + S.water.ap * _riftAp(c) + S.water.bonusHp * _riftBonusHp(c)) * k;
    hh.waterManaPool = (S.water.mana + S.water.maxManaPct * (c.maxMp || 0)) * k;
    hh.waterUntil = now + S.water.overSec;
  } else if (t.soul === 'hextech' && !(h && h.hexCdUntil > now)) {
    _riftHolder(c).hexCdUntil = now + S.hextech.cdSec;
    const lv = Math.max(1, Math.min(18, c.champLevel || 1));
    const dmg = S.hextech.dmgMin + (S.hextech.dmgMax - S.hextech.dmgMin) * (lv - 1) / 17;
    const tp = typeof getWorldPosition === 'function' ? getWorldPosition(target) : null;
    const near = tp ? _riftEnemiesNear(c, tp, S.hextech.chainRadius).filter((e) => e !== target).slice(0, S.hextech.chain) : [];
    for (const e of [target, ...near]) {
      _riftDeal(c, e, dmg, DAMAGE_TYPE.TRUE);
      if (typeof applyStatus === 'function') applyStatus(e, { id: 'riftHexSoulSlow', type: 'SLOW', duration: S.hextech.slowSec, value: _riftIsRanged(e) ? S.hextech.slowRanged : S.hextech.slowMelee, decayLinear: true, source: c });
    }
  }
}
// 바람 영혼: 궁극기를 쓰면 6초 동안 이동 속도 60%(30초마다)
function riftOnUltimateCast(c) {
  if (!c || !riftState) return;
  const t = riftState.teams[riftTeamOf(c)], now = riftNow(), S = RIFT_BUFF_DATA.soul.air;
  if (!t || t.soul !== 'air') return;
  const h = _riftHolder(c);
  if (h.airRCdUntil > now) return;
  h.airRCdUntil = now + S.rCdSec;
  if (typeof applyStatus === 'function') applyStatus(c, { id: 'riftAirSoulR', type: 'MS_BUFF', duration: S.rSec, value: S.rMsPct - S.msPct, source: c });
}
// 화학공학 영혼: 체력 50% 미만이면 주는 피해 13% 증가(피해 감소는 tick에서 상태로 건다)
function riftOutgoingAmp(src) {
  if (!src || !riftState || !_riftIsChamp(src)) return 0;
  const t = riftState.teams[riftTeamOf(src)], S = RIFT_BUFF_DATA.soul.chemtech;
  return t && t.soul === 'chemtech' && src.hp < src.maxHp * S.belowPct ? S.ampPct : 0;
}
// 공허의 손길: 구조물에 (부가 피해가 아닌) 피해를 주면 4초 화상
function riftOnStructureDamaged(src, structure, result) {
  if (_riftDealing || !src || !structure || !riftState || !_riftIsChamp(src)) return;
  if (result && result.isItemEffect && !result.isBasicAttack) return;
  const t = riftState.teams[riftTeamOf(src)];
  if (!t || !t.voidStacks) return;
  const V = RIFT_BUFF_DATA.voidTouch;
  const per = V.perTickMelee[t.voidStacks] * (_riftIsRanged(src) ? 0.5 : 1);
  const now = riftNow();
  const ex = riftState.structBurns.find((b) => b.target === structure && b.src === src);
  if (ex) { ex.until = now + V.durationSec; ex.per = per; return; }
  riftState.structBurns.push({ src, target: structure, per, next: now + V.tickSec, until: now + V.durationSec });
}

// ---------------- 신속의 성소(바위게) ----------------
function riftSpawnShrine(u, killer) {
  if (!riftState) riftReset();
  const B = RIFT_BUFF_DATA.shrine;
  const pos = u.mesh ? u.mesh.position.clone() : null;
  if (!pos) return;
  const team = killer ? riftTeamOf(killer) : null;
  const sh = { pos, team, until: riftNow() + B.durationSec, mesh: null, ward: null, ring: null };
  // 272차: 원작 성소(Sru_CrabWard - 원작 동작)와 원작 시야 고리 이펙트. 이펙트 정의를 못 읽으면 단순한 고리로 대신한다.
  if (typeof document !== 'undefined' && typeof epicShrineCreate === 'function') sh.ward = epicShrineCreate(pos, u.body ? u.body.rotation.y : 0);
  _riftShrineRing(sh);
  if (team && typeof visionSystem !== 'undefined' && visionSystem && typeof visionSystem.grantVision === 'function') visionSystem.grantVision(pos, B.sight, B.durationSec, team);
  riftState.shrines.push(sh);
}
function _riftShrineAlly(sh) { const me = typeof controller !== 'undefined' ? controller : null; return !sh.team || !me || sh.team === riftTeamOf(me); }
function _riftShrineRing(sh) {
  if (sh.ring || sh.mesh) return;
  if (sh.ward && typeof epicVfxShrineRing === 'function') { sh.ring = epicVfxShrineRing(sh.ward, sh.pos, _riftShrineAlly(sh)); if (sh.ring) return; }
  const failed = typeof _epicVfxState === 'undefined' || !_epicVfxState.sru_crab || _epicVfxState.sru_crab.state === 'failed';
  if (!sh.ward || failed) _riftShrineFallbackRing(sh);
}
function _riftShrineFallbackRing(sh) {
  const B = RIFT_BUFF_DATA.shrine, pos = sh.pos;
  if (typeof THREE !== 'undefined' && typeof scene !== 'undefined' && scene && typeof document !== 'undefined') {
    const r = lolRangeToWorld(B.radius);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.96, r, 64), new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.05, pos.z);
    ring.renderOrder = 2;
    scene.add(ring); sh.mesh = ring;
  }
}
function _riftShrineEnd(sh) {
  if (sh.mesh && sh.mesh.parent) sh.mesh.parent.remove(sh.mesh);
  if (sh.ring) { sh.ring.stop(false); sh.ring = null; }
  if (sh.ward && typeof epicShrineEnd === 'function') epicShrineEnd(sh.ward);
}

// ---------------- 매 프레임 ----------------
function riftTick(dt) {
  if (!riftActive()) return;
  if (!riftState) riftReset();
  const now = riftNow(), nowMs = performance.now();
  // 화상(붉은 문장·장로)
  if (riftState.burns.length) {
    const keep = [];
    for (const b of riftState.burns) {
      while (b.at.length && now >= b.at[0]) { b.at.shift(); if (b.target && b.target.hp > 0) _riftDeal(b.src, b.target, b.per, DAMAGE_TYPE.TRUE, { isStatusTick: true }); }
      if (b.at.length && b.target && b.target.hp > 0) keep.push(b);
    }
    riftState.burns = keep;
  }
  // 장로 처형
  for (let i = _riftPendingExec.length - 1; i >= 0; i--) {
    const e = _riftPendingExec[i];
    if (now < e.at) continue;
    _riftPendingExec.splice(i, 1);
    if (e.target && e.target.hp > 0 && !e.target.isInvulnerable) _riftDeal(e.src, e.target, e.target.hp + (e.target.shield || 0) + 1, DAMAGE_TYPE.TRUE);
  }
  // 공허의 손길 구조물 화상
  if (riftState.structBurns.length) {
    riftState.structBurns = riftState.structBurns.filter((b) => {
      while (now >= b.next && b.next <= b.until) { b.next += RIFT_BUFF_DATA.voidTouch.tickSec; if (b.target && b.target.hp > 0) _riftDeal(b.src, b.target, b.per, DAMAGE_TYPE.TRUE); }
      return now < b.until && b.target && b.target.hp > 0;
    });
  }
  // 신속의 성소
  if (riftState.shrines.length) {
    const B = RIFT_BUFF_DATA.shrine, rW = lolRangeToWorld(B.radius);
    riftState.shrines = riftState.shrines.filter((s) => {
      // 272차: 끝난 성소는 원작 땅속으로 들어가기(Crab_Burrow)가 끝날 때까지 동작만 돌린다
      if (s.ended) return !!s.ward && typeof epicShrineTick === 'function' && !epicShrineTick(s.ward, dt);
      if (now >= s.until) { s.ended = true; _riftShrineEnd(s); return !!s.ward; }
      if (s.ward && typeof epicShrineTick === 'function') epicShrineTick(s.ward, dt);
      _riftShrineRing(s);
      for (const c of _riftChampions()) {
        if (!_riftAlive(c) || (s.team && riftTeamOf(c) !== s.team)) continue;
        const p = typeof getWorldPosition === 'function' ? getWorldPosition(c) : (c.root && c.root.position);
        if (!p || Math.hypot(p.x - s.pos.x, p.z - s.pos.z) > rW) continue;
        if ((nowMs - (c._riftLastDealtAt || -1e12)) / 1000 < B.damageQuietSec) continue;
        if (typeof applyStatus === 'function') applyStatus(c, { id: 'riftSpeedShrine', type: 'MS_BUFF', duration: B.msSec, value: B.msPct, source: c });
        if (s.ward && typeof epicVfxShrineSpeed === 'function') epicVfxShrineSpeed(s.ward, c, B.msSec); // 272차: 원작 속도 버프 이펙트
      }
      return true;
    });
  }
  // 챔피언별 버프 만료·회복(0.5초 간격 - 원작 틱)
  riftState.tickAcc += dt;
  const doTick = riftState.tickAcc >= 0.5;
  if (doTick) riftState.tickAcc -= 0.5;
  for (const c of _riftChampions()) {
    if (typeof epicVfxShrineSpeedTick === 'function') epicVfxShrineSpeedTick(c); // 272차
    const h = c._rift, t = riftState.teams[riftTeamOf(c)];
    if (h) {
      let changed = false;
      if (h.blueUntil && h.blueUntil <= now) { h.blueUntil = 0; changed = true; }
      if (h.redUntil && h.redUntil <= now) { h.redUntil = 0; changed = true; }
      if (h.baron && h.baron.until <= now) { h.baron = null; changed = true; }
      if (changed) _riftRecompute(c);
    }
    if (!_riftAlive(c)) continue;
    const S = RIFT_BUFF_DATA.soul;
    if (h && h.waterUntil > now && (h.waterSoulPool > 0 || h.waterManaPool > 0)) {
      const left = h.waterUntil - now, f = Math.min(1, dt / Math.max(dt, left));
      const hp = h.waterSoulPool * f, mp = h.waterManaPool * f;
      h.waterSoulPool -= hp; h.waterManaPool -= mp;
      _riftHeal(c, hp);
      if ((c.maxMp || 0) > 0) c.mp = Math.min(c.maxMp, (c.mp || 0) + mp);
    }
    if (t && t.soul === 'chemtech' && c.hp < c.maxHp * S.chemtech.belowPct && typeof applyStatus === 'function') applyStatus(c, { id: 'riftChemSoul', type: 'DAMAGE_REDUCTION', duration: 0.6, value: S.chemtech.drPct, source: c });
    if (t && t.soul === 'earth' && typeof addShield === 'function') {
      const list = typeof _shieldHost === 'function' ? _shieldHost(c) : null;
      const has = list && list.some((e) => e.id === 'riftEarthSoul' && e.amount > 0);
      const last = Math.max((c.passiveState && c.passiveState.lastDamageTakenAt) || 0, 0);
      if (!has && (nowMs - last) / 1000 >= S.earth.idleSec) {
        const amt = S.earth.base + S.earth.bonusAd * _riftBonusAd(c) + S.earth.ap * _riftAp(c) + S.earth.bonusHp * _riftBonusHp(c);
        addShield(c, 'riftEarthSoul', amt * (typeof getShieldReceivedMultiplier === 'function' ? getShieldReceivedMultiplier(c) : 1), null);
      }
    }
    if (!doTick) continue;
    const ooc = _riftOutOfCombat(c, nowMs);
    if (h && h.blueUntil > now && (c.maxMp || 0) > 0) {
      const B = RIFT_BUFF_DATA.blue;
      c.mp = Math.min(c.maxMp, (c.mp || 0) + (c.maxMp * B.manaPctPer5 + B.manaFlatPer5) / 10);
    }
    if (h && h.redUntil > now && ooc && c.hp < c.maxHp) _riftHeal(c, c.maxHp * _riftStepValue(RIFT_BUFF_DATA.red.regenByLevel, c.champLevel || 1) / 10);
    if (t) {
      const water = t.drakes.filter((x) => x === 'water').length;
      if (water && c.hp < c.maxHp) _riftHeal(c, (c.maxHp - c.hp) * RIFT_BUFF_DATA.drake.water.missingHpPctPer5 * water / 10);
      const air = t.drakes.filter((x) => x === 'air').length;
      if (air && ooc && typeof applyStatus === 'function') applyStatus(c, { id: 'riftCloudDrake', type: 'MS_BUFF', duration: 0.6, value: RIFT_BUFF_DATA.drake.air.oocMsPct * air, source: c });
    }
  }
  if (typeof updateRiftObjectivesUI === 'function') updateRiftObjectivesUI();
}

// 버프 바(status_indicator_system.js) 항목
function riftStatusEntries(c, nowMs) {
  const out = [];
  if (!c || !riftState) return out;
  const now = riftNow(), h = c._rift, t = riftState.teams[riftTeamOf(c)];
  if (h && h.blueUntil > now) out.push({ key: 'riftBlue', label: '푸른', remain: h.blueUntil - now, total: RIFT_BUFF_DATA.blue.durationSec, color: '#6fb6ff' });
  if (h && h.redUntil > now) out.push({ key: 'riftRed', label: '붉은', remain: h.redUntil - now, total: RIFT_BUFF_DATA.red.durationSec, color: '#ff6a4a' });
  if (h && h.baron && h.baron.until > now) out.push({ key: 'riftBaron', label: '남작', remain: h.baron.until - now, total: RIFT_BUFF_DATA.baron.durationSec, color: '#b07cff' });
  if (h && h.elderUntil > now) out.push({ key: 'riftElder', label: '장로', remain: h.elderUntil - now, total: RIFT_BUFF_DATA.elder.durationSec, color: '#9fe8ff' });
  if (t) {
    for (const el of RIFT_DRAGON_ELEMENTS) { const n = t.drakes.filter((x) => x === el).length; if (n) out.push({ key: 'riftDrake_' + el, label: RIFT_ELEMENT_KO[el].slice(0, 2), stacks: n, color: '#ffd36b' }); }
    if (t.soul) out.push({ key: 'riftSoul', label: '영혼', ready: true, color: '#ffd36b' });
    if (t.voidStacks) out.push({ key: 'riftVoid', label: '공허', stacks: t.voidStacks, max: 3, ready: t.voidStacks >= 3, color: '#c58cff' });
  }
  void nowMs;
  return out;
}

// 화면 위쪽 목표 표시(원작 점수판의 드래곤 칸처럼 팀 드래곤·다음 에픽 시각)
let _riftUiSig = '';
function updateRiftObjectivesUI() {
  if (typeof document === 'undefined' || !riftState) return;
  let el = document.getElementById('riftObjectives');
  if (!el) {
    el = document.createElement('div'); el.id = 'riftObjectives';
    el.style.cssText = 'position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:12;pointer-events:none;font:12px sans-serif;color:#e8eef4;background:rgba(10,16,24,.72);border:1px solid #3a4652;border-radius:4px;padding:2px 10px;white-space:nowrap';
    document.body.appendChild(el);
  }
  const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const gt = riftNow();
  const parts = [];
  for (const [team, name, col] of [['BLUE', '파랑', '#6fb6ff'], ['RED', '빨강', '#ff6a4a']]) {
    const t = riftState.teams[team];
    const drakes = t ? t.drakes.map((e) => RIFT_ELEMENT_KO[e][0]).join('') : '';
    parts.push(`<span style="color:${col}">${name} 드래곤 ${drakes || '-'}${t && t.soul ? '(영혼)' : ''}${t && t.voidStacks ? ` 유충 ${t.voidStacks}` : ''}</span>`);
  }
  if (typeof jungleCamps !== 'undefined') {
    for (const c of jungleCamps) {
      if (!c.def.epic) continue;
      const alive = typeof jungleUnitsOf === 'function' && jungleUnitsOf(c).length > 0;
      const label = c.def.epic === 'dragon' ? (riftState.elderPhase ? '장로' : '드래곤') : c.def.name;
      if (alive) parts.push(`${label} 등장`);
      else if (isFinite(c.nextSpawnAt) && c.nextSpawnAt > gt && riftCampCanSpawn(c, c.nextSpawnAt)) parts.push(`${label} ${fmt(c.nextSpawnAt - gt)}`);
    }
  }
  const sig = parts.join(' · ');
  if (sig !== _riftUiSig) { el.innerHTML = sig; _riftUiSig = sig; }
}
function riftClear() {
  if (riftState) for (const s of riftState.shrines) { _riftShrineEnd(s); if (s.ward && typeof _epicShrineRemove === 'function') _epicShrineRemove(s.ward); }
  riftReset();
  if (typeof document !== 'undefined') { const el = document.getElementById('riftObjectives'); if (el) el.remove(); _riftUiSig = ''; }
}
