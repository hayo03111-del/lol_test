/* sr_faelights_homeguard.js — 258차: 2026 시즌 협곡(아타칸 없음 - V26.01에서 제거)의 페이라이트와 귀환 신속(Homeguard).
 * 데이터: assets/lolvfx/data/sr_season2026.json (tools/fetch_sr_season2026.py)
 *   - 원작 base_srx.materials.bin의 SRX_Faerie_Lights(12곳: 위치·패드 반경·추가 시야 영역 모양·영역 색)와
 *     HomeguardsMarkers(라인 경로·끝 지점 표식 18개·정글 입구 24개), 원작 이펙트 정의(FaerieLights_Spot·Base_Uppies·
 *     Base_Timer·UpgradeEffect·2026Homeguards_endmarker_ally/enemy·SR_2026_S1_Homeguard_JungleBarrier) 그대로.
 * 규칙(위키 V26.01 Faelights): 패드 위 와드 = 슈퍼 와드(시야 반경 +25%, 45초 동안 원작 모양의 추가 시야 영역 - 부쉬 안도 보임,
 *   영역 표시는 우리 팀에게만, 와드가 죽으면 사라짐, 같은 팀의 기존 와드는 파괴). 처음 8곳, 원소 협곡 변환 뒤 측면 4곳 추가.
 * 규칙(위키 Homeguard 2026): 우물을 나서면 이동 속도 80%→40%(4초, 14:00 전) / 150%→65%(14:00 뒤). 전투·정글 진입·끝 지점 통과 시 끝.
 *   끝 지점: 처음엔 외곽 포탑 뒤 원작 표식. 14:00 뒤나 외곽 포탑이 무너지면 가장 앞선 아군 미니언 2000 앞, 자기 쪽 가장 바깥
 *   살아 있는 포탑 표식(없으면 억제기 표식)까지, 이기는 쪽은 상대 억제기 포탑 2000 앞까지.
 * 근사(README 258차): 정글 진입 = 라인 경로에서 수직 거리 650 초과(원작 정글 입구 표식이 라인에서 약 650~700), 표식은 귀환 신속 중에만 보인다.
 */
const SR26_DATA_URL = 'assets/lolvfx/data/sr_season2026.json';
const SR26_FAE = { superRadiusMult: 1.25, regionSec: 45 };
const SR26_HG = { early: [0.8, 0.4], late: [1.5, 0.65], decaySec: 4, lateSec: 840, minionLead: 2000, winLead: 2000, jungleOffLane: 650 };
const sr26Fx = { state: 'idle', data: null, pads: [], paths: null, markers: null, hgShown: null };

function sr26FxLoad() {
  if (sr26Fx.state !== 'idle') return;
  if (typeof fetch !== 'function') { sr26Fx.state = 'failed'; return; }
  sr26Fx.state = 'loading';
  fetch(SR26_DATA_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => sr26FxInit(d))
    .catch((e) => { sr26Fx.state = 'failed'; console.warn('[SR] 2026 시즌 자료를 읽지 못했다', e && e.message); });
}

// 자료를 받아 패드·경로를 준비한다(테스트가 직접 부를 수 있게 분리).
function sr26FxInit(d) {
  sr26Fx.data = d;
  if (typeof lolVfx !== 'undefined' && lolVfx && d.vfx) lolVfx.register(JSON.stringify(d.vfx));
  sr26Fx.pads = (d.faelights || []).map((f) => ({ ...f, sys: null, world: typeof srLolToWorld === 'function' ? srLolToWorld([f.x, f.z]) : null,
    regionWorld: typeof srLolToWorld === 'function' ? f.region.map((p) => srLolToWorld(p)) : null }));
  const hg = d.homeguard || {};
  sr26Fx.paths = {};
  for (const lane of Object.keys(hg.paths || {})) {
    const pts = hg.paths[lane], cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    sr26Fx.paths[lane] = { pts, cum };
  }
  // 라인·팀별 표식: [억제기 포탑 뒤, 내부 포탑 뒤, 외곽 포탑 뒤]의 진행 거리(경로는 파랑 기지에서 시작)
  sr26Fx.markers = {};
  for (const m of hg.markers || []) ((sr26Fx.markers[m.lane] || (sr26Fx.markers[m.lane] = { BLUE: [], RED: [] }))[m.team]).push(m);
  for (const lane of Object.keys(sr26Fx.markers)) {
    sr26Fx.markers[lane].BLUE.sort((a, b) => a.progress - b.progress);
    sr26Fx.markers[lane].RED.sort((a, b) => b.progress - a.progress);
  }
  sr26Fx.state = 'ready';
}

