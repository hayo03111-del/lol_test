/* ============================================================
   다이애나(Diana) 전투 로직 - 260차
   ------------------------------------------------------------
   수치는 전부 champion_data.js의 diana 항목(출처·추정 표시도 그쪽 주석). 동작 규칙은 위키(Template:Data Diana/*).
   261차: 이펙트는 원작 형식(diana_lol_vfx.js - 원작 정의 31개)으로 낸다. 데이터를 못 읽으면 260차의 단순 도형(달빛색 검기·구체·고리)이 나온다.

   - 패시브(서늘한 달빛 검): 추가 공격 속도 15~35%(레벨 비례), 스킬을 쓰면 5초 동안 3배.
     평타 적중마다 중첩(5초, 새로 고침, 최대 2). 2중첩이면 다음 평타가 중첩을 소모하며 대상 주변 175의 적을 벤다
     (마법 피해 20~220 + 주문력 50%, 몬스터 270%). 평타 동작은 중첩에 맞춰 Attack1 → Attack2 → Attack3(베기).
   - Q(초승달 검기): 0.25초 시전 뒤 두 갈래 검기가 목표 지점(최대 900)까지 반시계 방향 호를 그리며 날아가 폭발한다.
     맞은 적(검기·폭발, 적마다 한 번)에게 마법 피해 + 달빛 3초(드러남). 폭발 자리 시야 0.5초.
   - W(은빛 가호): 즉시. 보호막 5초 + 구체 3개가 5초 동안 반경 200을 반시계 방향으로 돈다.
     구체는 적에게 닿으면 터져 주변 200에 마법 피해. 세 개가 모두 터지면 같은 보호막을 한 번 더 얹고 지속시간을 새로 고친다.
     재사용 대기시간은 구체가 다 터지거나 사라진 뒤 흐르기 시작한다.
   - E(월광 쇄도): 적(825)에게 돌진(대상이 400 안이면 지나간다). 도착하면 마법 피해, 모든 적의 달빛을 거둔다.
     대상에게 달빛이 있었으면 재사용 대기시간이 0.25초가 된다. 돌진 중에도 모든 스킬을 쓸 수 있다. 끝나면 대상을 평타한다.
   - R(달빛 낙하): 0.25초 시전 뒤 반경 475의 적을 끌어당긴다(최대 225, 0.5초 공중에 뜸·드러남), 그 뒤 2초 둔화 40/50/60%.
     적 챔피언을 끌어당겼으면 1초 뒤 다이애나 주변 475에 달빛이 떨어져 마법 피해(2명째부터 한 명마다 추가 피해).
   ============================================================ */

const DIANA_MOON = 0xcfe2ff, DIANA_PALE = 0x8fb4ff;
CharacterController.prototype._dianaIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};
CharacterController.prototype._dianaCastGate = function() {
  return this._dianaIsAlive() && !isSilenced(this) && !isCrowdControlled(this);
};
CharacterController.prototype._dianaMagic = function(u, raw, isUltimate = false) {
  if (!u || u.hp <= 0) return 0;
  return applyDamage(u, { isUltimate, rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this }) || 0;
};
// 스킬이 맞힐 수 있는 적(구조물·와드·대상 지정 불가 제외)
function _dianaHittable(c, u) {
  if (!u || u.hp <= 0 || u.isStructure || u.isWard || u.isUntargetable || u.isDead) return false;
  if ((u.team || ENEMY_TEAM) === (c.team || PLAYER_TEAM)) return false;
  return !(typeof canRealmInteract === 'function' && !canRealmInteract(c, u));
}
const _dianaIsMonster = (u) => !!(u && (u.isMonster || u.isJungleMonster));
const _dianaIsChamp = (u) => (typeof isChampionLike === 'function' ? isChampionLike(u) : !!(u && (u.isChampion || typeof u.championId === 'string')));

/* ---------------- 원작 형식 이펙트(261차) / 단순 도형(데이터를 못 읽을 때) ---------------- */
const _dianaLolOn = () => typeof dianaLolOn === 'function' && dianaLolOn();
function _dianaLol(c, name, at, opts) { return typeof dianaLolPlay === 'function' && dianaLolPlay(c, name, at, opts); }
function _dianaLolLocal(c, name, at, opts) { return _dianaLolOn() && typeof dianaLolFx === 'function' ? dianaLolFx(c, name, at, opts) : null; } // 위치 함수를 따라가는 것(온라인 복제 안 함)
function _dianaLolStop(c, key) { if (typeof dianaLolStop === 'function') dianaLolStop(c, key); }
function _dianaAdd(m) {
  if (typeof scene !== 'undefined' && scene) scene.add(m);
  if (typeof netMirror === 'function') netMirror(m); // 100차 방식: 온라인 대전 참가자 화면에도
  return m;
}
function _dianaDispose(m) {
  if (!m) return;
  if (m.parent) m.parent.remove(m);
  m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
function _dianaMakeOrb(radiusLol, color = DIANA_MOON, opacity = 0.9) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(lolRangeToWorld(radiusLol), 14, 10),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  return _dianaAdd(m);
}
function _dianaMakeRing(radiusLol, color = DIANA_PALE, opacity = 0.45) {
  const r = lolRangeToWorld(radiusLol);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.9, r, 56), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  const g = new THREE.Group(); g.add(ring);
  return _dianaAdd(g);
}
function _dianaFx(pos, color = DIANA_MOON) {
  if (typeof vfx !== 'undefined' && vfx && pos) vfx.spawn('hit', pos.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0)), undefined, { color });
}

