/* ============================================================
   올라프(Olaf) 전투 로직 - 185차
   ------------------------------------------------------------
   수치는 전부 champion_data.js의 olaf 항목(출처·추정 표시도 그쪽 주석).

   - 패시브(광전사의 분노): 잃은 체력에 비례해 추가 공격 속도·생명력 흡수(체력 30% 이하에서 최대, 레벨에 따라 50~100%·8~25%).
     공격 속도는 _syncDynamicStats(매 프레임), 생명력 흡수는 item_system.js applyItemPhysicalVamp가 olafPassiveLifeSteal로 더한다.
   - Q(역류): 0.25초 시전 뒤 도끼가 커서 쪽(425~1000)으로 날아가며 닿는 적 모두에게 물리 피해·둔화(날아간 거리 400→1초, 800→3초),
     적 챔피언은 방어력 20% 감소 4초. 끝자리에 도끼가 꽂혀 Q 재사용 대기시간이 끝날 때까지 남는다.
     올라프가 도끼를 주우면 재사용 대기시간이 "던진 뒤 2.5초"로 줄어든다(이미 지났으면 바로 쓸 수 있다).
   - W(버티기): 즉시. 5초 공격 속도, 2.5초 보호막(잃은 체력 비례), 평타 초기화.
   - E(무모한 강타): 대상 지정(325). 고정 피해, 체력 소모(피해의 40%) - 처치하면 돌려받는다. 평타마다 재사용 대기시간 1초(몬스터 2초) 감소.
   - R(라그나로크): 기본 지속 효과 방어력·마법 저항력. 사용 시(기절 중에도) 이동 불가·방해 효과를 지우고 3초 면역, 공격력 증가,
     챔피언에게 평타·E를 맞히면 2.5초 연장, 처음 1초 동안 적 챔피언 쪽으로 이동할 때 이동 속도.
   ============================================================ */

CharacterController.prototype._olafIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};
CharacterController.prototype._olafCastGate = function() {
  return this._olafIsAlive() && !isSilenced(this) && !isCrowdControlled(this);
};
function _olafHittable(c, u) {
  if (!u || u.hp <= 0 || u.isStructure || u.isWard || u.isUntargetable || u.isDead) return false;
  return !(typeof canRealmInteract === 'function' && !canRealmInteract(c, u));
}
// 원작 능력치 성장 곡선(레벨 1→18)으로 시작값~끝값 사이를 고른다(계산식 ByCharLevelInterpolation, mScaleByStatProgressionMultiplier).
function _olafByLevel(start, end, level) {
  const k = typeof statGrowthFactor === 'function' ? statGrowthFactor(level) / statGrowthFactor(18) : (Math.max(1, level) - 1) / 17;
  return start + (end - start) * Math.max(0, Math.min(1, k));
}