function sr26FxHeight(x, z, y) { return ((y || 0) - (typeof srMapVfxHeightAt === 'function' ? srMapVfxHeightAt(x, z) : 0)) * lolRangeToWorld(1); }
function sr26FxSpawn(system, lolX, lolZ, lolY, opts = {}) {
  if (typeof lolVfx === 'undefined' || !lolVfx || typeof srLolToWorld !== 'function') return null;
  const w = srLolToWorld([lolX, lolZ]); w.y = sr26FxHeight(lolX, lolZ, lolY);
  return lolVfx.spawn(system, { position: w, rotLol: typeof SR_MAP_VFX_Q !== 'undefined' ? SR_MAP_VFX_Q : undefined, scale: 1, ...opts });
}

// ── 페이라이트 ──
function sr26FaeActive(pad) { return !pad.late || !!(typeof srRiftShift !== 'undefined' && srRiftShift.element); }
function sr26FaePadAt(worldPos) {
  if (sr26Fx.state !== 'ready' || !worldPos || typeof srWorldToLol !== 'function') return null;
  const p = srWorldToLol(worldPos);
  for (const pad of sr26Fx.pads) if (sr26FaeActive(pad) && Math.hypot(p[0] - pad.x, p[1] - pad.z) <= pad.padRadius) return pad;
  return null;
}

// ward_system.js place()가 부른다: 패드 위 와드를 슈퍼 와드로.
function sr26OnWardPlaced(ward) {
  if (typeof sr26Active === 'function' && !sr26Active()) return;
  const pad = sr26FaePadAt(ward && ward.position);
  if (!pad) return;
  if (typeof wardSystem !== 'undefined' && wardSystem) for (const w of [...wardSystem.wards]) {
    if (w !== ward && !w.destroyed && w.team === ward.team && w._sr26Pad === pad) wardSystem.destroy(w, 'faelight');
  }
  ward._sr26Pad = pad;
  ward.visionRadius *= SR26_FAE.superRadiusMult;
  ward._visionSource.lolRadius *= SR26_FAE.superRadiusMult;
  // 추가 시야 영역(원작 모양) - 와드 종류와 무관, 부쉬 안도 보인다. 경계 원은 영역을 다 담는 최소 원(판정 가속용).
  const poly = pad.regionWorld || [];
  let cx = 0, cz = 0; for (const q of poly) { cx += q.x; cz += q.z; } cx /= poly.length || 1; cz /= poly.length || 1;
  let rW = 0; for (const q of poly) rW = Math.max(rW, Math.hypot(q.x - cx, q.z - cz));
  const now = performance.now();
  ward._sr26Region = { position: new THREE.Vector3(cx, 0, cz), lolRadius: rW / lolRangeToWorld(1), poly, revealsBrush: true, team: ward.team, expiresAt: now + SR26_FAE.regionSec * 1000, isFaelightRegion: true };
  ward._sr26Uppies = sr26FxSpawn(pad.upgraded, pad.x, pad.z, pad.y); // 슈퍼 와드 표시(와드가 살아 있는 동안)
  ward._sr26Fx = []; // 45초 영역 동안만
  const add = (s) => { if (s) ward._sr26Fx.push(s); };
  add(sr26FxSpawn('Characters/SRU_FaeLightWardPad/Skins/Skin0/Particles/FaerieLights_UpgradeEffect', pad.x, pad.z, pad.y));
  add(sr26FxSpawn('Characters/SRU_FaeLightWardPad/Skins/Skin0/Particles/SRU_FaeLightWardPad_Base_Timer', pad.x, pad.z, pad.y));
  ward._sr26RegionMesh = sr26FaeRegionMesh(pad, ward.team);
  if (typeof emitGameEvent === 'function') emitGameEvent('faelightWard', { team: ward.team, pad: pad.name });
}

