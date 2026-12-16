// 253차: 협곡 시스템(문장·드래곤·영혼·장로·바론·공허 유충·신속의 성소·강타)을 node에서 점검한다.
// 수치는 위키 Template:Buff_data_* / Module:SpellData(게임 데이터에서 옮긴 값).
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const root = path.join(__dirname, '..');
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

let gameSec = 0, nowMs = 0;
const dealt = [], statuses = [];
const ctx = {
  console, Math, JSON, Object, Array, Set, Map, Infinity, isFinite, String, DataView, Uint16Array, Uint32Array,
  performance: { now: () => nowMs },
  DAMAGE_TYPE: { PHYSICAL: 'PHYSICAL', MAGICAL: 'MAGICAL', TRUE: 'TRUE' },
  PLAYER_TEAM: 'BLUE',
  getTurretGameTimeSec: () => gameSec,
  GAME_MAP_ID: 'sr', srLolToWorld: ([x, z]) => ({ x: x / 100, z: z / 100 }),
  lolRangeToWorld: (x) => x / 100,
  applyDamage: (t, r) => { dealt.push({ t, r }); t.hp -= r.rawDamage; return r.rawDamage; },
  applyStatus: (t, e) => { statuses.push({ t, e }); },
  recomputeItemStats: (c) => { c.itemBonusAD = 0; c.itemBonusAP = 0; c.itemBonusAbilityHaste = 0; c.itemBonusArmor = 0; c.itemBonusMr = 0; c.itemBonusAttackSpeedPercent = 0; c.itemBonusMoveSpeedPercent = 0; c.itemSlowResistPercent = 0; c.itemTenacityPercent = 0; ctx.riftApplyStats(c); },
  computeChampionStats: () => ({ attackDamage: 100, armor: 50, magicResist: 40 }),
  _itemIsRanged: (c) => !!c.ranged,
};
vm.createContext(ctx);
const src = (f) => fs.readFileSync(path.join(root, f), 'utf8');
vm.runInContext(src('src/world/jungle_system.js') + '\n' + src('src/world/rift_systems.js') + '\nthis.riftApplyStats = riftApplyStats; this.R = () => riftState;', ctx);
const champs = [];
ctx.listChampionUnits = () => champs;
const mk = (team, id, extra = {}) => { const c = { championId: id, isChampion: true, team, hp: 1000, maxHp: 1000, mp: 0, maxMp: 500, champLevel: 1, state: 'IDLE', passiveState: { lastDamageTakenAt: 0 }, ...extra }; champs.push(c); ctx.recomputeItemStats(c); return c; };
const blue1 = mk('BLUE', 'garen'), blue2 = mk('BLUE', 'ashe', { ranged: true }), red1 = mk('RED', 'darius');
const D = vm.runInContext('JUNGLE_UNIT_DATA', ctx);
const kill = (kind, killer) => vm.runInContext('riftOnMonsterKilled', ctx)({ kind, mesh: null }, killer);

// 1. 드래곤 원소 순서: 서로 다른 둘 → 세 번째가 협곡 원소 → 그 뒤로 고정
vm.runInContext('riftReset()', ctx);
let seq = [0.1, 0.5, 0.9, 0.3, 0.7];
const pick = () => vm.runInContext('riftPickNextDragon', ctx)(() => seq.shift() ?? 0.2);
const e1 = pick(), e2 = pick(), e3 = pick(), e4 = pick();
assert(e1 !== e2 && e3 !== e1 && e3 !== e2, `처음 세 드래곤 원소가 모두 다르다(${e1}, ${e2}, ${e3})`);
assert(ctx.R().riftElement === e3 && e4 === e3, '세 번째 원소가 협곡 원소가 되고 그 뒤로 같은 원소');

// 2. 드래곤 중첩·영혼·장로 전환
vm.runInContext('riftReset()', ctx);
ctx.R().riftElement = 'fire';
kill('sru_dragon_fire', blue1); kill('sru_dragon_fire', blue2);
ctx.recomputeItemStats(blue1);
assert(near(blue1.itemBonusAD, 100 * 0.06), '화염 드래곤 2중첩: 공격력 6%(중첩당 3%)');
kill('sru_dragon_earth', blue1);
ctx.recomputeItemStats(blue1);
assert(near(blue1.itemBonusArmor, 50 * 0.05) && near(blue1.itemBonusMr, 40 * 0.05), '대지 드래곤: 방어력·마법 저항력 5%');
const camp = { def: vm.runInContext('SR_JUNGLE_CAMPS', ctx).find((c) => c.id === 'dragon') };
assert(vm.runInContext('riftCampRespawnSec', ctx)(camp) === 300, '영혼 전 드래곤 재생성 5:00');
kill('sru_dragon_water', blue2);
assert(ctx.R().teams.BLUE.soul === 'fire' && ctx.R().elderPhase, '4번째 드래곤 → 협곡 원소(화염) 영혼, 장로 단계');
assert(vm.runInContext('riftCampRespawnSec', ctx)(camp) === 360 && vm.runInContext('riftCampUnits', ctx)(camp)[0][0] === 'sru_dragon_elder', '장로 드래곤 6:00 재생성');
assert(!ctx.R().teams.RED || ctx.R().teams.RED.drakes.length === 0, '빨강 팀은 드래곤 버프 없음');