/* ---------------- 이펙트(원작 형식은 olaf_lol_vfx.js - 없으면 단순 도형) ---------------- */
const OLAF_AXE = 0xc9d3dc, OLAF_RAGE = 0xff4a2a;
const _olafLol = (c, name, at, opts) => typeof olafLolPlay === 'function' && olafLolPlay(c, name, at, opts);
const _olafLolStop = (c, key, hard) => { if (typeof olafLolStop === 'function') olafLolStop(c, key, hard); };
function _olafDispose(m) {
  if (!m) return;
  if (m.parent) m.parent.remove(m);
  m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
// 187차: 도끼 - 올라프 모델에서 오른 도끼(R_weapon 뼈에 묶인 삼각형)를 떼어 내 그린다.
//   원작 Q 도끼 메시(Olaf_Base_Q_olaf_axe_02.scb)가 공개되지 않아 손에 든 도끼를 그대로 쓴다(같은 텍스처·같은 크기).
//   모양: 바깥(위치·방향) → 안('spin' - X축으로 돈다) → 도끼(자루가 +Y, 날이 +Y 끝, 날의 넓은 면이 Y-Z 평면 = 세로로 돌며 날아간다).
//   모델이 없으면 단순 도형(자루 + 날).
function _olafAxeGeometry(c) {
  if (c._olafAxeGeo !== undefined) return c._olafAxeGeo;
  c._olafAxeGeo = null;
  let sm = null;
  if (c.model) c.model.traverse((o) => { if (!sm && o.isSkinnedMesh && o.skeleton && o.geometry) sm = o; });
  if (!sm) return null;
  const bones = sm.skeleton.bones, bi = bones.findIndex((b) => /^r_weapon$/i.test(b.name || ''));
  const g = sm.geometry, at = g.attributes, pos = at.position, nor = at.normal, uv = at.uv, si = at.skinIndex, sw = at.skinWeight;
  if (bi < 0 || !pos || !si || !sw || !sm.skeleton.boneInverses[bi]) return null;
  const own = (v) => {
    const w = [sw.getX(v), sw.getY(v), sw.getZ(v), sw.getW(v)], j = [si.getX(v), si.getY(v), si.getZ(v), si.getW(v)];
    let k = 0; for (let i = 1; i < 4; i++) if (w[i] > w[k]) k = i;
    return j[k] === bi;
  };
  // 묶음 자세(모델 공간) → 무기 뼈 공간
  const m = new THREE.Matrix4().multiplyMatrices(sm.skeleton.boneInverses[bi], sm.bindMatrix), nm = new THREE.Matrix3().getNormalMatrix(m);
  const idx = g.index, n = idx ? idx.count : pos.count, P = [], N = [], U = [], v = new THREE.Vector3();
  for (let t = 0; t + 2 < n; t += 3) {
    const tri = [0, 1, 2].map((k) => (idx ? idx.getX(t + k) : t + k));
    if (!tri.every(own)) continue;
    for (const i of tri) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m); P.push(v.x, v.y, v.z);
      if (nor) { v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); }
      if (uv) U.push(uv.getX(i), uv.getY(i));
    }
  }
  if (P.length < 9 * 8) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (N.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  if (U.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  // 가장 긴 축(자루)을 +Y로, 가장 얇은 축을 X로
  geo.computeBoundingBox();
  const sz = geo.boundingBox.getSize(new THREE.Vector3()), ax = ['x', 'y', 'z'].sort((a, b) => sz[b] - sz[a]); // 긴 → 짧은
  const basis = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const r = new THREE.Matrix4().makeBasis(basis[ax[2]], basis[ax[0]], basis[ax[1]]).transpose(); // 긴 축 → Y, 중간 축 → Z, 짧은 축 → X
  geo.applyMatrix4(r);
  if (r.determinant() < 0) geo.scale(-1, 1, 1); // 거울상이 되면 면 방향이 뒤집히므로 되돌린다
  geo.computeBoundingBox();
  const ctr = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-ctr.x, -ctr.y, -ctr.z);
  // 날(넓은 쪽)이 +Y 끝이 되게: 위·아래 절반 중 Z로 더 넓게 퍼진 쪽이 날
  const p2 = geo.attributes.position; let upW = 0, dnW = 0;
  for (let i = 0; i < p2.count; i++) { const w = Math.abs(p2.getZ(i)); if (p2.getY(i) > 0) upW = Math.max(upW, w); else dnW = Math.max(dnW, w); }
  if (dnW > upW) geo.rotateX(Math.PI);
  // 뼈 공간 → 월드 크기(모델 크기·skinScale 포함)
  sm.updateWorldMatrix(true, false);
  const sc = bones[bi].getWorldScale(new THREE.Vector3());
  geo.scale(sc.x, sc.y, sc.z);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  c._olafAxeGeo = { geo, material: sm.material };
  return c._olafAxeGeo;
}
CharacterController.prototype._olafMakeAxe = function() {
  const outer = new THREE.Group(), spin = new THREE.Group();
  outer.name = 'olafAxe'; spin.name = 'spin';
  outer.add(spin);
  const src = _olafAxeGeometry(this);
  if (src) {
    const mat = Array.isArray(src.material) ? src.material[0] : src.material;
    const mesh = new THREE.Mesh(src.geo.clone(), mat ? mat.clone() : new THREE.MeshStandardMaterial({ color: OLAF_AXE }));
    mesh.castShadow = true;
    // 202차: 원작 Q 도끼는 손에 든 도끼보다 크다 - 공식 Q1 영상에서 날아가는·꽂힌 도끼 길이가 올라프 키(약 165)와 비슷하다
    const len0 = src.geo.boundingBox.max.y - src.geo.boundingBox.min.y;
    const want = typeof lolRangeToWorld === 'function' ? lolRangeToWorld(OLAF_Q_AXE_LEN) : len0;
    const k = len0 > 1e-6 ? want / len0 : 1;
    mesh.scale.setScalar(k);
    spin.add(mesh);
    outer.userData.axeLen = len0 * k;
  } else {
    const s = BASE_UNIT;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.04 * s, 0.9 * s, 6), new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.8 }));
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05 * s, 0.32 * s, 0.42 * s), new THREE.MeshStandardMaterial({ color: OLAF_AXE, metalness: 0.7, roughness: 0.3 }));
    blade.position.set(0, 0.32 * s, 0.2 * s);
    spin.add(handle, blade);
    outer.userData.axeLen = 0.9 * s;
  }
  if (typeof scene !== 'undefined' && scene) scene.add(outer);
  if (typeof netMirror === 'function') netMirror(outer, { via: [this, '_olafMakeAxe'] }); // 참가자 쪽도 같은 메서드로 모델 도끼를 만든다
  return outer;
};
// 날아가는 자세(세로로 돈다)·꽂힌 자세(날이 땅에 박히고 자루가 비스듬히 선다)
const OLAF_Q_AXE_LEN = 165; // 202차: Q 도끼 길이(LoL 단위)
const OLAF_Q_AXE_TILT = 22 * Math.PI / 180; // 꽂힌 도끼 자루가 땅과 이루는 각(공식 Q1 영상 1.5~5초)
// 꽂힌 자세: 날(+Y 끝)이 던진 방향 앞쪽 땅에 박히고, 자루는 던진 쪽으로 낮게 누워 있다
function _olafAxeLandedPose(mesh, pos, dir) {
  const len = (mesh && mesh.userData && mesh.userData.axeLen) || BASE_UNIT, a = OLAF_Q_AXE_TILT, h = len * 0.42;
  const c = new THREE.Vector3(pos.x - dir.x * Math.cos(a) * h, pos.y + Math.sin(a) * h, pos.z - dir.z * Math.cos(a) * h);
  _olafAxePose(mesh, c, dir, Math.PI / 2 + a); // X축으로 90°+a 돌리면 +Y(날)가 앞쪽·아래(앞 cos a, 아래 sin a)를 향한다
}
function _olafAxePose(mesh, pos, dir, spinAngle) {
  if (!mesh) return;
  mesh.position.copy(pos);
  mesh.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
  const spin = mesh.children[0];
  if (spin) spin.rotation.set(spinAngle, 0, 0);
}
function _olafFx(pos, color) {
  if (typeof vfx !== 'undefined' && vfx && pos) vfx.spawn('hit', pos.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0)), undefined, { color });
}
const _olafFxPos = (u) => (getWorldPosition(u) || new THREE.Vector3()).clone();