// 영역 표시(원작 TintColor 0,1,1,0.1): 우리 팀 화면에만.
function sr26FaeRegionMesh(pad, team) {
  if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene || !pad.regionWorld || pad.regionWorld.length < 3) return null;
  const shape = new THREE.Shape(pad.regionWorld.map((q) => new THREE.Vector2(q.x, -q.z)));
  const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
  const t = pad.regionTint || [0, 1, 1, 0.1];
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(t[0], t[1], t[2]), transparent: true, opacity: t[3], depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.y = 0.08; mesh.renderOrder = 3; mesh.userData.team = team;
  scene.add(mesh);
  return mesh;
}

function sr26FaeWardCleanup(w) {
  if (w._sr26Uppies) { if (!w._sr26Uppies.done) w._sr26Uppies.stop(true); w._sr26Uppies = null; }
  if (w._sr26Fx) { for (const s of w._sr26Fx) if (s && !s.done) s.stop(true); w._sr26Fx = null; }
  if (w._sr26RegionMesh) { if (w._sr26RegionMesh.parent) w._sr26RegionMesh.parent.remove(w._sr26RegionMesh); w._sr26RegionMesh.geometry.dispose(); w._sr26RegionMesh.material.dispose(); w._sr26RegionMesh = null; }
  w._sr26Region = null;
}

// ward_system.js visionSources(): 살아 있고 무력화되지 않은 슈퍼 와드의 추가 영역.
function sr26WardExtraVision(w, out) {
  if (w._sr26Region && w._sr26Region.expiresAt > performance.now()) out.push(w._sr26Region);
}

function sr26FaeTick(focusLol) {
  const now = performance.now();
  for (const pad of sr26Fx.pads) {
    const near = sr26FaeActive(pad) && (!focusLol || Math.hypot(pad.x - focusLol[0], pad.z - focusLol[1]) < (typeof SR_MAP_VFX_RANGE !== 'undefined' ? SR_MAP_VFX_RANGE : 2600));
    if (pad.sys && pad.sys.done) pad.sys = null;
    if (near && !pad.sys) pad.sys = sr26FxSpawn(pad.spot, pad.x, pad.z, pad.y);
    else if (!near && pad.sys) { pad.sys.stop(true); pad.sys = null; }
  }
  if (typeof wardSystem === 'undefined' || !wardSystem) return;
  const viewTeam = typeof visionSystem !== 'undefined' && visionSystem ? visionSystem.viewTeam : (typeof PLAYER_TEAM !== 'undefined' ? PLAYER_TEAM : 'BLUE');
  for (const w of wardSystem.wards) {
    if (!w._sr26Pad) continue;
    const live = !w.destroyed && w._sr26Region && w._sr26Region.expiresAt > now && !(wardSystem.isDisabled && wardSystem.isDisabled(w));
    if (w._sr26RegionMesh) w._sr26RegionMesh.visible = !!live && w.team === viewTeam;
    if (w._sr26Region && w._sr26Region.expiresAt <= now) { // 45초가 지나면 영역만 끝(슈퍼 와드 +25%와 표시는 와드가 살아 있는 동안)
      const up = w._sr26Uppies; w._sr26Uppies = null; sr26FaeWardCleanup(w); w._sr26Uppies = up;
    }
  }
}
function sr26FaeOnWardDestroyed(w) { if (w && w._sr26Pad) sr26FaeWardCleanup(w); }

