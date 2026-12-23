/* ============================================================
   255차: 에픽 몬스터 특수 능력(드래곤·장로·내셔 남작·협곡의 전령·공허 유충)
   ------------------------------------------------------------
   원작 파츠:
   - 드래곤 공격: CommunityDragon sru_dragon_*.bin 의 SRU_Dragon_*_Attack DataValues
     (PercentCurrentHealthRatio 화염 5%·대지 7%·바다 5%·바람 4%·마법공학 4%·화학공학 4%, 화염 AoERadius 350,
      바람 MoveSpeedRadius 1200·MoveSpeedMod 0.5, 마법공학 EveryXAttacks 4·UnitsToHit 4·BounceRadius 700·SlowAmount 0.4·
      SlowDuration 2, 화학공학 ASMax 2) + BaseDamage = 공격력 100%.
   - 장로 드래곤: ElderDragonAttack2(사거리 1500) - 두 번째 챔피언에게도 숨결.
   - 내셔 남작: 위키 Baron Nashor(바론의 시선 50%·8초, 공허 부식 중첩 0.5·최대 100·8초, 부식 35% 공격력, 6번째 공격마다
     능력 - 산성 웅덩이 → 형태 능력 → 산성 발사 → 촉수 띄우기, 뒤쪽이 더 많으면 뒤쪽 가시) +
     sru_baron.bin(BaronSpike 반경 220, BaronLineMissile 폭 87.5·사거리 800, BaronTail 반경 250, BaronPullSpellBase 600,
     BaronDeathBreath 폭 80·사거리 1400).
   - 협곡의 전령: 위키 Rift Herald(거대한 힘 20% 현재 체력, 약자 도태 50%, 군단의 갑옷 - 군중 제어 면역, 바론의 눈 12% 최대 체력·
     6초 닫힘·3초·15%, 돌진 2.5초 준비 200% 공격력, 휘두르기 65.75%·32.75% 1.5초 125% 공격력) +
     sru_riftherald.bin(SRU_RiftHerald_Gaze GazeDR 0.5·GazeDuration 8, SRU_RiftHeraldSpell1 castRadius 299.3·폭 100).
   - 공허 유충: 위키 Voidgrub camp(약자 도태 50%, 군중 제어 면역, 무리 - 전투 시작·12초마다 4마리, 6초 동안 체력 감소,
     방어 수단 - 30% 최대 + 30% 잃은 체력 회복 후 10초 동안 그만큼 자해) + 공허 진드기 sru_horde_mini.bin
     (체력 180+30/레벨, 공격력 1.8+0.3/레벨, 공속 2.0, 사거리 125, 이동 속도 420, 골드 1).
   256차: 원작 자료로 바꾼 값 - 바다 둔화 30% 2초(위키), 화학공학 잃은 체력 1%당 공속 2%(최대 200%, 조건 없음),
   전령 휘두르기 HeraldSpinAttack(350·120°·0.66/0.33·125%), 돌진 SRU_RiftHeraldSpell1(사거리 3000·반폭 100),
   바론 뒤쪽 가시 BaronTail(Area, 반경 250·사거리 1200), 앞쪽 침 발사 공허 부식 2중첩 더. 이펙트는 epic_vfx.js(원작 정의).
   남은 근사(README 256차): 대지 드래곤 보호막(ShieldAmount 25% 현재 체력 - 발동 조건 미공개라 없음), 장로 두 번째 숨결 대상,
   바람 드래곤 이동 속도 조건(전투 중), 산성 웅덩이 크기·배치(반경 200, 정면 부채꼴 3곳), 끌어당기기 부채꼴 반각 35°,
   전령 돌진 밀어내기 거리, 바론 근접 내려찍기(범위 미공개 - 없음), 지면 예고 표시(원작 표시가 없는 능력만).
   ============================================================ */