/* ---------------- 시전 공통 ---------------- */
// 시전 시간 동안 잠그고(clip 재생) fire()를 부른 뒤, 남은 모션은 이동으로 끊을 수 있는 후딜(리산드라·럭스와 같은 처리).
CharacterController.prototype._dianaBeginCast = function(slot, dir, castTimeSec, clipNames, fire) {
  const key = 'diana' + slot;
  const dashing = this.currentActionKey === 'dianaE' && this._dashState; // E 돌진 중에 쓴 스킬은 돌진을 끊지 않는다
  if (dir && !dashing) this.faceDirectionInstant(dir);
  this._clearActionTimers();
  if (!dashing) { this.targetPos = null; this.isChasing = false; }
  this.currentActionKey = key; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE[slot + '_CAST']);
  const clip = this.resolveClip(clipNames);
  this.playFirstAvailable(clipNames, { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: true });
  const fireTimer = this._champTimeout(() => {
    if (this.currentActionKey !== key || !this._dianaIsAlive()) return;
    this.currentPhase = 'ACTIVE';
    fire();
    if (this.currentActionKey !== key) return;
    this.currentPhase = 'RECOVERY'; this.phaseCancelable = true;
    if (this.pendingMove || this.pendingCast) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, castTimeSec * 1000);
  this._actionTimers.push(fireTimer);
  const doneTimer = this._champTimeout(() => {
    if (this.currentActionKey === key) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, Math.max(castTimeSec + 0.05, clip ? clip.duration : castTimeSec + 0.3) * 1000);
  this._actionTimers.push(doneTimer);
};
// 스킬을 쓸 때마다: 패시브 공격 속도 3배(5초)
CharacterController.prototype._dianaOnAbilityCast = function() {
  const p = this._champData().passive;
  this._diana.empUntil = performance.now() + p.empoweredSec * 1000;
  // 원작 P_Buf(칼끝 빛, 수명 5초)·P_Buf_Body(몸 빛) - 공격 속도 3배 동안
  _dianaLol(this, 'Diana_Base_P_Buf', 'bone', { bone: 'Buffbone_Glb_Weapon_1', key: 'pbuf', stopAfter: p.empoweredSec });
  _dianaLol(this, 'Diana_Base_P_Buf_Body', 'model', { key: 'pbufbody', stopAfter: p.empoweredSec });
};

/* ---------------- 패시브 - 서늘한 달빛 검 ---------------- */
// 추가 공격 속도(비율 - 0.15 = 15%). 계산식 BonusAS: 레벨 1~18 사이 보간, 스킬 사용 뒤 5초 동안 ×3.
CharacterController.prototype._dianaBonusAs = function() {
  if (!this._diana) return 0;
  const p = this._champData().passive;
  const lvl = Math.max(1, Math.min(18, this.champLevel || 1));
  const base = (p.bonusAsLevel1 + (p.bonusAsLevel18 - p.bonusAsLevel1) * (lvl - 1) / 17) / 100;
  return base * (this._diana.empUntil > performance.now() ? p.empoweredAsMultiplier : 1);
};
// 베기 피해(계산식 CleaveDamage): 레벨 1에 20, 레벨이 오를 때마다 그 레벨 구간의 증가량(5 → 7레벨부터 10 → 12레벨부터 15 → 17레벨부터 25)
function dianaCleaveBase(p, level) {
  let v = p.cleaveLevel1;
  for (let l = 2; l <= Math.max(1, Math.min(18, level)); l++) {
    let per = p.cleaveInitialPerLevel;
    for (const b of p.cleaveBreakpoints) if (l >= b.level) per = b.perLevel;
    v += per;
  }
  return v;
}
CharacterController.prototype._dianaCleaveRaw = function() {
  const p = this._champData().passive;
  return dianaCleaveBase(p, this.champLevel || 1) + p.apRatio * (this.stats.abilityPower || 0);
};
// 평타 적중: 2중첩이었으면 소모하며 벤다(대상 + 대상 주변 175의 적), 아니면 1중첩(5초).
CharacterController.prototype._dianaOnBasicAttackHit = function(target, structureApply) {
  const s = this._diana; if (!s || !target) return;
  const p = this._champData().passive, now = performance.now();
  _dianaLol(this, 'Diana_Base_BA_tar', 'unit', { unit: target }); // 원작 평타 적중(게임 데이터 mHitEffectKey Diana_BA_Tar)
  if (s.stacks >= p.attackCount - 1) {
    s.stacks = 0; s.stackUntil = 0;
    const raw = this._dianaCleaveRaw();
    const center = getWorldPosition(target);
    const hit = new Set();
    if (structureApply) { structureApply(target, { rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this }); hit.add(target); }
    else if (target.hp > 0) { this._dianaMagic(target, raw * (_dianaIsMonster(target) ? p.monsterMultiplier : 1)); hit.add(target); }
    if (center) for (const { unit } of findEnemiesInRadius(center, p.radius)) {
      if (hit.has(unit) || !_dianaHittable(this, unit)) continue;
      hit.add(unit);
      this._dianaMagic(unit, raw * (_dianaIsMonster(unit) ? p.monsterMultiplier : 1));
    }
    if (!_dianaLolOn()) _dianaFx(center, DIANA_PALE); // 원작: 베기 무늬는 Attack3 애니메이션 이벤트(BA3·BA3_Decal)
    debugSkillHit('Diana 패시브(서늘한 달빛 검) 베기', target, { hits: hit.size, dmg: raw.toFixed(1) });
  } else {
    s.stacks++;
    s.stackUntil = now + p.stackSec * 1000;
  }
};

/* ---------------- 달빛(Q 표식) ---------------- */
CharacterController.prototype._dianaApplyMoonlight = function(u) {
  if (!u || u.hp <= 0) return;
  const q = this._champData().Q;
  applyStatus(u, { id: 'dianaMoonlight', type: 'DIANA_MOONLIGHT', duration: q.moonlightSec, value: 1, source: this });
  if (typeof visionSystem !== 'undefined' && visionSystem && typeof visionSystem.revealUnit === 'function') visionSystem.revealUnit(u, q.moonlightSec, this.team);
  const s = this._diana;
  let m = s.marks.get(u);
  if (!m) {
    m = { mesh: null, key: null, until: 0 };
    // 원작: 챔피언은 Q_Moonlight_Champ(달빛이 붙은 사람 자신의 화면은 _Self), 나머지는 Q_Moonlight
    const key = 'moon' + (++s.markSeq);
    const champ = _dianaIsChamp(u);
    if (_dianaLol(this, champ ? 'Diana_Base_Q_Moonlight_Champ' : 'Diana_Base_Q_Moonlight', 'unit', { unit: u, key, untilDead: true, viewerName: champ ? 'Diana_Base_Q_Moonlight_Champ_Self' : null })) m.key = key;
    else m.mesh = _dianaMakeRing(45, DIANA_MOON, 0.8);
    s.marks.set(u, m);
  }
  m.until = performance.now() + q.moonlightSec * 1000;
};
function _dianaHasMoonlight(u) {
  const e = u && (u.statusEffects || []).find((x) => x.id === 'dianaMoonlight' && x.expiresAt > performance.now());
  return !!e;
}
CharacterController.prototype._dianaConsumeMoonlight = function() {
  const s = this._diana;
  for (const [u, m] of s.marks) {
    if (typeof clearStatus === 'function') clearStatus(u, 'dianaMoonlight');
    _dianaDispose(m.mesh); if (m.key) _dianaLolStop(this, m.key);
  }
  s.marks.clear();
};
CharacterController.prototype._dianaTickMarks = function() {
  const s = this._diana, now = performance.now();
  for (const [u, m] of s.marks) {
    if (now >= m.until || !(u.hp > 0) || !_dianaHasMoonlight(u)) { _dianaDispose(m.mesh); if (m.key) _dianaLolStop(this, m.key); s.marks.delete(u); continue; }
    const up = getWorldPosition(u);
    if (up && m.mesh) { m.mesh.position.set(up.x, (up.y || 0) + BASE_UNIT * 2.2, up.z); m.mesh.rotation.y += 0.05; }
  }
};

/* ---------------- Q - 초승달 검기 ---------------- */
// Hermite 곡선(게임 데이터 mSplineInfo): 시작점 P0, 끝점 P1, 접선 T0·T1 = 계수 × |P1−P0| (x = 오른쪽, z = 앞 - P0→P1 기준).
// 오른쪽 = (−앞.z, 0, 앞.x): 위에서 내려다보는 카메라에서 처음엔 오른쪽으로 나가 왼쪽으로 휘는 반시계 방향 호가 된다.
function dianaHermitePoints(p0, p1, cp1, cp2, samples = 48) {
  const fx = p1.x - p0.x, fz = p1.z - p0.z, d = Math.hypot(fx, fz) || 1e-6;
  const ux = fx / d, uz = fz / d, rx = -uz, rz = ux;
  const t0x = d * (cp1[0] * rx + cp1[1] * ux), t0z = d * (cp1[0] * rz + cp1[1] * uz);
  const t1x = d * (cp2[0] * rx + cp2[1] * ux), t1z = d * (cp2[0] * rz + cp2[1] * uz);
  const pts = [], cum = [0];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples, t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    pts.push(new THREE.Vector3(h00 * p0.x + h10 * t0x + h01 * p1.x + h11 * t1x, p0.y, h00 * p0.z + h10 * t0z + h01 * p1.z + h11 * t1z));
    if (i) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  }
  return { pts, cum, length: cum[cum.length - 1] };
}
function _dianaPathAt(path, dist) {
  const { pts, cum } = path;
  if (dist <= 0) return pts[0].clone();
  if (dist >= path.length) return pts[pts.length - 1].clone();
  let i = 1; while (i < cum.length - 1 && cum[i] < dist) i++;
  const a = cum[i - 1], b = cum[i], f = b > a ? (dist - a) / (b - a) : 0;
  return new THREE.Vector3().lerpVectors(pts[i - 1], pts[i], f);
}
// 선분 a→b(XZ)에서 점 p까지의 거리
function _dianaSegDist(p, a, b) {
  const abx = b.x - a.x, abz = b.z - a.z, l2 = abx * abx + abz * abz;
  const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2)) : 0;
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}
// 목표 지점(사거리 밖이면 최대 사거리로 당긴다 - 위키 "cast at max")
CharacterController.prototype._dianaQTarget = function(mouseWorldPoint) {
  const q = this._champData().Q, me = this.root.position;
  const dir = mouseWorldPoint ? new THREE.Vector3(mouseWorldPoint.x - me.x, 0, mouseWorldPoint.z - me.z) : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0);
  let dist = dir.length();
  if (dist < 1e-6) { dir.set(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0); dist = 0; }
  dir.normalize();
  // [추정] 아주 가까운 지점은 100까지 띄운다(곡선이 한 점으로 줄지 않게) - 원작의 최소 거리는 확인하지 못했다
  dist = Math.max(lolRangeToWorld(100), Math.min(dist, lolRangeToWorld(q.range)));
  return { dir, point: new THREE.Vector3(me.x + dir.x * dist, me.y, me.z + dir.z * dist) };
};
CharacterController.prototype._dianaCastQ = function(mouseWorldPoint, free = false) {
  if (!this._dianaCastGate()) return;
  const q = this._champData().Q;
  const { dir, point } = this._dianaQTarget(mouseWorldPoint);
  if (!this._payCost('Q', free)) return;
  this._dianaOnAbilityCast();
  const lvl = Math.max(1, this.skillLevels.Q || 1);
  this._dianaBeginCast('Q', dir, q.castTimeSec, ['Spell1'], () => {
    const me = this.root.position;
    // 시작점: 시전 방향 기준 오른쪽 20.9·앞 81.8(게임 데이터 mStartPositionOffset). 목표 지점은 시전 때 정한 그대로.
    const f = new THREE.Vector3(point.x - me.x, 0, point.z - me.z);
    if (f.lengthSq() < 1e-10) f.copy(dir); f.normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const p0 = new THREE.Vector3(me.x + r.x * lolRangeToWorld(q.startOffset[0]) + f.x * lolRangeToWorld(q.startOffset[1]), me.y,
      me.z + r.z * lolRangeToWorld(q.startOffset[0]) + f.z * lolRangeToWorld(q.startOffset[1]));
    const end = point.clone().setY(me.y);
    const bolt = { lvl, ap: this.stats.abilityPower || 0, end, hit: new Set(), arms: [], exploded: false };
    for (const arm of [q.outer, q.inner]) {
      const path = dianaHermitePoints(p0, end, arm.cp1, arm.cp2);
      const a = { path, traveled: 0, speed: lolRangeToWorld(arm.speed), prev: p0.clone(), cur: p0.clone(), done: false, mesh: null };
      // 원작: 두 갈래 모두 Diana_Base_Q_Trail(게임 데이터 mMissileEffectKey - 바깥 Diana_Q_Trail_Outer, 안 {063a7720}이 같은 정의)
      if (!_dianaLolLocal(this, 'Diana_Base_Q_Trail', 'track', { dir: f, track: () => (a.done ? null : a.cur), trackDist: () => a.traveled, trackPathAt: (d) => _dianaPathAt(a.path, d), spawnOpts: DIANA_Q_TRAIL_RULES })) a.mesh = _dianaMakeOrb(arm === q.outer ? 34 : 26, arm === q.outer ? DIANA_MOON : DIANA_PALE);
      bolt.arms.push(a);
    }
    this._diana.bolts.push(bolt);
  });
};
// 262차: Q 검기 꼬리의 꼬리 해석(공식 Q1 영상과 맞춘 것 - docs/KNOWN_LIMITATIONS.md 262차)
//   trailFullWidth: birthScale.x = 꼬리 전체 폭(빔·광선과 같은 해석). 예전 반폭 해석은 영상보다 2배 넓었다.
//   subStepRot: 휘어 나는 동안 한 단계(1/30초) 안의 입자 방향을 나눈다. 예전엔 단계마다 꺾여 꼬리가 부채꼴 조각으로 갈라졌다.
//   trailStretchU: 반복 길이가 없는 꼬리(Trail_Alpha, 둥근 빛 텍스처)는 텍스처를 꼬리 길이에 늘인다. 예전엔 가장자리 한 줄(검정)만 읽어 보이지 않았다.
const DIANA_Q_TRAIL_RULES = { trailFullWidth: true, subStepRot: true, trailStretchU: true };
CharacterController.prototype._dianaQHit = function(bolt, u) {
  const q = this._champData().Q;
  const raw = skillVal(q.damageByLevel, bolt.lvl) + q.apRatio * bolt.ap;
  this._dianaMagic(u, raw);
  this._dianaApplyMoonlight(u);
  if (!_dianaLolOn()) _dianaFx(getWorldPosition(u)); // 원작 Q_Tar 정의는 공개되지 않았다 - 달빛 표시(Q_Moonlight_Champ)가 적중을 보여 준다
  debugSkillHit('Diana Q(초승달 검기)', u, { dmg: raw.toFixed(1) });
};
CharacterController.prototype._dianaTickBolts = function(dt) {
  const s = this._diana, q = this._champData().Q;
  for (let i = s.bolts.length - 1; i >= 0; i--) {
    const b = s.bolts[i];
    for (const arm of b.arms) {
      if (arm.done) continue;
      arm.traveled = Math.min(arm.path.length, arm.traveled + arm.speed * dt);
      const cur = _dianaPathAt(arm.path, arm.traveled);
      // 검기가 이번 프레임에 지나간 구간에 닿은 적(적마다 한 번 - 두 갈래·폭발 통틀어)
      for (const u of getAllEnemyUnits()) {
        if (b.hit.has(u) || !_dianaHittable(this, u)) continue;
        const up = getWorldPosition(u); if (!up) continue;
        if (_dianaSegDist(up, arm.prev, cur) <= lolRangeToWorld(q.missileRadius) + getCollisionRadius(u)) { b.hit.add(u); this._dianaQHit(b, u); }
      }
      arm.prev = cur; arm.cur = cur;
      if (arm.mesh) arm.mesh.position.set(cur.x, cur.y + BASE_UNIT * 0.7, cur.z);
      if (arm.traveled >= arm.path.length - 1e-6) { arm.done = true; _dianaDispose(arm.mesh); arm.mesh = null; }
    }
    // [추정] 두 갈래가 모두 목표 지점에 닿으면 폭발한다(위키 "exploding at the target location" - 어느 갈래 기준인지는 확인 못 함)
    if (!b.exploded && b.arms.every((a) => a.done)) {
      b.exploded = true;
      let hits = 0;
      for (const { unit } of findEnemiesInRadius(b.end, q.explosionRadius)) {
        if (b.hit.has(unit) || !_dianaHittable(this, unit)) continue;
        b.hit.add(unit); this._dianaQHit(b, unit); hits++;
      }
      if (typeof visionSystem !== 'undefined' && visionSystem && typeof visionSystem.grantVision === 'function') visionSystem.grantVision(b.end.clone(), q.explosionRadius, q.sightSec, this.team);
      if (!_dianaLol(this, 'Diana_Base_Q_End', 'fixed', { position: b.end.clone() })) s.fields.push({ mesh: _dianaMakeRing(q.explosionRadius, DIANA_MOON, 0.5), center: b.end.clone(), until: performance.now() + 350 });
      if (!b.hit.size) debugSkillMiss('Diana Q(초승달 검기)', '맞은 대상 없음');
      else debugSkillHit('Diana Q(초승달 검기) 폭발', this, { hits, total: b.hit.size });
      s.bolts.splice(i, 1);
    }
  }
};

