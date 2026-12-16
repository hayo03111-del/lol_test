#!/usr/bin/env python3
"""252차: 소환사의 협곡 맵에 배치된 원작 이펙트(MapParticle)를 원작 정의 그대로 뽑는다.

자료(CommunityDragon, 원작 bin을 JSON으로 푼 것):
  - data/maps/mapgeometry/map11/base_srx.materials.bin.json : MapPlaceableContainer(배치 목록: 이름·system·transform·mVisibilityFlags)
                                                             + 맵 이펙트 VfxSystemDefinitionData
  - data/maps/shipping/map11/map11.bin.json                 : 나머지 VfxSystemDefinitionData
고르는 것: 이펙트 묶음 SRX_Particles·SRX_VFX_River 중 기본 협곡에 보이는 것(mVisibilityFlags 없음 또는 bit 0, VisibilityController 없음).
  원소 협곡 변형(플래그 2/4/8/16/32/64), 소리 전용 묶음(SRU_Audio·SRX_Audio), 이벤트용(트로피·전당)은 뺀다.
텍스처는 같은 경로의 CommunityDragon .png를 assets/lolvfx/ 아래에 둔다(엔진의 lolVfxDefaultTexturePath 규칙).

사용법: python3 -I tools/fetch_sr_mapvfx.py <캐시 폴더>
출력: assets/lolvfx/data/sr_map.json = { vfx: {이름: 정의}, placements: [{ name, system, m: [16], eyeCandy }] }
"""
import json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CD = 'https://raw.communitydragon.org/latest/game/'
CHUNKS = ('SRX_Particles', 'SRX_VFX_River')


def fetch(url, dst):
    if os.path.exists(dst):
        return open(dst, 'rb').read()
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'lol-test-tools'}), timeout=60) as r:
        data = r.read()
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    open(dst, 'wb').write(data)
    return data


def main(cache):
    srx = json.loads(fetch(CD + 'data/maps/mapgeometry/map11/base_srx.materials.bin.json', os.path.join(cache, 'base_srx.materials.bin.json')))
    m11 = json.loads(fetch(CD + 'data/maps/shipping/map11/map11.bin.json', os.path.join(cache, 'map11.bin.json')))
    defs = {}
    for src in (m11, srx):
        for k, v in src.items():
            if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData':
                defs[k] = v
    by_lower = {k.lower(): k for k in defs}
    by_particle = {}
    for k, v in defs.items():
        for n in (v.get('particleName'), v.get('particlePath')):
            if isinstance(n, str):
                by_particle[n.lower()] = k

    placements = []
    for k, v in srx.items():
        if not (isinstance(v, dict) and v.get('__type') == 'MapPlaceableContainer'):
            continue
        if k.split('/')[-1] not in CHUNKS:
            continue
        for it in (v.get('items') or {}).values():
            if not isinstance(it, dict) or it.get('__type') != 'MapParticle':
                continue
            f = it.get('mVisibilityFlags')
            if (f is not None and not (f & 1)) or it.get('VisibilityController'):
                continue
            t = it['transform']
            m = [t[0][0], t[0][1], t[0][2], t[0][3], t[1][0], t[1][1], t[1][2], t[1][3], t[2][0], t[2][1], t[2][2], t[2][3], t[3][0], t[3][1], t[3][2], t[3][3]]
            placements.append({'name': it.get('name'), 'system': it['system'], 'm': [round(x, 4) for x in m], 'eyeCandy': bool(it.get('eyeCandy'))})

    # 쓰는 정의 + 자식 정의(childrenIdentifiers: effectKey/effectName)
    need, stack = {}, [p['system'] for p in placements]
    while stack:
        n = stack.pop()
        key = n if n in defs else by_lower.get(str(n).lower()) or by_particle.get(str(n).lower())
        if not key or key in need:
            continue
        need[key] = defs[key]
        for s in re.findall(r'"(?:effectKey|effectName|effect)":\s*"([^"]+)"', json.dumps(defs[key])):
            stack.append(s)
    # 텍스처
    texs = set(re.findall(r'"([^"]+\.(?:tex|dds))"', json.dumps(need), re.I))
    ok = bad = 0
    for t in sorted(texs):
        rel = t.replace('\\', '/').lower().lstrip('/')
        rel = re.sub(r'\.(tex|dds)$', '.png', rel)
        dst = os.path.join(ROOT, 'assets/lolvfx', rel)
        if os.path.exists(dst):
            ok += 1
            continue
        try:
            fetch(CD + rel, dst)
            ok += 1
        except Exception as e:  # 공개되지 않은 텍스처 - 엔진이 투명 검정을 묶는다(원작 동작)
            bad += 1
            print('텍스처 없음', rel, e)
    out = os.path.join(ROOT, 'assets/lolvfx/data/sr_map.json')
    json.dump({'vfx': need, 'placements': placements}, open(out, 'w'), separators=(',', ':'))
    print('배치', len(placements), '정의', len(need), '텍스처', ok, '없음', bad, '파일', os.path.getsize(out))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/sr_mapvfx_cache')