// ── 귀환 신속(Homeguard 2026) ──
// LoL 좌표 → 가장 가까운 라인의 {lane, progress, off}(경로는 파랑 기지에서 시작, off = 경로에서 수직 거리)
function sr26LaneProject(lol) {
  let best = null;
  for (const lane of Object.keys(sr26Fx.paths || {})) {
    const { pts, cum } = sr26Fx.paths[lane];
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0], bz = pts[i][1];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((lol[0] - ax) * dx + (lol[1] - az) * dz) / L2));
      const off = Math.hypot(lol[0] - (ax + dx * t), lol[1] - (az + dz * t));
      if (!best || off < best.off) best = { lane, progress: cum[i - 1] + Math.sqrt(L2) * t, off };
    }
  }
  return best;
}
// team 쪽에서 본 "앞으로" 거리(파랑은 진행 거리 그대로, 빨강은 경로 끝에서 거꾸로)
function sr26LaneFwd(lane, team, progress) {
  const p = sr26Fx.paths && sr26Fx.paths[lane]; if (!p) return progress;
  return team === 'RED' ? p.cum[p.cum.length - 1] - progress : progress;
}
function sr26LaneTurretAlive(team, lane, type) {
  return typeof turrets !== 'undefined' && turrets.some((t) => t && t.team === team && t.lane === lane && t.type === type && !t.destroyed);
}
// team의 lane 끝 지점(team 기준 앞으로 거리).
function sr26HomeguardEndpoint(team, lane, tSec) {
  const mk = sr26Fx.markers && sr26Fx.markers[lane]; if (!mk) return Infinity;
  const enemy = team === 'RED' ? 'BLUE' : 'RED', T = TURRET_TYPE;
  const own = mk[team].map((m) => sr26LaneFwd(lane, team, m.progress)); // [억제기, 내부, 외곽] 포탑 뒤
  const ownOuterAlive = sr26LaneTurretAlive(team, lane, T.OUTER1), enemyOuterAlive = sr26LaneTurretAlive(enemy, lane, T.OUTER1);
  const dynamic = tSec >= SR26_HG.lateSec || !ownOuterAlive || !enemyOuterAlive;
  if (!dynamic) return own[2];
  // 상한: 자기 쪽 가장 바깥 살아 있는 포탑 표식(없으면 억제기 표식), 이기는 쪽(상대 외곽만 무너짐)은 상대 억제기 포탑 2000 앞
  let cap = own[0];
  if (ownOuterAlive) cap = own[2]; else if (sr26LaneTurretAlive(team, lane, T.OUTER2)) cap = own[1];
  if (ownOuterAlive && !enemyOuterAlive) {
    const inhibT = typeof turrets !== 'undefined' && turrets.find((t) => t && t.team === enemy && t.lane === lane && t.type === T.INHIBITOR);
    if (inhibT && typeof srWorldToLol === 'function') { const pr = sr26LaneProject(srWorldToLol(getWorldPosition(inhibT))); if (pr) cap = Math.max(cap, sr26LaneFwd(lane, team, pr.progress) - SR26_HG.winLead); }
  }
  let front = -Infinity;
  if (typeof minions !== 'undefined' && typeof srWorldToLol === 'function') for (const m of minions) {
    if (!m || m.isDead || m.team !== team || m.lane !== lane || !m.mesh) continue;
    const pr = sr26LaneProject(srWorldToLol(m.mesh.position)); if (pr && pr.lane === lane) front = Math.max(front, sr26LaneFwd(lane, team, pr.progress));
  }
  const want = Number.isFinite(front) ? front - SR26_HG.minionLead : own[2];
  return Math.max(own[0], Math.min(cap, want));
}
function sr26HomeguardPct(tSec, elapsed) {
  const [a, b] = tSec >= SR26_HG.lateSec ? SR26_HG.late : SR26_HG.early;
  return a + (b - a) * Math.max(0, Math.min(1, elapsed / SR26_HG.decaySec));
}

