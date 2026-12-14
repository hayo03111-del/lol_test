/* ============================================================
   오른(Ornn) 전투 로직 - 126차
   ------------------------------------------------------------
   쉔·그웬·아트록스와 같은 패턴 - CharacterController.prototype 확장. 수치는 전부 champion_data.js의 ornn 항목
   (CommunityDragon 게임 데이터 ornn.bin + Data Dragon 설명). 상태는 둘로 나눈다:
     this._ornn   - 평범한 값만(온라인 대전에서 그대로 보낸다 - NET_CHAMP_STATE_KEY)
     this._ornnFx - 씬 메시·진행 중 투사체·대상 참조(보내지 않는다)
   용암 기둥(ornnPillars)은 맵 전체에 하나뿐인 목록이다(누구의 기둥이든 지형으로 막고, 오른 E가 부순다).

   원작 규칙(게임 데이터·설명):
   - 패시브(간이 대장간): 추가 방어력·추가 마법 저항력 10% 증가. 전투 중이 아니면 기지 밖에서도 소모품이 아닌 아이템을 산다
     (item_system.js buyItem·shop_ui.js에서 ornnCanForgeHere로 확인). 걸작 아이템 강화·4초 정신 집중은 없다(근사).
   - Q(용암 균열): 0.3초 시전 뒤 750 앞으로 균열(폭 130, 속도 1800 - 항상 끝까지, 지형에 닿으면 거기서 멈춤). 지나간 적에게
     물리 피해 20~120 + 총 공격력 110%, 2초 40% 둔화. 끝에 4초 동안 용암 기둥(지형).
   - W(불꽃 풀무질): 0.75초 동안 저지 불가로 앞으로 걸으며(이동 속도 35% 감소) 불을 5번 뿜는다(앞 500 × 폭 175, 마지막 560).
     한 번에 대상 최대 체력 2.4~3.2%(최소 16~56) 마법 피해. 마지막 불꽃은 3초 "불안정".
   - 불안정: 다음 이동 불가 효과의 지속 시간 +30%, 대상 최대 체력 9~17%(오른 레벨) 마법 피해(효과는 한 번 쓰면 사라진다).
     오른이 불안정한 대상을 평타로 치면 뒤로 밀어낸다(밀어내기가 이동 불가 효과라 위 추가 피해가 터진다).
   - E(화염 돌진): 0.35초 시전 뒤 650 돌진(속도 1600, 폭 350). 지나간 적에게 물리 피해 80~260 + 추가 방어력 40% + 추가 마법 저항력 40%.
     지형(맵 끝·용암 기둥)에 부딪히면(끝에서 150 안까지 포함) 반경 360 충격파 - 1.25초 공중에 뜸, 돌진에 안 맞은 적에게 같은 피해.
     부딪힌 용암 기둥은 부서진다.
   - R(대장장이 신의 부름): 0.5초 시전 뒤 겨눈 방향 2500 지점에 불의 정령 - 오른 쪽으로 다가오며 점점 빨라진다(450 → 1200).
     밟힌 적: 마법 피해 125~225 + 주문력 20%, 2초 40~60% 둔화, 3초 불안정. 정령이 있는 동안 재시전하면 450 박치기 돌진 -
     정령에 닿으면 정령이 오른의 방향으로 1650 속도로 다시 달린다(폭 400). 이때 처음 닿는 적 챔피언은 1초, 나머지는 0.5초
     공중에 뜸 + 같은 피해 + 다시 불안정. 재사용 대기시간은 정령이 처음 길을 다 가거나 박치기한 뒤부터 돈다.
   원작과 다른 점(명시): 기둥 반경·밀어내기 거리·정령 가속도·박치기 속도·두 번째 정령 거리는 게임 데이터에서 찾지 못해 추정
   (champion_data.js "[추정]"). 기둥은 길 찾기 없이 겹친 유닛을 밖으로 밀어낸다.
   이펙트(127차)는 ornn_lol_vfx.js(원작 정의 39개). 이 파일은 _ornnLolPlay·_ornnLolStop으로 부른다(못 읽으면 단순 도형).
   ============================================================ */

/* ---------------- 공용 ---------------- */
// 127차: 원작 형식 이펙트(ornn_lol_vfx.js) - 그 파일이 없어도(테스트 등) 스킬은 그대로 돈다. 못 읽으면 단순 도형.
function _ornnLolPlay(c, name, at, opts) { return typeof ornnLolPlay === 'function' ? ornnLolPlay(c, name, at, opts) : false; }
function _ornnLolStop(c, key, hard) { if (typeof ornnLolStop === 'function') ornnLolStop(c, key, hard); }
function _ornnLolOn() { return typeof ornnLolVfxActive === 'function' && ornnLolVfxActive(); }
let _ornnUnitSeq = 0;
function _ornnUnitKey(u) { if (!u) return 'x'; if (!u._ornnFxId) u._ornnFxId = ++_ornnUnitSeq; return String(u._ornnFxId); }
CharacterController.prototype._ornnIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};
CharacterController.prototype._ornnAimDir = function(mouseWorldPoint) {
  const dir = mouseWorldPoint
    ? new THREE.Vector3(mouseWorldPoint.x - this.root.position.x, 0, mouseWorldPoint.z - this.root.position.z)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0);
  if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0);
  return dir.normalize();
};
CharacterController.prototype._ornnSpellTarget = function(u) {
  return !!u && u.hp > 0 && !u.isStructure && !u.isWard && !u.isUntargetable && !u.isDead && !(typeof canRealmInteract === 'function' && !canRealmInteract(this, u));
};
CharacterController.prototype._ornnLevelLerp = function(at1, at18) {
  const lvl = Math.max(1, Math.min(18, this.champLevel || 1));
  return at1 + (at18 - at1) * (lvl - 1) / 17;
};
// 대상 판정 원이 선분(a → b, 반폭 halfLol) 안에 드는가(LoL 단위)
function _ornnSegmentHit(u, a, b, halfLol) {
  const p = getWorldPosition(u); if (!p) return false;
  const rL = worldDistanceToLol(getCollisionRadius(u));
  const abx = b.x - a.x, abz = b.z - a.z, len2 = abx * abx + abz * abz;
  const t = len2 > 1e-12 ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2)) : 0;
  return worldDistanceToLol(Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t))) <= halfLol + rL;
}
function _ornnFxColor(hex) { return { color: hex }; }
function _ornnHitFx(u, color = 0xff7a1a) {
  if (typeof vfx === 'undefined' || !u) return;
  const p = getWorldPosition(u); if (!p) return;
  vfx.spawn('hit', p.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.8, 0)), undefined, _ornnFxColor(color));
}
function _ornnTelegraph(owner, opts) {
  if (typeof skillTelegraphs === 'undefined' || !skillTelegraphs) return null;
  return skillTelegraphs.spawn({ team: owner.team || (typeof PLAYER_TEAM !== 'undefined' ? PLAYER_TEAM : 'BLUE'), owner, ...opts });
}
function _ornnDisposeObject(o) {
  if (!o) return;
  if (o.parent) o.parent.remove(o);
  o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); });
}