/* ---------------- W - 은빛 가호 ---------------- */
CharacterController.prototype._dianaWShieldAmount = function(lvl) {
  const w = this._champData().W;
  const raw = skillVal(w.shieldByLevel, lvl) + w.shieldApRatio * (this.stats.abilityPower || 0) + w.shieldBonusHpRatio * (typeof getUnitBonusHealth === 'function' ? getUnitBonusHealth(this) : 0);
  return raw * (typeof getShieldReceivedMultiplier === 'function' ? getShieldReceivedMultiplier(this) : 1);
};
CharacterController.prototype._dianaCastW = function(mouseWorldPoint, free = false) {
  if (!this._dianaCastGate()) return;
  if (!this._payCost('W', free)) return;
  this._dianaOnAbilityCast();
  const w = this._champData().W, s = this._diana;
  const lvl = Math.max(1, this.skillLevels.W || 1);
  this._dianaEndOrbs(); // (재사용 대기시간 중이라 보통 없다 - 비용 없는 테스트 시전에 대비)
  addShield(this, 'dianaW', this._dianaWShieldAmount(lvl), w.shieldSec);
  _dianaLol(this, 'Diana_Base_W_Cas', 'unit');
  _dianaLol(this, 'Diana_Base_W_Shield', 'unit', { key: 'wshield', stopAfter: w.shieldSec });
  s.wShieldFx = true;
  s.wCdHeld = this.cooldowns.W; // 재사용 대기시간은 구체가 다 사라진 뒤 흐른다(위키 cdstart)
  s.orbs = [];
  for (let k = 0; k < w.orbs; k++) {
    const o = { phase: (k * 2 * Math.PI) / w.orbs, alive: true, mesh: null, at: null };
    s.orbs.push(o);
    // 원작: 구체 하나마다 Diana_Base_W_Orb(게임 데이터 DianaOrbsMissile mMissileEffectKey)
    if (!_dianaLolLocal(this, 'Diana_Base_W_Orb', 'track', { track: () => (o.alive && s.orbs && s.orbs.includes(o) ? o.at : null) })) o.mesh = _dianaMakeOrb(30, DIANA_MOON);
  }
  s.orbAngle = 0; s.orbUntil = performance.now() + w.orbSec * 1000; s.orbLvl = lvl; s.orbAp = this.stats.abilityPower || 0; s.orbsPopped = 0;
  // 즉시 시전 - 평타·이동 중이 아니면 동작만 보여 준다(행동을 끊지 않는다)
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Spell2'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false });
  debugSkillHit('Diana W(은빛 가호)', this, { shield: getShieldById(this, 'dianaW').toFixed(1) });
};
CharacterController.prototype._dianaOrbPos = function(o) {
  // 반시계 방향(위에서 볼 때 +x → −z): 각도가 늘면 (cos, −sin)
  const w = this._champData().W, me = this.root.position, a = o.phase + this._diana.orbAngle, r = lolRangeToWorld(w.orbitRadius);
  return new THREE.Vector3(me.x + Math.cos(a) * r, me.y, me.z - Math.sin(a) * r);
};
CharacterController.prototype._dianaPopOrb = function(o, at) {
  const w = this._champData().W, s = this._diana;
  o.alive = false; _dianaDispose(o.mesh); o.mesh = null;
  const raw = skillVal(w.orbDamageByLevel, s.orbLvl) + w.orbApRatio * s.orbAp;
  let hits = 0;
  for (const { unit } of findEnemiesInRadius(at, w.explosionRadius)) {
    if (!_dianaHittable(this, unit)) continue;
    this._dianaMagic(unit, raw); hits++;
    _dianaLol(this, 'Diana_Base_W_Tar', 'unit', { unit });
  }
  if (!_dianaLol(this, 'Diana_Base_W_Orb_End', 'fixed', { position: at.clone() })) _dianaFx(at, DIANA_PALE);
  s.orbsPopped++;
  debugSkillHit('Diana W 구체 폭발', this, { hits, dmg: raw.toFixed(1), popped: s.orbsPopped });
  // 세 개가 모두 터지면: 남은 보호막에 같은 보호막을 한 번 더 얹고 지속시간을 새로 고친다(위키 Pale Cascade 2)
  if (s.orbsPopped >= w.orbs) {
    const left = getShieldById(this, 'dianaW');
    addShield(this, 'dianaW', left + this._dianaWShieldAmount(s.orbLvl), w.shieldSec);
    _dianaLol(this, 'Diana_Base_W_Refreshed', 'unit', { key: 'wshield', stopAfter: w.shieldSec }); s.wShieldFx = true;
    debugSkillHit('Diana W 보호막 다시 얹기', this, { shield: getShieldById(this, 'dianaW').toFixed(1) });
  }
};
CharacterController.prototype._dianaTickOrbs = function(dt) {
  const s = this._diana, w = this._champData().W;
  if (!s.orbs) return;
  this.cooldowns.W = Math.max(this.cooldowns.W || 0, s.wCdHeld || 0); // 구체가 남아 있는 동안 재사용 대기시간을 멈춰 둔다
  s.orbAngle += w.orbitRadPerSec * dt;
  for (const o of s.orbs) {
    if (!o.alive) continue;
    const at = this._dianaOrbPos(o);
    o.at = at.clone().setY(at.y + BASE_UNIT * 0.9);
    if (o.mesh) o.mesh.position.set(at.x, at.y + BASE_UNIT * 0.9, at.z);
    for (const u of getAllEnemyUnits()) {
      if (!_dianaHittable(this, u)) continue;
      const up = getWorldPosition(u);
      if (up && getHorizontalDistance(up, at) <= getCollisionRadius(u) + lolRangeToWorld(w.orbContactLol)) { this._dianaPopOrb(o, at); break; }
    }
  }
  if (performance.now() >= s.orbUntil || !s.orbs.some((o) => o.alive)) this._dianaEndOrbs();
};
CharacterController.prototype._dianaEndOrbs = function() {
  const s = this._diana; if (!s || !s.orbs) return;
  for (const o of s.orbs) _dianaDispose(o.mesh);
  s.orbs = null;
  if (s.wCdHeld) this.cooldowns.W = Math.max(this.cooldowns.W || 0, s.wCdHeld); // 여기서부터 재사용 대기시간이 흐른다
  s.wCdHeld = 0;
};

