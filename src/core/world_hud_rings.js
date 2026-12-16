/* world_hud_rings.js — 117차: 원작 사거리 UI + 게임 시작 알림.
 *  - 평타 사거리 원: A(공격 이동)를 누른 동안(또는 설정 "평타 사거리 항상 표시") 내 챔피언 둘레에 얇은 하늘색 원.
 *    반경 = 평타 사거리 + 내 몸 반경(원작처럼 가장자리끼리 재는 사거리이므로 원 가장자리에 대상이 닿으면 칠 수 있다).
 *  - 게임 시작 알림(칼바람): "칼바람 나락에 오신 것을 환영합니다!" → 첫 웨이브 30초 전 "미니언 생성까지 30초 남았습니다!" → "미니언이 생성되었습니다!"
 */
let _aaRing = null, _aaRingR = -1;
function tickAttackRangeRing() {
  const c = typeof controller !== 'undefined' ? controller : null;
  if (!c || !c.root || typeof THREE === 'undefined' || typeof THREE.RingGeometry !== 'function') return;
  const always = typeof optionsState !== 'undefined' && optionsState && optionsState.showAttackRange;
  const armed = typeof attackMoveArmed !== 'undefined' && attackMoveArmed;
  const show = (always || armed) && c.hp > 0 && c.stats && c.stats.attackRange > 0;
  if (!show) { if (_aaRing) _aaRing.visible = false; return; }
  const R = c.stats.attackRange + (typeof getCollisionRadius === 'function' ? getCollisionRadius(c) : 0);
  if (!_aaRing || Math.abs(R - _aaRingR) > 1e-3) {
    if (_aaRing) { _aaRing.parent && _aaRing.parent.remove(_aaRing); _aaRing.geometry.dispose(); }
    else { _aaRing = null; }
    const geo = new THREE.RingGeometry(Math.max(0.01, R - 0.045), R, 128, 1);
    const mat = _aaRing ? _aaRing.material : new THREE.MeshBasicMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    _aaRing = new THREE.Mesh(geo, mat); _aaRing.rotation.x = -Math.PI / 2; _aaRing.renderOrder = 4; scene.add(_aaRing); _aaRingR = R;
  }
  _aaRing.visible = true; _aaRing.material.opacity = armed ? 0.9 : 0.55;
  _aaRing.position.set(c.root.position.x, 0.07, c.root.position.z);
}
const _gameStartAnn = { welcome: false, t30: false, spawned: false };
function tickGameStartAnnouncements() {
  if (typeof announceText !== 'function' || typeof getTurretGameTimeSec !== 'function') return;
  if (typeof howlingAbyssStructuresSpawned === 'undefined' || !howlingAbyssStructuresSpawned) return;
  const t = getTurretGameTimeSec(), first = typeof MINION_FIRST_WAVE_SEC !== 'undefined' ? MINION_FIRST_WAVE_SEC : 50;
  if (t < 0.5) { _gameStartAnn.welcome = _gameStartAnn.t30 = _gameStartAnn.spawned = false; return; } // 게임 초기화
  if (!_gameStartAnn.welcome) { _gameStartAnn.welcome = true; if (t < 8) announceText((typeof GAME_MAP_ID !== 'undefined' && GAME_MAP_ID === 'sr') ? '소환사의 협곡에 오신 것을 환영합니다!' : '칼바람 나락에 오신 것을 환영합니다!'); }
  if (!_gameStartAnn.t30 && t >= first - 30) { _gameStartAnn.t30 = true; if (t < first - 25) announceText('미니언 생성까지 30초 남았습니다!'); }
  if (!_gameStartAnn.spawned && t >= first) { _gameStartAnn.spawned = true; if (t < first + 5) announceText('미니언이 생성되었습니다!'); }
}