/* ---------------- 용암 기둥(지형) ---------------- */
const ornnPillars = []; // { x, z, r(월드), until(ms), bornAt, owner, mesh }
if (typeof window !== 'undefined') window.ornnPillars = ornnPillars; // 점검 도구용(ornnSpawnPillar는 아래에서)
function ornnPillarAt(x, z, padWorld = 0) {
  const now = performance.now();
  for (const p of ornnPillars) if (p.until > now && Math.hypot(x - p.x, z - p.z) < p.r + padWorld) return p;
  return null;
}
// 지형인가(맵 밖 또는 용암 기둥). padWorld: 기둥과 겹치는 데 쓰는 유닛 반경.
function ornnTerrainAt(pos, padWorld = 0) {
  const map = (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap) || null;
  if (map && typeof map.isInsidePlayableArea === 'function' && !map.isInsidePlayableArea(pos)) return { kind: 'map' };
  const p = ornnPillarAt(pos.x, pos.z, padWorld);
  return p ? { kind: 'pillar', pillar: p } : null;
}
function _ornnPillarMesh(rWorld) {
  const g = new THREE.Group(); g.name = 'ornnPillar';
  const h = lolRangeToWorld(260);
  const rock = new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.9, emissive: 0xff4a0a, emissiveIntensity: 0.25 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(rWorld * 0.55, rWorld, h, 7), rock);
  body.position.y = h / 2; g.add(body);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(rWorld * 0.55, h * 0.35, 7), rock.clone());
  tip.position.y = h + h * 0.17; g.add(tip);
  const glow = new THREE.Mesh(new THREE.RingGeometry(rWorld * 0.9, rWorld * 1.25, 28), new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; g.add(glow);
  return g;
}
function ornnSpawnPillar(owner, pos, durationSec, radiusLol) {
  const now = performance.now(), r = lolRangeToWorld(radiusLol);
  const p = { x: pos.x, z: pos.z, r, until: now + durationSec * 1000, bornAt: now, owner, mesh: null, fxKey: null };
  if (owner && _ornnLolOn()) { // 127차: 원작 기둥(Ornn_Base_Q_tar - 솟는 기둥·용암 고리·식는 빛)
    p.fxKey = 'pillar' + (++_ornnUnitSeq);
    _ornnLolPlay(owner, 'Ornn_Base_Q_tar', 'fixed', { position: new THREE.Vector3(pos.x, pos.y || 0, pos.z), key: p.fxKey });
  } else if (typeof scene !== 'undefined' && scene && typeof THREE !== 'undefined' && THREE.CylinderGeometry) {
    p.mesh = _ornnPillarMesh(r);
    p.mesh.position.set(pos.x, (pos.y || 0), pos.z);
    p.mesh.scale.y = 0.01;
    scene.add(p.mesh);
    if (typeof netMirror === 'function') netMirror(p.mesh);
  }
  ornnPillars.push(p);
  return p;
}
if (typeof window !== 'undefined') window.ornnSpawnPillar = ornnSpawnPillar; // 점검 도구용
function ornnRemovePillar(p) {
  const i = ornnPillars.indexOf(p);
  if (i >= 0) ornnPillars.splice(i, 1);
  if (p && p.fxKey && p.owner) { // 127차: 원작 기둥을 끄고 부서지는 이펙트(Ornn_Base_Q_tar_despawn - 돌 조각)
    _ornnLolStop(p.owner, p.fxKey, true);
    _ornnLolPlay(p.owner, 'Ornn_Base_Q_tar_despawn', 'fixed', { position: new THREE.Vector3(p.x, p.owner.root ? p.owner.root.position.y : 0, p.z) });
    p.fxKey = null;
  }
  if (p && p.mesh) { _ornnDisposeObject(p.mesh); p.mesh = null; }
}
// 기둥 만료·솟아오르는 연출·겹친 유닛 밀어내기(오른마다 매 프레임 불러도 결과가 같다)
function ornnTickPillars() {
  if (!ornnPillars.length) return;
  const now = performance.now();
  for (const p of ornnPillars.slice()) if (p.until <= now) ornnRemovePillar(p);
  if (!ornnPillars.length) return;
  for (const p of ornnPillars) if (p.mesh) { p.mesh.scale.y = Math.min(1, Math.max(0.01, (now - p.bornAt) / 150)); if (typeof netMirror === 'function') netMirror(p.mesh); }
  const units = typeof listEntities === 'function' ? listEntities() : listChampionUnits();
  for (const u of units) {
    if (!u || u.isStructure || u.isWard || u.destroyed || u.isDead || !(u.hp > 0)) continue;
    const pos = getWorldPosition(u); if (!pos || typeof pos.x !== 'number' || u.isObject3D) continue;
    const ur = (u.pathingRadius != null ? u.pathingRadius : getCollisionRadius(u)) || 0;
    for (const p of ornnPillars) {
      const dx = pos.x - p.x, dz = pos.z - p.z, d = Math.hypot(dx, dz), min = p.r + ur;
      if (d >= min) continue;
      const ux = d > 1e-6 ? dx / d : 1, uz = d > 1e-6 ? dz / d : 0;
      pos.x = p.x + ux * min; pos.z = p.z + uz * min;
    }
  }
}

