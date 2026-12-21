// 스킬 조준(skill_aim_system.js) 순수 계산 테스트 - 브라우저 없이 computeSkillAim / skillAimIsInstant만 검증한다.
// 조준 모양·폭·사거리가 각 스킬의 실제 판정 코드와 같은 값을 쓰는지, 지점 스킬이 사거리 밖 커서를 최대 사거리로
// 당기는지, 재시전처럼 조준 없이 나가는 상태를 즉시 시전으로 보는지 확인한다.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');

let pass = 0;
function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
  else { pass++; console.log('ok:', msg); }
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

class Vec3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  clone() { return new Vec3(this.x, this.y, this.z); }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  applyQuaternion() { return this; }
  setY(y) { this.y = y; return this; }
  normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; return this.multiplyScalar(1 / l); }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
}
let now = 1000;
const ctx = vm.createContext({ console, performance: { now: () => now }, THREE: { Vector3: Vec3, MathUtils: { degToRad: (d) => d * Math.PI / 180 } }, localStorage: { getItem: () => null, setItem() {} } });
const src = ['src/core/00_global_constants.js', 'src/champions/champion_data.js', 'src/rendering/skill_aim_system.js']
  .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
vm.runInContext(src + '\nthis.CD = CHAMPION_DATA; this.computeSkillAim = computeSkillAim; this.skillAimIsInstant = skillAimIsInstant; this.SKILL_AIM = SKILL_AIM; this.skillAimHolds = skillAimHolds; this.W = lolRangeToWorld; this.BASE_UNIT = BASE_UNIT;', ctx);
const { CD, computeSkillAim, skillAimIsInstant, SKILL_AIM, W, skillAimHolds } = ctx;

function champ(id, extra = {}) {
  return Object.assign({ championId: id, root: { position: new Vec3(0, 0, 0), quaternion: {} }, skillLevels: { Q: 1, W: 1, E: 1, R: 1 },
    collisionRadius: W(65), _champData: () => CD[id] }, extra);
}
const at = (lol) => new Vec3(0, 0, W(lol)); // 커서: 정면(+z)으로 lol 만큼

// 1) 모든 챔피언·슬롯에 조준 정의가 있고, 조준형은 NaN 없이 계산된다.
for (const id of Object.keys(CD)) {
  for (const slot of ['Q', 'W', 'E', 'R']) {
    const spec = SKILL_AIM[id] && SKILL_AIM[id][slot];
    assert(!!spec, `${id} ${slot} 조준 정의 있음`);
    if (!spec || spec.type === 'instant') continue;
    const aim = computeSkillAim(champ(id, { _varus: { qCharge: { startedAt: now - 500 } } }), slot, at(300));
    const nums = [aim.rangeWorld, ...(aim.segments || []).flatMap((s) => [s.len, s.width]), aim.radiusWorld, aim.angleDeg].filter((v) => v !== undefined);
    assert(aim && nums.every((v) => Number.isFinite(v) && v >= 0), `${id} ${slot} 조준 값이 유한한 수`);
  }
}