/* ---------------- E - 월광 쇄도 ---------------- */
CharacterController.prototype._dianaCastE = function(mouseWorldPoint, free = false) {
  if (!this._dianaCastGate() || (typeof isRooted === 'function' && isRooted(this))) return;
  const e = this._champData().E;
  const target = this.currentTarget;
  if (!target || !_dianaHittable(this, target)) return;
  if (!isInRange(this, target, e.range)) return;
  if (!this._payCost('E', free)) return;
  this._dianaOnAbilityCast();
  const lvl = Math.max(1, this.skillLevels.E || 1), ap = this.stats.abilityPower || 0;
  const from = this.root.position.clone();
  const tp = getWorldPosition(target);
  const dir = new THREE.Vector3().subVectors(tp, from).setY(0);
  const near = worldDistanceToLol(dir.length()) <= e.throughRange;
  if (dir.lengthSq() > 1e-8) { dir.normalize(); this.faceDirectionInstant(dir); } else dir.set(0, 0, 1).applyQuaternion(this.root.quaternion);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'dianaE'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false;
  this.setState(STATE.E_CAST);
  this.playFirstAvailable(['Spell4'], { loop: THREE.LoopOnce, fade: 0.04, clampWhenFinished: true });
  _dianaLol(this, 'Diana_Base_R_Dash_Start', 'fixed', { position: from.clone(), dir: dir.clone() }); // 원작(옛 R 이름): 출발 자리 잔상·빛
  const speed = lolRangeToWorld(e.dashSpeed);
  // 가까운 대상(400 안)은 그 자리를 지나간다 - 대상 너머 throughLol 지점까지[추정 거리]. 멀면 대상 자리까지 따라간다.
  const arrive = () => {
    const tPos = getWorldPosition(target);
    const reached = tPos && getHorizontalDistance(this.root.position, tPos) <= lolRangeToWorld(150) + getCollisionRadius(target) + getCollisionRadius(this);
    const hadMoon = _dianaHasMoonlight(target);
    if (reached && target.hp > 0) {
      const raw = skillVal(e.damageByLevel, lvl) + e.apRatio * ap;
      this._dianaMagic(target, raw);
      if (!_dianaLol(this, 'Diana_Base_R_Tar', 'unit', { unit: target })) _dianaFx(tPos);
      _dianaLol(this, 'Diana_Base_R_End', 'unit');
      debugSkillHit('Diana E(월광 쇄도)', target, { dmg: raw.toFixed(1), moonlight: hadMoon });
    } else debugSkillMiss('Diana E(월광 쇄도)', '대상에 닿지 못함');
    // 돌진이 끝나면(끊겨도) 모든 적의 달빛을 거둔다. 대상에게 달빛이 있었으면 지금 재사용 대기시간이 0.25초(대상이 돌진 중 죽어도).
    this._dianaConsumeMoonlight();
    if (hadMoon && (reached || !(target.hp > 0))) {
      this.cooldowns.E = Math.min(this.cooldowns.E || 0, e.moonlightResetSec);
      _dianaLol(this, 'Diana_Base_R_Teleport_Success', 'unit'); // 원작: 달빛 대상에게 닿아 재사용 대기시간이 돌아옴[추정 - 이름으로 고름]
    }
    if (this.currentActionKey === 'dianaE') { this.currentActionKey = null; this.currentPhase = null; this.currentTarget = target.hp > 0 ? target : null; this._resumeAfterAction(); }
  };
  if (near) {
    const to = tp.clone().addScaledVector(dir, lolRangeToWorld(e.throughLol) + getCollisionRadius(target)).setY(from.y);
    const duration = Math.max(0.05, getHorizontalDistance(from, to) / speed);
    this._dashState = { from, to, duration, elapsed: 0, faceDir: dir.clone(), onArrive: arrive };
  } else {
    this._dashState = {
      from, to: tp.clone().setY(from.y), duration: 3, elapsed: 0, faceDir: dir.clone(),
      follow: { target, speed, stopDist: 0, lastTargetPos: tp.clone() },
      onArrive: arrive,
    };
  }
};