/* ---------------- 시전 공통(리산드라와 같은 처리) ---------------- */
CharacterController.prototype._olafBeginCast = function(slot, dir, castTimeSec, clipNames, fire) {
  const key = 'olaf' + slot;
  if (dir) this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = key; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE[slot + '_CAST']);
  const clip = this.resolveClip(clipNames);
  this.playFirstAvailable(clipNames, { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: true });
  const fireTimer = this._champTimeout(() => {
    if (this.currentActionKey !== key || !this._olafIsAlive()) return;
    this.currentPhase = 'ACTIVE';
    fire();
    if (this.currentActionKey !== key) return;
    this.currentPhase = 'RECOVERY'; this.phaseCancelable = true;
    if (this.pendingMove || this.pendingCast) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, castTimeSec * 1000);
  this._actionTimers.push(fireTimer);
  const doneTimer = this._champTimeout(() => {
    if (this.currentActionKey === key) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, Math.max(castTimeSec + 0.05, clip ? Math.min(clip.duration, castTimeSec + 0.5) : castTimeSec + 0.3) * 1000);
  this._actionTimers.push(doneTimer);
};

/* ---------------- 패시브 - 광전사의 분노 ---------------- */
// 0(체력 가득) ~ 1(체력 30% 이하)
CharacterController.prototype._olafRageRatio = function() {
  if (!(this.maxHp > 0) || !(this.hp > 0)) return 0;
  const p = this._champData().passive;
  const missing = 1 - this.hp / this.maxHp;
  return Math.max(0, Math.min(1, missing / (1 - p.maxStatsThreshold)));
};
CharacterController.prototype._olafPassiveAsBonus = function() {
  const p = this._champData().passive;
  return this._olafRageRatio() * _olafByLevel(p.maxAttackSpeedStart, p.maxAttackSpeedEnd, this.champLevel || 1);
};
function olafPassiveLifeSteal(c) {
  if (!c || c.championId !== 'olaf' || typeof c._olafRageRatio !== 'function') return 0;
  const p = c._champData().passive;
  return c._olafRageRatio() * _olafByLevel(p.maxLifeStealStart, p.maxLifeStealEnd, c.champLevel || 1);
}

/* ---------------- Q - 역류 ---------------- */
// 도끼가 떨어지는 거리(LoL) - 커서 거리 want에서. 조준 표시(skill_aim_system.js)도 같은 규칙으로 그린다.
// 202차(공식 위키): 최소 사거리보다 가까우면 최소까지, 최대 사거리보다 가깝게 던지면 목표보다 약 50 더 날아간다(최대 1000)
function olafQLandDistLol(q, want) {
  return want < q.minRange ? q.minRange : Math.min(q.range, want + (want < q.range ? (q.landExtraDist || 0) : 0));
}
CharacterController.prototype._olafCastQ = function(mouseWorldPoint, free = false) {
  if (!this._olafCastGate()) return;
  const q = this._champData().Q;
  const to = mouseWorldPoint ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0) : null;
  const dir = to && to.lengthSq() > 1e-8 ? to.clone().normalize() : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0).normalize();
  const wantLol = to ? worldDistanceToLol(to.length()) : q.range;
  // 202차(공식 위키): 최대 사거리보다 가깝게 던지면 목표보다 약 50 더 날아간다
  const distLol = olafQLandDistLol(q, wantLol);
  if (!this._payCost('Q', free)) return;
  const lvl = Math.max(1, this.skillLevels.Q || 1);
  const s = this._olaf;
  // 202차(공식 위키): 땅에 있던 도끼는 그대로 둔다(제 시간이 다 될 때까지) - 하나 더 던질 수 있다
  s.qThrownAt = performance.now();
  const cdTotal = this.cooldowns.Q > 0 ? this.cooldowns.Q : (q.cooldown || 9); // 도끼가 떨어진 뒤 남는 시간 = Q 재사용 대기시간(스킬 가속 적용)
  this._olafBeginCast('Q', dir, q.castTimeSec, ['Spell1'], () => {
    const origin = this.root.position.clone();
    const m = {
      origin, dir: dir.clone(), traveled: 0, maxDist: lolRangeToWorld(distLol), speed: lolRangeToWorld(q.missileSpeed),
      halfWidth: lolRangeToWorld(q.width) * 0.5, lvl, bonusAd: this._getBonusAD(), hit: new Set(), mesh: null, fxKey: 'qMis' + (++s.serial), cdTotal,
    };
    s.missile = m;
    // 시전 빛(Olaf_Q_cas)은 원작 애니메이션 이벤트(Spell1)가 낸다. 도끼는 모델에서 떼어 낸 것, 꼬리·반짝이는 원작 형식 이펙트.
    m.mesh = this._olafMakeAxe();
    const fxOpts = { position: origin.clone().setY(origin.y + BASE_UNIT * 0.7), dir, speed: m.speed, length: m.maxDist, stopAfter: m.maxDist / m.speed + 0.05 };
    _olafLol(this, 'Olaf_Base_Q_mis', 'path', Object.assign({ key: m.fxKey }, fxOpts));
    _olafLol(this, 'Olaf_Base_Q_ChildTrail', 'path', Object.assign({ key: m.fxKey + 'c' }, fxOpts));
  });
};
CharacterController.prototype._olafQHit = function(m, u, alongWorld) {
  const q = this._champData().Q;
  const raw = skillVal(q.damageByLevel, m.lvl) + q.bonusAdRatio * m.bonusAd + (u.isMonster && q.monsterBonusByLevel ? skillVal(q.monsterBonusByLevel, m.lvl) : 0); // 202차: 몬스터 추가 피해
  applyDamage(u, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isAbility: true, source: this });
  if (u.hp > 0) {
    // 둔화 지속시간은 도끼가 날아간 거리(맞은 자리까지): 1초 + 400을 넘어 75 날아갈 때마다 0.25초, 최대 3초(공식 위키)
    const d = worldDistanceToLol(alongWorld);
    const sec = Math.min(q.slowMaxSec, q.slowMinSec + q.slowStepSec * Math.max(0, Math.floor((d - q.slowMinDist) / q.slowStepDist + 1e-9)));
    applyStatus(u, { id: 'olafQ_slow', type: 'SLOW', duration: sec, value: skillVal(q.slowPercentByLevel, m.lvl) / 100, source: this });
    if (u.isChampion) applyStatus(u, { id: 'olafQ_shred', type: 'ARMOR_SHRED', duration: q.shredSec, value: q.shredPercent / 100, source: this });
    _olafLol(this, 'Olaf_Base_Q_slow', 'unit', { unit: u, stopAfter: sec });
  }
  if (!_olafLol(this, 'Olaf_Base_Q_tar', 'fixed', { position: _olafFxPos(u), dir: m.dir })) _olafFx(getWorldPosition(u), OLAF_AXE);
  debugSkillHit('Olaf Q(역류)', u, { dmg: raw.toFixed(1), distLol: worldDistanceToLol(alongWorld).toFixed(0) });
};
CharacterController.prototype._olafTickMissile = function(dt) {
  const s = this._olaf, m = s.missile;
  const prev = m.traveled;
  m.traveled = Math.min(m.maxDist, m.traveled + m.speed * dt);
  for (const u of getAllEnemyUnits()) {
    if (!_olafHittable(this, u) || m.hit.has(u)) continue;
    const up = getWorldPosition(u); if (!up) continue;
    const r = getCollisionRadius(u);
    const contact = missileSweepContact(up.x - m.origin.x, up.z - m.origin.z, m.dir.x, m.dir.z, prev, m.traveled, m.halfWidth + r); // 240차
    if (contact < 0) continue;
    m.hit.add(u);
    const along = (up.x - m.origin.x) * m.dir.x + (up.z - m.origin.z) * m.dir.z; // 둔화 시간은 예전처럼 대상 중심까지의 거리로 센다
    this._olafQHit(m, u, Math.max(0, Math.min(m.maxDist, along)));
  }
  // 세로로 빙글빙글 돈다(원작 정의 birthRotationalVelocity0 X -1200도/초)
  // 202차: 도끼가 커져서 도는 동안 땅에 닿지 않게 도는 중심을 반 길이보다 높게
  if (m.mesh) _olafAxePose(m.mesh, new THREE.Vector3(m.origin.x + m.dir.x * m.traveled, m.origin.y + Math.max(BASE_UNIT * 0.7, ((m.mesh.userData && m.mesh.userData.axeLen) || 0) * 0.55), m.origin.z + m.dir.z * m.traveled), m.dir, (m.traveled / m.speed) * (1200 * Math.PI / 180));
  if (m.traveled >= m.maxDist - 1e-6) {
    // 202차(공식 위키): 떨어질 때 반경 100 안의 적도 맞는다(날아가며 이미 맞은 대상 제외)
    const land = new THREE.Vector3(m.origin.x + m.dir.x * m.maxDist, 0, m.origin.z + m.dir.z * m.maxDist);
    const ir = lolRangeToWorld(this._champData().Q.impactRadius || 0);
    if (ir > 0) for (const u of getAllEnemyUnits()) {
      if (!_olafHittable(this, u) || m.hit.has(u)) continue;
      const up = getWorldPosition(u); if (!up) continue;
      if (Math.hypot(up.x - land.x, up.z - land.z) > ir + getCollisionRadius(u)) continue;
      m.hit.add(u); this._olafQHit(m, u, m.maxDist);
    }
    if (!m.hit.size) debugSkillMiss('Olaf Q(역류)', '맞은 대상 없음');
    _olafLolStop(this, m.fxKey, true); _olafLolStop(this, m.fxKey + 'c', false);
    s.missile = null;
    this._olafLandAxe(land, m.dir, m.mesh, m.cdTotal);
  }
};
// 끝자리에 도끼가 꽂힌다 - 떨어진 뒤 Q 재사용 대기시간만큼 남는다(202차, 공식 위키). 여러 개가 동시에 있을 수 있다.
CharacterController.prototype._olafLandAxe = function(pos, dir, flyingMesh, cdTotal) {
  const s = this._olaf;
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.clampPosition) pos = howlingAbyssMap.clampPosition(pos);
  pos.y = this.root.position.y;
  const mesh = flyingMesh || this._olafMakeAxe();
  _olafAxeLandedPose(mesh, pos, dir);
  const key = 'qAxe' + (++s.serial), now = performance.now();
  _olafLol(this, 'Olaf_Base_Q_Axe_Ally', 'fixed', { position: pos.clone(), dir, key });
  _olafLol(this, 'Olaf_Base_Q_Axe_Smoke', 'fixed', { position: pos.clone(), dir });
  const life = cdTotal > 0 ? cdTotal : (this._champData().Q.cooldown || 9);
  s.axes.push({ pos, dir: dir.clone(), mesh, key, landedAt: now, expiresAt: now + life * 1000 });
};
CharacterController.prototype._olafRemoveAxe = function(axe, pickedUp) {
  const s = this._olaf;
  if (!s || !axe) return;
  const i = s.axes.indexOf(axe); if (i >= 0) s.axes.splice(i, 1);
  _olafDispose(axe.mesh);
  _olafLolStop(this, axe.key, true);
  if (pickedUp) _olafLol(this, 'Olaf_Base_Q_buf_pickup', 'unit', {});
};
CharacterController.prototype._olafTickAxe = function() {
  const s = this._olaf, q = this._champData().Q, now = performance.now();
  for (const a of s.axes.slice()) {
    // 제 시간(떨어진 뒤 Q 재사용 대기시간)이 다 되면 사라진다
    if (now >= a.expiresAt) { this._olafRemoveAxe(a, false); continue; }
    if (!this._olafIsAlive()) continue;
    const d = getHorizontalDistance(this.root.position, a.pos);
    if (d > lolRangeToWorld(q.pickupRadius) + (this.collisionRadius || 0)) continue;
    // 줍기: 현재 재사용 대기시간을 "떨어진 뒤 2.5초(스킬 가속 적용)"로 - 이미 지났으면 바로
    const elapsed = (now - a.landedAt) / 1000;
    const target = typeof abilityHasteCooldown === 'function' ? abilityHasteCooldown(this, q.pickupCooldownSec, 'Q') : q.pickupCooldownSec;
    if (this.cooldowns.Q > 0) this.cooldowns.Q = Math.max(0, Math.min(this.cooldowns.Q, target - elapsed));
    this._olafRemoveAxe(a, true);
    debugSkillHit('Olaf Q(도끼 줍기)', this, { cd: (this.cooldowns.Q || 0).toFixed(2) });
  }
};