/* ---------------- 패시브 - 간이 대장간 ---------------- */
// recomputeStats()에서: 추가 방어력·추가 마법 저항력 10% 증가
function ornnPassiveResistBonus(ctrl, armor, baseArmor, mr, baseMr) {
  if (!ctrl || ctrl.championId !== 'ornn') return { armor: 0, mr: 0 };
  const amp = ornnPassiveAmp(ctrl);
  return { armor: Math.max(0, armor - baseArmor) * amp, mr: Math.max(0, mr - baseMr) * amp };
}
// 130차: 걸작 강화 - 패시브 증가량 = 10% + 강화 하나당 4%
function ornnPassiveAmp(ctrl) {
  const p = CHAMPION_DATA.ornn.passive, n = (ctrl && ctrl._ornn && ctrl._ornn.mwUpgrades) || 0;
  return (p.bonusResistAmp || 0) + n * (p.masterworkStatAmpPer || 0);
}
// 걸작으로 강화할 수 있는 아이템인가(전설급, 신발 아님, 강화할 능력치가 있음)
function ornnMasterworkEligible(item) {
  if (!item || item.isBoots || item.consumable || item.trinket) return false;
  if (typeof LEGENDARY_ITEM_IDS === 'undefined' || !LEGENDARY_ITEM_IDS.has(item.id)) return false;
  return Object.keys(ornnMasterworkStats(item)).length > 0;
}
// 걸작 강화가 더하는 능력치: 아이템이 가진 능력치(공격력·주문력·체력·방어력·마저·스킬 가속·공격 속도)의 비율대로 1000골드어치
function ornnMasterworkStats(item) {
  const p = CHAMPION_DATA.ornn.passive, eff = p.masterworkGoldPerStat || {}, st = (item && item.stats) || {};
  let gold = 0;
  for (const k of Object.keys(eff)) gold += (st[k] || 0) * eff[k];
  if (!(gold > 0)) return {};
  const kk = (p.masterworkGoldValue || 1000) / gold, out = {};
  for (const k of Object.keys(eff)) if (st[k]) out[k] = st[k] * kk;
  return out;
}
// recomputeItemStats가 아이템 합산 뒤 부른다(item_system.js): 걸작 칸의 추가 능력치 + 오른 자신의 추가 체력 증가(강화 하나당 4%)
function ornnMasterworkAfterItemStats(ctrl) {
  if (!ctrl) return;
  const F = { attackDamage: 'itemBonusAD', abilityPower: 'itemBonusAP', maxHp: 'itemBonusMaxHp', armor: 'itemBonusArmor', magicResist: 'itemBonusMr', abilityHaste: 'itemBonusAbilityHaste', attackSpeedPercent: 'itemBonusAttackSpeedPercent' };
  for (const slot of (ctrl.items || [])) {
    if (!slot || !slot.ornnMasterwork) continue;
    const add = ornnMasterworkStats(ITEM_DATA[slot.id]);
    for (const k of Object.keys(add)) ctrl[F[k]] = (ctrl[F[k]] || 0) + add[k];
  }
  if (ctrl.championId === 'ornn' && ctrl._ornn && ctrl._ornn.mwUpgrades) ctrl.itemBonusMaxHp += (ctrl.itemBonusMaxHp || 0) * ctrl._ornn.mwUpgrades * (CHAMPION_DATA.ornn.passive.masterworkStatAmpPer || 0);
}
// 13레벨부터 자기 전설급 아이템을 차례로 걸작으로 강화한다(최대 2개, 무료). 강화한 아이템을 팔면 그 강화는 사라진다(개수는 돌아오지 않는다).
CharacterController.prototype._ornnTickMasterwork = function() {
  const p = CHAMPION_DATA.ornn.passive, s = this._ornn;
  if ((this.champLevel || 1) < (p.masterworkLevel || 13) || (s.mwSelfUsed || 0) >= (p.masterworkSelfMax || 2)) return;
  if (this.isRemote || (typeof netGuestMode !== 'undefined' && netGuestMode)) return; // 온라인: 방장이 정하고 아이템 칸 복제로 따라온다
  const slot = (this.items || []).find((it) => it && !it.ornnMasterwork && ornnMasterworkEligible(ITEM_DATA[it.id]));
  if (!slot) return;
  slot.ornnMasterwork = true;
  s.mwSelfUsed = (s.mwSelfUsed || 0) + 1; s.mwUpgrades = (s.mwUpgrades || 0) + 1;
  if (typeof recomputeItemStats === 'function') recomputeItemStats(this);
  this.recomputeStats();
  if (typeof updateItemUI === 'function' && typeof controller !== 'undefined' && this === controller) { updateItemUI(this); if (typeof showSkillToast === 'function') showSkillToast(`간이 대장간: ${ITEM_DATA[slot.id].nameKo}을(를) 걸작으로 강화했습니다`); }
  debugSkillHit('Ornn 패시브 걸작 강화', this, { item: slot.id, upgrades: s.mwUpgrades });
};
// 기지 밖 상점 이용(살아 있고, 전투 중이 아닐 때). item이 주어지면 소모품(물약·와드 등)은 막는다.
function ornnCanForgeHere(ctrl, item) {
  if (!ctrl || ctrl.championId !== 'ornn' || !(ctrl.hp > 0) || ctrl.state === STATE.DEAD) return false;
  if (item && (item.consumable || item.maxStack || item.trinket)) return false;
  const p = CHAMPION_DATA.ornn.passive, now = performance.now();
  const last = Math.max(ctrl._itemLastDealtChampionDamageAt || 0, ctrl._itemLastTookChampionDamageAt || 0);
  return !last || now - last > p.forgeOutOfCombatSec * 1000; // 130차: 한 번도 싸우지 않았으면(0) 바로 이용 - 예전엔 게임 시작 5초 동안 막혔다
}

/* ---------------- 불안정(W·R) ---------------- */
const ORNN_IMMOBILIZE_TYPES = new Set(['STUN', 'ROOT', 'KNOCKUP', 'SUPPRESSION', 'CHARM', 'FEAR', 'TAUNT']);
function ornnApplyBrittle(src, u, durationSec) {
  if (!src || !u || !(u.hp > 0) || u.isStructure) return;
  applyStatus(u, { id: 'ornnBrittle', type: 'BRITTLE', duration: durationSec, value: 1, source: src });
  if (_ornnLolOn()) { // 127차: 머리 위 불안정 표식 + 몸에 금 간 빛(원작 Ornn_Base_W_Debuff_icon·_overlay)
    const k = _ornnUnitKey(u);
    _ornnLolPlay(src, 'Ornn_Base_W_Debuff_icon', 'unit', { unit: u, key: 'bri' + k, stopAfter: durationSec });
    _ornnLolPlay(src, 'Ornn_Base_W_Debuff_overlay', 'model', { unit: u, key: 'bro' + k, stopAfter: durationSec });
  }
}
function ornnIsBrittle(u) { return !!getStatus(u, 'ornnBrittle'); }
// 공용 applyStatus() 앞에서: 불안정한 대상에게 이동 불가 효과가 걸리면 지속 시간 +30%, 오른 레벨 비례 최대 체력 % 마법 피해.
// 바뀐 효과를 돌려준다(불안정이 아니면 그대로).
function ornnBrittleOnImmobilize(target, effect) {
  if (!effect || !target || !ORNN_IMMOBILIZE_TYPES.has(effect.type) || effect.source === target) return effect;
  const br = getStatus(target, 'ornnBrittle');
  if (!br) return effect;
  clearStatus(target, 'ornnBrittle');
  const src = br.source, b = CHAMPION_DATA.ornn.brittle;
  if (src && src.championId === 'ornn' && target.hp > 0) {
    const pct = typeof src._ornnLevelLerp === 'function' ? src._ornnLevelLerp(b.maxHpPercentAt1, b.maxHpPercentAt18) : b.maxHpPercentAt1;
    const hit = () => applyDamage(target, { rawDamage: (target.maxHp || 0) * pct / 100, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, isAbility: true, source: src });
    if (typeof src._asActor === 'function') src._asActor(hit); else hit();
    if (_ornnLolOn()) { // 127차: 불안정이 터짐(원작 Ornn_Base_W_Debuff_hit·_hit_avatar·_icon_outro)
      const k = _ornnUnitKey(target);
      _ornnLolStop(src, 'bri' + k, true); _ornnLolStop(src, 'bro' + k, true);
      _ornnLolPlay(src, 'Ornn_Base_W_Debuff_hit', 'unit', { unit: target });
      _ornnLolPlay(src, 'Ornn_Base_W_Debuff_hit_avatar', 'model', { unit: target });
      _ornnLolPlay(src, 'Ornn_Base_W_Debuff_icon_outro', 'unit', { unit: target });
    } else _ornnHitFx(target, 0xffb020);
    if (typeof debugSkillHit === 'function') debugSkillHit('Ornn 불안정(터짐)', target, { pct: Math.round(pct * 10) / 10 });
  }
  return { ...effect, duration: effect.duration * (1 + b.durationExtendPercent / 100) };
}
// W 시전 중 저지 불가(군중 제어를 받지 않는다 - 세트 R과 같은 방식으로 applyStatus에서 거른다)
function ornnIsUnstoppable(u) {
  const s = u && u.championId === 'ornn' && u._ornn;
  return !!(s && s.w && performance.now() < (s.w.untilAt || 0) + 50);
}
// 평타(controller_combat.js _onBasicAttackHit): 불안정한 대상을 뒤로 밀어낸다
CharacterController.prototype._ornnOnBasicAttackHit = function(target) {
  if (!target || target.isStructure || target.isWard || !(target.hp > 0) || !ornnIsBrittle(target) || !target.mesh || target._pullState) return;
  const b = this._champData().brittle;
  const from = target.mesh.position.clone(), me = this.root.position;
  const dir = new THREE.Vector3(from.x - me.x, 0, from.z - me.z);
  if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0);
  dir.normalize();
  const to = from.clone().addScaledVector(dir, lolRangeToWorld(b.knockbackDistance));
  if (typeof constrainUnitPosition === 'function') constrainUnitPosition(target, to);
  to.y = from.y;
  target._pullState = { from, to, duration: b.knockbackSec, elapsed: 0 }; // 강제 이동 = 공중에 뜸(tickPullEffects) → 불안정이 터진다
  _ornnLolPlay(this, 'Ornn_Base_BA_Tar1', 'unit', { unit: target }); // 127차: 평타 적중 불꽃
  debugSkillHit('Ornn 불안정 평타(밀어내기)', target, {});
};