const EPIC_DRAKE_ATTACK = {
  sru_dragon_fire: { pctCurHp: 0.05, splashRadius: 350 },
  sru_dragon_earth: { pctCurHp: 0.07 },
  sru_dragon_water: { pctCurHp: 0.05, slow: 0.3, slowSec: 2 }, // 256차: 위키 Ocean Drake - 30% 2초
  sru_dragon_air: { pctCurHp: 0.04, msRadius: 1200, msMod: 0.5 },
  sru_dragon_hextech: { pctCurHp: 0.04, everyX: 4, chain: 4, bounceRadius: 700, slow: 0.4, slowSec: 2 },
  sru_dragon_chemtech: { pctCurHp: 0.04, asMax: 2 },
  sru_dragon_elder: { pctCurHp: 0, secondRange: 1500 },
};
const EPIC_BARON = {
  gazeDR: 0.5, gazeSec: 8,
  corruptionPerStack: 0.5, corruptionMax: 100, corruptionSec: 8, corrosionAdRatio: 0.35,
  abilityEvery: 6, cycle: ['pool', 'form', 'shot', 'tentacle'], forms: ['hunting', 'territorial', 'allSeeing'],
  pool: { windup: 2, land: 0.75, adRatio: 1, slow: 0.6, fieldSec: 2.5, radius: 200, count: 3, dist: 500, spreadDeg: 30 },
  shot: { windup: 2, duration: 2, adRatio: 1, length: 800, halfWidth: 87.5 },
  tentacle: { delay: 1.25, adRatio: 1, radius: 220, knockSec: 1.25 },
  rear: { adRatio: 0.5, radius: 250, range: 1200, stunSec: 0.5 }, // 256차: BaronTail castRadius 250·castRange 1200(Area - 뒤쪽 대상 자리에)
  frontShotExtraStacks: 2, // 위키 Single-target Ranged Attack: 앞쪽 대상에게 쏘면 공허 부식 2중첩 더
  hunting: { first: 0.7, next: 0.1, curHpPct: 0.2, radius: 240 }, // 257차: 반경 = 원작 NewSpellLivingArtillery castRadius 240(사거리 2500)
  territorial: { lean: 0.5, delay: 1, pullSec: 0.33, pullDist: 300, range: 600, halfAngleDeg: 35, adRatio: 1.4 },
  allSeeing: { range: 2200, length: 1400, halfWidth: 80, sec: 3, first: 150, tick: 50, tickSec: 0.166, ticks: 18 },
};
const EPIC_HERALD = {
  gazeDR: 0.5, gazeSec: 8, curHpPct: 0.2, nonChampMult: 1.5,
  eye: { maxHpPct: 0.12, closeSec: 6, minOpenGap: 3, minHpPct: 0.15 },
  // 257차: 실제 돌진 주문 HeraldLeapAttack(애니메이션 dash_windup, mCoefficient 2, mEffectAmount …1700·2.5·…·0.25, 돌진 길이 계산 3000) -
  //   준비 2.5초(위키와 같음)·속도 1700·밀어내기 0.25초. 폭 100은 SRU_RiftHeraldSpell1 mLineWidth. 밀어내기 거리는 원작 값 이름이 없어 150(근사).
  charge: { windup: 2.5, adRatio: 2, halfWidth: 100, maxDist: 3000, speed: 1700, knockDist: 150, knockSec: 0.25 },
  swipe: { thresholds: [0.66, 0.33], windup: 1.5, adRatio: 1.25, radius: 350, halfAngleDeg: 60 }, // 256차: HeraldSpinAttack mEffectAmount 350·120°·1.5·0.66·0.33, mCoefficient 1.25
};
const EPIC_GRUB = { nonChampMult: 1.5, hordeEvery: 12, mites: 4, miteDecaySec: 6, healMaxPct: 0.3, healMissingPct: 0.3, selfDamageSec: 10 };

function _epicSt(u) { if (!u._epic) u._epic = { attacks: 0, ability: null, cast: null, hordeAt: null, eyeClosedUntil: -1, eyeLastOpen: -1e9, swipeDone: 0, charged: false, gaze: null }; return u._epic; }
function _epicNow() { return typeof _jungleSimTime !== 'undefined' ? _jungleSimTime : 0; }
function _epicIsChamp(t) { return !!t && (t.isChampion || typeof t.championId === 'string') && !t.isTrainingDummy; }
function _epicAlive(t) { return !!t && !t.isDead && !t.destroyed && t.hp > 0 && (!_epicIsChamp(t) || typeof isChampionAlive !== 'function' || isChampionAlive(t)); }
function _epicDeal(u, t, raw, type, extra = {}) {
  if (!_epicAlive(t) || !(raw > 0) || typeof applyDamage !== 'function') return 0;
  return applyDamage(t, { rawDamage: raw, damageType: type, isCritical: false, critMultiplier: 1, source: u, ...extra }) || 0;
}
// 몬스터의 적 = 챔피언·미니언(중립이라 팀 무관). champsOnly면 챔피언만.
function _epicFoes(champsOnly) {
  const out = [];
  if (typeof listChampionUnits === 'function') for (const c of listChampionUnits()) if (_epicAlive(c) && !c.isTrainingDummy) out.push(c);
  if (!champsOnly && typeof minions !== 'undefined' && minions) for (const m of minions) if (m && !m.isDead && m.hp > 0) out.push(m);
  return out;
}
function _epicNear(pos, lolR, champsOnly) {
  const r = lolRangeToWorld(lolR);
  return _epicFoes(champsOnly).filter((t) => { const p = getWorldPosition(t); return p && Math.hypot(p.x - pos.x, p.z - pos.z) <= r + (getCollisionRadius(t) || 0); });
}
function _epicFacing(u) { const y = u.body ? u.body.rotation.y : 0; return { x: Math.sin(y), z: Math.cos(y) }; }
function _epicInCone(pos, dir, p, lolR, halfDeg, rad = 0) {
  const rx = p.x - pos.x, rz = p.z - pos.z, d = Math.hypot(rx, rz);
  if (d > lolRangeToWorld(lolR) + rad) return false;
  if (d <= rad + 1e-6) return true;
  return (rx * dir.x + rz * dir.z) / d >= Math.cos(halfDeg * Math.PI / 180);
}
function _epicInLine(from, dir, p, lolLen, lolHalfW, rad = 0) {
  const rx = p.x - from.x, rz = p.z - from.z, along = rx * dir.x + rz * dir.z;
  if (along < -rad || along > lolRangeToWorld(lolLen) + rad) return false;
  return Math.abs(rx * dir.z - rz * dir.x) <= lolRangeToWorld(lolHalfW) + rad;
}
function _epicTelegraph(opts) {
  if (typeof skillTelegraphs === 'undefined' || !skillTelegraphs || typeof skillTelegraphs.spawn !== 'function') return null;
  return skillTelegraphs.spawn({ team: 'NEUTRAL', color: 0x9b4dff, opacity: 0.5, pulse: true, ...opts });
}
function _epicFxA(u, ev, a) { if (typeof epicVfxAbility === 'function') epicVfxAbility(u, ev, a); if (typeof epicAnimFx === 'function') epicAnimFx(u, ev); } // 256차: 원작 이펙트(epic_vfx.js), 264차: 원작 동작
function _epicV(x, z) { return typeof THREE !== 'undefined' ? new THREE.Vector3(x, 0, z) : { x, y: 0, z, clone() { return _epicV(this.x, this.z); } }; }