// 2) 고정 길이 직선: 이즈리얼 Q는 커서 거리와 무관하게 1200 길이, 폭 120(판정 findFirstInLine 반폭 60).
{
  const a = computeSkillAim(champ('ezreal'), 'Q', at(300));
  assert(a.type === 'line' && near(a.segments[0].len, W(1200)) && near(a.segments[0].width, W(120)), '이즈리얼 Q 직선 1200 x 120');
}
// 3) 지점 원: 초가스 Q는 사거리 밖 커서를 950으로 당긴다(판정 코드 Math.min(rawDist, range)).
{
  const far = computeSkillAim(champ('chogath'), 'Q', at(2000));
  const mid = computeSkillAim(champ('chogath'), 'Q', at(500));
  assert(near(far.center.z, W(950)) && near(far.radiusWorld, W(250)), '초가스 Q: 사거리 밖 커서는 950에, 반경 250');
  assert(near(mid.center.z, W(500)), '초가스 Q: 사거리 안 커서는 그 자리');
}
// 4) 벡스 E 반경은 거리에 비례(200 → 300).
{
  assert(near(computeSkillAim(champ('vex'), 'E', at(800)).radiusWorld, W(300)), '벡스 E: 최대 사거리에서 반경 300');
  assert(near(computeSkillAim(champ('vex'), 'E', at(400)).radiusWorld, W(250)), '벡스 E: 사거리 절반에서 반경 250');
}
// 5) 모데카이저 E: 지정 지점(700으로 당김)에서 모데카이저 쪽으로 길이 800 직사각형.
{
  const a = computeSkillAim(champ('mordekaiser'), 'E', at(1000));
  assert(near(a.segments[0].start, W(900 - 800)) && near(a.segments[0].len, W(800)) && near(a.segments[0].width, W(200)), '모데카이저 E 직사각형 (900-800 ~ 900) x 200(81차: 끝은 지정 지점 + 200)');
}
// 6) 닐라 Q: 원작처럼 커서 거리와 무관한 고정 600 직선(45차), 폭 = impactRadius(판정 반폭 impactRadius/2).
{
  assert(near(computeSkillAim(champ('nilah'), 'Q', at(300)).segments[0].len, W(600)), '닐라 Q: 커서가 가까워도 600');
  assert(near(computeSkillAim(champ('nilah'), 'Q', at(900)).segments[0].len, W(600)), '닐라 Q: 사거리 600으로 당김');
  assert(near(computeSkillAim(champ('nilah'), 'Q', at(300)).segments[0].width, W(150)), '닐라 Q: 폭 150(76차 - 원작 위키 Edge range 150)');
}
// 7) 상태에 따라 바뀌는 조준: 야스오 Q 3타(회오리) 1150 x 180, 요네 Q 강화 시 돌진 + 돌풍 구간.
{
  const y1 = computeSkillAim(champ('yasuo', { _yasuo: { qStacks: 0 } }), 'Q', at(300));
  const y3 = computeSkillAim(champ('yasuo', { _yasuo: { qStacks: 2 } }), 'Q', at(300));
  assert(near(y1.segments[0].len, W(450)) && near(y1.segments[0].width, W(80)), '야스오 Q 1·2타 450 x 80(75차: PC 위키 Edge range 450)');
  assert(near(y3.segments[0].len, W(1100)) && near(y3.segments[0].width, W(180)), '야스오 Q 3타 회오리 1100 x 180(게임 데이터 TornadoRange)');
  const yo = computeSkillAim(champ('yone', { _yone: { qStacks: 2 } }), 'Q', at(300));
  assert(yo.segments.length === 2 && near(yo.segments[0].len, W(450)) && near(yo.segments[0].width, W(200)) && near(yo.segments[1].len, W(600)) && near(yo.segments[1].width, W(160)), '요네 Q 강화: 450 x 200 + 600 x 160(120차: 돌풍 전체 1050 - 위키)');
}
// 8) 리 신 Q 폭은 데이터 width(120) - 투사체 line 판정 반폭 W(120)/2와 같다(45차).
assert(near(computeSkillAim(champ('leesin'), 'Q', at(300)).segments[0].width, W(120)), '리 신 Q 폭 = 데이터 120');
// 9) 야스오 W 바람 장막: 앞쪽 width*0.75 지점, 길이 width(1레벨 320).
{
  const a = computeSkillAim(champ('yasuo'), 'W', at(300));
  assert(near(a.wall.dist, W(350)) && near(a.wall.length, W(320)), '야스오 W: 350 지점(80차, 0.6초 뒤 도달), 길이 320');
}
// 10) 바루스 Q 충전(75차: PC 위키 895~1595): 0초 895, 0.75초 1245, 1.5초 이상 1595.
{
  const len = (ms) => computeSkillAim(champ('varus', { _varus: { qCharge: { startedAt: now - ms } } }), 'Q', at(300)).segments[0].len;
  assert(near(len(0), W(895)) && near(len(750), W(1245)) && near(len(3000), W(1595)), '바루스 Q 충전 사거리 895 → 1595 (1.5초)');
  assert(computeSkillAim(champ('varus', { _varus: { qCharge: null } }), 'Q', at(300)).charging === false, '바루스 Q 충전 아님이면 charging=false');
  // 228차: 원작 VarusQ 조준(varus.bin mTargeterDefinitions) - 사거리 원 1000 → 1600(1.5초), 최대 자리 어두운 원, 최대 길이 어두운 직선
  const q = (ms) => computeSkillAim(champ('varus', { _varus: { qCharge: { startedAt: now - ms } } }), 'Q', at(300));
  assert(near(q(0).ringWorld, W(1000)) && near(q(750).ringWorld, W(1300)) && near(q(3000).ringWorld, W(1600)), '바루스 Q: 사거리 원 1000 → 1600');
  assert(near(q(0).ringMaxWorld, W(1600)) && near(q(0).ghost.len, W(1595)), '바루스 Q: 처음부터 최대 사거리 어두운 원(1600)과 최대 길이 어두운 직선(1595)');
  const e = computeSkillAim(champ('varus'), 'E', at(2000));
  assert(SKILL_AIM.varus.E.holdAim && near(e.center.z, W(925)) && near(e.radiusWorld, W(300)), '바루스 E: 누르는 동안 조준(holdAim), 범위 원은 최대 사거리 925로 당김');
}
// 11) 즉시 시전: 자기 강화는 항상, 재시전 창은 그 동안만.
{
  assert(skillAimIsInstant(champ('garen'), 'Q') && skillAimIsInstant(champ('masteryi'), 'W'), '가렌 Q·마스터 이 W 즉시 시전');
  assert(!skillAimIsInstant(champ('garen'), 'R'), '가렌 R은 대상 조준');
  assert(skillAimIsInstant(champ('yone', { _yone: { eSpirit: {} } }), 'E') && !skillAimIsInstant(champ('yone', { _yone: { eSpirit: null } }), 'E'), '요네 E: 영혼 상태면 재시전(즉시)');
  assert(skillAimIsInstant(champ('leesin', { _leesin: { qMarkTarget: {}, qMarkExpiresAt: now + 1000, wMarkReadyUntil: 0 } }), 'Q'), '리 신 Q 2타 즉시');
  assert(!skillAimIsInstant(champ('leesin', { _leesin: { qMarkTarget: null, qMarkExpiresAt: 0, wMarkReadyUntil: 0 } }), 'Q'), '리 신 Q 1타는 조준');
}
// 12) 초가스 R 사거리는 포식 중첩에 따라 늘어난다(175 + 2.5 x 중첩).
assert(near(computeSkillAim(champ('chogath', { _chogath: { predationStacks: 4 } }), 'R', at(100)).rangeWorld, W(185)), '초가스 R 사거리 175 + 2.5x4');