/* ---------------- Q - 용암 균열 ---------------- */
CharacterController.prototype._ornnCastQ = function(mouseWorldPoint, free = false) {
  if (!this._ornnIsAlive() || isSilenced(this) || isCrowdControlled(this)) return;
  const q = this._champData().Q;
  const dir = this._ornnAimDir(mouseWorldPoint);
  if (!this._payCost('Q', free)) return;
  const lvl = Math.max(1, this.skillLevels.Q || 1);
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'ornnQ'; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE.Q_CAST);
  this.playFirstAvailable(['Spell1'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: true });
  if (_ornnLolPlay(this, 'Ornn_Base_Q_Cas', 'model', {})) _ornnLolPlay(this, 'Ornn_Base_Q_Cas_Hand', 'unit', {}); // 127차: 몸·손 불빛(원작 Spell1 이벤트)
  const fire = this._champTimeout(() => {
    if (this.currentActionKey !== 'ornnQ' || !this._ornnIsAlive()) return;
    this._ornnFireQ(dir, lvl);
    this.currentPhase = 'RECOVERY'; this.phaseCancelable = true;
    this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction();
  }, q.castTimeSec * 1000);
  this._actionTimers.push(fire);
  debugSkillHit('Ornn Q(용암 균열)', this, {});
};
CharacterController.prototype._ornnFireQ = function(dir, lvl) {
  const q = this._champData().Q, origin = this.root.position.clone();
  // 지형(맵 끝)에 닿으면 거기서 멈춘다 - 10 단위씩 짚어 본다
  let reach = q.range;
  for (let k = 10; k <= q.range; k += 10) {
    if (ornnTerrainAt(origin.clone().addScaledVector(dir, lolRangeToWorld(k)))?.kind === 'map') { reach = Math.max(0, k - 10); break; }
  }
  const end = origin.clone().addScaledVector(dir, lolRangeToWorld(reach));
  if (!_ornnLolPlay(this, 'Ornn_Base_Q_mis', 'path', { position: origin, dir, speed: lolRangeToWorld(q.missileSpeed), length: lolRangeToWorld(reach), key: 'qmis' + (++_ornnUnitSeq), stopAfter: reach / q.missileSpeed })) // 127차: 원작 균열
    _ornnTelegraph(this, { shape: 'rect', center: origin, dir, length: reach, width: q.width, duration: reach / q.missileSpeed + 0.9, color: 0xff6a1a, texture: 'base_cracks_gradient.png' });
  this._ornnFx.qTravels.push({ origin, dir: dir.clone(), reach, traveled: 0, end, lvl, hit: new Set() });
};
CharacterController.prototype._ornnTickQ = function(dt) {
  const q = this._champData().Q, list = this._ornnFx.qTravels;
  for (const t of list.slice()) {
    const prev = t.traveled;
    t.traveled = Math.min(t.reach, t.traveled + q.missileSpeed * dt);
    const a = t.origin.clone().addScaledVector(t.dir, lolRangeToWorld(prev)), b = t.origin.clone().addScaledVector(t.dir, lolRangeToWorld(t.traveled));
    for (const u of getAllEnemyUnits()) {
      if (t.hit.has(u) || !this._ornnSpellTarget(u) || !_ornnSegmentHit(u, a, b, q.width / 2)) continue;
      t.hit.add(u);
      const raw = skillVal(q.damageByLevel, t.lvl) + q.adRatio * (this.stats.attackDamage || 0);
      applyDamage(u, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, isAbility: true, isAoE: true, source: this });
      if (u.hp > 0) applyStatus(u, { id: 'ornnQ_slow', type: 'SLOW', duration: q.slowDurationSec, value: q.slowPercent / 100, source: this });
      if (!_ornnLolPlay(this, 'Ornn_Base_Q_hit_tar', 'unit', { unit: u })) _ornnHitFx(u);
    }
    if (t.traveled >= t.reach) { // 끝 - 용암 표식, 잠시 뒤(공식 영상에서 잰 1.25초) 용암 기둥
      list.splice(list.indexOf(t), 1);
      if (_ornnLolPlay(this, 'Ornn_Base_Q_Indicator', 'fixed', { position: t.end, dir: t.dir })) _ornnLolPlay(this, 'Ornn_Base_Q_ground', 'fixed', { position: t.end, dir: t.dir });
      this._ornnFx.pendingPillars.push({ at: performance.now() + (q.pillarDelaySec || 0) * 1000, pos: t.end.clone() });
      if (!t.hit.size) debugSkillMiss('Ornn Q(용암 균열)', '맞은 대상 없음');
    }
  }
};

