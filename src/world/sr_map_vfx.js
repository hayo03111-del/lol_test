/* sr_map_vfx.js — 252차: 소환사의 협곡 맵에 배치된 원작 이펙트(MapParticle)를 원작 파티클 엔진(lolVfx)으로 재생한다.
 * 데이터: assets/lolvfx/data/sr_map.json (tools/fetch_sr_mapvfx.py) - base_srx.materials.bin의 배치(이름·system·transform)와
 *   원작 VfxSystemDefinitionData 그대로. 우물 단상 폭포·빛줄기·레이저 포탑 대기·기지 안개·도깨비불·강 물결 등.
 * 높이: 지형 메시와 같은 기준으로 그 자리 원작 바닥 높이를 뺀다(assets/maps/summoners_rift/geo/sr_height.bin).
 * 원작처럼 화면 근처 것만 돌린다(카메라가 보는 곳에서 SR_MAP_VFX_RANGE 안 - 멀어지면 멈추고 다시 오면 새로 켠다).
 */
const SR_MAP_VFX_URL = 'assets/lolvfx/data/sr_map.json';
const SR_MAP_VFX_RANGE = 2600; // LoL 단위(카메라 최대 거리 2250에서 화면 모서리까지 + 여유)
// 257차: mask = 지금 협곡 가시성 마스크(기본 1, 원소 협곡 1 << 원소 비트 - map11.bin VisibilityFlagDefines). 배치의 vis와 겹칠 때만 켠다.
//   이름에 Transition이 든 원작 전환 이펙트(SRX_*_Transition_*)는 바뀔 때 한 번만 튼다(원작 전환 시간 안, 끝나면 다시 켜지 않는다).
const SR_MAP_VFX_TRANSITION_SEC = 10;
const srMapVfx = { state: 'idle', placements: [], height: null, timer: 0, mask: 1, sinceMask: 1e9 };
function srMapVfxSetMask(mask) { srMapVfx.mask = mask; srMapVfx.timer = 0; srMapVfx.sinceMask = 0; for (const p of srMapVfx.placements) p.played = false; }

function srMapVfxHeightAt(x, z) {
  const h = srMapVfx.height; if (!h) return 0;
  const fx = (x - h.min) / h.cell, fz = (z - h.min) / h.cell;
  const i = Math.max(0, Math.min(h.n - 2, Math.floor(fx))), j = Math.max(0, Math.min(h.n - 2, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - i)), tz = Math.max(0, Math.min(1, fz - j)), v = (a, b) => h.data[b * h.n + a];
  return (v(i, j) * (1 - tx) + v(i + 1, j) * tx) * (1 - tz) + (v(i, j + 1) * (1 - tx) + v(i + 1, j + 1) * tx) * tz;
}

// 협곡 LoL 좌표계(x, 높이, z) → 엔진 좌표계(왼손, X 뒤집힌 월드): 엔진 = Q·lol, Q = 세로축 회전(srLolToWorld와 X 뒤집기를 합친 것)
const SR_MAP_VFX_Q = (() => { const r = Math.SQRT1_2; return [r, 0, -r, 0, 1, 0, r, 0, r]; })();
function srMapVfxMul3(a, b) { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; }

function srMapVfxLoad() {
  if (srMapVfx.state !== 'idle') return;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return;
  srMapVfx.state = 'loading';
  const hp = fetch('assets/maps/summoners_rift/geo/sr_height.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
    if (!b) return; const dv = new DataView(b); const n = dv.getUint32(12, true);
    srMapVfx.height = { min: dv.getFloat32(4, true), cell: dv.getFloat32(8, true), n, data: new Int16Array(b, 16, n * n) };
  }).catch(() => {});
  Promise.all([fetch(SR_MAP_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }), hp]).then(([d]) => {
    lolVfx.register(JSON.stringify(d.vfx));
    srMapVfx.placements = d.placements.map((p) => {
      const m = p.m; // 원작 행 벡터 행렬(행 0~2 = 축, 행 3 = 위치)
      const cols = [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]].map((v) => Math.hypot(v[0], v[1], v[2]) || 1);
      const R = [m[0] / cols[0], m[4] / cols[1], m[8] / cols[2], m[1] / cols[0], m[5] / cols[1], m[9] / cols[2], m[2] / cols[0], m[6] / cols[1], m[10] / cols[2]];
      return { name: p.name, system: p.system, x: m[12], y: m[13], z: m[14], rot: srMapVfxMul3(SR_MAP_VFX_Q, R), scale: (cols[0] + cols[1] + cols[2]) / 3, vis: p.vis == null ? 255 : p.vis, once: /transition/i.test(p.system), played: false, sys: null };
    });
    srMapVfx.state = 'ready';
    console.log('[SR] 맵 배치 이펙트', srMapVfx.placements.length, '개(원작 정의', Object.keys(d.vfx).length, '개)');
  }).catch((e) => { srMapVfx.state = 'failed'; console.warn('[SR] 맵 배치 이펙트를 읽지 못했다', e && e.message); });
}

const _srMapVfxRay = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
function srMapVfxFocusLol(fallbackWorld) {
  // 카메라가 보는 바닥 점(화면 가운데)
  if (typeof camera !== 'undefined' && camera && _srMapVfxRay) {
    camera.getWorldDirection(_srMapVfxRay);
    if (_srMapVfxRay.y < -1e-3) { const t = -camera.position.y / _srMapVfxRay.y; return srWorldToLol({ x: camera.position.x + _srMapVfxRay.x * t, z: camera.position.z + _srMapVfxRay.z * t }); }
  }
  return fallbackWorld ? srWorldToLol(fallbackWorld) : null;
}

function srMapVfxUpdate(dt, focusWorld) {
  if (srMapVfx.state === 'idle') srMapVfxLoad();
  if (srMapVfx.state !== 'ready') return;
  srMapVfx.sinceMask += dt;
  srMapVfx.timer -= dt; if (srMapVfx.timer > 0) return; srMapVfx.timer = 0.4;
  const f = srMapVfxFocusLol(focusWorld); if (!f) return;
  const unit = lolRangeToWorld(1);
  for (const p of srMapVfx.placements) {
    if (p.sys && p.sys.done) { p.sys = null; if (p.once) p.played = true; }
    const near = (p.vis & srMapVfx.mask) !== 0 && Math.hypot(p.x - f[0], p.z - f[1]) < SR_MAP_VFX_RANGE
      && !(p.once && (p.played || srMapVfx.sinceMask > SR_MAP_VFX_TRANSITION_SEC));
    if (near && !p.sys) {
      const w = srLolToWorld([p.x, p.z]); w.y = (p.y - srMapVfxHeightAt(p.x, p.z)) * unit;
      p.sys = lolVfx.spawn(p.system, { position: w, rotLol: p.rot, scale: p.scale });
    } else if (!near && p.sys) { p.sys.stop(true); p.sys = null; }
  }
}
function srMapVfxClear() { for (const p of srMapVfx.placements) if (p.sys) { p.sys.stop(true); p.sys = null; } }