/* ---------------- W - 버티기 ---------------- */
CharacterController.prototype._olafCastW = function(mouseWorldPoint, free = false) {
  if (!this._olafCastGate()) return;
  if (!this._payCost('W', free)) return;
  const w = this._champData().W;
  const lvl = Math.max(1, this.skillLevels.W || 1);
  applyStatus(this, { id: 'olafW_as', type: 'AS_BUFF', duration: w.durationSec, value: skillVal(w.attackSpeedPercentByLevel, lvl) / 100, source: this });
  const missing = Math.min(Math.max(0, this.maxHp - this.hp), this.maxHp * (1 - w.shieldMaxThreshold));
  const shield = (skillVal(w.shieldByLevel, lvl) + w.shieldMissingHpRatio * missing) * (typeof getShieldReceivedMultiplier === 'function' ? getShieldReceivedMultiplier(this) : 1);
  addShield(this, 'olafW', shield, w.shieldSec);
  this._olaf.wUntil = performance.now() + w.durationSec * 1000;
  if (typeof this.resetAttackTimer === 'function') this.resetAttackTimer(); // 평타 초기화
  if (typeof this.recomputeStats === 'function') this.recomputeStats();
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Spell2'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false });
  if (_olafLol(this, 'Olaf_Base_W_cas', 'unit', {})) {
    // 도끼 둘(무기 뼈마다)에 붉은 빛
    // 202차: 발동 때 두 도끼 둘레에 주황·빨강 고리(공식 W1 영상 3.45초)
    _olafLol(this, 'Olaf_Base_W_cas_weap', 'bone', { bone: 'R_weapon' });
    _olafLol(this, 'Olaf_Base_W_cas_weap', 'bone', { bone: 'L_weapon' });
    _olafLol(this, 'Olaf_Base_W_buf_blood', 'bone', { bone: 'R_weapon', key: 'wBuf', stopAfter: w.durationSec });
    _olafLol(this, 'Olaf_Base_W_buf_blood', 'bone', { bone: 'L_weapon', key: 'wBufL', stopAfter: w.durationSec });
    _olafLol(this, 'Olaf_Base_W_shield', 'unit', { key: 'wShield', stopAfter: w.shieldSec });
  } else _olafFx(this.root.position, 0xff6a4a);
  debugSkillHit('Olaf W(버티기)', this, { shield: shield.toFixed(1), as: skillVal(w.attackSpeedPercentByLevel, lvl) });
};