function sr26HomeguardTick(dt) {
  if (typeof listChampionUnits !== 'function' || typeof isPositionInBaseZone !== 'function') return;
  const tSec = typeof sr26Now === 'function' ? sr26Now() : 0, nowMs = performance.now();
  for (const c of listChampionUnits()) {
    if (!c || c.isTrainingDummy) continue;
    const alive = typeof isChampionAlive === 'function' ? isChampionAlive(c) : c.hp > 0;
    const pos = typeof getWorldPosition === 'function' ? getWorldPosition(c) : (c.root && c.root.position);
    if (!alive || !pos) { c._sr26Hg = null; c._sr26InBase = false; continue; }
    const team = c.team || 'BLUE';
    const inBase = isPositionInBaseZone(pos, team);
    if (inBase) { c._sr26InBase = true; c._sr26Hg = null; continue; }
    if (c._sr26InBase) { c._sr26InBase = false; c._sr26Hg = { startMs: nowMs, elapsed: 0 }; }
    const hg = c._sr26Hg; if (!hg) continue;
    hg.elapsed += dt;
    const took = c.passiveState && c.passiveState.lastDamageTakenAt > hg.startMs, dealt = (c._riftLastDealtAt || 0) > hg.startMs;
    const pr = sr26LaneProject(srWorldToLol(pos));
    const jungle = pr && pr.off > SR26_HG.jungleOffLane;
    const passed = pr && sr26LaneFwd(pr.lane, team, pr.progress) > sr26HomeguardEndpoint(team, pr.lane, tSec);
    if (took || dealt || jungle || passed) { c._sr26Hg = null; if (typeof clearStatus === 'function') clearStatus(c, 'sr26Homeguard'); continue; }
    hg.lane = pr && pr.lane;
    if (typeof applyStatus === 'function') applyStatus(c, { id: 'sr26Homeguard', type: 'MS_BUFF', duration: 0.6, value: sr26HomeguardPct(tSec, hg.elapsed), source: c });
  }
}

// 플레이어가 귀환 신속 중이면 그 라인의 끝 지점 표식(아군/적)과 정글 입구 차단 이펙트를 보여 준다.
function sr26HomeguardVisuals() {
  const me = typeof controller !== 'undefined' ? controller : null;
  const want = !!(me && me._sr26Hg);
  if (want === !!sr26Fx.hgShown) return;
  if (!want) { for (const s of sr26Fx.hgShown) if (s && !s.done) s.stop(false); sr26Fx.hgShown = null; return; }
  const hg = sr26Fx.data && sr26Fx.data.homeguard; if (!hg) return;
  const team = me.team || 'BLUE', out = [];
  const base = 'Maps/Shipping/Map11/Particles/Homeguards/2026Homeguards_endmarker_';
  for (const m of hg.markers || []) out.push(sr26FxSpawn(base + (m.team === team ? 'ally' : 'enemy'), m.x, m.z, 0));
  for (const j of hg.jungle || []) if (j.side === team) out.push(sr26FxSpawn('Shared/Particles/SR_2026_S1_Homeguard_JungleBarrier', j.x, j.z, 0));
  sr26Fx.hgShown = out.filter(Boolean);
}

function sr26FaeHgUpdate(dt, focusWorld) {
  if (typeof sr26Active === 'function' && !sr26Active()) return;
  if (sr26Fx.state === 'idle') sr26FxLoad();
  if (sr26Fx.state !== 'ready') return;
  sr26Fx._padTimer = (sr26Fx._padTimer || 0) - dt;
  if (sr26Fx._padTimer <= 0) {
    sr26Fx._padTimer = 0.4;
    sr26FaeTick(typeof srMapVfxFocusLol === 'function' ? srMapVfxFocusLol(focusWorld) : null);
  }
  sr26HomeguardTick(dt);
  sr26HomeguardVisuals();
}

function sr26FaeHgReset() {
  for (const pad of sr26Fx.pads) if (pad.sys) { pad.sys.stop(true); pad.sys = null; }
  if (sr26Fx.hgShown) { for (const s of sr26Fx.hgShown) if (s && !s.done) s.stop(true); sr26Fx.hgShown = null; }
  if (typeof listChampionUnits === 'function') for (const c of listChampionUnits()) if (c) { c._sr26Hg = null; c._sr26InBase = false; }
}
