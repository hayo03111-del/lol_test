/* death_screen_ui.js — 117차: 원작처럼 죽어 있는 동안
 *  - 게임 화면(3D 캔버스)이 흑백으로 바뀌고(UI는 그대로 색),
 *  - 아래 HUD 초상화가 어두워지며 그 위에 부활까지 남은 초가 크게 뜨고, 체력 바 위에 "부활까지 N초" 줄이 뜬다.
 *  - 죽은 챔피언(나·적·아군)의 머리 위 체력 바를 숨긴다(부활하면 다시).
 * 매 프레임 tickDeathScreen()(값이 바뀔 때만 DOM을 건드린다).
 */
const _deathUi = { gray: null, sec: null, el: null, banner: null };
function _deathUiEls() {
  if (_deathUi.el || typeof document === 'undefined') return _deathUi.el;
  const portrait = document.getElementById('hudPortrait');
  if (portrait) {
    const el = document.createElement('div'); el.id = 'deathTimer'; el.className = 'death-timer'; el.style.display = 'none';
    portrait.appendChild(el); _deathUi.el = el;
  }
  const banner = document.createElement('div'); banner.id = 'deathBanner'; banner.className = 'death-banner'; banner.style.display = 'none';
  document.body.appendChild(banner); _deathUi.banner = banner;
  return _deathUi.el;
}
function _unitIsDead(u) { return !!u && ((typeof STATE !== 'undefined' && u.state === STATE.DEAD) || !(u.hp > 0)); }
function tickDeathScreen() {
  if (typeof controller === 'undefined' || !controller) return;
  _deathUiEls();
  const dead = _unitIsDead(controller) && controller.state !== (typeof STATE !== 'undefined' ? STATE.RESPAWN : '');
  // 흑백 화면
  if (dead !== _deathUi.gray) {
    _deathUi.gray = dead;
    const cv = typeof renderer !== 'undefined' && renderer ? renderer.domElement : null;
    if (cv) { cv.style.transition = 'filter 0.6s ease'; cv.style.filter = dead ? 'grayscale(1) brightness(0.8) contrast(1.05)' : ''; }
    document.body.classList.toggle('player-dead', dead);
  }
  // 부활까지 남은 시간
  let sec = null;
  if (dead) {
    const at = controller._respawnAt || 0;
    sec = at > 0 ? Math.max(0, Math.ceil((at - performance.now()) / 1000)) : null;
  }
  if (sec !== _deathUi.sec || (dead && _deathUi.el && _deathUi.el.style.display === 'none')) {
    _deathUi.sec = sec;
    if (_deathUi.el) { _deathUi.el.style.display = dead ? '' : 'none'; _deathUi.el.textContent = sec != null ? String(sec) : ''; }
    if (_deathUi.banner) { _deathUi.banner.style.display = dead ? '' : 'none'; _deathUi.banner.textContent = sec != null ? `부활까지 ${sec}초` : '부활 대기 중'; }
  }
  // 죽은 챔피언 머리 위 체력 바 숨김
  const units = typeof listEntities === 'function' ? listEntities() : [controller];
  for (const u of units) {
    const lbl = u && u._hpLabel3d; if (!lbl) continue;
    // 209차: 시야가 숨긴 유닛(부쉬·안개 - 몸 root가 꺼짐)의 바는 켜지 않는다. 예전엔 매 프레임 "살아 있으면 보이기"로 시야가 끈 바를 되살려
    // 부쉬에 숨은 상대의 체력 바가 몸 없이 보였다. 다시 보이게 되면 시야(vision_system.js _setUnitVisible)가 켠다.
    const owner = u.root && u.root.isObject3D ? u.root : null;
    const show = !_unitIsDead(u) && !(owner && owner.visible === false);
    if (lbl.visible !== show) { lbl.visible = show; if (lbl.element) lbl.element.style.display = show ? '' : 'none'; }
  }
}