/* ---------------- E - 무모한 강타 ---------------- */
CharacterController.prototype._olafETarget = function() {
  const t = this.currentTarget;
  if (!t || t === this || t.hp <= 0 || t.isDead || t.isStructure || t.isUntargetable) return null;
  if ((t.team || ENEMY_TEAM) === (this.team || PLAYER_TEAM)) return null;
  if (typeof canRealmInteract === 'function' && !canRealmInteract(this, t)) return null;
  return t;
};
CharacterController.prototype._olafECastTime = function() {
  const e = this._champData().E;
  const bonus = typeof this._totalBonusAttackSpeed === 'function' ? this._totalBonusAttackSpeed() : 0;
  return e.castTimeSec - (e.castTimeSec - e.castTimeMinSec) * Math.max(0, Math.min(1, bonus / e.castTimeAsCap));
};
CharacterController.prototype._olafEDamage = function(lvl) {
  const e = this._champData().E;
  return skillVal(e.damageByLevel, lvl) + e.adRatio * (this.stats.attackDamage || 0);
};
CharacterController.prototype._olafCastE = function(mouseWorldPoint, free = false) {
  if (!this._olafCastGate()) return;
  const e = this._champData().E;
  const target = this._olafETarget();
  if (!target) { debugSkillMiss('Olaf E(무모한 강타)', '대상 없음'); return; }
  if (!isInRange(this, target, e.range)) { debugSkillMiss('Olaf E(무모한 강타)', 'out of range'); return; }
  if (!this._payCost('E', free)) return;
  const lvl = Math.max(1, this.skillLevels.E || 1);
  const dir = new THREE.Vector3().subVectors(getWorldPosition(target), this.root.position).setY(0);
  // 시전 손 빛(Olaf_E_cas)은 원작 애니메이션 이벤트(Spell3)가 낸다. 번개(Olaf_E_Swipe)는 피해 순간 아래에서.
  this._olafBeginCast('E', dir.lengthSq() > 1e-8 ? dir.normalize() : null, this._olafECastTime(), ['Spell3'], () => {
    if (!(target.hp > 0) || target.isDead || target.isUntargetable) { debugSkillMiss('Olaf E(무모한 강타)', '대상 없음'); return; }
    const raw = this._olafEDamage(lvl);
    // 체력 소모(피해의 40%) - 자기 체력으로는 죽지 않는다(1 남김)
    const cost = free ? 0 : raw * e.healthCostPercent;
    if (cost > 0) { this.hp = Math.max(1, this.hp - cost); if (typeof updateBars === 'function') updateBars(this); }
    const hpBefore = target.hp, floored = typeof isFlooredTrainingDummy === 'function' && isFlooredTrainingDummy(target);
    const dealt = applyDamage(target, { rawDamage: raw, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1, isAbility: true, source: this }) || 0;
    const killed = !floored && hpBefore > 0 && (hpBefore <= dealt || target.hp <= 0);
    if (killed && cost > 0) { this.hp = Math.min(this.maxHp, this.hp + cost); if (typeof updateBars === 'function') updateBars(this); } // 처치하면 돌려받는다
    if (target.isChampion) this._olafExtendR();
    _olafLol(this, 'Olaf_Base_E_Swipe', 'fixed', { position: _olafFxPos(target), dir: this._olafFacing() }); // 대상에 내리꽂히는 번개
    if (!_olafLol(this, 'Olaf_Base_E_tar', 'fixed', { position: _olafFxPos(target), dir: this._olafFacing() })) _olafFx(getWorldPosition(target), 0xffe9a8);
    debugSkillHit('Olaf E(무모한 강타)', target, { dmg: raw.toFixed(1), hpCost: cost.toFixed(1), killed });
  });
};
CharacterController.prototype._olafFacing = function() {
  return new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0).normalize();
};
// 평타가 맞을 때(controller_combat.js _onBasicAttackHit): E 재사용 대기시간 1초(몬스터 2초) 감소, 챔피언이면 R 연장
CharacterController.prototype._olafOnBasicAttackHit = function(target, isCritical = false) {
  if (!target) return;
  _olafLol(this, isCritical ? 'Olaf_Base_BA_tar_crit_01' : 'Olaf_Base_BA_tar_01', 'fixed', { position: _olafFxPos(target), dir: this._olafFacing() });
  // 202차: 패시브 흡혈로 회복할 때 몸에 초록 반짝이(공식 W1·P1 영상) - 너무 잦지 않게 0.35초 간격
  const nowMs = performance.now();
  if (this.hp < this.maxHp && olafPassiveLifeSteal(this) > 0.005 && !(this._olaf && this._olaf.lsFxAt > nowMs - 350)) { if (this._olaf) this._olaf.lsFxAt = nowMs; _olafLol(this, 'Olaf_Base_P_lifesteal', 'unit', {}); }
  const e = this._champData().E;
  if ((this.skillLevels.E || 0) >= 1 && this.cooldowns.E > 0) this.cooldowns.E = Math.max(0, this.cooldowns.E - (target.isMonster ? e.monsterRefreshSec : e.attackRefreshSec));
  if (target.isChampion) this._olafExtendR();
};