/* ---------------- W - 불꽃 풀무질 ---------------- */
CharacterController.prototype._ornnCastW = function(mouseWorldPoint, free = false) {
  if (!this._ornnIsAlive() || isSilenced(this) || isCrowdControlled(this) || this._dashState) return;
  const w = this._champData().W;
  const dir = this._ornnAimDir(mouseWorldPoint);
  if (!this._payCost('W', free)) return;
  const now = performance.now();
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'ornnW'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false;
  this.setState(STATE.W_CAST);
  this.playFirstAvailable(['Spell2'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: true });
  this._ornn.w = { dirX: dir.x, dirZ: dir.z, lvl: Math.max(1, this.skillLevels.W || 1), startAt: now, untilAt: now + w.durationSec * 1000, tick: 0 };
  if (_ornnLolPlay(this, 'Ornn_Base_W_Flamethrower_cas', 'follow', { dir: dir.clone().multiplyScalar(-1), key: 'wflame' })) { // 이 원작 정의는 -Z가 앞(입 쪽)이다 - 시전 방향의 반대로 넘겨야 불꽃이 앞으로 나간다(영상 비교) // 127차: 원작 불꽃(입·뿔 불길·몸 빛)
    _ornnLolPlay(this, 'Ornn_Base_W_Cas_Mouth', 'unit', {});
    _ornnLolPlay(this, 'Ornn_Base_W_buf', 'model', { key: 'wbuf' });
    _ornnLolPlay(this, 'Ornn_Base_W_buf_head', 'unit', { key: 'wbufh' });
  } else _ornnTelegraph(this, { shape: 'rect', center: this.root.position, dir, length: w.finalLength, width: w.width, duration: w.durationSec + 0.15, color: 0xff7a1a, follow: this });
  debugSkillHit('Ornn W(불꽃 풀무질)', this, {});
};
CharacterController.prototype._ornnTickW = function(dt) {
  const s = this._ornn, w = this._champData().W;
  if (!s.w) return;
  if (!this._ornnIsAlive() || this.currentActionKey !== 'ornnW') { s.w = null; _ornnLolStop(this, 'wflame'); _ornnLolStop(this, 'wbuf'); _ornnLolStop(this, 'wbufh'); return; }
  const now = performance.now(), dir = new THREE.Vector3(s.w.dirX, 0, s.w.dirZ);
  // 앞으로 걷는다(이동 속도 35% 감소 - 해석)
  const ms = getFinalMoveSpeed(this.stats) || 0; // 월드 단위/초
  const to = this.root.position.clone().addScaledVector(dir, ms * (1 - w.selfSlowPercent / 100) * dt);
  if (typeof constrainUnitPosition === 'function') constrainUnitPosition(this, to);
  to.y = this.root.position.y;
  if (!ornnPillarAt(to.x, to.z, (this.pathingRadius ?? getCollisionRadius(this)) || 0)) this.root.position.copy(to);
  this.faceDirectionInstant(dir);
  const elapsed = (now - s.w.startAt) / 1000, gap = w.durationSec / (w.ticks - 1);
  while (s.w.tick < w.ticks && elapsed + 1e-6 >= s.w.tick * gap) {
    const last = s.w.tick === w.ticks - 1;
    this._ornnWTick(dir, s.w.lvl, last);
    s.w.tick++;
  }
  if (s.w.tick >= w.ticks) {
    s.w = null;
    _ornnLolStop(this, 'wflame'); _ornnLolStop(this, 'wbuf'); _ornnLolStop(this, 'wbufh');
    this.currentActionKey = null; this.currentPhase = null; this.setState(STATE.IDLE); this._resumeAfterAction();
  }
};
CharacterController.prototype._ornnWTick = function(dir, lvl, last) {
  const w = this._champData().W, origin = this.root.position.clone();
  const len = last ? w.finalLength : w.length, end = origin.clone().addScaledVector(dir, lolRangeToWorld(len));
  const pct = skillVal(w.maxHpPercentPerTickByLevel, lvl), min = skillVal(w.minDamagePerTickByLevel, lvl);
  if (last) _ornnLolPlay(this, 'Ornn_Base_W_cas_burst', 'follow', { dir: dir.clone().multiplyScalar(-1) }); // 127차: 마지막 불꽃 터짐(원작 Spell2 이벤트)
  for (const u of getAllEnemyUnits()) {
    if (!this._ornnSpellTarget(u) || !_ornnSegmentHit(u, origin, end, w.width / 2)) continue;
    applyDamage(u, { rawDamage: Math.max(min, (u.maxHp || 0) * pct / 100), damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, isAbility: true, isAoE: true, source: this });
    if (last || !(u._ornnWHitFxAt > performance.now())) { u._ornnWHitFxAt = performance.now() + 300; _ornnLolPlay(this, 'Ornn_Base_W_hit_tar', 'unit', { unit: u }); }
    if (last && u.hp > 0) { ornnApplyBrittle(this, u, w.brittleDurationSec); if (!_ornnLolOn()) _ornnHitFx(u, 0xffb020); }
  }
};

