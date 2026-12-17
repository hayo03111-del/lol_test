/* ============================================================
   256차: 협곡 우물 단상 높이 - 사용자 요청 "우물 높이 맞게해줘"
   ------------------------------------------------------------
   원작 우물 단상(pally_platform, 빨강 mage_spawn_pad)은 기지 바닥보다 86(빨강 76) 높고 경사로로 이어진다
   (원작 이동 격자 AIPath.aimesh_ngrid의 걷는 높이 183 대 기지 바닥 93과 같다). 게임 판정은 바닥 높이 0이라
   예전엔 우물 위 챔피언이 단상 속에 묻혀 보였다.
   판정(위치·거리·길찾기)은 그대로 두고, 그리기 직전에 단상 위에 있는 물체를 그 자리 단상 높이만큼 올렸다가
   그린 뒤(이름표·체력 바까지) 되돌린다. 카메라도 원작처럼 챔피언이 선 높이를 본다.
   높이 자료: SR_STAND(tools/fetch_sr_stand.js - 원작 이동 격자 + 원작 지형 메시 윗면).
   ============================================================ */
const srStand = (() => {
  let regions = null;
  const decode = () => {
    if (regions || typeof SR_STAND === 'undefined') return regions;
    regions = SR_STAND.regions.map((r) => {
      let arr;
      if (typeof Buffer !== 'undefined') { const b = Buffer.from(r.d, 'base64'); arr = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
      else { const s = atob(r.d), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); arr = new Int16Array(u.buffer); }
      return { x0: r.x0, z0: r.z0, w: r.w, h: r.h, x1: r.x0 + r.w * SR_STAND.cell, z1: r.z0 + r.h * SR_STAND.cell, arr };
    });
    return regions;
  };
  // 원작 좌표(LoL) 높이. 칸 가운데 값 사이를 이어 그린다(경사로가 계단지지 않게).
  function heightLol(x, z) {
    const rs = decode(); if (!rs) return 0;
    const c = SR_STAND.cell;
    for (const r of rs) {
      if (x < r.x0 || z < r.z0 || x >= r.x1 || z >= r.z1) continue;
      const fx = (x - r.x0) / c - 0.5, fz = (z - r.z0) / c - 0.5;
      const i0 = Math.max(0, Math.min(r.w - 2, Math.floor(fx))), j0 = Math.max(0, Math.min(r.h - 2, Math.floor(fz)));
      const tx = Math.max(0, Math.min(1, fx - i0)), tz = Math.max(0, Math.min(1, fz - j0));
      const v = (i, j) => r.arr[j * r.w + i];
      return (v(i0, j0) * (1 - tx) + v(i0 + 1, j0) * tx) * (1 - tz) + (v(i0, j0 + 1) * (1 - tx) + v(i0 + 1, j0 + 1) * tx) * tz;
    }
    return 0;
  }
  const active = () => typeof GAME_MAP_ID !== 'undefined' && GAME_MAP_ID === 'sr' && typeof srOriginalGeometry !== 'undefined' && srOriginalGeometry && srOriginalGeometry.loaded && typeof srWorldToLol === 'function';
  // 월드 좌표 → 올릴 높이(월드 단위)
  function liftWorld(x, z) {
    if (!active()) return 0;
    const l = srWorldToLol({ x, z }); const h = heightLol(l[0], l[1]);
    return h > 0 ? lolRangeToWorld(h) : 0;
  }
  // 그리기 전: 장면 맨 위 물체(유닛·이펙트·표시)를 그 자리 단상 높이만큼 올린다. 원점에 놓인 묶음(이펙트 그릇 등)은 한 단계 안쪽 물체를 본다.
  const lifted = [];
  const skip = new Set();
  function liftScene(sceneRoot) {
    lifted.length = 0;
    if (!active() || !sceneRoot) return;
    skip.clear();
    if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.group) skip.add(howlingAbyssMap.group);
    const visit = (o, depth) => {
      if (skip.has(o) || o.isLight || o.isCamera || !o.visible) return;
      const p = o.position;
      const atOrigin = Math.abs(p.x) < 1e-6 && Math.abs(p.z) < 1e-6;
      if (o.matrixAutoUpdate === false) return; // 고정 행렬(맵 등)은 건드리지 않는다
      // 원점에 놓인 회전·크기 없는 묶음이면 자식 위치 = 월드 위치 → 한 단계 안쪽 물체를 올린다
      const plain = Math.abs(p.y) < 1e-6 && Math.abs(o.quaternion.w) > 0.999999 && Math.abs(o.scale.x - 1) < 1e-6 && Math.abs(o.scale.y - 1) < 1e-6 && Math.abs(o.scale.z - 1) < 1e-6;
      if (atOrigin && plain && o.children.length && depth < 2 && !o.isMesh && !o.isPoints && !o.isSprite) { for (const ch of o.children) visit(ch, depth + 1); return; }
      const h = liftWorld(p.x, p.z);
      if (h > 1e-5) { p.y += h; lifted.push(o, h); }
    };
    for (const ch of sceneRoot.children) visit(ch, 0);
  }
  function restoreScene() {
    for (let i = 0; i < lifted.length; i += 2) lifted[i].position.y -= lifted[i + 1];
    lifted.length = 0;
  }
  return { heightLol, liftWorld, liftScene, restoreScene, active };
})();