// 3. 푸른 문장: 스킬 가속 10/15/20(1/6/11레벨), 5초마다 마나 5% + 25
vm.runInContext('riftReset()', ctx);
vm.runInContext('riftGiveCrest', ctx)(blue1, 'blue');
assert(blue1.itemBonusAbilityHaste === 10, '푸른 문장 1레벨 스킬 가속 10');
blue1.champLevel = 11; ctx.recomputeItemStats(blue1);
assert(blue1.itemBonusAbilityHaste === 20, '11레벨 스킬 가속 20');
blue1.mp = 0; nowMs = 60000;
for (let i = 0; i < 10; i++) { gameSec += 0.5; vm.runInContext('riftTick', ctx)(0.5); }
assert(near(blue1.mp, 500 * 0.05 + 25), '5초 동안 마나 50 회복(최대 마나 5% + 25)');

// 4. 붉은 문장: 둔화(원거리 절반)·화상 3번(15 → 1레벨)·바로 첫 번째
vm.runInContext('riftGiveCrest', ctx)(blue2, 'red');
const tgt = { hp: 1000, maxHp: 1000, team: 'RED' };
dealt.length = 0; statuses.length = 0;
vm.runInContext('riftOnBasicAttackHit', ctx)(blue2, tgt);
assert(statuses[0].e.type === 'SLOW' && near(statuses[0].e.value, 0.05) && statuses[0].e.duration === 3, '원거리 붉은 문장 둔화 5%(근접 10%의 절반) 3초');
assert(dealt.length === 1 && near(dealt[0].r.rawDamage, 5) && dealt[0].r.damageType === 'TRUE', '화상 첫 번째 5(총 15 ÷ 3) 고정 피해 즉시');
gameSec += 2.1; vm.runInContext('riftTick', ctx)(0.1);
assert(dealt.length === 3, '화상 나머지 두 번(1초마다)');
blue2.champLevel = 18;
assert(near(vm.runInContext('RIFT_BUFF_DATA.red.burnBase + RIFT_BUFF_DATA.red.burnPerLevel * Math.max(0, 18 - RIFT_BUFF_DATA.red.burnFromLevel + 1)', ctx), 54), '18레벨 화상 총 54');

// 5. 처치하면 문장이 넘어가고 시간이 새로 찬다
red1._lastDamageSource = undefined;
blue2._lastDamageSource = red1; gameSec += 50;
vm.runInContext('riftOnChampionDeath', ctx)(blue2);
assert(!(blue2._rift.redUntil > gameSec) && near(red1._rift.redUntil, gameSec + 120), '붉은 문장이 처치한 적에게 넘어가 120초로 새로 참');

// 6. 내셔 남작의 손길: 처치 시각 공격력/주문력(20분 12/20 … 30분 26/43 … 40분 48/80)
vm.runInContext('riftReset()', ctx);
blue2.hp = 1000;
gameSec = 30 * 60; kill('sru_baron', blue1);
assert(blue1._rift.baron.ad === 26 && blue1._rift.baron.ap === 43 && blue2._rift.baron.ad === 26, '30분 바론: 팀 전체 공격력 26·주문력 43');
gameSec = 21 * 60; kill('sru_baron', red1);
assert(near(red1._rift.baron.ad, 13) && near(red1._rift.baron.ap, 21.5), '21분 바론: 12→14 사이 13, 20→23 사이 21.5');
gameSec = 50 * 60; kill('sru_baron', red1);
assert(red1._rift.baron.ad === 48 && red1._rift.baron.ap === 80, '40분 넘어도 48/80에서 멈춤');
gameSec = 50 * 60 + 181; vm.runInContext('riftTick', ctx)(0.1);
assert(red1._rift.baron === null, '180초 뒤 끝');

