// 248차: 협곡 정글 몬스터 - 원작 값(능력치·레벨 배율·타이머·캠프 구성)과 메시 파일(LJM1) 해독을 node에서 점검한다.
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const root = path.join(__dirname, '..');
const ctx = { console, Math, DataView, Uint16Array, Uint32Array, String };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'src/world/jungle_system.js'), 'utf8') + '\nthis.D = JUNGLE_UNIT_DATA; this.C = SR_JUNGLE_CAMPS; this.stats = jungleStatsFor; this.parse = parseJungleMesh; this.S = JUNGLE_SKIN_SCALE; this.T = JUNGLE_TEXTURE;', ctx);
const D = ctx.D, C = ctx.C.filter((c) => !c.epic), E = ctx.C.filter((c) => c.epic); // 253차: 에픽 캠프는 따로 본다

// 1. 원작 bin 값(CharacterRecords/Root)
assert(D.sru_red.hp === 2300 && D.sru_red.ad === 66 && D.sru_red.armor === 42 && D.sru_red.range === 200 && D.sru_red.as === 0.493, '붉은 덩굴정령 2300/66/42/200/0.493');
assert(D.sru_gromp.hp === 2050 && D.sru_gromp.ms === 330 && D.sru_gromp.as === 0.425, '심술두꺼비 2050, 이속 330, 공속 0.425');
assert(D.sru_krugminimini.hp === 60 && D.sru_krug.split.count === 4 && D.sru_krugmini.split.count === 2, '돌거북 분열: 고대 4, 돌거북 2(작은 돌거북 체력 60)');
assert(D.sru_crab.peaceful && D.sru_red.currentHpBonusPct === 0.05, '바위게 반격 없음, 붉은 덩굴정령 현재 체력 5%');
assert(ctx.S.sru_red === 2.075 && ctx.S.sru_krugminimini === 0.475 && ctx.S.sru_blue === 1.37, 'skinScale(skin0.bin)');

// 2. 레벨 배율(위키 Template:Jungle_monster_stat): 3레벨 체력 ×1.2, 18레벨 ×2.35, 공격력 18레벨 ×3, 버프 체력 2300 + 230/레벨(3레벨부터)
assert(ctx.stats('sru_gromp', 1).hp === 2050 && Math.abs(ctx.stats('sru_gromp', 3).hp - 2460) < 1e-6 && Math.abs(ctx.stats('sru_gromp', 18).hp - 2050 * 2.35) < 1e-6, '심술두꺼비 체력 2050 → 2460(3) → 4817.5(18)');
assert(Math.abs(ctx.stats('sru_red', 3).hp - 2760) < 1e-6 && Math.abs(ctx.stats('sru_red', 18).hp - 6210) < 1e-6, '버프 체력 2760(3) ~ 6210(18)');
assert(Math.abs(ctx.stats('sru_red', 18).ad - 198) < 1e-6 && Math.abs(ctx.stats('sru_red', 3).ad - 72.6) < 1e-6, '버프 공격력 72.6(3) ~ 198(18)');
assert(Math.abs(ctx.stats('sru_gromp', 18).exp - 180) < 1e-6 && Math.abs(ctx.stats('sru_gromp', 3).exp - 150) < 1e-6, '경험치 ×1.25(3) ~ ×1.5(8레벨 이상)');

// 3. 캠프: 14곳, 지금 구성(버프 1, 늑대 3, 칼날부리 6, 돌거북 2, 두꺼비 1, 바위게 1), 위키 시각
assert(C.length === 14, '캠프 14곳(양 팀 6 + 바위게 2)');
const count = (id) => C.find((c) => c.id === id).units.length;
assert(count('blueBlue') === 1 && count('redRed') === 1 && count('blueWolves') === 3 && count('redRaptors') === 6 && count('blueKrugs') === 2 && count('blueGromp') === 1 && count('crabTop') === 1, '캠프 구성');
assert(C.filter((c) => c.spawn === 55).length === 8 && C.filter((c) => c.spawn === 67).length === 4 && C.filter((c) => c.spawn === 175).length === 2, '첫 생성 0:55(버프·늑대·칼날부리) / 1:07(돌거북·두꺼비) / 2:55(바위게)');
assert(C.filter((c) => c.respawn === 300).length === 4 && C.filter((c) => c.respawn === 150).length === 2 && C.filter((c) => c.respawn === 135).length === 8, '재생성 5:00 / 2:30 / 2:15');
assert(C.find((c) => c.id === 'blueGromp').leash === 450 && C.find((c) => c.id === 'blueRed').leash === 650, '추적 범위 두꺼비 450, 나머지 650');