// ---------------- 기본 공격(jungle_system의 명중 시점에서 부른다) ----------------
function epicOnAttack(u, t) {
  const st = _epicSt(u), d = JUNGLE_UNIT_DATA[u.kind] || {};
  st.attacks++;
  const champ = _epicIsChamp(t);
  let raw = u.attackDamage;
  const D = EPIC_DRAKE_ATTACK[u.kind];
  if (D && D.pctCurHp) raw += (t.hp || 0) * D.pctCurHp;
  if (d.epic === 'herald') { raw += (t.hp || 0) * EPIC_HERALD.curHpPct; if (!champ) raw *= EPIC_HERALD.nonChampMult; }
  if (d.epic === 'grub' && !champ) raw *= EPIC_GRUB.nonChampMult;
  _epicDeal(u, t, raw, DAMAGE_TYPE.PHYSICAL, { isBasicAttack: true });
  if (d.epic === 'baron' || d.epic === 'herald') st.gaze = { unit: t, until: _epicNow() + (d.epic === 'baron' ? EPIC_BARON.gazeSec : EPIC_HERALD.gazeSec) };
  if (D) {
    const tp = getWorldPosition(t);
    if (D.splashRadius && tp) for (const o of _epicNear(tp, D.splashRadius, false)) if (o !== t) _epicDeal(u, o, u.attackDamage + (o.hp || 0) * D.pctCurHp, DAMAGE_TYPE.PHYSICAL);
    if (D.slow && !D.everyX && typeof applyStatus === 'function') applyStatus(t, { id: 'epicDrakeSlow', type: 'SLOW', duration: D.slowSec, value: D.slow, source: u });
    if (D.everyX && st.attacks % D.everyX === 0) st.lastChain = epicHextechChain(u, t, D);
    if (D.secondRange) {
      const up = u.mesh.position;
      const other = _epicNear(up, D.secondRange, true).filter((c) => c !== t).sort((a, b) => b.hp - a.hp)[0];
      if (other) { _epicDeal(u, other, u.attackDamage, DAMAGE_TYPE.PHYSICAL, { isBasicAttack: true }); st.lastSecond = other; } else st.lastSecond = null;
    }
  }
  if (d.epic === 'baron') {
    _epicCorrupt(t, false, u);
    { // 256차: 앞쪽 대상에게는 침 발사(공허 부식 2중첩 더), 뒤쪽 대상에게는 쫓아가는 가시(피해만) - 위키 기본 공격 변형
      const tp = getWorldPosition(t), p = u.mesh.position, f = _epicFacing(u);
      if (tp && (tp.x - p.x) * f.x + (tp.z - p.z) * f.z >= 0) for (let i = 0; i < EPIC_BARON.frontShotExtraStacks; i++) _epicCorrupt(t, true, u);
    }
    epicBaronCorrosion(u);
    if (st.attacks % EPIC_BARON.abilityEvery === 0 && !st.cast) st.pendingAbility = true;
  }
  if (typeof epicVfxAttackHit === 'function') epicVfxAttackHit(u, t, { chain: st.lastChain || null, second: st.lastSecond || null });
  st.lastChain = null;
}
// 마법공학 드래곤: 4번째 공격마다 번개가 근처 유닛으로 튄다(최대 4, 700), 40% 둔화가 2초에 걸쳐 줄어든다.
function epicHextechChain(u, first, D) {
  const hit = [first];
  let cur = first;
  while (hit.length < D.chain) {
    const cp = getWorldPosition(cur);
    const next = _epicNear(cp, D.bounceRadius, false).filter((o) => !hit.includes(o))
      .sort((a, b) => { const pa = getWorldPosition(a), pb = getWorldPosition(b); return Math.hypot(pa.x - cp.x, pa.z - cp.z) - Math.hypot(pb.x - cp.x, pb.z - cp.z); })[0];
    if (!next) break;
    hit.push(next); cur = next;
  }
  for (let i = 0; i < hit.length; i++) {
    if (i > 0) _epicDeal(u, hit[i], u.attackDamage + (hit[i].hp || 0) * D.pctCurHp, DAMAGE_TYPE.PHYSICAL);
    if (typeof applyStatus === 'function') applyStatus(hit[i], { id: 'sru_dragon_hextech_Attack2_Slow', type: 'SLOW', duration: D.slowSec, value: D.slow, decayLinear: true, source: u });
  }
  return hit;
}