// 13) 205차: 올라프 Q는 원하는 거리로 던진다 - 그리는 길이 = 실제로 떨어지는 거리(olaf.js olafQLandDistLol: 최소 425, +50, 최대 1000),
//     끝에 떨어질 때 판정 원(100). 206차: 최대 사거리 원은 띄우지 않는다
{
  const olafSrc = fs.readFileSync(path.join(ROOT, 'src/champions/olaf.js'), 'utf8');
  const fnSrc = olafSrc.match(/function olafQLandDistLol\([\s\S]*?\n\}/)[0];
  vm.runInContext(fnSrc + '\nthis.olafQLandDistLol = olafQLandDistLol;', ctx);
  const len = (lol) => computeSkillAim(champ('olaf'), 'Q', at(lol)).segments[0].len;
  assert(near(len(200), W(425)), '올라프 Q: 425보다 가까우면 425');
  assert(near(len(600), W(650)), '올라프 Q: 600을 가리키면 650(+50)');
  assert(near(len(980), W(1000)) && near(len(3000), W(1000)), '올라프 Q: 최대 1000');
  const a = computeSkillAim(champ('olaf'), 'Q', at(600));
  assert(a.type === 'lineToPoint' && near(a.segments[0].width, W(180)) && !a.showRange, '올라프 Q: 폭 180 직선, 최대 사거리(1000) 원은 없음(원작)');
  assert(near(a.center.z, W(650)) && near(a.radiusWorld, W(100)), '올라프 Q: 떨어지는 자리에 반경 100 원');
  assert(near(a.ringWorld, W(650)) && near(computeSkillAim(champ('olaf'), 'Q', at(200)).ringWorld, W(425)), '올라프 Q: 사거리 원은 지금 던질 거리(650·425)에');
  assert(!skillAimIsInstant(champ('olaf'), 'Q', true), '올라프 Q: 키를 누르면 조준 표시(즉시 시전 아님)');
}

