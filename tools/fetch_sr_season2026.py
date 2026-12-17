#!/usr/bin/env python3
"""258차: 협곡 2026 시즌(V26.01) 원작 배치 - 페이라이트·귀환 신속(Homeguard) 끝 지점 - 와 그 원작 이펙트를 뽑는다.

자료(CommunityDragon latest, 원작 bin을 JSON으로 푼 것):
  - data/maps/mapgeometry/map11/base_srx.materials.bin.json
      Chunks/SRX_Faerie_Lights : 페이라이트 묶음(MapGroup FaerieLightsGroup_*)마다 와드 받침(Superward, 반경 {724108b0}=75,
                                 visionRegion → RegionEntityTemplate 다각형), 바닥 표시 이펙트(FaerieLights_Spot).
                                 태그 {d45f523d} 받침(SplitPush 4곳)은 처음엔 꺼져 있다({bbe68da1}: false) - 협곡 변화 뒤에 열린다.
      Chunks/HomeguardsMarkers : 라인 경로(Top/Mid/BotLaneHomeguardsPath Segments), 끝 지점 표식 18개(라인·팀마다 포탑 3개 뒤),
                                 정글 입구 표식(태그 {6ff11ed7} 파랑 쪽 / {1833b197} 빨강 쪽).
  - data/maps/shipping/map11/map11.bin.json : 이펙트 정의(SRU_FaeLightWardPad·Homeguards·SR_2026_S1_Homeguard_*).
텍스처는 같은 경로의 CommunityDragon .png를 assets/lolvfx/ 아래에 둔다(lolVfxDefaultTexturePath 규칙).

사용법: python3 -I tools/fetch_sr_season2026.py <캐시 폴더>
출력: assets/lolvfx/data/sr_season2026.json = { vfx, faelights: [...], homeguard: { paths, markers, jungle } }
"""
import json, math, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CD = 'https://raw.communitydragon.org/latest/game/'
SYSTEMS = [
    'Characters/SRU_FaeLightWardPad/Skins/Skin0/Particles/FaerieLights_Spot',
    'Characters/SRU_FaeLightWardPad/Skins/Skin0/Particles/SRU_FaeLightWardPad_Base_Uppies',
    'Characters/SRU_FaeLightWardPad/Skins/Skin0/Particles/SRU_FaeLightWardPad_Alert_Uppies',
    'Characters/SRU_FaeLightWardPad/Skins/Skin0/Particles/SRU_FaeLightWardPad_Base_Timer',
    'Characters/SRU_FaeLightWardPad/Skins/Skin0/Particles/FaerieLights_UpgradeEffect',
    'Maps/Shipping/Map11/Particles/Homeguards/2026Homeguards_endmarker_ally',
    'Maps/Shipping/Map11/Particles/Homeguards/2026Homeguards_endmarker_enemy',
    'Shared/Particles/SR_2026_S1_Homeguard_JungleBarrier',
]
TAG_LATE = '{d45f523d}'
TAG_JUNGLE = {'{6ff11ed7}': 'BLUE', '{1833b197}': 'RED'}


def fetch(url, dst):
    if os.path.exists(dst):
        return open(dst, 'rb').read()
    req = urllib.request.Request(url, headers={'User-Agent': 'lol-test-tools'})
    with urllib.request.urlopen(req, timeout=120) as r:
        data = r.read()
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    open(dst, 'wb').write(data)
    return data


def pos(it):
    t = it['transform'][3]
    return [round(t[0], 1), round(t[1], 1), round(t[2], 1)]


def path_len(p):
    return sum(math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) for i in range(len(p) - 1))


def project(p, pt):
    """polyline p 위로 pt를 투영 - (파랑 쪽 끝에서의 거리, 수직 거리)."""
    best, acc = (1e18, 0), 0
    for i in range(len(p) - 1):
        ax, az = p[i]; bx, bz = p[i + 1]
        dx, dz = bx - ax, bz - az
        L2 = dx * dx + dz * dz or 1
        t = max(0, min(1, ((pt[0] - ax) * dx + (pt[1] - az) * dz) / L2))
        qx, qz = ax + dx * t, az + dz * t
        d = math.hypot(pt[0] - qx, pt[1] - qz)
        if d < best[0]:
            best = (d, acc + math.sqrt(L2) * t)
        acc += math.sqrt(L2)
    return best[1], best[0]