// 4. 메시 파일: 모든 몬스터 메시·텍스처가 있고 LJM1로 읽힌다
for (const k of Object.keys(ctx.T)) {
  const buf = fs.readFileSync(path.join(root, 'assets/jungle', k + '.bin'));
  const m = ctx.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  let maxIdx = 0; for (const i of m.idx) if (i > maxIdx) maxIdx = i;
  assert(m.nv > 300 && m.ni % 3 === 0 && maxIdx < m.nv && m.max[1] > 40, `${k}: 꼭짓점 ${m.nv}, 삼각형 ${m.ni / 3}, 높이 ${Math.round(m.max[1])}`);
  assert(fs.existsSync(path.join(root, 'assets/jungle', ctx.T[k] + '.webp')), `${k} 텍스처 ${ctx.T[k]}.webp`);
}
// 5. 249차: 우물 소품(원작 skinScale)과 원작 바닥 그림 파일
vm.runInContext('this.P = SR_FOUNTAIN_PROP_DEFS;', ctx);
assert(ctx.P.map((d) => d.mesh + ':' + d.scale).join(',') === 'sruap_turret_order5:1.1,sru_storekeepersouth:1,sru_storekeepernorth:1.6', '우물 소품 3개(오벨리스크 1.1, 상점 남 1.0, 북 1.6)');
const srSrc = fs.readFileSync(path.join(root, 'src/world/summoners_rift.js'), 'utf8');
assert(/SR_GROUND_IMAGE_LOL = \{ x0: 340, x1: 14565, z0: 210, z1: 14410 \}/.test(srSrc), '바닥 그림 맞춤 범위(LoL 340..14565 × 210..14410)');
for (const f of ['sr_ground.webp', 'sr_ground_small.webp', 'sr_cliff.webp']) {
  const b = fs.readFileSync(path.join(root, 'assets/maps/summoners_rift', f));
  assert(b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP', `${f} (${b.length} bytes)`);
}
// 6. 250차: 협곡 카메라 이동 범위 = 원작 map11.bin Camera 상수
assert(/cameraBoundsLol: \{ minX: 300, maxX: 14400, minY: 520, maxY: 14765 \}/.test(srSrc), '카메라 범위(cam_MinX 300, cam_MaxX 14400, cam_MinY 520, cam_MaxY 14765)');
assert(!/srRiver/.test(srSrc), '강 칸 반투명 판 없음(원작 그림의 강을 그대로)');
// 7. 253차: 에픽 캠프(위키 V26.01 시각)와 원작 능력치(CharacterRecords + 시작 레벨 성장)
assert(E.map((c) => c.id + ':' + c.spawn).join(',') === 'dragon:300,grubs:480,herald:900,baron:1200', '에픽 생성 5:00 / 8:00 / 15:00 / 20:00');
assert(E.find((c) => c.id === 'grubs').despawnAt === 885 && E.find((c) => c.id === 'herald').despawnAt === 1185 && E.find((c) => c.id === 'baron').respawn === 360, '유충 14:45·전령 19:45에 사라짐, 바론 재생성 6:00');
assert(E.find((c) => c.id === 'grubs').units.length === 3, '공허 유충 3마리');
const bar = ctx.stats('sru_baron', 1), bar18 = ctx.stats('sru_baron', 18);
assert(bar.hp === 16300 && bar.level === 11 && bar18.hp === 16300 + 170 * 7 && bar18.ad === 175 + 20 * 7 && bar18.armor === 34 + 8 * 7, '바론 16300(+170)/175(+20), 11레벨부터');
assert(ctx.stats('sru_dragon_fire', 6).hp === 3625 && ctx.stats('sru_dragon_fire', 18).hp === 3625 + 375 * 12 && ctx.stats('sru_dragon_fire', 18).exp === 400, '드래곤 3625(+375), 경험치 160 → 400');
assert(ctx.stats('sru_dragon_earth', 6).hp === 4200 && D.sru_dragon_earth.as === 0.25 && D.sru_dragon_air.as === 1.0, '대지 드래곤 4200·공속 0.25, 바람 공속 1.0');
assert(ctx.stats('sru_dragon_elder', 1).hp === 11500 && ctx.stats('sru_dragon_elder', 1).level === 13, '장로 11500, 13레벨부터');
assert(ctx.stats('sru_riftherald', 9).hp === 7000 && ctx.stats('sru_horde', 7).hp === 1300 && ctx.stats('sru_horde', 18).hp === 1300 + 200 * 11, '전령 7000(9레벨), 유충 1300(+200, 7레벨)');
assert(D.sru_baron.immobile && D.sru_baron.range === 900 && ctx.S.sru_baron === 0.9 && ctx.S.sru_dragon_elder === 1.75, '바론 제자리·사거리 900, skinScale 바론 0.9 / 장로 1.75');
console.log(`jungle_system_test: ${pass} passed`);
