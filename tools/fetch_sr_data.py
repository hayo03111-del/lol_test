#!/usr/bin/env python3
"""247차: 소환사의 협곡(맵 11) 원작 데이터를 src/world/summoners_rift_data.js로 만든다.

쓰는 원작 자료
- LeagueSandbox-Default AIMesh/Map11/AIPath.aimesh_ngrid : 원작 이동 격자(50유닛 칸 295x296, 패치 4.20 무렵 새 협곡).
  칸마다 걸을 수 있는지(NOT_PASSABLE 0x2), 풀숲(HAS_GRASS 0x1), 바닥 높이가 들어 있다.
- LeagueSandbox-Default Maps/Map11/Map11.json(출현 지점), Scene/*Shop01.sco.json(상점)
- LeagueSandbox GameServer Content/LeagueSandbox-Scripts/Maps/Map11/LevelScriptObjects.cs·LevelScript.cs
  (포탑·억제기·넥서스·분수·병영 좌표, 미니언 라인 경로) - 아래 표에 옮겨 적었다.
- CommunityDragon game/data/maps/shipping/map11/map11.bin.json BarracksConfig(웨이브 시각·간격·구성)

사용: python3 tools/fetch_sr_data.py <LeagueSandbox-Default 클론> [map11.bin.json]
  (클론: git clone --depth 1 --filter=blob:none --sparse https://github.com/LeagueSandbox/LeagueSandbox-Default
   후 git sparse-checkout set AIMesh/Map11 Maps/Map11)
"""
import base64, json, struct, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src' / 'world' / 'summoners_rift_data.js'


def read_ngrid(path):
    b = Path(path).read_bytes()
    major = b[0]
    o = 3
    mn = struct.unpack_from('<3f', b, o); o += 12
    mx = struct.unpack_from('<3f', b, o); o += 12
    cs, cx, cy = struct.unpack_from('<fII', b, o); o += 12
    assert major == 5, f'버전 {major} 미지원(맵 11 격자는 5)'
    n = cx * cy
    flags, heights = [], []
    for i in range(n):
        base = o + i * 56  # 버전 5 칸: 56바이트(LeagueSandbox NavigationGridCell.ReadVersion5)
        heights.append(struct.unpack_from('<f', b, base)[0])
        flags.append(struct.unpack_from('<H', b, base + 50)[0])
    return dict(min=mn, max=mx, cell=cs, cx=cx, cy=cy, flags=flags, heights=heights)


def rle(bits):
    """0부터 시작하는 교대 길이 → varint 바이트 → base64."""
    runs, cur, cnt = [], 0, 0
    for v in bits:
        if v == cur: cnt += 1
        else: runs.append(cnt); cur = v; cnt = 1
    runs.append(cnt)
    out = bytearray()
    for r in runs:
        while True:
            byte = r & 0x7f; r >>= 7
            if r: out.append(byte | 0x80)
            else: out.append(byte); break
    return base64.b64encode(bytes(out)).decode()


def barracks(bin_path):
    if bin_path and Path(bin_path).exists(): d = json.loads(Path(bin_path).read_text())
    else:
        url = 'https://raw.communitydragon.org/latest/game/data/maps/shipping/map11/map11.bin.json'
        d = json.loads(urllib.request.urlopen(url).read())
    found = []
    def walk(o):
        if isinstance(o, dict):
            if o.get('__type') == 'BarracksConfig': found.append(o); return
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(d)
    c = found[0]
    keep = ['InitialSpawnTimeSecs', 'WaveSpawnIntervalSecs', 'MinionSpawnIntervalSecs', 'UpgradeIntervalSecs',
            'MoveSpeedIncreaseInitialDelaySecs', 'MoveSpeedIncreaseIntervalSecs', 'MoveSpeedIncreaseIncrement', 'MoveSpeedIncreaseMaxTimes',
            'ExpRadius', 'goldRadius']
    out = {k: c[k] for k in keep if k in c}
    names = {4: 'melee', 5: 'caster', 6: 'siege', 7: 'super'}
    units = {}
    for u in c['units']:
        wb = u['WaveBehavior']
        if wb['__type'] == 'InhibitorWaveBehavior':
            units[names[u['MinionType']]] = {'perInhibitorDown': wb['SpawnCountPerInhibitorDown']}
            continue
        sched = []
        for b in wb['behaviors']:
            beh = b['Behavior']
            sched.append({'from': b.get('StartTimeSecs', 0),
                          'counts': beh['SpawnCountsByWave'] if 'SpawnCountsByWave' in beh else [beh['SpawnCount']]})
        units[names[u['MinionType']]] = {'schedule': sched}
    out['units'] = units
    return out


def main():
    lsd = Path(sys.argv[1])
    g = read_ngrid(lsd / 'AIMesh/Map11/AIPath.aimesh_ngrid')
    walk = [0 if (f & 2) else 1 for f in g['flags']]
    grass = [1 if (f & 1) else 0 for f in g['flags']]
    river = [1 if (walk[i] and g['heights'][i] < -20) else 0 for i in range(len(walk))]
    spawns = json.loads((lsd / 'Maps/Map11/Map11.json').read_text())['spawns']
    shop = lambda n: (lambda p: [round(p['X'], 3), round(p['Z'], 3)])(json.loads((lsd / f'Maps/Map11/Scene/{n}.sco.json').read_text())['CentralPoint'])
    wave = barracks(sys.argv[2] if len(sys.argv) > 2 else None)
    nav = {'minX': round(g['min'][0], 4), 'minZ': round(g['min'][2], 4), 'cell': g['cell'], 'cx': g['cx'], 'cy': g['cy'],
           'walk': rle(walk), 'grass': rle(grass), 'river': rle(river)}
    js = f"""/* 247차: 소환사의 협곡 원작 데이터 - tools/fetch_sr_data.py가 만든 파일(손으로 고치지 않는다).
   SR_NAV: LeagueSandbox-Default AIMesh/Map11/AIPath.aimesh_ngrid(원작 이동 격자, 50유닛 칸). 칸 순서는 z(행) → x(열),
   walk/grass/river는 0부터 시작하는 교대 길이(varint, base64). grass = HAS_GRASS(풀숲), river = 바닥 높이 -20 미만.
   SR_WAVE: CommunityDragon map11.bin BarracksConfig. 출현 지점·상점: LeagueSandbox-Default Maps/Map11. */
const SR_NAV = {json.dumps(nav)};
const SR_WAVE = {json.dumps(wave)};
const SR_SPAWN_LOL = {{ BLUE: {json.dumps(spawns['BLUE'][0][0])}, RED: {json.dumps(spawns['PURPLE'][0][0])} }};
const SR_SHOP_LOL = {{ BLUE: {json.dumps(shop('orderShop01'))}, RED: {json.dumps(shop('chaosShop01'))} }};
"""
    OUT.write_text(js, encoding='utf-8')
    print('wrote', OUT, len(js), 'bytes; walk', sum(walk), 'grass', sum(grass), 'river', sum(river))


if __name__ == '__main__':
    main()
