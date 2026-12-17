/* ============================================================
   258차: 소환사의 협곡 2026 시즌 규칙(V26.01 이후 - 아타칸은 V26.01에 삭제되어 없다)
   ------------------------------------------------------------
   원작 자료:
   - map11.bin(CommunityDragon latest) CLASSIC 모드 GameModeConstants {6cf687be}: 시작 골드 500, 기본 골드 1:05부터 5초당 10.2,
     지역 골드 나눔(SplitLocalGold). 처치 보상 {4fd6b68d}: 대상 레벨별 기본 골드 300(1~6) → 420(18), 선취점 +100.
   - characters/turretovergrowth: 수정 과성장 결정 메시(.skn)·텍스처(skin48) - assets/jungle/turretovergrowth.bin.
   - 값은 PC 위키 Turret(V26.01·V26.03 패치 기록, 현재 문서):
     플레이팅 5장(체력 90/75/55/30/0%에서 깨짐) 장당 지역 골드 120, 보루(깨질 때마다 20초, 겹치는 지속, 중첩당 방어력·마저 +30~50 -
     850 안 적 챔피언 0~5명), 수정 과성장(1:40부터, 다음 적 챔피언 공격이 최대 체력 % 고정 피해), 첫 포탑 +300, 근접 챔피언 피해 +20%,
     외곽 포탑 약화(11:00~15:00 분당 골드 -10·저항 -15, 최대 -40/-60), 억제기 포탑 재생 한계 30/75/100%, 넥서스 포탑 40/70/100%,
     넥서스 포탑은 부서지고 3분 뒤 최대 체력 40%로 다시 선다.
   근사(README 258차): 과성장 결정이 "자라는" 애니메이션(.anm 비공개)은 크기를 키워 보이고, 과성장을 미루는 "근처 적" 거리는 포탑
   사거리(750)로 잡았다. 근접 챔피언 추가 사거리는 위키에 값이 없어 넣지 않았다.
   ============================================================ */
const SR26 = {
  plateHp: [0.9, 0.75, 0.55, 0.3],  // 이 체력 비율 이하로 떨어질 때 플레이팅 한 장이 깨진다(5번째는 파괴)
  plateGold: 120, localRangeLol: 1200, assistSec: 10,
  bulwarkSec: 20, bulwarkBase: 30, bulwarkPerEnemy: 4, bulwarkRangeLol: 850, bulwarkMaxStacks: 4,
  overgrowthFirstSec: 100, overgrowthCooldownSec: 90, overgrowthMinSec: 60, overgrowthRampSec: 240,
  overgrowthPct1: [0.02, 0.033], overgrowthPct18: [0.088, 0.189],
  firstTurretGold: 300, meleeDamageMult: 1.2,
  decayStartSec: 660, decaySteps: 4, decayGold: 10, decayResist: 15,
  regenCaps: { inhibitor: [0.3, 0.75, 1], nexusTwin: [0.4, 0.7, 1] },
  nexusTurretRespawnSec: 180, nexusTurretRespawnHp: 0.4,
  startingGold: 500, passiveGoldPer5s: 10.2, passiveGoldStartSec: 65,
  killGoldByLevel: [300, 300, 300, 300, 300, 300, 310, 320, 330, 340, 350, 360, 370, 380, 390, 400, 410, 420],
  firstBloodGold: 100,
};
let _sr26FirstTurretTaken = false;

function sr26Active() { return typeof GAME_MAP_ID !== 'undefined' && GAME_MAP_ID === 'sr'; }
function sr26IsPlated(t) { const T = TURRET_TYPE; return !!(t && t.isTurret && (t.type === T.OUTER1 || t.type === T.OUTER2 || t.type === T.INHIBITOR)); }
function sr26Now() { return typeof getTurretGameTimeSec === 'function' ? getTurretGameTimeSec() : 0; }
function sr26Reset() { _sr26FirstTurretTaken = false; }

// 외곽 포탑 약화 단계(0~4): 11:00부터 1분이 지날 때마다 한 단계, 15:00에 최대.
function sr26DecaySteps(t = sr26Now()) { return Math.max(0, Math.min(SR26.decaySteps, Math.floor((t - SR26.decayStartSec) / 60))); } // 12·13·14·15분에 한 단계씩(15:00에 최대)
function sr26OuterResistLoss(t) { return sr26DecaySteps(t) * SR26.decayResist; }
function sr26TurretGlobalGold(turret, t = sr26Now()) {
  const d = TURRET_DATA[turret.type];
  const base = d ? (d.goldReward || 0) : 0;
  return turret.type === TURRET_TYPE.OUTER1 ? Math.max(0, base - sr26DecaySteps(t) * SR26.decayGold) : base;
}

