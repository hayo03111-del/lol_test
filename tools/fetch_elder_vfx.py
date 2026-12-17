#!/usr/bin/env python3
"""257차: 장로 드래곤 원작 이펙트 정의를 뽑는다.

장로 드래곤 스킨 파일(sru_dragon_elder skin0)에는 이펙트 정의가 없고(ResourceResolver만), 원작 이펙트는 맵 파일에 있다:
  CommunityDragon data/maps/shipping/map11/map11.bin.json - Maps/Shipping/Map11/Particles/Default/
  SRX_Dragon_Elder_Cast1·Cast2·Tar1·Indicator·Model_VFX, SRX_Elder_Drake_Burn·Flames_Buff·Activation_Buff (+ 자식 정의).
텍스처는 같은 경로의 CommunityDragon .png를 assets/lolvfx/ 아래에 둔다.

사용법: python3 -I tools/fetch_elder_vfx.py <캐시 폴더(map11.bin.json)>
출력: assets/lolvfx/data/sr_elder_skin0.json = { vfx: {이름: 정의} }
"""
import json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CD = 'https://raw.communitydragon.org/latest/game/'
NAMES = ['SRX_Dragon_Elder_Cast1', 'SRX_Dragon_Elder_Cast2', 'SRX_Dragon_Elder_Tar1', 'SRX_Dragon_Elder_Indicator', 'SRX_Dragon_Elder_Model_VFX',
         'SRX_Elder_Drake_Burn', 'SRX_Elder_Drake_Flames_Buff', 'SRX_Elder_Drake_Activation_Buff']


def fetch(url, dst):
    if os.path.exists(dst):
        return open(dst, 'rb').read()
    req = urllib.request.Request(url, headers={'User-Agent': 'lol-test-tools'})
    b = urllib.request.urlopen(req, timeout=60).read()
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    open(dst, 'wb').write(b)
    return b


def main(cache):
    m11 = json.loads(fetch(CD + 'data/maps/shipping/map11/map11.bin.json', os.path.join(cache, 'map11.bin.json')))
    defs = {k: v for k, v in m11.items() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData'}
    by_lower = {k.lower(): k for k in defs}
    by_name = {}
    for k, v in defs.items():
        by_name.setdefault(k.split('/')[-1].lower(), k)
        for n in (v.get('particleName'), v.get('particlePath')):
            if isinstance(n, str):
                by_name.setdefault(n.lower(), k)
    need, stack = {}, ['Maps/Shipping/Map11/Particles/Default/' + n for n in NAMES]
    while stack:
        n = stack.pop()
        key = n if n in defs else by_lower.get(str(n).lower()) or by_name.get(str(n).lower().split('/')[-1])
        if not key or key in need:
            continue
        need[key] = defs[key]
        for s in re.findall(r'"(?:effectKey|effectName|effect)":\s*"([^"]+)"', json.dumps(defs[key])):
            stack.append(s)
    missing = [n for n in NAMES if not any(k.endswith('/' + n) for k in need)]
    if missing:
        raise SystemExit('정의 없음: %s' % missing)
    texs = set(re.findall(r'"([^"]+\.(?:tex|dds|scb|sco))"', json.dumps(need), re.I))
    ok = bad = 0
    for t in sorted(texs):
        rel = t.replace('\\', '/').lower().lstrip('/')
        if re.search(r'\.(scb|sco)$', rel):
            dst = os.path.join(ROOT, 'assets/lolvfx', rel)
        else:
            rel = re.sub(r'\.(tex|dds)$', '.png', rel)
            dst = os.path.join(ROOT, 'assets/lolvfx', rel)
        if os.path.exists(dst):
            ok += 1
            continue
        try:
            fetch(CD + rel, dst)
            ok += 1
        except Exception as e:
            bad += 1
            print('없음', rel, e)
    out = os.path.join(ROOT, 'assets/lolvfx/data/sr_elder_skin0.json')
    json.dump({'vfx': need}, open(out, 'w'), separators=(',', ':'))
    print('정의', len(need), '파일(텍스처·메시)', ok, '없음', bad, '크기', os.path.getsize(out))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/sr_elder_cache')