// ---------------- 내셔 남작 ----------------
function _epicCorrupt(t, addStack, u) {
  if (!t || !_epicIsChamp(t) && !t.isMinion) return;
  const B = EPIC_BARON;
  t._baronCorruption = t._baronCorruption && t._baronCorruption.until > _epicNow() ? t._baronCorruption : { stacks: 0, until: 0 };
  const c = t._baronCorruption;
  if (addStack || c.stacks === 0) c.stacks = Math.min(B.corruptionMax, c.stacks + 1);
  c.until = _epicNow() + B.corruptionSec;
  if (typeof applyStatus === 'function') {
    const v = c.stacks * B.corruptionPerStack;
    applyStatus(t, { id: 'baronCorruptionArmor', type: 'ARMOR_SHRED_FLAT', duration: B.corruptionSec, value: v });
    applyStatus(t, { id: 'baronCorruptionMr', type: 'MR_SHRED', duration: B.corruptionSec, value: v });
  }
  if (u && typeof epicVfxCorruption === 'function') epicVfxCorruption(u, t);
  return c.stacks;
}
function epicCorruptionStacks(t) { return t && t._baronCorruption && t._baronCorruption.until > _epicNow() ? t._baronCorruption.stacks : 0; }
// 부식: 공격마다 공허 부식 중첩이 가장 적은 가까운 유닛에게 공격력 35% 추가 마법 피해 + 1중첩.
function epicBaronCorrosion(u) {
  const p = u.mesh.position;
  const cands = _epicNear(p, u.attackRange + 200, false);
  if (!cands.length) return null;
  cands.sort((a, b) => (epicCorruptionStacks(a) - epicCorruptionStacks(b)) || (Math.hypot(getWorldPosition(a).x - p.x, getWorldPosition(a).z - p.z) - Math.hypot(getWorldPosition(b).x - p.x, getWorldPosition(b).z - p.z)));
  const t = cands[0];
  _epicDeal(u, t, u.attackDamage * EPIC_BARON.corrosionAdRatio, DAMAGE_TYPE.MAGICAL);
  _epicCorrupt(t, true, u);
  return t;
}
function _epicBaronHit(u, t, raw, type) { const d = _epicDeal(u, t, raw, type || DAMAGE_TYPE.MAGICAL); _epicCorrupt(t, false, u); return d; }
// 뒤쪽에 앞쪽보다 유닛이 많은가(바론 몸 방향 기준).
function epicBaronRearHeavy(u) {
  const p = u.mesh.position, f = _epicFacing(u);
  let front = 0, back = 0;
  for (const t of _epicNear(p, 1200, false)) { const q = getWorldPosition(t); if ((q.x - p.x) * f.x + (q.z - p.z) * f.z >= 0) front++; else back++; }
  return back > front;
}
function epicBaronStartAbility(u, target) {
  const st = _epicSt(u), B = EPIC_BARON;
  if (!st.form) { st.form = B.forms[Math.floor(Math.random() * B.forms.length)]; _epicFxA(u, 'baronForm', { form: st.form }); }
  if (st.cycleIdx == null) st.cycleIdx = Math.floor(Math.random() * B.cycle.length); // 첫 능력은 무작위, 그 뒤는 순서대로
  let kind;
  if (epicBaronRearHeavy(u)) kind = 'rear';
  else { kind = B.cycle[st.cycleIdx % B.cycle.length]; st.cycleIdx++; }
  const now = _epicNow(), p = u.mesh.position.clone(), f = _epicFacing(u);
  const tp = target ? getWorldPosition(target) : null;
  const c = { kind, startAt: now, events: [], target };
  const ev = (at, fn) => c.events.push({ at: now + at, fn });
  if (kind === 'pool') {
    const P = B.pool, base = Math.atan2(f.x, f.z), pts = [];
    for (let i = 0; i < P.count; i++) { const a = base + ((i - (P.count - 1) / 2) * P.spreadDeg) * Math.PI / 180; pts.push(_epicV(p.x + Math.sin(a) * lolRangeToWorld(P.dist), p.z + Math.cos(a) * lolRangeToWorld(P.dist))); }
    for (const q of pts) _epicTelegraph({ shape: 'circle', center: q, radius: P.radius, duration: P.windup + P.land, color: 0x7dff4a });
    _epicFxA(u, 'baronPoolCast', { pts, sec: P.windup + P.land });
    ev(P.windup, () => _epicFxA(u, 'baronPoolThrow', { pts, sec: P.land }));
    ev(P.windup + P.land, () => {
      const hitOnce = new Set();
      for (const q of pts) for (const t of _epicNear(q, P.radius, true)) if (!hitOnce.has(t)) { hitOnce.add(t); _epicBaronHit(u, t, u.attackDamage * P.adRatio); _epicFxA(u, 'baronPoolHit', { unit: t }); }
      _epicFxA(u, 'baronPoolLand', { pts, sec: P.fieldSec });
      for (const q of pts) { _epicTelegraph({ shape: 'circle', center: q, radius: P.radius, duration: P.fieldSec, color: 0x7dff4a, pulse: false, opacity: 0.35 }); st.fields = (st.fields || []).concat([{ pos: q, until: _epicNow() + P.fieldSec }]); }
    });
    c.endAt = now + P.windup + P.land;
  } else if (kind === 'shot') {
    const S = B.shot, dir = tp ? (() => { const dx = tp.x - p.x, dz = tp.z - p.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; })() : f;
    _epicTelegraph({ shape: 'rect', center: p, dir: _epicV(dir.x, dir.z), length: S.length, width: S.halfWidth * 2, duration: S.windup + S.duration, color: 0x7dff4a });
    _epicFxA(u, 'baronShotWarn', { from: p, dir, sec: S.windup });
    ev(S.windup, () => _epicFxA(u, 'baronShotFire', { from: p, dir, sec: S.duration }));
    const hit = new Set();
    const steps = 8;
    for (let i = 1; i <= steps; i++) ev(S.windup + S.duration * i / steps, () => {
      for (const t of _epicFoes(false)) { const q = getWorldPosition(t); if (!hit.has(t) && _epicInLine(p, dir, q, S.length * i / steps, S.halfWidth, getCollisionRadius(t) || 0)) { hit.add(t); _epicBaronHit(u, t, u.attackDamage * S.adRatio); } }
    });
    c.endAt = now + S.windup + S.duration;
  } else if (kind === 'tentacle') {
    const T = B.tentacle, at = tp ? _epicV(tp.x, tp.z) : _epicV(p.x + f.x * 3, p.z + f.z * 3);
    _epicTelegraph({ shape: 'circle', center: at, radius: T.radius, duration: T.delay, color: 0x9b4dff });
    _epicFxA(u, 'baronTentacleWarn', { at, sec: T.delay });
    ev(T.delay, () => { _epicFxA(u, 'baronTentacleHit', { at }); for (const t of _epicNear(at, T.radius, false)) { _epicBaronHit(u, t, u.attackDamage * T.adRatio); if (typeof applyStatus === 'function') applyStatus(t, { id: 'baronTentacleKnockup', type: 'KNOCKUP', duration: T.knockSec, value: 1, source: u }); } });
    c.endAt = now + T.delay;
  } else if (kind === 'rear') {
    // 256차: 원작 BaronTail은 지점(Area) 대상 - 사거리 1200 안 뒤쪽 유닛 중 가장 가까운 자리에 가시 무리를 세운다
    const R = B.rear, behind = _epicNear(p, R.range, false).map((t) => ({ t, q: getWorldPosition(t) })).filter((o) => (o.q.x - p.x) * f.x + (o.q.z - p.z) * f.z < 0)
      .sort((a, b2) => Math.hypot(a.q.x - p.x, a.q.z - p.z) - Math.hypot(b2.q.x - p.x, b2.q.z - p.z))[0];
    const at = behind ? _epicV(behind.q.x, behind.q.z) : _epicV(p.x - f.x * lolRangeToWorld(R.radius), p.z - f.z * lolRangeToWorld(R.radius));
    _epicTelegraph({ shape: 'circle', center: at, radius: R.radius, duration: 0.35, color: 0x9b4dff });
    _epicFxA(u, 'baronRear', { at, dir: { x: -f.x, z: -f.z } });
    ev(0.35, () => { for (const t of _epicNear(at, R.radius, false)) { _epicDeal(u, t, u.attackDamage * R.adRatio, DAMAGE_TYPE.PHYSICAL); _epicCorrupt(t, false, u); if (typeof applyStatus === 'function') applyStatus(t, { id: 'baronSpikeStun', type: 'STUN', duration: R.stunSec, value: 1, source: u }); } });
    c.endAt = now + 0.35;
  } else if (kind === 'form') {
    c.form = st.form;
    if (st.form === 'hunting') {
      const H = B.hunting, champs = _epicNear(p, 2500, true).sort(() => Math.random() - 0.5);
      let mult = 1;
      _epicFxA(u, 'baronHuntCast', {});
      champs.forEach((t, i) => {
        const at = getWorldPosition(t).clone();
        _epicTelegraph({ shape: 'circle', center: at, radius: H.radius, duration: H.first + H.next * i, color: 0xc070ff });
        ev(H.first + H.next * i, () => { _epicFxA(u, 'baronHuntHit', { at }); const q = getWorldPosition(t); if (q && Math.hypot(q.x - at.x, q.z - at.z) <= lolRangeToWorld(H.radius) + (getCollisionRadius(t) || 0)) { _epicBaronHit(u, t, (t.hp || 0) * H.curHpPct * mult); mult *= 0.5; } });
      });
      c.endAt = now + H.first + H.next * Math.max(0, champs.length - 1);
    } else if (st.form === 'territorial') {
      const T = B.territorial;
      const dir = tp ? (() => { const dx = tp.x - p.x, dz = tp.z - p.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; })() : f;
      _epicTelegraph({ shape: 'circle', center: p, radius: T.range, duration: T.lean + T.delay, color: 0x9b4dff, opacity: 0.25 });
      _epicFxA(u, 'baronPullCast', { dir });
      ev(T.lean + T.delay, () => {
        _epicFxA(u, 'baronPullHit', { dir });
        for (const t of _epicFoes(false)) {
          const q = getWorldPosition(t);
          if (!_epicInCone(p, dir, q, T.range, T.halfAngleDeg, getCollisionRadius(t) || 0)) continue;
          const dx = p.x - q.x, dz = p.z - q.z, l = Math.hypot(dx, dz) || 1, m = Math.min(lolRangeToWorld(T.pullDist), Math.max(0, l - lolRangeToWorld((JUNGLE_UNIT_DATA[u.kind] || {}).col || 100)));
          t._pullState = { from: q.clone(), to: _epicV(q.x + dx / l * m, q.z + dz / l * m), duration: T.pullSec, elapsed: 0 };
          if (_epicIsChamp(t)) _epicBaronHit(u, t, u.attackDamage * T.adRatio);
        }
      });
      c.endAt = now + T.lean + T.delay + T.pullSec;
    } else {
      const A = B.allSeeing;
      const far = _epicNear(p, A.range, true).sort((a, b) => { const qa = getWorldPosition(a), qb = getWorldPosition(b); return Math.hypot(qb.x - p.x, qb.z - p.z) - Math.hypot(qa.x - p.x, qa.z - p.z); }).slice(0, 2);
      _epicFxA(u, 'baronRiftCast', { dirs: far.map((t) => { const q = getWorldPosition(t); return { x: q.x - p.x, z: q.z - p.z }; }), sec: A.sec });
      for (const t of far) {
        const q = getWorldPosition(t), dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, dir = { x: dx / l, z: dz / l };
        _epicTelegraph({ shape: 'rect', center: p.clone(), dir: _epicV(dir.x, dir.z), length: A.length, width: A.halfWidth * 2, duration: A.sec, color: 0xc070ff, pulse: false });
        for (let k = 0; k < A.ticks; k++) ev(A.tickSec * k, () => { for (const o of _epicNear(p, A.length + 100, true)) if (_epicInLine(p, dir, getWorldPosition(o), A.length, A.halfWidth, getCollisionRadius(o) || 0)) _epicBaronHit(u, o, k === 0 ? A.first : A.tick); });
      }
      c.endAt = now + A.tickSec * (A.ticks - 1);
    }
  }
  st.cast = c;
  return c;
}