// 지역 보상 받는 사람(위키 Turret rewards): 최근 10초 안에 그 구조물을 때린 상대 팀 챔피언(죽어 있어도) + 1200 안의 살아 있는 상대 팀 챔피언.
function sr26LocalRecipients(turret) {
  const out = [];
  const at = getWorldPosition(turret);
  for (const c of (typeof listChampionUnits === 'function' ? listChampionUnits() : [])) {
    if (!c || c.team === turret.team || c.isTrainingDummy) continue;
    const last = turret._championDamagers && turret._championDamagers.get(c);
    const recent = last != null && (performance.now() - last) / 1000 <= SR26.assistSec;
    const near = isChampionAlive(c) && getHorizontalDistance(c.root.position, at) <= lolRangeToWorld(SR26.localRangeLol) + getCollisionRadius(turret);
    if (recent || near) out.push(c);
  }
  return out;
}
function sr26GrantLocal(turret, amount, label) {
  const list = sr26LocalRecipients(turret);
  if (!list.length || !(amount > 0)) return 0;
  const each = amount / list.length;
  const at = getWorldPosition(turret).clone().add(new THREE.Vector3(0, (turret.labelHeight || 3) * 0.6, 0));
  let mine = 0;
  for (const c of list) { grantGold(c, each, { at }); if (typeof controller !== 'undefined' && c === controller) mine = each; }
  if (mine && label && typeof showRewardBanner === 'function') showRewardBanner(`${label} +${Math.round(mine)} 골드`);
  return mine;
}

// ---- 플레이팅·보루 ----
function sr26InitTurret(turret) {
  if (!sr26Active() || !turret || !turret.isTurret) return;
  turret._sr26Plates = sr26IsPlated(turret) ? 5 : 0;
  turret._sr26Bulwark = [];
  turret._sr26Og = sr26IsPlated(turret) ? { readyAt: SR26.overgrowthFirstSec, shownAt: null, visual: null } : null;
}
// applyDamageToTurret이 체력을 깎은 뒤 부른다 - 넘긴 문턱마다 플레이팅 한 장 + 보루 한 중첩.
function sr26AfterTurretDamage(turret) {
  if (!sr26Active() || !turret || !turret._sr26Plates || turret.destroyed) return;
  const ratio = turret.hp / turret.maxHp;
  while (turret._sr26Plates > 1) {
    const broken = 5 - turret._sr26Plates;           // 이미 깨진 장 수
    if (!(ratio <= SR26.plateHp[broken])) break;
    turret._sr26Plates--;
    sr26GrantLocal(turret, SR26.plateGold, '포탑 방패');
    turret._sr26Bulwark.push(sr26Now() + SR26.bulwarkSec);
    if (typeof emitGameEvent === 'function') emitGameEvent('turretPlate', { entityId: typeof _evId === 'function' ? _evId(turret) : null, team: turret.team, left: turret._sr26Plates });
  }
}
function sr26BulwarkStacks(turret) {
  if (!turret || !turret._sr26Bulwark || !turret._sr26Bulwark.length) return 0;
  const now = sr26Now();
  turret._sr26Bulwark = turret._sr26Bulwark.filter((e) => e > now);
  return Math.min(SR26.bulwarkMaxStacks, turret._sr26Bulwark.length);
}
function sr26BulwarkBonus(turret) {
  const n = sr26BulwarkStacks(turret);
  if (!n) return 0;
  const tp = getWorldPosition(turret);
  let enemies = 0;
  for (const c of (typeof listChampionUnits === 'function' ? listChampionUnits() : [])) {
    if (c && c.team !== turret.team && isChampionAlive(c) && getHorizontalDistance(tp, c.root.position) <= lolRangeToWorld(SR26.bulwarkRangeLol)) enemies++;
  }
  return n * (SR26.bulwarkBase + SR26.bulwarkPerEnemy * Math.min(5, enemies));
}
// 포탑 최종 방어력·마법 저항력에 더할 값(보루 +, 외곽 약화 -).
function sr26TurretResistDelta(turret) {
  if (!sr26Active() || !turret || turret.destroyed) return 0;
  let d = sr26BulwarkBonus(turret);
  if (turret.type === TURRET_TYPE.OUTER1) d -= sr26OuterResistLoss();
  return d;
}