// 7. 장로: 25분 75 → 45분 225 화상(3번), 20% 미만 챔피언 0.5초 뒤 처형
vm.runInContext('riftReset()', ctx);
gameSec = 25 * 60; kill('sru_dragon_elder', blue1);
assert(ctx.R().teams.BLUE.elderBurnTotal === 75, '25분 장로 화상 75');
gameSec = 45 * 60; kill('sru_dragon_elder', blue1);
assert(ctx.R().teams.BLUE.elderBurnTotal === 225, '45분 장로 화상 225');
const victim = { isChampion: true, team: 'RED', hp: 150, maxHp: 1000 };
dealt.length = 0;
vm.runInContext('riftOnDamageDealt', ctx)(blue1, victim, 10, 'PHYSICAL', {});
gameSec += 0.3; vm.runInContext('riftTick', ctx)(0.1);
assert(dealt.length === 1 && near(dealt[0].r.rawDamage, 75), '0.25초에 화상 첫 번째 75(225 ÷ 3)');
gameSec += 0.3; vm.runInContext('riftTick', ctx)(0.1);
assert(victim.hp <= 0, '체력 20% 미만 → 0.5초 뒤 처형');

// 8. 공허의 손길: 구조물 화상 0.5초마다 근접 4/12/16, 원거리 절반, 4초
vm.runInContext('riftReset()', ctx);
kill('sru_horde', blue1); kill('sru_horde', blue1);
assert(ctx.R().teams.BLUE.voidStacks === 2, '유충 2마리 → 공허의 손길 2중첩');
const tower = { isStructure: true, isTurret: true, team: 'RED', hp: 5000, maxHp: 5000 };
dealt.length = 0; gameSec = 600;
vm.runInContext('riftOnStructureDamaged', ctx)(blue1, tower, { isBasicAttack: true });
for (let i = 0; i < 10; i++) { gameSec += 0.5; vm.runInContext('riftTick', ctx)(0.5); }
assert(dealt.length === 8 && dealt.every((x) => x.r.rawDamage === 12), '2중첩 근접: 4초 동안 0.5초마다 12 × 8번');
kill('sru_horde', blue1); kill('sru_horde', blue1);
assert(ctx.R().teams.BLUE.voidStacks === 3, '최대 3중첩');

// 9. 강타: 원작 수치와 충전
const sctx = { console, Math, performance: { now: () => nowMs }, Infinity, document: { getElementById: () => null, addEventListener: () => {}, readyState: 'complete', createElement: () => ({ style: {}, appendChild() {}, addEventListener() {} }), body: { appendChild() {} } }, window: { addEventListener: () => {} } };
vm.createContext(sctx);
vm.runInContext(src('src/core/summoner_spells.js') + '\nthis.SD = SUMMONER_SPELL_DATA; this.ORDER = SUMMONER_SPELL_ORDER; this.charges = _smiteCharges; this.valid = _smiteValidTarget;', sctx);
const sm = sctx.SD.smite;
assert(sm.damage === 600 && sm.petDamage === 40 && sm.range === 500 && sm.cooldown === 15 && sm.maxCharges === 2 && sm.rechargeSec === 90, '강타 600(소환수 40)·사거리 500·재사용 15초·충전 2회 90초');
assert(sctx.ORDER.includes('smite') && fs.existsSync(path.join(root, 'assets/spells/smite.png')), '강타 주문 목록·아이콘(원작 summoner_smite.png)');
nowMs = 0; const slot = { id: 'smite', readyAt: 0 };
assert(sctx.charges(slot, 0) === 1, '처음 1회 충전');
nowMs = 90000; assert(sctx.charges(slot, 90000) === 2 && slot.rechargeAt === Infinity, '90초 뒤 2회(최대면 충전 멈춤)');
const me = { team: 'BLUE' };
assert(sctx.valid(me, { isJungleMonster: true, isLargeMonster: true, hp: 10 }) && !sctx.valid(me, { isJungleMonster: true, isLargeMonster: false, hp: 10 }), '대형 몬스터 O, 소형 몬스터 X');
assert(sctx.valid(me, { isMinion: true, team: 'RED', hp: 10 }) && !sctx.valid(me, { isMinion: true, team: 'BLUE', hp: 10 }) && !sctx.valid(me, { isChampion: true, team: 'RED', hp: 10 }), '적 미니언 O, 아군 미니언·챔피언 X');
for (const f of ['global_ss_smite_damagebeam', 'global_ss_smite_damagebase', 'global_ss_smite_4x4_embers']) assert(fs.existsSync(path.join(root, 'assets/lolvfx/assets/summoner', f + '.png')), `강타 원작 텍스처 ${f}`);
assert(D.sru_blue.buff === 'blue' && D.sru_red.buff === 'red' && D.sru_baron.epic === 'baron', '문장 몬스터·에픽 표시');
console.log(`rift_systems_test: ${pass} passed`);