/* ---------------- R - 달빛 낙하 ---------------- */
CharacterController.prototype._dianaCastR = function(mouseWorldPoint, free = false) {
  if (!this._dianaCastGate()) return;
  if (!this._payCost('R', free)) return;
  this._dianaOnAbilityCast();
  const r = this._champData().R;
  const lvl = Math.max(1, this.skillLevels.R || 1);
  _dianaLol(this, 'Diana_Base_E_Precas', 'unit', { stopAfter: r.castTimeSec + 0.2 }); // 원작(옛 E 이름): 시전 중 발밑 달 무늬
  this._dianaBeginCast('R', null, r.castTimeSec, ['Spell3'], () => {
    const me = this.root.position.clone();
    let champs = 0, pulled = 0;
    const lol = _dianaLol(this, 'Diana_Base_E_Cas', 'unit');
    for (const { unit } of findEnemiesInRadius(me, r.radius)) {
      if (!_dianaHittable(this, unit)) continue;
      pulled++;
      if (_dianaIsChamp(unit)) champs++;
      _dianaLol(this, 'Diana_Base_E_Tar', 'unit', { unit });
      // 다이애나 쪽으로 최대 225 끌어당긴다(맞닿는 거리보다 가까이는 오지 않는다) - 공용 강제 이동(tickPullEffects)이 공중에 뜸을 건다.
      if (unit.mesh && !unit.isStructure) {
        const from = unit.mesh.position.clone();
        const d = new THREE.Vector3(me.x - from.x, 0, me.z - from.z), dist = d.length();
        const stopAt = getCollisionRadius(this) + getCollisionRadius(unit);
        const move = Math.max(0, Math.min(lolRangeToWorld(r.pullMaxLol), dist - stopAt));
        if (dist > 1e-6 && move > 1e-4) unit._pullState = { from, to: new THREE.Vector3(from.x + d.x / dist * move, from.y, from.z + d.z / dist * move), duration: r.pullSec, elapsed: 0 };
        else applyStatus(unit, { id: 'dianaR_air', type: 'KNOCKUP', duration: r.pullSec, value: 1, source: this });
      }
      if (typeof visionSystem !== 'undefined' && visionSystem && typeof visionSystem.revealUnit === 'function') visionSystem.revealUnit(unit, r.pullSec, this.team);
      // 끌려간 뒤 2초 둔화
      this._champTimeout(() => {
        if (unit.hp > 0) applyStatus(unit, { id: 'dianaR_slow', type: 'SLOW', duration: r.slowSec, value: skillVal(r.slowPercentByLevel, lvl) / 100, source: this });
      }, r.pullSec * 1000);
    }
    if (!lol) this._diana.fields.push({ mesh: _dianaMakeRing(r.radius, DIANA_PALE, 0.5), follow: true, until: performance.now() + 400 });
    debugSkillHit('Diana R(달빛 낙하) 끌어당김', this, { pulled, champs });
    // 적 챔피언을 끌어당겼으면 1초 뒤 다이애나 주변에 달빛이 떨어진다(2명째부터 추가 피해). 못 끌어당겼으면 떨어지지 않는다(위키).
    if (champs > 0) {
      // 원작: 달빛이 내려오는 몸(R_Cas - 원작 몸 메시)
      _dianaLol(this, 'Diana_Base_R_Cas', 'unit');
      // 하늘의 달·빛줄기: 적 화면은 원작 Indicator_Red(붉은 범위 고리 포함), 아군 화면은 고리를 뺀 사본(아군 정의 미공개 - 공식 영상 기준)
      //   둘 다 보내고 보는 사람 화면마다 고른다(온라인 참가자 쪽도 각자 고른다)
      _dianaLol(this, 'Diana_Base_R_Indicator_Red', 'unit', { key: 'rind', only: 'enemy', team: this.team, stopAfter: r.delaySec });
      _dianaLol(this, 'Diana_Base_R_Indicator_Ally', 'unit', { key: 'rinda', only: 'ally', team: this.team, stopAfter: r.delaySec });
      this._diana.moonfall = { at: performance.now() + r.delaySec * 1000, lvl, ap: this.stats.abilityPower || 0, champs, mesh: lol ? null : _dianaMakeRing(r.radius, DIANA_MOON, 0.3) };
    }
  });
};
CharacterController.prototype._dianaTickMoonfall = function() {
  const s = this._diana, m = s.moonfall; if (!m) return;
  const me = this.root.position;
  if (m.mesh) m.mesh.position.set(me.x, me.y + 0.03, me.z);
  if (performance.now() < m.at) return;
  s.moonfall = null; _dianaDispose(m.mesh); _dianaLolStop(this, 'rind'); _dianaLolStop(this, 'rinda');
  if (!this._dianaIsAlive()) return;
  const r = this._champData().R;
  const raw = skillVal(r.damageByLevel, m.lvl) + r.apRatio * m.ap
    + Math.max(0, m.champs - 1) * (skillVal(r.perExtraChampByLevel, m.lvl) + r.perExtraChampApRatio * m.ap);
  let hits = 0;
  for (const { unit } of findEnemiesInRadius(me.clone(), r.radius)) {
    if (!_dianaHittable(this, unit)) continue;
    this._dianaMagic(unit, raw, true); hits++;
    if (!_dianaLolOn()) _dianaFx(getWorldPosition(unit), DIANA_MOON); // 원작 R_Hit_* 정의는 공개되지 않았다
  }
  if (!_dianaLol(this, 'Diana_Base_R_explosion', 'fixed', { position: me.clone() })) s.fields.push({ mesh: _dianaMakeRing(r.radius, 0xffffff, 0.7), center: me.clone(), until: performance.now() + 450 });
  debugSkillHit('Diana R(달빛 낙하) 달빛', this, { hits, champs: m.champs, dmg: raw.toFixed(1) });
};

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._dianaTickFields = function() {
  const s = this._diana, now = performance.now(), me = this.root.position;
  for (let i = s.fields.length - 1; i >= 0; i--) {
    const f = s.fields[i];
    if (now >= f.until) { _dianaDispose(f.mesh); s.fields.splice(i, 1); continue; }
    const at = f.follow ? me : f.center;
    if (f.mesh && at) f.mesh.position.set(at.x, (at.y || 0) + 0.03, at.z);
  }
};
CharacterController.prototype._dianaUpdate = function(dt) {
  if (this.championId !== 'diana' || !this._diana) return;
  const s = this._diana, now = performance.now();
  if (typeof dianaLolVfxUpdate === 'function') dianaLolVfxUpdate(this);
  if (s.wShieldFx && !(getShieldById(this, 'dianaW') > 0)) { s.wShieldFx = false; _dianaLolStop(this, 'wshield'); } // 보호막이 깨지면 원작 보호막 이펙트도 끝
  if (s.stacks && now >= s.stackUntil) { s.stacks = 0; s.stackUntil = 0; }
  if (s.bolts.length) this._dianaTickBolts(dt);
  if (s.orbs) this._dianaTickOrbs(dt);
  if (s.marks.size) this._dianaTickMarks();
  if (s.moonfall) this._dianaTickMoonfall();
  if (s.fields.length) this._dianaTickFields();
};
CharacterController.prototype._dianaReset = function() {
  const s = this._diana;
  if (s) {
    for (const b of s.bolts) for (const a of b.arms) _dianaDispose(a.mesh);
    if (s.orbs) for (const o of s.orbs) _dianaDispose(o.mesh);
    for (const m of s.marks.values()) _dianaDispose(m.mesh);
    for (const f of s.fields) _dianaDispose(f.mesh);
    if (s.moonfall) _dianaDispose(s.moonfall.mesh);
    for (const k of Object.keys(this._dianaLolKeyed || {})) _dianaLolStop(this, k);
  }
  this._diana = { markSeq: 0, wShieldFx: false, stacks: 0, stackUntil: 0, empUntil: 0, bolts: [], orbs: null, orbAngle: 0, orbUntil: 0, orbLvl: 1, orbAp: 0, orbsPopped: 0, wCdHeld: 0, marks: new Map(), fields: [], moonfall: null };
};
// 죽으면: 구체·떨어질 달빛을 거둔다(보호막은 공용 사망 처리가 지운다). 이미 날아간 검기는 끝까지 간다(원작과 같은지는 확인 못 함).
CharacterController.prototype._dianaOnDeath = function() {
  const s = this._diana; if (!s) return;
  this._dianaEndOrbs();
  if (s.moonfall) { _dianaDispose(s.moonfall.mesh); s.moonfall = null; }
  for (const k of ['pbuf', 'pbufbody', 'wshield', 'rind', 'rinda']) _dianaLolStop(this, k);
  s.stacks = 0; s.stackUntil = 0; s.empUntil = 0;
};