/* ---------------- E - 화염 돌진 ---------------- */
CharacterController.prototype._ornnBonusResists = function() {
  const base = typeof computeChampionStats === 'function' ? computeChampionStats('ornn', this.champLevel || 1) : null;
  return { armor: Math.max(0, (this.stats.armor || 0) - (base ? base.armor : this.stats.baseArmor || 0)), mr: Math.max(0, (this.stats.magicResist || 0) - (base ? base.magicResist : 0)) };
};
CharacterController.prototype._ornnEDamage = function(lvl) {
  const e = this._champData().E, b = this._ornnBonusResists();
  return skillVal(e.damageByLevel, lvl) + e.bonusArmorRatio * b.armor + e.bonusMrRatio * b.mr;
};
CharacterController.prototype._ornnCastE = function(mouseWorldPoint, free = false) {
  if (!this._ornnIsAlive() || isCrowdControlled(this) || isRooted(this) || this._dashState) return;
  const e = this._champData().E;
  const dir = this._ornnAimDir(mouseWorldPoint);
  if (!this._payCost('E', free)) return;
  const lvl = Math.max(1, this.skillLevels.E || 1);
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'ornnE'; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE.E_CAST);
  this.playFirstAvailable(['Spell3'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: true });
  { // 127차: 부딪힐 지형이 있으면 그 자리에 충격파 범위 고리(공식 영상 - 시전하는 동안 벽 쪽에 미리 나타난다)
    const hp = this._ornnETerrainHit(this.root.position, dir);
    if (hp.hitAt != null) _ornnLolPlay(this, 'Ornn_Base_E_Indicator_Red', 'fixed', { position: this.root.position.clone().addScaledVector(dir, lolRangeToWorld(hp.travel)), key: 'eind', stopAfter: e.castTimeSec + hp.travel / e.dashSpeed + 0.1 });
  }
  const go = this._champTimeout(() => {
    if (this.currentActionKey !== 'ornnE' || !this._ornnIsAlive()) return;
    if (isCrowdControlled(this) || isRooted(this)) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); return; }
    this._ornnStartEDash(dir, lvl);
  }, e.castTimeSec * 1000);
  this._actionTimers.push(go);
  debugSkillHit('Ornn E(화염 돌진)', this, {});
};
// 돌진 길(+ 끝에서 150)에서 처음 만나는 지형과 실제 돌진 거리(LoL)
CharacterController.prototype._ornnETerrainHit = function(from, dir) {
  const e = this._champData().E, pad = (this.pathingRadius ?? getCollisionRadius(this)) || 0;
  let hitAt = null, hitTerrain = null;
  for (let k = 10; k <= e.range + e.wallLeniency; k += 10) {
    const t = ornnTerrainAt(from.clone().addScaledVector(dir, lolRangeToWorld(k)), pad);
    if (t) { hitAt = k; hitTerrain = t; break; }
  }
  return { hitAt, hitTerrain, travel: hitAt != null ? Math.max(0, Math.min(e.range, hitAt - 10)) : e.range };
};
CharacterController.prototype._ornnStartEDash = function(dir, lvl) {
  const e = this._champData().E, from = this.root.position.clone();
  const plan = this._ornnETerrainHit(from, dir), travel = plan.travel;
  let hitTerrain = plan.hitTerrain;
  const to = from.clone().addScaledVector(dir, lolRangeToWorld(travel));
  if (typeof constrainUnitPosition === 'function') constrainUnitPosition(this, to);
  to.y = from.y;
  this.currentPhase = 'ACTIVE';
  this.playFirstAvailable(['Spell3_Dash'], { loop: THREE.LoopRepeat, fade: 0.04 });
  const hit = new Set(), dmg = this._ornnEDamage(lvl);
  if (_ornnLolPlay(this, 'Ornn_Base_E_feet_spin', 'unit', { key: 'efeet' })) { // 127차: 발밑 불꽃 껍질·머리 빛·도착 표시(원작 Spell3_Dash 이벤트)
    _ornnLolPlay(this, 'Ornn_Base_E_headglow', 'model', { key: 'eglow' });
    _ornnLolPlay(this, 'Ornn_Base_E_destination_mark', 'fixed', { position: to, dir });
  } else _ornnTelegraph(this, { shape: 'rect', center: from, dir, length: Math.max(travel, 1), width: e.dashWidth, duration: 0.45, color: 0xff5a14 });
  this._dashState = { from, to, duration: Math.max(0.05, travel / e.dashSpeed), elapsed: 0, faceDir: dir.clone(),
    onTick: (a, b) => {
      // 128차: 돌진하는 동안 앞에 새로 솟은 기둥에도 부딪힌다(시작할 때 없던 기둥 - Q 직후 E)
      const ds = this._dashState;
      if (!hitTerrain && ds) {
        const t = ornnTerrainAt(b.clone().addScaledVector(dir, lolRangeToWorld(10)), (this.pathingRadius ?? getCollisionRadius(this)) || 0);
        if (t && t.kind === 'pillar') { hitTerrain = t; ds.to.copy(b); ds.from.copy(b); ds.elapsed = ds.duration; }
      }
      for (const u of getAllEnemyUnits()) {
        if (hit.has(u) || !this._ornnSpellTarget(u) || !_ornnSegmentHit(u, a, b, e.dashWidth / 2)) continue;
        hit.add(u);
        applyDamage(u, { rawDamage: dmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, isAbility: true, isAoE: true, source: this });
        if (!_ornnLolPlay(this, 'Ornn_Base_E_hit', 'unit', { unit: u })) _ornnHitFx(u);
      }
    },
    onArrive: () => {
      _ornnLolStop(this, 'efeet'); _ornnLolStop(this, 'eglow'); _ornnLolStop(this, 'eind');
      if (!hitTerrain) { // 128차: 도착한 순간 끝에서 150 안에 지형이 생겼으면(돌진 중 솟은 기둥) 부딪힌 것으로
        const pad = (this.pathingRadius ?? getCollisionRadius(this)) || 0;
        for (let k = 10; k <= e.wallLeniency && !hitTerrain; k += 10) hitTerrain = ornnTerrainAt(this.root.position.clone().addScaledVector(dir, lolRangeToWorld(k)), pad);
      }
      if (hitTerrain && this._ornnIsAlive()) this._ornnEShockwave(hit, dmg, hitTerrain);
      if (this.currentActionKey === 'ornnE') {
        if (hitTerrain) this.playFirstAvailable(['Spell3_Hit'], { loop: THREE.LoopOnce, fade: 0.04, clampWhenFinished: true });
        this.currentActionKey = null; this.currentPhase = null; this.setState(STATE.IDLE); this._resumeAfterAction();
      }
    } };
};
CharacterController.prototype._ornnEShockwave = function(dashHit, dmg, terrain) {
  const e = this._champData().E, center = this.root.position.clone();
  if (terrain && terrain.kind === 'pillar') ornnRemovePillar(terrain.pillar); // 부딪힌 기둥은 부서진다
  if (!_ornnLolPlay(this, 'Ornn_Base_E_Explosion', 'fixed', { position: center, dir: new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion) })) // 127차: 원작 충격파
    _ornnTelegraph(this, { shape: 'circle', center, radius: e.shockwaveRadius, duration: 0.5, color: 0xff6a1a, texture: 'base_cracks_gradient.png' });
  for (const u of getAllEnemyUnits()) {
    if (!this._ornnSpellTarget(u) || !isInCircle(u, center, lolRangeToWorld(e.shockwaveRadius))) continue;
    if (!dashHit.has(u)) applyDamage(u, { rawDamage: dmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, isAbility: true, isAoE: true, source: this });
    if (u.hp > 0) applyStatus(u, { id: 'ornnE_knockup', type: 'KNOCKUP', duration: e.knockupSec, value: 1, source: this });
    if (!_ornnLolPlay(this, 'Ornn_Base_E_hit', 'unit', { unit: u })) _ornnHitFx(u);
  }
  debugSkillHit('Ornn E(화염 돌진) 충격파', this, { terrain: terrain ? terrain.kind : '' });
};