def main(cache):
    srx = json.loads(fetch(CD + 'data/maps/mapgeometry/map11/base_srx.materials.bin.json', os.path.join(cache, 'base_srx.materials.bin.json')))
    m11 = json.loads(fetch(CD + 'data/maps/shipping/map11/map11.bin.json', os.path.join(cache, 'map11.bin.json')))

    # ---- 페이라이트 ----
    items = srx['Maps/MapGeometry/Map11/Chunks/SRX_Faerie_Lights']['items']
    by_key = items
    regions = {k: it for k, it in items.items() if it.get('__type') == 'RegionEntityTemplate'}
    groups = [it for it in items.values() if it.get('__type') == 'MapGroup' and str(it.get('name', '')).startswith('FaerieLightsGroup_')]
    faelights = []
    for g in groups:
        gp = pos(g)
        pad = next(it for it in items.values() if isinstance(it.get('Superward'), dict) and math.hypot(pos(it)[0] - gp[0], pos(it)[2] - gp[2]) < 1)
        sw = pad['Superward']
        reg = by_key.get(sw['visionRegion'])
        rp = pos(reg)
        poly = [[round(rp[0] + v[0], 1), round(rp[2] + v[2], 1)] for v in reg['Region']['shapeData']['Vertices']]
        faelights.append({
            'name': g['name'].replace('FaerieLightsGroup_', ''), 'x': gp[0], 'y': gp[1], 'z': gp[2],
            'late': TAG_LATE in (pad.get('tags') or []), 'padRadius': sw.get('{724108b0}', 75.0),
            'region': poly, 'regionTint': [0.0, 1.0, 1.0, 0.1],
            'spot': 'Characters/SRU_FaeLightWardPad/Skins/Skin0/Particles/FaerieLights_Spot',
            'upgraded': sw.get('VfxSystem'), 'alert': sw.get('{e8f75502}'),
        })
    faelights.sort(key=lambda f: f['name'])

    # ---- 귀환 신속 ----
    hg = srx['Maps/MapGeometry/Map11/Chunks/HomeguardsMarkers']['items']
    paths = {}
    for it in hg.values():
        segs = it.get('Segments')
        if not segs:
            continue
        lane = {'TopLaneHomeguardsPath': 'L', 'MidLaneHomeguardsPath': 'C', 'BotLaneHomeguardsPath': 'R'}[it['name']]
        p = [[round(s[0], 1), round(s[2], 1)] for s in segs]
        if p[0][0] + p[0][1] > p[-1][0] + p[-1][1]:
            p.reverse()  # 파랑 기지 쪽(원점 가까운 쪽)부터
        paths[lane] = p
    markers, jungle = [], []
    for it in hg.values():
        if it.get('__type') != '{8a533844}':
            continue
        q = pos(it)
        tags = it.get('tags') or []
        if tags:
            jungle.append({'x': q[0], 'z': q[2], 'side': TAG_JUNGLE.get(tags[0], '?')})
            continue
        lane, prog, dist = min(((ln, *project(pp, (q[0], q[2]))) for ln, pp in paths.items()), key=lambda r: r[2])
        team = 'BLUE' if prog < path_len(paths[lane]) / 2 else 'RED'
        markers.append({'lane': lane, 'team': team, 'x': q[0], 'z': q[2], 'progress': round(prog, 1)})
    markers.sort(key=lambda m: (m['lane'], m['progress']))

    # ---- 이펙트 정의 + 자식 ----
    defs = {}
    for src in (m11, srx):
        for k, v in src.items():
            if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData':
                defs.setdefault(k, v)
    by_lower = {k.lower(): k for k in defs}
    by_particle = {}
    for k, v in defs.items():
        for n in (v.get('particleName'), v.get('particlePath')):
            if isinstance(n, str):
                by_particle[n.lower()] = k
    need, stack = {}, list(SYSTEMS)
    while stack:
        n = stack.pop()
        key = n if n in defs else by_lower.get(str(n).lower()) or by_particle.get(str(n).lower())
        if not key or key in need:
            continue
        need[key] = defs[key]
        for s in re.findall(r'"(?:effectKey|effectName|effect)":\s*"([^"]+)"', json.dumps(defs[key])):
            stack.append(s)
    missing = [s for s in SYSTEMS if s not in need]
    texs = set(re.findall(r'"([^"]+\.(?:tex|dds))"', json.dumps(need), re.I))
    ok = bad = 0
    for t in sorted(texs):
        rel = re.sub(r'\.(tex|dds)$', '.png', t.replace('\\', '/').lower().lstrip('/'))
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
    out = os.path.join(ROOT, 'assets/lolvfx/data/sr_season2026.json')
    json.dump({'vfx': need, 'faelights': faelights, 'homeguard': {'paths': paths, 'markers': markers, 'jungle': jungle}},
              open(out, 'w'), separators=(',', ':'))
    print('페이라이트', len(faelights), '(늦게 열림', sum(f['late'] for f in faelights), ') 끝 지점 표식', len(markers), '정글 입구', len(jungle),
          '정의', len(need), '없는 정의', missing, '텍스처', ok, '없음', bad, '파일', os.path.getsize(out))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/sr_season2026_cache')