// ---- 수정 과성장 ----
function sr26TeamAvgLevel(team) {
  const list = (typeof listChampionUnits === 'function' ? listChampionUnits() : []).filter((c) => c && c.team === team && !c.isTrainingDummy);
  if (!list.length) return 1;
  return list.reduce((s, c) => s + (c.champLevel || 1), 0) / list.length;
}
function sr26OvergrowthPct(turret, attackerTeam, t = sr26Now()) {
  const og = turret && turret._sr26Og;
  if (!og || og.shownAt == null) return 0;
  const age = t - og.readyAt; // 미뤄졌어도 원래 나타났어야 할 때부터 센다(위키 "fast forward")
  const f = Math.max(0, Math.min(1, (age - SR26.overgrowthMinSec) / SR26.overgrowthRampSec));
  const lv = Math.max(0, Math.min(1, (sr26TeamAvgLevel(attackerTeam) - 1) / 17));
  const lo = SR26.overgrowthPct1[0] + (SR26.overgrowthPct18[0] - SR26.overgrowthPct1[0]) * lv;
  const hi = SR26.overgrowthPct1[1] + (SR26.overgrowthPct18[1] - SR26.overgrowthPct1[1]) * lv;
  return lo + (hi - lo) * f;
}
function sr26EnemyNearTurret(turret) {
  const tp = getWorldPosition(turret);
  const r = lolRangeToWorld(TURRET_ATTACK_RANGE_LOL);
  for (const c of (typeof listChampionUnits === 'function' ? listChampionUnits() : [])) if (c && c.team !== turret.team && isChampionAlive(c) && getHorizontalDistance(tp, c.root.position) <= r) return true;
  if (typeof minions !== 'undefined') for (const m of minions) if (m && !m.isDead && m.team !== turret.team && m.mesh && getHorizontalDistance(tp, m.mesh.position) <= r) return true;
  return false;
}
function sr26TickOvergrowth(turret) {
  const og = turret._sr26Og;
  if (!og || turret.destroyed) { if (og) sr26OvergrowthVisual(turret, false); return; }
  const now = sr26Now();
  if (og.shownAt == null) {
    // 대상이 될 수 없는(보호 중인) 포탑은 타이머가 대상이 되는 순간부터 90초 뒤로 밀린다.
    if (isStructureProtected(turret)) { og.readyAt = Math.max(og.readyAt, now + SR26.overgrowthCooldownSec); return; }
    if (now >= og.readyAt && !sr26EnemyNearTurret(turret)) og.shownAt = now;
  }
  sr26OvergrowthVisual(turret, og.shownAt != null);
}
// 챔피언 기본 공격이 포탑에 맞을 때(applyDamageToTurret) - 과성장이 있으면 소모하고 추가 고정 피해(최대 체력 %)를 돌려준다.
function sr26ConsumeOvergrowth(turret, source) {
  const og = turret && turret._sr26Og;
  if (!og || og.shownAt == null || !source || source.team === turret.team) return 0;
  if (typeof isDoubleArmorActive === 'function' && isDoubleArmorActive(turret)) return 0; // 백도어 보호 중에는 소모되지 않는다
  const pct = sr26OvergrowthPct(turret, source.team);
  const now = sr26Now();
  og.shownAt = null;
  og.readyAt = now + SR26.overgrowthCooldownSec;
  sr26OvergrowthVisual(turret, false);
  if (typeof emitGameEvent === 'function') emitGameEvent('turretOvergrowth', { entityId: typeof _evId === 'function' ? _evId(turret) : null, pct });
  return pct * turret.maxHp;
}
// 원작 결정 메시(TurretOvergrowth_Base.skn, skinScale 1, selfIllumination 3). 자라는 정도는 크기로 근사.
function sr26OvergrowthVisual(turret, on) {
  const og = turret._sr26Og;
  if (!og || typeof THREE === 'undefined' || typeof loadJungleAsset !== 'function') return;
  if (!on) { if (og.visual) og.visual.visible = false; return; }
  if (!og.visual) {
    loadJungleAsset('turretovergrowth');
    const a = _jungleAssets.turretovergrowth;
    if (!a || typeof a !== 'object' || !turret.mesh || !turret.mesh.parent) return;
    if (!sr26OvergrowthVisual.mat) {
      const m = a.material.clone();
      m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0.6;
      sr26OvergrowthVisual.mat = m;
    }
    const mesh = new THREE.Mesh(a.geometry, sr26OvergrowthVisual.mat);
    const p = getWorldPosition(turret);
    mesh.position.set(p.x, 0, p.z);
    mesh.userData.sr26Overgrowth = true;
    turret.mesh.parent.add(mesh);
    og.visual = mesh;
  }
  const age = sr26Now() - og.readyAt;
  const grow = 0.55 + 0.45 * Math.max(0, Math.min(1, age / (SR26.overgrowthMinSec + SR26.overgrowthRampSec)));
  og.visual.scale.setScalar(lolRangeToWorld(1) * grow);
  og.visual.visible = true;
}

