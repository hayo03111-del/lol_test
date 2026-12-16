// 240차: 원작 투사체 충돌(missileSweepContact) - 반지름 w 원이 직선으로 날아가며 대상 원(판정 반경 r)과 겹치면 맞는다.
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.resolve(__dirname, '../src/core/01_hit_detection.js'), 'utf8');
const m = src.match(/function missileSweepContact[\s\S]*?\n}\n/);
const missileSweepContact = new Function(m[0] + 'return missileSweepContact;')();
let fails = 0;
const assert = (c, msg) => { if (!c) { fails++; console.error('FAIL:', msg); } else console.log('ok:', msg); };
const R = 60 + 65; // 이즈리얼 Q 반지름 60 + 챔피언 판정 65
// 사거리 끝(1200)에서 정면: 원작은 1200 + 125 = 1325까지 닿는다
assert(missileSweepContact(0, 1300, 0, 1, 1150, 1200, R) >= 0, '사거리 끝 정면 1300(1200 + 반지름 60 + 판정 65 안)은 맞는다(예전 사각형은 1265까지)');
assert(missileSweepContact(0, 1330, 0, 1, 1150, 1200, R) < 0, '정면 1330(1325 밖)은 빗나간다');
// 앞모서리: 진행 cur + 60, 옆 120 → 거리 134 > 125
assert(missileSweepContact(120, 1260, 0, 1, 1150, 1200, R) < 0, '앞모서리(대각선 거리 134 > 125)는 아직 닿지 않는다(예전 사각형은 맞음)');
// 옆으로 100 비낀 대상은 진행 500 − √(125² − 100²) = 425에서 처음 닿는다
assert(Math.abs(missileSweepContact(100, 500, 0, 1, 400, 450, R) - 425) < 1e-9, '옆 100 비낀 대상의 첫 닿는 거리 425');
assert(missileSweepContact(126, 500, 0, 1, 400, 600, R) < 0, '옆 126(125 밖)은 맞지 않는다');
// 이미 지나간 구간의 대상(뒤)은 맞지 않는다
assert(missileSweepContact(0, 200, 0, 1, 400, 450, R) < 0, '투사체가 이미 지나간 뒤쪽 대상은 맞지 않는다');
// 출발점에 몸이 걸친 대상(중심이 조금 뒤)
assert(missileSweepContact(0, -50, 0, 1, 0, 30, R) === 0, '출발점에 몸이 걸친 대상은 바로 맞는다');
// 둘이 한 프레임에: 정면 600은 475에서, 옆 110·560은 560 − √(125² − 110²) ≈ 501에서 닿는다 → 정면이 먼저(예전 사각형은 535 vs 495로 옆을 먼저 셌다)
const a = missileSweepContact(0, 600, 0, 1, 400, 700, R), b = missileSweepContact(110, 560, 0, 1, 400, 700, R);
assert(a < b, `닿는 순서: 정면 600(${a}) 먼저, 옆으로 110 비낀 560(${Math.round(b)}) 나중(예전엔 옆 대상을 먼저 셌다)`);
if (fails) process.exitCode = 1;