// ---------------- 협곡의 전령 ----------------
function epicHeraldEyeOpen(u) {
  const st = _epicSt(u), E = EPIC_HERALD.eye;
  return _epicNow() >= st.eyeClosedUntil && u.hp > u.maxHp * E.minHpPct;
}
// 뒤에서 친 챔피언 평타(적중 시)는 눈을 맞힌다 - 최대 체력 12% 추가 고정 피해, 눈은 6초 동안 닫힌다.
function epicHeraldEyeHit(u, src, result) {
  if (!_epicIsChamp(src) || !result || !result.isBasicAttack || !epicHeraldEyeOpen(u)) return 0;
  const sp = getWorldPosition(src), p = u.mesh.position, f = _epicFacing(u);
  if ((sp.x - p.x) * f.x + (sp.z - p.z) * f.z >= 0) return 0; // 앞쪽에서 친 공격
  const st = _epicSt(u), E = EPIC_HERALD.eye;
  st.eyeClosedUntil = _epicNow() + E.closeSec;
  _epicFxA(u, 'heraldEyeHit', {});
  return u.maxHp * E.maxHpPct;
}
function epicHeraldStart(u, kind, target) {
  const st = _epicSt(u), H = EPIC_HERALD, now = _epicNow(), p = u.mesh.position.clone();
  const c = { kind, startAt: now, events: [], target };
  if (kind === 'charge') {
    const C = H.charge, tp = target ? getWorldPosition(target) : null;
    let dx = tp ? tp.x - p.x : _epicFacing(u).x, dz = tp ? tp.z - p.z : _epicFacing(u).z;
    const l = Math.hypot(dx, dz) || 1, dist = Math.min(lolRangeToWorld(C.maxDist), tp ? l : lolRangeToWorld(C.maxDist));
    dx /= l; dz /= l;
    c.dir = { x: dx, z: dz }; c.from = p; c.dist = dist; c.hit = new Set();
    if (u.body) u.body.rotation.y = Math.atan2(dx, dz);
    _epicTelegraph({ shape: 'rect', center: p, dir: _epicV(dx, dz), length: dist / lolRangeToWorld(1), width: C.halfWidth * 2, duration: C.windup, color: 0xff6a3d });
    c.moveAt = now + C.windup; c.moveSec = dist / lolRangeToWorld(C.speed);
    _epicFxA(u, 'heraldChargeWind', { sec: C.windup + c.moveSec });
    c.endAt = c.moveAt + c.moveSec;
  } else {
    const S = H.swipe, f = _epicFacing(u);
    _epicTelegraph({ shape: 'circle', center: p, radius: S.radius, duration: S.windup, color: 0xff6a3d });
    c.events.push({ at: now + S.windup, fn: () => { _epicFxA(u, 'heraldSwipe', {}); for (const t of _epicFoes(false)) if (_epicInCone(p, f, getWorldPosition(t), S.radius, S.halfAngleDeg, getCollisionRadius(t) || 0)) { _epicDeal(u, t, u.attackDamage * S.adRatio * (_epicIsChamp(t) ? 1 : H.nonChampMult), DAMAGE_TYPE.PHYSICAL); _epicFxA(u, 'heraldSwipeHit', { unit: t }); } } });
    c.endAt = now + S.windup;
  }
  st.cast = c;
  return c;
}
function _epicHeraldMove(u, c, dt) {
  const now = _epicNow();
  if (now < c.moveAt) return;
  const k = Math.min(1, (now - c.moveAt) / Math.max(0.01, c.moveSec));
  const x = c.from.x + c.dir.x * c.dist * k, z = c.from.z + c.dir.z * c.dist * k;
  const pos = _epicV(x, z);
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && typeof howlingAbyssMap.clampPosition === 'function') howlingAbyssMap.clampPosition(pos); // 지형은 통과하지 않는다
  u.mesh.position.x = pos.x; u.mesh.position.z = pos.z;
  const C = EPIC_HERALD.charge;
  for (const t of _epicNear(u.mesh.position, JUNGLE_UNIT_DATA[u.kind].col + C.halfWidth, false)) {
    if (c.hit.has(t)) continue;
    c.hit.add(t);
    _epicFxA(u, 'heraldChargeHit', { unit: t });
    _epicDeal(u, t, u.attackDamage * C.adRatio * (_epicIsChamp(t) ? 1 : EPIC_HERALD.nonChampMult), DAMAGE_TYPE.PHYSICAL);
    const q = getWorldPosition(t), side = (q.x - u.mesh.position.x) * c.dir.z - (q.z - u.mesh.position.z) * c.dir.x >= 0 ? 1 : -1;
    const kd = lolRangeToWorld(C.knockDist);
    t._pullState = { from: q.clone(), to: _epicV(q.x + c.dir.z * side * kd, q.z - c.dir.x * side * kd), duration: C.knockSec, elapsed: 0 };
  }
}