// ---- 받는 피해 배율(근접 챔피언 +20%) ----
function sr26IncomingDamageMult(turret, sourceInfo) {
  if (!sr26Active()) return 1;
  const src = sourceInfo && sourceInfo.source;
  if (!src || !(src.isChampion || typeof src.championId === 'string') || src.isTrainingDummy) return 1;
  const ranged = sourceInfo.isRanged != null ? sourceInfo.isRanged : (typeof isRangedAttacker === 'function' ? isRangedAttacker(src) : true);
  return ranged ? 1 : SR26.meleeDamageMult;
}

// ---- 재생 한계·넥서스 포탑 부활 ----
function sr26RegenCap(turret) {
  if (!sr26Active()) return 1;
  const caps = turret.type === TURRET_TYPE.INHIBITOR ? SR26.regenCaps.inhibitor : turret.type === TURRET_TYPE.NEXUS_TWIN ? SR26.regenCaps.nexusTwin : null;
  if (!caps) return 1;
  const r = turret.hp / turret.maxHp;
  for (const c of caps) if (r <= c + 1e-9) return c;
  return 1;
}
function sr26TickDestroyedTurret(turret) {
  if (!sr26Active() || turret.type !== TURRET_TYPE.NEXUS_TWIN || turret._destroyedAt == null) return;
  if (typeof gameEnded !== 'undefined' && gameEnded) return;
  if (turretNowMs() - turret._destroyedAt < SR26.nexusTurretRespawnSec * 1000) return;
  const nexus = typeof getTeamNexus === 'function' ? getTeamNexus(turret.team) : null;
  if (nexus && nexus.destroyed) return;
  turret.destroyed = false;
  turret.hp = turret.maxHp * SR26.nexusTurretRespawnHp;
  turret._destroyedAt = null;
  turret._championDamagers = null;
  turret.heatStacks = 0;
  if (turret.mesh) {
    if (turret._turretDestroyStartScale) turret.mesh.scale.copy(turret._turretDestroyStartScale);
    if (turret._turretDestroyStartRotation) turret.mesh.rotation.copy(turret._turretDestroyStartRotation);
    if (turret._rubbleDarkened) { turret.mesh.traverse((o) => { if (o.isMesh && o.material && o.material.color) o.material.color.multiplyScalar(1 / 0.45); }); turret._rubbleDarkened = false; }
  }
  turret._turretVisualState = 'PRE_DESTROY';
  if (turret.labelDiv) { const b = turret.labelDiv.querySelector('.lolBar'); if (b) b.style.display = ''; }
  updateTurretVisual(turret);
  if (typeof emitGameEvent === 'function') emitGameEvent('structureRespawned', { entityId: typeof _evId === 'function' ? _evId(turret) : null, kind: 'turret', team: turret.team });
}

// ---- 파괴 보상(협곡) ----
function sr26RewardTurretDestroyed(turret) {
  const team = listChampionUnits().filter((c) => c && c.team !== turret.team);
  const me = typeof controller !== 'undefined' ? controller : null;
  const at = getWorldPosition(turret).clone().add(new THREE.Vector3(0, (turret.labelHeight || 3) * 0.6, 0));
  const g = sr26TurretGlobalGold(turret);
  let mine = 0;
  for (const c of team) { grantGold(c, g, { at }); if (c === me) mine += g; }
  let local = 0;
  if (sr26IsPlated(turret) && turret._sr26Plates > 0) local += SR26.plateGold; // 마지막(5번째) 플레이팅
  const first = !_sr26FirstTurretTaken;
  if (first) { _sr26FirstTurretTaken = true; local += SR26.firstTurretGold; }
  if (turret._sr26Plates) turret._sr26Plates = 0;
  mine += sr26GrantLocal(turret, local, null);
  if (me && team.includes(me) && typeof showRewardBanner === 'function') showRewardBanner(`${first ? '첫 포탑 파괴' : '포탑 파괴'}! +${Math.round(mine)} 골드`);
  if (first && typeof emitGameEvent === 'function') emitGameEvent('firstTurret', { team: turret.team === 'RED' ? 'BLUE' : 'RED' });
  return mine;
}
