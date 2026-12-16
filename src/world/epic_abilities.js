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
   근사(README 255차): 바다 드래곤 둔화 수치(WaterDragonSlow 값 미공개 - 30% 1초), 바람 드래곤 이동 속도 조건(전투 중),
   화학공학 공속 증가 방식(잃은 체력 비율로 최대 2배), 대지 드래곤 보호막(ShieldAmount 발동 조건 미공개 - 없음),
   장로 두 번째 숨결 대상, 산성 웅덩이 크기(반경 200, 정면 부채꼴 3곳), 끌어당기기 부채꼴 반각 35°, 뒤쪽 가시 자리(바론 뒤 250),
   전령 휘두르기 부채꼴(반경 299.3·반각 45°), 돌진 거리(대상 위치까지 최대 1000), 능력 이펙트(원작 공용 파티클 미공개 -
   엔진 공용 지면 예고 표시만), 바론 형태별 지형 변화 없음.
   ============================================================ */

const EPIC_DRAKE_ATTACK = {
  sru_dragon_fire: { pctCurHp: 0.05, splashRadius: 350 },
  sru_dragon_earth: { pctCurHp: 0.07 },
  sru_dragon_water: { pctCurHp: 0.05, slow: 0.3, slowSec: 1 },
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
  rear: { adRatio: 0.5, radius: 250, offset: 250, stunSec: 0.5 },
  hunting: { first: 0.7, next: 0.1, curHpPct: 0.2 },
  territorial: { lean: 0.5, delay: 1, pullSec: 0.33, pullDist: 300, range: 600, halfAngleDeg: 35, adRatio: 1.4 },
  allSeeing: { range: 2200, length: 1400, halfWidth: 80, sec: 3, first: 150, tick: 50, tickSec: 0.166, ticks: 18 },
};
const EPIC_HERALD = {
  gazeDR: 0.5, gazeSec: 8, curHpPct: 0.2, nonChampMult: 1.5,
  eye: { maxHpPct: 0.12, closeSec: 6, minOpenGap: 3, minHpPct: 0.15 },
  charge: { windup: 2.5, adRatio: 2, halfWidth: 100, maxDist: 1000, speed: 1750, knockDist: 150, knockSec: 0.3 },
  swipe: { thresholds: [0.6575, 0.3275], windup: 1.5, adRatio: 1.25, radius: 299.3, halfAngleDeg: 45 },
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
    if (D.everyX && st.attacks % D.everyX === 0) epicHextechChain(u, t, D);
    if (D.secondRange) {
      const up = u.mesh.position;
      const other = _epicNear(up, D.secondRange, true).filter((c) => c !== t).sort((a, b) => b.hp - a.hp)[0];
      if (other) _epicDeal(u, other, u.attackDamage, DAMAGE_TYPE.PHYSICAL, { isBasicAttack: true });
    }
  }
  if (d.epic === 'baron') {
    _epicCorrupt(t, false);
    epicBaronCorrosion(u);
    if (st.attacks % EPIC_BARON.abilityEvery === 0 && !st.cast) st.pendingAbility = true;
  }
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
function _epicCorrupt(t, addStack) {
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
  _epicCorrupt(t, true);
  return t;
}
function _epicBaronHit(u, t, raw, type) { const d = _epicDeal(u, t, raw, type || DAMAGE_TYPE.MAGICAL); _epicCorrupt(t, false); return d; }
// 뒤쪽에 앞쪽보다 유닛이 많은가(바론 몸 방향 기준).
function epicBaronRearHeavy(u) {
  const p = u.mesh.position, f = _epicFacing(u);
  let front = 0, back = 0;
  for (const t of _epicNear(p, 1200, false)) { const q = getWorldPosition(t); if ((q.x - p.x) * f.x + (q.z - p.z) * f.z >= 0) front++; else back++; }
  return back > front;
}
function epicBaronStartAbility(u, target) {
  const st = _epicSt(u), B = EPIC_BARON;
  if (!st.form) st.form = B.forms[Math.floor(Math.random() * B.forms.length)];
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
    ev(P.windup + P.land, () => {
      const hitOnce = new Set();
      for (const q of pts) for (const t of _epicNear(q, P.radius, true)) if (!hitOnce.has(t)) { hitOnce.add(t); _epicBaronHit(u, t, u.attackDamage * P.adRatio); }
      for (const q of pts) { _epicTelegraph({ shape: 'circle', center: q, radius: P.radius, duration: P.fieldSec, color: 0x7dff4a, pulse: false, opacity: 0.35 }); st.fields = (st.fields || []).concat([{ pos: q, until: _epicNow() + P.fieldSec }]); }
    });
    c.endAt = now + P.windup + P.land;
  } else if (kind === 'shot') {
    const S = B.shot, dir = tp ? (() => { const dx = tp.x - p.x, dz = tp.z - p.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; })() : f;
    _epicTelegraph({ shape: 'rect', center: p, dir: _epicV(dir.x, dir.z), length: S.length, width: S.halfWidth * 2, duration: S.windup + S.duration, color: 0x7dff4a });
    const hit = new Set();
    const steps = 8;
    for (let i = 1; i <= steps; i++) ev(S.windup + S.duration * i / steps, () => {
      for (const t of _epicFoes(false)) { const q = getWorldPosition(t); if (!hit.has(t) && _epicInLine(p, dir, q, S.length * i / steps, S.halfWidth, getCollisionRadius(t) || 0)) { hit.add(t); _epicBaronHit(u, t, u.attackDamage * S.adRatio); } }
    });
    c.endAt = now + S.windup + S.duration;
  } else if (kind === 'tentacle') {
    const T = B.tentacle, at = tp ? _epicV(tp.x, tp.z) : _epicV(p.x + f.x * 3, p.z + f.z * 3);
    _epicTelegraph({ shape: 'circle', center: at, radius: T.radius, duration: T.delay, color: 0x9b4dff });
    ev(T.delay, () => { for (const t of _epicNear(at, T.radius, false)) { _epicBaronHit(u, t, u.attackDamage * T.adRatio); if (typeof applyStatus === 'function') applyStatus(t, { id: 'baronTentacleKnockup', type: 'KNOCKUP', duration: T.knockSec, value: 1, source: u }); } });
    c.endAt = now + T.delay;
  } else if (kind === 'rear') {
    const R = B.rear, at = _epicV(p.x - f.x * lolRangeToWorld(R.offset), p.z - f.z * lolRangeToWorld(R.offset));
    _epicTelegraph({ shape: 'circle', center: at, radius: R.radius, duration: 0.35, color: 0x9b4dff });
    ev(0.35, () => { for (const t of _epicNear(at, R.radius, false)) { _epicDeal(u, t, u.attackDamage * R.adRatio, DAMAGE_TYPE.PHYSICAL); _epicCorrupt(t, false); if (typeof applyStatus === 'function') applyStatus(t, { id: 'baronSpikeStun', type: 'STUN', duration: R.stunSec, value: 1, source: u }); } });
    c.endAt = now + 0.35;
  } else if (kind === 'form') {
    c.form = st.form;
    if (st.form === 'hunting') {
      const H = B.hunting, champs = _epicNear(p, 2500, true).sort(() => Math.random() - 0.5);
      let mult = 1;
      champs.forEach((t, i) => {
        const at = getWorldPosition(t).clone();
        _epicTelegraph({ shape: 'circle', center: at, radius: 120, duration: H.first + H.next * i, color: 0xc070ff });
        ev(H.first + H.next * i, () => { const q = getWorldPosition(t); if (q && Math.hypot(q.x - at.x, q.z - at.z) <= lolRangeToWorld(120) + (getCollisionRadius(t) || 0)) { _epicBaronHit(u, t, (t.hp || 0) * H.curHpPct * mult); mult *= 0.5; } });
      });
      c.endAt = now + H.first + H.next * Math.max(0, champs.length - 1);
    } else if (st.form === 'territorial') {
      const T = B.territorial;
      const dir = tp ? (() => { const dx = tp.x - p.x, dz = tp.z - p.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; })() : f;
      _epicTelegraph({ shape: 'circle', center: p, radius: T.range, duration: T.lean + T.delay, color: 0x9b4dff, opacity: 0.25 });
      ev(T.lean + T.delay, () => {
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
    c.endAt = c.moveAt + c.moveSec;
  } else {
    const S = H.swipe, f = _epicFacing(u);
    _epicTelegraph({ shape: 'circle', center: p, radius: S.radius, duration: S.windup, color: 0xff6a3d });
    c.events.push({ at: now + S.windup, fn: () => { for (const t of _epicFoes(false)) if (_epicInCone(p, f, getWorldPosition(t), S.radius, S.halfAngleDeg, getCollisionRadius(t) || 0)) _epicDeal(u, t, u.attackDamage * S.adRatio * (_epicIsChamp(t) ? 1 : H.nonChampMult), DAMAGE_TYPE.PHYSICAL); } });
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
  if (D && D.asMax && u.state === 'combat') return 1 + (D.asMax - 1) * Math.max(0, 1 - u.hp / u.maxHp);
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
  if (u.kind === 'sru_horde_mini' && u._miteDecay) { u.hp -= u._miteDecay * dt; if (typeof drawMinionHealthBar === 'function') drawMinionHealthBar(u); if (u.hp <= 0 && typeof killJungleMonster === 'function') { killJungleMonster(u); return true; } return false; }
  if (st.selfDmg && st.selfDmg.left > 0) { const k = Math.min(st.selfDmg.left, st.selfDmg.perSec * dt); if (u.hp - k > 1) { u.hp -= k; st.selfDmg.left -= k; } else st.selfDmg.left = 0; }
  if (st.fields) { st.fields = st.fields.filter((f) => f.until > now); for (const f of st.fields) for (const t of _epicNear(f.pos, EPIC_BARON.pool.radius, false)) if (typeof applyStatus === 'function') applyStatus(t, { id: 'baronAcidPoolSlow', type: 'SLOW', duration: 0.25, value: EPIC_BARON.pool.slow, source: u }); }
  if (u.state !== 'combat') { // 초기화되면 능력 상태도 처음으로
    if (u.state === 'reset' || u.state === 'idle') { st.cast = null; st.pendingAbility = false; st.charged = false; st.hordeAt = null; st.attacks = 0; st.firstDamager = null; }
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
  if (d.epic === 'grub') return epicGrubDefensive(u);
  return null;
}