// ---------------- 공허 유충 ----------------
function epicGrubHorde(u) {
  const G = EPIC_GRUB, out = [];
  if (typeof createJungleMonster !== 'function') return out;
  const lol = srWorldToLol(u.mesh.position);
  _epicFxA(u, 'grubSpawnMinis', {});
  const miteCamp = { def: { leash: (u.camp && u.camp.def.leash) || 800, units: [], mite: true, respawn: Infinity }, alive: [] };
  for (let i = 0; i < G.mites; i++) {
    const a = (i / G.mites) * Math.PI * 2 + Math.random() * 0.4, r = 90;
    const m = createJungleMonster('sru_horde_mini', [lol[0] + Math.cos(a) * r, lol[1] + Math.sin(a) * r], [lol[0] + Math.cos(a) * r * 2, lol[1] + Math.sin(a) * r * 2], miteCamp, u.level);
    m.home.copy(u.home);
    m._miteDecay = m.maxHp / G.miteDecaySec;
    if (u.aggroTarget) { m.aggroTarget = u.aggroTarget; m.state = 'combat'; m._combatStartAt = _epicNow(); }
    miteCamp.alive.push(m); out.push(m);
  }
  return out;
}
// 방어 수단: 유충 하나가 죽으면 남은 유충이 30% 최대 + 30% 잃은 체력 회복(넘치면 추가 체력), 그 뒤 10초 동안 그만큼 스스로 고정 피해(죽지는 않는다).
function epicGrubDefensive(dead) {
  if (!dead.camp) return [];
  const G = EPIC_GRUB, out = [];
  for (const g of dead.camp.alive) {
    if (g === dead || g.isDead || g.kind !== dead.kind) continue;
    const heal = g.maxHp * G.healMaxPct + (g.maxHp - g.hp) * G.healMissingPct;
    const over = Math.max(0, g.hp + heal - g.maxHp);
    if (over > 0) g.maxHp += over;
    g.hp = Math.min(g.maxHp, g.hp + heal);
    _epicSt(g).selfDmg = { perSec: heal / G.selfDamageSec, left: heal };
    _epicFxA(g, 'grubShield', {});
    if (typeof drawMinionHealthBar === 'function') drawMinionHealthBar(g);
    out.push({ g, heal });
  }
  return out;
}