// 229차: 지점 지정 스킬은 시전 방식과 상관없이 누르는 동안 사거리 원 + 범위, 떼면 시전. 직선 스킬샷·즉시 스킬은 아니다.
{
  const holds = [['mordekaiser', 'E'], ['lux', 'E'], ['gwen', 'E'], ['aatrox', 'E'], ['rammus', 'R'], ['olaf', 'Q'], ['chogath', 'Q'], ['vex', 'E'], ['ezreal', 'E'], ['ahri', 'R'], ['varus', 'E'], ['ashe', 'E'], ['diana', 'Q']];
  assert(holds.every(([id, s]) => skillAimHolds(SKILL_AIM[id][s], 'quick')), '지점 지정 스킬 13개(260차 다이애나 Q 포함)는 빠른 시전에서도 누르는 동안 조준(떼면 시전)');
  const all = []; for (const id in SKILL_AIM) for (const s in SKILL_AIM[id]) if (skillAimHolds(SKILL_AIM[id][s], 'quick')) all.push(id + s);
  assert(all.length === holds.length, `빠른 시전에서 누르는 동안 조준 스킬 목록(${all.join(',')})`);
  // 230차: 일반·표시기 방식에서는 원작에 조준 표시가 있는 스킬 전부(즉시·충전형 제외)
  assert(['normal', 'indicator'].every((m) => skillAimHolds(SKILL_AIM.ezreal.Q, m) && skillAimHolds(SKILL_AIM.darius.E, m) && skillAimHolds(SKILL_AIM.garen.R, m) && skillAimHolds(SKILL_AIM.yasuo.W, m) && skillAimHolds(SKILL_AIM.darius.Q, m)),
    '일반·표시기: 직선·부채꼴·대상 지정·벽·자기 중심 범위도 누르는 동안 표시');
  assert(!skillAimHolds(SKILL_AIM.garen.Q, 'normal') && !skillAimHolds(SKILL_AIM.varus.Q, 'normal') && !skillAimHolds(SKILL_AIM.ezreal.Q, 'quick'), '즉시·충전형은 아님, 빠른 시전의 직선은 바로');
}
// 231차: 원작에 TargeterDefinitionRange/Aoe가 있는 자기 중심 스킬 - 누르는 동안 원(판정 반경), 봇·빠른 시전은 즉시
{
  const circ = [['garen', 'E', 325], ['renekton', 'Q', 400], ['nilah', 'R', 450], ['nautilus', 'E', 590], ['gwen', 'W', 480], ['aatrox', 'R', 600],
    ['lissandra', 'W', 450], ['wukong', 'R', 315], ['blitzcrank', 'R', 600], ['leesin', 'E', 450], ['vex', 'W', 475], ['ahri', 'W', 600], ['shen', 'W', 350]];
  for (const [id, s, r] of circ) {
    const a = computeSkillAim(champ(id), s, at(300));
    assert(a.type === 'selfCircle' && near(a.radiusWorld, W(r)) && skillAimHolds(SKILL_AIM[id][s], 'normal') && !skillAimHolds(SKILL_AIM[id][s], 'quick'), `${id} ${s}: 누르는 동안 반경 ${r} 원`);
    assert(skillAimIsInstant(champ(id), s, false) && !skillAimIsInstant(champ(id), s, true), `${id} ${s}: 봇·판정은 즉시, 플레이어는 표시`);
  }
  const sh = computeSkillAim(champ('shen', { _shenBladePos: () => ({ x: 3, z: -2 }) }), 'W', at(300));
  assert(sh.center && sh.center.x === 3 && sh.center.z === -2, '쉔 W: 원은 검 자리 중심');
  assert(skillAimIsInstant(champ('leesin', { _leesin: { eMarkHits: [{}], eMarkExpiresAt: now + 1000 } }), 'E', true), '리 신 E 두 번째 시전은 표시 없이 바로');
  const wk = computeSkillAim(champ('wukong', { stats: { attackRange: W(175) } }), 'Q', at(300));
  assert(near(wk.radiusWorld, W(175 + 135)), '오공 Q: 평타 사거리 + Q 추가 사거리(1레벨 135)');
}
console.log(process.exitCode ? '\nSOME CHECKS FAILED' : `\nALL CHECKS PASSED (${pass})`);