// 공용 평타 흐름 안의 다이애나 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.diana = {
  // 평타 동작을 중첩에 맞춘다: 0중첩 Attack1, 1중첩 Attack2, 2중첩(베기) Attack3(위키 "Each attack has a distinct animation")
  beforeAttackSwing(c) { if (c._diana) c.comboIndex = c._diana.stacks || 0; },
  onHit(c, target) { c._dianaOnBasicAttackHit(target, null); },
  onStructureHit(c, target, applyFn) { c._dianaOnBasicAttackHit(target, applyFn); }, // 위키: 베기는 구조물에도 들어간다
};
// 캐릭터 본체(character_controller.js)·사망(controller_lifecycle.js) 안의 다이애나 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.diana = {
  bonusAttackSpeedPercent(c) { return c._dianaBonusAs(); },
  update(c, dt) { c._dianaUpdate(dt); },
  onDeath(c) { c._dianaOnDeath(); },
};
// 평타·대기·이동 클립 고정(action_timing.js CHAMPION_ACTION_DATA_HOOKS 설명 참고) - DB의 Attack1·2·3, Idle1·Run_Base.
CHAMPION_ACTION_DATA_HOOKS.diana = {
  attackClips(resolver) { const v = actionDbClips('diana', 'attackAnimationNames', resolver); return v.length ? v : null; },
  adjust(data, resolver) { pinDbIdleMove(data, 'diana', resolver); },
};
