// 246차: 칼바람 나락 맵 길이가 원작 좌표(LoL 단위) 그대로인지 - 74차의 다리 방향 1.3배 늘이기를 없앴다.
const fs = require('fs'), path = require('path');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const s = fs.readFileSync(path.join(__dirname, '..', 'src/world/howling_abyss.js'), 'utf8');
assert(/const HA_LENGTH_SCALE = 1\.0;/.test(s), '다리 방향 배율 1.0(원작 길이)');
assert(s.indexOf('const HA_LENGTH_SCALE') < s.indexOf('const HA_MAP_CONFIG'), '배율이 맵 설정보다 먼저 정의된다');
assert(!/\* 1\.3,/.test(s.slice(s.indexOf('const HA_MAP_CONFIG'), s.indexOf('};', s.indexOf('const HA_MAP_CONFIG')))), '맵 설정에 1.3 고정값이 남아 있지 않다');
for (const k of ['laneMinZ', 'blueBaseZ', 'blueNexusZ', 'blueTurretZ']) assert(new RegExp(k + ': -[\\d.]+ \\* HA_LENGTH_SCALE').test(s), `${k}가 배율을 따른다`);
assert(/HA_WALK_SHAPE_LOL = \{ widenStart: 4050, widenFull: 4500, baseHalf: 1450, taperStart: 6600, taperEnd: 7550 \}/.test(s), '이동 가능 영역 모양은 원작 이동 격자 값');
console.log(`\n${pass}개 통과`);