/* ---------------- R - 라그나로크 ---------------- */
// 면역(남이 건 것만 막는다 - 01_status_effect_system.js applyStatus). 둔화·방어력 감소는 막지 않는다.
const OLAF_R_IMMUNE = new Set(['STUN', 'ROOT', 'SILENCE', 'CHARM', 'FEAR', 'TAUNT', 'KNOCKUP', 'SUPPRESSION']);
function olafIsCcImmune(u, type) {
  return !!(u && u.championId === 'olaf' && u._olaf && u._olaf.rUntil > performance.now() && (!type || OLAF_R_IMMUNE.has(type)));
}
CharacterController.prototype._olafRActive = function() {
  return !!(this._olaf && this._olaf.rUntil > performance.now());
};
CharacterController.prototype._olafRResist = function() {
  const lvl = this.skillLevels ? (this.skillLevels.R || 0) : 0;
  return lvl >= 1 ? skillVal(this._champData().R.passiveResistByLevel, lvl) : 0;
};
// recomputeStats()가 부른다 - 활성 중 공격력(10/20/30 + 총 공격력 25%). total은 이 보너스를 더하기 전 총 공격력.
CharacterController.prototype._olafRBonusAd = function(total) {
  if (!this._olafRActive()) return 0;
  const r = this._champData().R, lvl = Math.max(1, this._olaf.rLvl || 1);
  return skillVal(r.flatAdByLevel, lvl) + r.totalAdRatio * (total || 0);
};
CharacterController.prototype._olafCastR = function(mouseWorldPoint, free = false) {
  // 기절·침묵 중에도 쓸 수 있다(게임 데이터 canCastWhileDisabled) - 살아 있기만 하면
  if (!this._olafIsAlive()) return;
  if (!this._payCost('R', free)) return;
  const r = this._champData().R, s = this._olaf, now = performance.now();
  s.rLvl = Math.max(1, this.skillLevels.R || 1);
  s.rUntil = now + r.durationSec * 1000;
  s.rHasteUntil = now + r.hasteSec * 1000;
  if (typeof setUnitSizeMod === 'function') setUnitSizeMod(this, 'olafR', 1 + (r.sizePercent || 0) / 100); // 202차: 크기 10% 증가(공식 위키)
  // 정화: 걸려 있는 이동 불가·방해 효과를 지운다
  this.statusEffects = (this.statusEffects || []).filter((e) => !(OLAF_R_IMMUNE.has(e.type) && e.source !== this));
  if (this._yasuoAirborne) this._yasuoAirborne.elapsed = this._yasuoAirborne.duration; // 공중에 뜬 상태도 바로 내려온다
  if (typeof refreshUnitCcTags === 'function') refreshUnitCcTags(this);
  applyStatus(this, { id: 'olafR_ms', type: 'MS_BUFF', duration: r.hasteSec, value: skillVal(r.hastePercentByLevel, s.rLvl) / 100, source: this });
  this.recomputeStats();
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Spell4'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false });
  if (_olafLol(this, 'Olaf_Base_R_cas', 'unit', {})) {
    _olafLol(this, 'Olaf_Base_R_buf', 'model', { key: 'rBuf' }); // 몸 전체가 붉게(몸에 덧칠)
    _olafLol(this, 'Olaf_Base_R_buff_weap', 'bone', { bone: 'R_weapon', key: 'rWeap' });
    _olafLol(this, 'Olaf_Base_R_buff_weap', 'bone', { bone: 'L_weapon', key: 'rWeapL' });
  } else _olafFx(this.root.position, OLAF_RAGE);
  debugSkillHit('Olaf R(라그나로크)', this, { ad: this._olafRBonusAd(this.stats.attackDamage).toFixed(1) });
};
CharacterController.prototype._olafExtendR = function() {
  if (!this._olafRActive()) return;
  // 202차(공식 위키 "by and up to 2.5"): 남은 시간이 2.5초보다 짧으면 2.5초로 - 계속 쌓이지 않는다
  this._olaf.rUntil = Math.max(this._olaf.rUntil, performance.now() + this._champData().R.extendSec * 1000);
};
CharacterController.prototype._olafEndR = function() {
  const s = this._olaf;
  s.rUntil = 0; s.rHasteUntil = 0;
  clearStatus(this, 'olafR_ms');
  if (typeof setUnitSizeMod === 'function') setUnitSizeMod(this, 'olafR', 1);
  for (const k of ['rBuf', 'rWeap', 'rWeapL']) _olafLolStop(this, k, false);
  this.recomputeStats();
};
// _syncDynamicStats(): R 이동 속도는 적 챔피언 쪽으로 갈 때만(세트 Q와 같은 방식)
function olafRHasteApplies(c) {
  const t = c.currentTarget, maxD = typeof lolRangeToWorld === 'function' ? lolRangeToWorld((CHAMPION_DATA.olaf.R.hasteRange) || 2000) : Infinity;
  if (c.isChasing && t && t.isChampion && t.hp > 0) { const tp = getWorldPosition(t); if (!tp || Math.hypot(tp.x - c.root.position.x, tp.z - c.root.position.z) <= maxD) return true; }
  if (!c.targetPos) return false;
  const dx = c.targetPos.x - c.root.position.x, dz = c.targetPos.z - c.root.position.z;
  const len = Math.hypot(dx, dz); if (len < 1e-4) return false;
  // 이동 방향 45° 안에 적 챔피언이 있으면 "그쪽으로 간다"고 본다[추정]
  for (const u of (typeof getAllEnemyUnits === 'function' ? getAllEnemyUnits() : [])) {
    if (!u.isChampion || !(u.hp > 0)) continue;
    const p = getWorldPosition(u); if (!p) continue;
    const ux = p.x - c.root.position.x, uz = p.z - c.root.position.z, ul = Math.hypot(ux, uz);
    if (ul > 1e-4 && ul <= maxD && (ux * dx + uz * dz) / (ul * len) > Math.SQRT1_2) return true;
  }
  return false;
}

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._olafUpdate = function(dt) {
  if (this.championId !== 'olaf' || !this._olaf) return;
  if (typeof olafLolVfxUpdate === 'function') olafLolVfxUpdate(this);
  const s = this._olaf, now = performance.now();
  if (s.missile) this._olafTickMissile(dt);
  if (s.axes.length) this._olafTickAxe();
  if (s.rUntil && now >= s.rUntil && this.currentActionKey !== 'olafE') this._olafEndR(); // 무모한 강타 시전 중에는 끝나지 않는다(공식 위키)
  // R 랭크(기본 지속 효과 방어력·마법 저항력)가 바뀌면 능력치를 다시 계산한다
  const rl = this.skillLevels ? (this.skillLevels.R || 0) : 0;
  if (rl !== s.rStatLvl) { s.rStatLvl = rl; this.recomputeStats(); }
};
CharacterController.prototype._olafReset = function() {
  const s = this._olaf;
  if (s) {
    if (s.missile) { _olafDispose(s.missile.mesh); _olafLolStop(this, s.missile.fxKey, true); _olafLolStop(this, s.missile.fxKey + 'c', true); }
    for (const a of s.axes || []) { _olafDispose(a.mesh); _olafLolStop(this, a.key, true); }
    for (const k of ['wBuf', 'wBufL', 'wShield', 'rBuf', 'rWeap', 'rWeapL']) _olafLolStop(this, k, true);
  }
  this._olaf = { missile: null, axes: [], qThrownAt: 0, wUntil: 0, rUntil: 0, rHasteUntil: 0, rLvl: 0, rStatLvl: -1, serial: 0,
    get axe() { return this.axes.length ? this.axes[this.axes.length - 1] : null; } }; // 가장 최근 도끼(점검 도구·시험용)
  if (typeof setUnitSizeMod === 'function') setUnitSizeMod(this, 'olafR', 1);
};
// 죽으면 라그나로크가 끝난다. 이미 날아간 도끼·땅의 도끼는 그대로 둔다(땅의 도끼는 Q 재사용 대기시간이 끝나면 사라진다).
CharacterController.prototype._olafOnDeath = function() {
  const s = this._olaf;
  if (!s) return;
  if (s.rUntil) this._olafEndR();
  for (const k of ['wBuf', 'wBufL', 'wShield']) _olafLolStop(this, k, true);
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.olaf = {
  onHit(c, target, ctx) { c._olafOnBasicAttackHit(target, ctx.isCritical); }, // 185차: E 재사용 대기시간 감소·R 연장(187차: 적중 이펙트)
};

// 196차: 캐릭터 본체(character_controller.js) 안의 올라프 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.olaf = {
  adjustAttackDamage(c) { c.stats.attackDamage += c._olafRBonusAd(c.stats.attackDamage); }, // 185차: R 공격력
  bonusResists(c) { return c._olafRResist(); }, // 185차: R 기본 지속 효과(방어력·마법 저항력)
  // 185차: R 이동 속도는 적 챔피언 쪽으로 갈 때만
  adjustMoveSpeedBuff(c, msBuff) {
    const olafRms = getStatus(c, 'olafR_ms');
    if (olafRms && typeof olafRHasteApplies === 'function' && !olafRHasteApplies(c)) msBuff = Math.max(0, msBuff - (olafRms.value || 0));
    return msBuff;
  },
  bonusAttackSpeedPercent(c) { return c._olaf ? c._olafPassiveAsBonus() : 0; }, // 185차: 광전사의 분노
  update(c, dt) { c._olafUpdate(dt); },
  onDeath(c) { if (typeof c._olafOnDeath === 'function') c._olafOnDeath(); }, // 185차: 라그나로크 끝(197차에 옮김)
};