/* ---------------- R - 대장장이 신의 부름 ---------------- */
function ornnRRecastable(c) { return !!(c && c.championId === 'ornn' && c._ornn && c._ornn.r && c._ornn.r.recastable); }
CharacterController.prototype._ornnCastR = function(mouseWorldPoint, free = false) {
  if (ornnRRecastable(this)) { this._ornnRecastR(mouseWorldPoint); return; }
  if (!this._ornnIsAlive() || isSilenced(this) || isCrowdControlled(this) || this._ornn.r || this._ornnFx.wave) return;
  const r = this._champData().R, me = this.root.position;
  const dir = this._ornnAimDir(mouseWorldPoint);
  if (!this._payCost('R', free)) return;
  const lvl = Math.max(1, this.skillLevels.R || 1);
  const cdSec = free ? 0 : skillVal(r.cooldown, lvl);
  this.cooldowns.R = 0; // 재사용 대기시간은 정령이 처음 길을 다 가거나 박치기한 뒤부터
  // 129차: 정령은 마우스 거리와 상관없이 겨눈 방향 최대 사거리(2500)에서 나온다. 게임 데이터의 OrnnR 시전 사거리가 25000(사실상 무제한)이고
  //   표시 사거리만 2500이라, 거리를 고르는 스킬이 아니라 방향만 고르는 스킬로 봤다([추정] - 위키를 확인하지 못했다).
  const point = me.clone().addScaledVector(dir, lolRangeToWorld(r.range));
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.clampPosition) howlingAbyssMap.clampPosition(point);
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'ornnR'; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE.R_CAST);
  this.playFirstAvailable(['Spell4'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: true });
  if (_ornnLolPlay(this, 'Ornn_Base_R_Cas', 'model', {})) _ornnLolPlay(this, 'Ornn_Base_R_Cas_Body', 'unit', {}); // 127차: 부르는 동안 몸 불빛
  this._ornn.r = { lvl, cdSec, recastable: false, windowUntil: 0, windowTotal: 0 };
  const fire = this._champTimeout(() => {
    if (!this._ornn || !this._ornn.r) return;
    if (this.currentActionKey !== 'ornnR' || !this._ornnIsAlive()) { this._ornnEndRWindow(); this._ornn.r = null; return; }
    this._ornnSpawnWave(point, lvl);
    this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction();
  }, r.castTimeSec * 1000);
  this._actionTimers.push(fire);
  debugSkillHit('Ornn R(대장장이 신의 부름)', this, { lvl });
};
function _ornnWaveMesh(widthLol) {
  const g = new THREE.Group(); g.name = 'ornnElemental';
  const R = lolRangeToWorld(widthLol) * 0.35;
  const lava = new THREE.MeshStandardMaterial({ color: 0x5a1e08, emissive: 0xff5a10, emissiveIntensity: 0.9, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.DodecahedronGeometry(R, 0), lava); body.position.y = R * 0.9; body.scale.set(1, 0.85, 1.25); g.add(body);
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(R * 0.55, 0), lava.clone()); head.position.set(0, R * 1.2, R * 1.1); g.add(head);
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x2a1a12, emissive: 0xff8a2a, emissiveIntensity: 0.35 });
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.TorusGeometry(R * 0.32, R * 0.1, 6, 12, Math.PI * 1.3), hornMat.clone());
    horn.position.set(s * R * 0.45, R * 1.45, R * 1.05); horn.rotation.set(0, s * Math.PI / 2, 0); g.add(horn);
  }
  const trail = new THREE.Mesh(new THREE.PlaneGeometry(lolRangeToWorld(widthLol), lolRangeToWorld(widthLol) * 0.9), new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  trail.rotation.x = -Math.PI / 2; trail.position.set(0, 0.03, -lolRangeToWorld(widthLol) * 0.3); g.add(trail);
  return g;
}
CharacterController.prototype._ornnSpawnWave = function(point, lvl) {
  const r = this._champData().R, me = this.root.position;
  const d = new THREE.Vector3(me.x - point.x, 0, me.z - point.z);
  if (d.lengthSq() < 1e-8) d.set(0, 0, -1).applyQuaternion(this.root.quaternion).setY(0);
  d.normalize();
  const wave = { pos: point.clone(), dir: d, speed: r.speedStart, traveled: 0, max: skillVal(r.travelByLevel, lvl), phase: 1, width: r.width, lvl, hit: new Set(), firstChampHit: false, mesh: null };
  wave.pos.y = me.y;
  if (_ornnLolPlay(this, 'Ornn_Base_R_Wave_Mis', 'path', { position: wave.pos, dir: d, speed: lolRangeToWorld(r.speedStart), accel: lolRangeToWorld(r.accel), speedMax: lolRangeToWorld(r.speedMax), length: lolRangeToWorld(wave.max), key: 'rwave' })) {
    _ornnLolPlay(this, 'Ornn_Base_R_indicator', 'fixed', { position: wave.pos, dir: d }); // 127차: 원작 숫양 정령 + 나온 자리 표식
  } else if (typeof scene !== 'undefined' && scene && typeof THREE !== 'undefined' && THREE.DodecahedronGeometry) {
    wave.mesh = _ornnWaveMesh(r.width); scene.add(wave.mesh);
  }
  this._ornnFx.wave = wave;
  const s = this._ornn.r; s.recastable = true;
  s.windowTotal = this._ornnWaveEtaSec(wave); s.windowUntil = performance.now() + s.windowTotal * 1000;
  this._ornnSyncWaveMesh();
};
// 남은 거리를 다 가는 데 걸리는 시간(가속 포함 - HUD 재시전 창 표시용)
CharacterController.prototype._ornnWaveEtaSec = function(w) {
  const r = this._champData().R, left = Math.max(0, w.max - w.traveled);
  if (w.phase !== 1) return left / r.wave2Speed;
  const tAcc = Math.max(0, (r.speedMax - w.speed) / r.accel), dAcc = w.speed * tAcc + 0.5 * r.accel * tAcc * tAcc;
  if (dAcc >= left) return (-w.speed + Math.sqrt(w.speed * w.speed + 2 * r.accel * left)) / r.accel;
  return tAcc + (left - dAcc) / r.speedMax;
};
CharacterController.prototype._ornnSyncWaveMesh = function() {
  const w = this._ornnFx.wave; if (!w || !w.mesh) return;
  w.mesh.position.set(w.pos.x, w.pos.y, w.pos.z);
  w.mesh.rotation.set(0, Math.atan2(w.dir.x, w.dir.z), 0);
  if (typeof netMirror === 'function') netMirror(w.mesh);
};
CharacterController.prototype._ornnEndRWindow = function() {
  const s = this._ornn; if (!s || !s.r) return;
  if (s.r.recastable || !s.r.cdStarted) {
    s.r.recastable = false; s.r.windowUntil = 0;
    if (!s.r.cdStarted) { s.r.cdStarted = true; this.cooldowns.R = s.r.cdSec > 0 ? abilityHasteCooldown(this, s.r.cdSec, 'R') : 0; }
  }
};
CharacterController.prototype._ornnRemoveWave = function() {
  const w = this._ornnFx.wave; if (!w) return;
  if (w.mesh) _ornnDisposeObject(w.mesh);
  _ornnLolStop(this, 'rwave', true);
  this._ornnFx.wave = null;
  this._ornnEndRWindow();
  if (this._ornn) this._ornn.r = null;
};
CharacterController.prototype._ornnTickR = function(dt) {
  const s0 = this._ornn;
  // 시전(0.5초)이 끊겨 정령이 안 나왔으면 재사용 대기시간을 시작하고 정리한다(타이머가 지워진 경우)
  if (s0 && s0.r && !this._ornnFx.wave && this.currentActionKey !== 'ornnR') { this._ornnEndRWindow(); s0.r = null; }
  const w = this._ornnFx.wave; if (!w) return;
  const r = this._champData().R, s = this._ornn;
  if (w.phase === 1) w.speed = Math.min(r.speedMax, w.speed + r.accel * dt);
  const step = Math.min(Math.max(0, w.max - w.traveled), w.speed * dt);
  const a = w.pos.clone();
  w.pos.addScaledVector(w.dir, lolRangeToWorld(step));
  w.traveled += step;
  for (const u of getAllEnemyUnits()) {
    if (w.hit.has(u) || !this._ornnSpellTarget(u) || !_ornnSegmentHit(u, a, w.pos, w.width / 2)) continue;
    w.hit.add(u);
    this._ornnWaveHit(u, w);
  }
  if (w.phase === 1 && s && s.r && s.r.recastable) s.r.windowUntil = performance.now() + this._ornnWaveEtaSec(w) * 1000;
  this._ornnSyncWaveMesh();
  if (w.traveled >= w.max - 1e-6) this._ornnRemoveWave();
};
CharacterController.prototype._ornnWaveHit = function(u, w) {
  const r = this._champData().R;
  const raw = skillVal(r.damageByLevel, w.lvl) + r.apRatio * (this.stats.abilityPower || 0);
  if (w.phase === 2) { // 박치기한 정령: 공중에 뜸(처음 닿는 적 챔피언 1초, 나머지 0.5초) - 앞서 건 불안정이 여기서 터진다
    const first = u.isChampion && !w.firstChampHit;
    if (first) w.firstChampHit = true;
    applyStatus(u, { id: 'ornnR_knockup', type: 'KNOCKUP', duration: first ? r.stunFirstSec : r.stunOtherSec, value: 1, source: this });
  }
  if (!(u.hp > 0)) return;
  applyDamage(u, { rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, isAbility: true, isAoE: true, source: this });
  if (!(u.hp > 0)) return;
  if (w.phase === 1) applyStatus(u, { id: 'ornnR_slow', type: 'SLOW', duration: r.slowDurationSec, value: skillVal(r.slowPercentByLevel, w.lvl) / 100, source: this });
  ornnApplyBrittle(this, u, r.brittleDurationSec);
  if (!_ornnLolPlay(this, 'Ornn_Base_R_hit_tar', 'unit', { unit: u })) _ornnHitFx(u, 0xff4a0a);
};
// 재시전 - 박치기 돌진. 정령에 닿으면 정령이 오른이 달리던 방향으로 다시 달린다.
CharacterController.prototype._ornnRecastR = function(mouseWorldPoint) {
  const s = this._ornn, r = this._champData().R;
  if (!this._ornnIsAlive() || isCrowdControlled(this) || isRooted(this) || this._dashState || !s.r || !s.r.recastable) return;
  const dir = this._ornnAimDir(mouseWorldPoint), from = this.root.position.clone();
  s.r.recastable = false; s.r.windowUntil = 0;
  let to = from.clone().addScaledVector(dir, lolRangeToWorld(r.recastDashRange));
  if (typeof constrainUnitPosition === 'function') constrainUnitPosition(this, to);
  to.y = from.y;
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'ornnR2'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false;
  this.setState(STATE.R_CAST);
  this.faceDirectionInstant(dir);
  this.playFirstAvailable(['Spell4_Charge'], { loop: THREE.LoopRepeat, fade: 0.04 });
  const dist = worldDistanceToLol(getHorizontalDistance(from, to));
  const finish = (bumped) => {
    if (!bumped) this._ornnEndRWindow(); // 정령에 닿지 못했다 - 재사용 대기시간 시작(정령은 마저 간다)
    if (this.currentActionKey === 'ornnR2') {
      if (bumped) this.playFirstAvailable(['Spell4_Hit'], { loop: THREE.LoopOnce, fade: 0.04, clampWhenFinished: true });
      this.currentActionKey = null; this.currentPhase = null; this.setState(STATE.IDLE); this._resumeAfterAction();
    }
  };
  let bumped = false;
  this._dashState = { from, to, duration: Math.max(0.05, dist / r.recastDashSpeed), elapsed: 0, faceDir: dir.clone(),
    onTick: (a, b) => {
      const w = this._ornnFx.wave;
      if (bumped || !w || w.phase !== 1) return;
      const reach = lolRangeToWorld(w.width / 2) + (getCollisionRadius(this) || 0);
      if (Math.hypot(b.x - w.pos.x, b.z - w.pos.z) > reach) return;
      bumped = true;
      w.phase = 2; w.dir = dir.clone(); w.speed = r.wave2Speed; w.width = r.wave2Width; w.traveled = 0; w.max = r.wave2Travel;
      w.hit = new Set(); w.firstChampHit = false;
      w.pos.set(b.x, w.pos.y, b.z);
      if (_ornnLolOn()) { // 127차: 박치기 폭발 + 방향이 바뀐 정령(원작 Ornn_Base_R_explosion·_R_Wave_Mis2)
        _ornnLolStop(this, 'rwave', true);
        _ornnLolPlay(this, 'Ornn_Base_R_explosion', 'fixed', { position: w.pos.clone(), dir });
        _ornnLolPlay(this, 'Ornn_Base_R_Wave_Mis2', 'path', { position: w.pos.clone(), dir, speed: lolRangeToWorld(r.wave2Speed), length: lolRangeToWorld(r.wave2Travel), key: 'rwave' });
      }
      this._ornnEndRWindow();
      if (this._dashState) { this._dashState.to.copy(b); this._dashState.from.copy(b); this._dashState.elapsed = this._dashState.duration; }
      debugSkillHit('Ornn R(박치기) 정령 방향 바꿈', this, {});
    },
    onArrive: () => finish(bumped) };
};

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._ornnUpdate = function(dt) {
  if (this.championId !== 'ornn' || !this._ornn) return;
  if (typeof ornnLolVfxLoad === 'function') ornnLolVfxLoad(); // 127차: 원작 형식 이펙트 데이터를 미리 읽어 둔다(한 번만)
  ornnTickPillars();
  if (this._ornnFx.pendingPillars.length) { // 균열 끝 용암 표식 → 기둥
    const now = performance.now(), q = this._champData().Q;
    for (const pp of this._ornnFx.pendingPillars.slice()) if (now >= pp.at) { this._ornnFx.pendingPillars.splice(this._ornnFx.pendingPillars.indexOf(pp), 1); ornnSpawnPillar(this, pp.pos, q.pillarDurationSec, q.pillarRadius); }
  }
  this._ornnTickW(dt);
  this._ornnTickQ(dt);
  this._ornnTickR(dt);
  this._ornnTickMasterwork(); // 130차
};
CharacterController.prototype._ornnOnDeath = function() {
  if (!this._ornn) return;
  this._ornn.w = null;
  this._ornnFx.qTravels = [];
  for (const k of ['wflame', 'wbuf', 'wbufh', 'efeet', 'eglow', 'eind']) _ornnLolStop(this, k);
  if (this._ornn.r && !this._ornnFx.wave) { this._ornnEndRWindow(); this._ornn.r = null; } // 시전 도중 죽음
  else if (this._ornn.r) this._ornnEndRWindow(); // 이미 나온 정령은 마저 간다(재시전만 끝)
};
CharacterController.prototype._ornnReset = function() {
  const fx = this._ornnFx;
  if (fx && fx.wave && fx.wave.mesh) _ornnDisposeObject(fx.wave.mesh);
  for (const p of ornnPillars.slice()) if (p.owner === this) { p.fxKey = null; ornnRemovePillar(p); }
  for (const h of Object.values(this._ornnLolKeyed || {})) if (h) h.stop(true); // 127차: 남은 원작 형식 이펙트
  this._ornnLolKeyed = {};
  this._ornnFx = { qTravels: [], pendingPillars: [], wave: null };
  this._ornn = { w: null, r: null };
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.ornn = {
  onHit(c, target) { c._ornnOnBasicAttackHit(target); }, // 126차: 불안정한 대상 밀어내기
};

// 196차: 캐릭터 본체(character_controller.js) 안의 오른 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.ornn = {
  // 126차: 패시브 - 추가 방어력·마법 저항력 10% 증가
  adjustResists(c, base) {
    if (typeof ornnPassiveResistBonus !== 'function') return;
    const ob = ornnPassiveResistBonus(c, c.stats.armor, base.armor, c.stats.magicResist, base.magicResist);
    c.stats.armor += ob.armor; c.stats.magicResist += ob.mr;
  },
  update(c, dt) { c._ornnUpdate(dt); },
  onDeath(c) { if (typeof c._ornnOnDeath === 'function') c._ornnOnDeath(); }, // 126차: W·Q 균열·R 재시전 창 정리(197차에 옮김)
};

// ---------------- 200차: 행동 데이터(action_timing.js buildActionData)에서 옮겨 온 클립 선택 ----------------
// 126차: 이름에 idle/run/attack이 들어간 전환·변신·감정 표현 클립(Attack1_To_Idle, Attack1_Ult, Idle_In, Run_Haste 등)이 많아
// 자동 채점이 엉뚱한 것을 고를 수 있다 - DB에 적은 진짜 평타·대기·이동 클립으로 고정한다.
CHAMPION_ACTION_DATA_HOOKS.ornn = {
  attackClips(resolver) { const v = actionDbClips('ornn', 'attackAnimationNames', resolver); return v.length ? v : null; },
  adjust(data, resolver) { pinDbIdleMove(data, 'ornn', resolver); },
};