// ---------------- 공통: 받는 피해·틱·죽음 ----------------
// 바론·전령의 시선: 마지막으로 평타로 친 유닛에게서 받는 피해 50% 감소(8초). 전령의 눈: 뒤에서 친 평타에 추가 고정 피해.
function epicDamageTaken(u, src, dmg, result) {
  const st = _epicSt(u), d = JUNGLE_UNIT_DATA[u.kind] || {};
  if ((d.epic === 'baron' || d.epic === 'herald') && st.gaze && st.gaze.unit === src && st.gaze.until > _epicNow()) dmg *= 1 - (d.epic === 'baron' ? EPIC_BARON.gazeDR : EPIC_HERALD.gazeDR);
  if (d.epic === 'herald') dmg += epicHeraldEyeHit(u, src, result);
  if (st.firstDamager == null && src) st.firstDamager = src;
  return dmg;
}
function epicCcImmune(u) { const e = (JUNGLE_UNIT_DATA[u.kind] || {}).epic; return e === 'herald' || e === 'grub' || e === 'baron'; }
function epicAttackSpeedMult(u) {
  const D = EPIC_DRAKE_ATTACK[u.kind];
  if (D && D.asMax) return 1 + Math.min(D.asMax, 2 * Math.max(0, 1 - u.hp / u.maxHp)); // 256차: 위키 Chemtech Drake - 잃은 체력 1%당 추가 공속 2%, 최대 200%(ASMax 2)
  return 1;
}
function epicMoveSpeedMult(u) {
  const D = EPIC_DRAKE_ATTACK[u.kind];
  if (D && D.msMod && u.state === 'combat' && u.aggroTarget) { const tp = getWorldPosition(u.aggroTarget); if (tp && Math.hypot(tp.x - u.mesh.position.x, tp.z - u.mesh.position.z) <= lolRangeToWorld(D.msRadius)) return 1 + D.msMod; }
  return 1;
}
// 매 프레임(updateJungleMonster 앞). 능력 시전 중이면 true - 그동안 평타·이동을 하지 않는다.
function epicTick(u, dt) {
  const st = _epicSt(u), d = JUNGLE_UNIT_DATA[u.kind] || {}, now = _epicNow();
  if (typeof epicVfxTick === 'function') epicVfxTick(u);
  if (u.kind === 'sru_horde_mini' && u._miteDecay) { u.hp -= u._miteDecay * dt; if (typeof drawMinionHealthBar === 'function') drawMinionHealthBar(u); if (u.hp <= 0 && typeof killJungleMonster === 'function') { killJungleMonster(u); return true; } return false; }
  if (st.selfDmg && st.selfDmg.left > 0) { const k = Math.min(st.selfDmg.left, st.selfDmg.perSec * dt); if (u.hp - k > 1) { u.hp -= k; st.selfDmg.left -= k; } else st.selfDmg.left = 0; }
  if (st.fields) { st.fields = st.fields.filter((f) => f.until > now); for (const f of st.fields) for (const t of _epicNear(f.pos, EPIC_BARON.pool.radius, false)) if (typeof applyStatus === 'function') applyStatus(t, { id: 'baronAcidPoolSlow', type: 'SLOW', duration: 0.25, value: EPIC_BARON.pool.slow, source: u }); }
  if (u.state !== 'combat') { // 초기화되면 능력 상태도 처음으로
    if (u.state === 'reset' || u.state === 'idle') { st.cast = null; st.pendingAbility = false; st.charged = false; st.hordeAt = null; st.attacks = 0; st.firstDamager = null; if (u.state === 'reset' && typeof epicVfxReset === 'function' && !st.vfxReset) { st.vfxReset = true; epicVfxReset(u); } }
    if (u.state === 'idle') st.vfxReset = false;
    return false;
  }
  if (st.cast) {
    const c = st.cast;
    c.events = c.events.filter((e) => { if (now >= e.at) { e.fn(); return false; } return true; });
    if (c.kind === 'charge') _epicHeraldMove(u, c, dt);
    if (now >= c.endAt && !c.events.length) { st.cast = null; if (c.kind === 'charge') u.home.set(u.home.x, 0, u.home.z); }
    return !!st.cast || now < c.endAt;
  }
  if (d.epic === 'baron' && st.pendingAbility) { st.pendingAbility = false; epicBaronStartAbility(u, u.aggroTarget); return true; }
  if (d.epic === 'herald') {
    if (!st.charged) { st.charged = true; epicHeraldStart(u, 'charge', st.firstDamager || u.aggroTarget); return true; }
    const S = EPIC_HERALD.swipe;
    if (st.swipeDone < S.thresholds.length && u.hp <= u.maxHp * S.thresholds[st.swipeDone]) { st.swipeDone++; epicHeraldStart(u, 'swipe', u.aggroTarget); return true; }
  }
  if (d.epic === 'grub') {
    if (st.hordeAt == null || now >= st.hordeAt) { st.hordeAt = now + EPIC_GRUB.hordeEvery; epicGrubHorde(u); }
  }
  return false;
}
function epicOnDeath(u) {
  const d = JUNGLE_UNIT_DATA[u.kind] || {};
  if (typeof epicVfxDeath === 'function') epicVfxDeath(u);
  if (d.epic === 'grub') return epicGrubDefensive(u);
  return null;
}
