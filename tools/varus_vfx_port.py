#!/usr/bin/env python3
"""227차: 바루스 이펙트 데이터 - 원작 정의를 그대로 옮긴다(손으로 만든 에미터 없음).

바루스 기본 스킨(skin0.bin)에는 이펙트 정의가 4개만 공개돼 있다. 그런데 같은 바루스의 옛 스킨
"오염된 수정 바루스"(skin1.bin)에는 모든 스킬의 원작 정의 42개가 공개돼 있고, 이 정의들은 기본 스킨과 같은 틀
(같은 에미터 이름·같은 기본 스킨 텍스처 Varus_Base_*·같은 메시 이름 Varus_Base_*.scb)로 만들어져 있다.
그래서 skin1 정의를 그대로 가져와 이름만 기본 스킨 이름표(skin0.bin mResourceResolver)의 이름으로 바꾸고,
텍스처는 같은 이름의 기본 스킨 텍스처가 있으면 그것을, 없으면 skin1의 원작 텍스처를 쓴다.
에미터(크기·시간·움직임·자식 이펙트·텍스처)는 한 값도 바꾸지 않는다. 바꾸는 것은 색의 색조 하나뿐이다:
  skin1은 호박색·파랑 배색이고 기본 바루스(공식 스킬 영상 ability_0110_*)는 자홍·보라 배색이라, 정의의 색(ValueColor) 중
  따뜻한 색(빨강~노랑)은 자홍(318~330°)으로, 파랑은 보라(280°)로 돌린다(밝기·채도·알파·시간 변화는 그대로) - recolor().
  - 메시(.scb)는 공개 자료에 없어 엔진이 이름별 근사 모양(src/vfx/lol_vfx_meshes.js)으로 그린다(다른 챔피언과 같다).
  - 원작 기본 스킨 정의 2개(P_bow_glow_big, Q_Hit_Minion)는 skin0.bin 것을 그대로 둔다.
  - 패시브 정의(Passive·Passive_Minion - 몸을 붉은 재질 varus_base_red로 바꾼다)도 skin0 원작 그대로 둔다.

사용법: python3 tools/varus_vfx_port.py <skin0.bin.json> <skin1.bin.json> <animations skin0.bin.json> <원작 텍스처 폴더(기본 스킨 png)> assets/lolvfx/data/varus_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/varus/skins/skin0.bin.json · skin1.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/varus/animations/skin0.bin.json
        https://raw.communitydragon.org/latest/game/assets/characters/varus/skins/base/particles/*.png
  기본 스킨에 없는 텍스처(skin1 원작·공용)는 CommunityDragon에서 받아 assets/lolvfx/ 아래 같은 경로에 둔다.
"""
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CD = 'https://raw.communitydragon.org/latest/game/'
BASE_DIR = 'assets/characters/varus/skins/base/particles/'


def extract(skin, anim, tmp):
    subprocess.run([sys.executable, '-I', os.path.join(HERE, 'extract_lol_vfx.py'), skin, anim, tmp], check=True)
    d = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    return d


def is_sys(v):
    return isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData'


def _hue(c):
    import colorsys
    r, g, b = [max(0.0, min(1.0, x)) for x in c[:3]]
    h, sat, v = colorsys.rgb_to_hsv(r, g, b)
    if sat < 0.15 or v == 0:
        return c  # 흰빛·회색은 그대로
    deg = h * 360
    if deg <= 75 or deg >= 330:  # 빨강~노랑(호박색) → 자홍
        w = deg if deg <= 75 else deg - 360
        deg = 318 + max(0, w) * 0.16
    elif 170 <= deg <= 265:  # 파랑 → 보라
        deg = 280
    else:
        return c
    nr, ng, nb = colorsys.hsv_to_rgb(deg / 360, sat, v)
    k = max(c[:3]) / v if v else 1  # 1보다 큰 HDR 값은 비율 그대로
    return [round(nr * k, 4), round(ng * k, 4), round(nb * k, 4)] + list(c[3:])


def recolor(o):
    if isinstance(o, dict):
        if o.get('__type') == 'ValueColor':
            if isinstance(o.get('constantValue'), list):
                o['constantValue'] = _hue(o['constantValue'])
            dyn = o.get('dynamics')
            if isinstance(dyn, dict) and isinstance(dyn.get('values'), list):
                dyn['values'] = [_hue(x) if isinstance(x, list) else x for x in dyn['values']]
        for x in o.values():
            recolor(x)
    elif isinstance(o, list):
        for x in o:
            recolor(x)


# 공식 영상(ability_0110_*)에 맞춘 값 몇 개(기본 스킨 정의가 공개되지 않아 skin1 값과 영상이 눈에 띄게 다른 곳만).
# (이펙트, 에미터) → {'alpha': 알파 배율, 'scale': 크기 배율, 'white': True면 birthColor RGB를 흰색(텍스처 본래 색)}
VIDEO_TUNE = {
    ('Varus_Base_W_Counter_Child', 'glow1'): {'alpha': 0.3},  # 오한 구슬: 영상은 어두운 보라 잎에 옅은 분홍 테두리 - 분홍 빛 무리가 잎을 덮지 않게
    ('Varus_Base_W_Counter_Child', 'counter'): {'white': True},  # 잎은 텍스처 본래 보라색
    ('Varus_Base_W_Empowerment', 'BlueGlow'): {'scale': 0.45, 'alpha': 0.6},  # W 강화 활 빛: 영상은 활에만 옅게
    ('Varus_Base_W_Empowerment', 'BlueGlow1'): {'scale': 0.45, 'alpha': 0.6},
}


def _scale_val(v, k):
    if isinstance(v, dict):
        if isinstance(v.get('constantValue'), list):
            v['constantValue'] = [x * k for x in v['constantValue']]
        dyn = v.get('dynamics')
        if isinstance(dyn, dict) and isinstance(dyn.get('values'), list):
            dyn['values'] = [[x * k for x in r] if isinstance(r, list) else r for r in dyn['values']]


def video_tune(sysname, v):
    for e in v.get('complexEmitterDefinitionData', []):
        t = VIDEO_TUNE.get((sysname, e.get('emitterName')))
        if not t:
            continue
        if 'scale' in t and 'birthScale0' in e:
            _scale_val(e['birthScale0'], t['scale'])
        bc = e.setdefault('birthColor', {'constantValue': [1.0, 1.0, 1.0, 1.0], '__type': 'ValueColor'})
        if isinstance(bc.get('constantValue'), list):
            c = bc['constantValue']
            if t.get('white'):
                c[0] = c[1] = c[2] = 1.0
            if 'alpha' in t:
                c[3] = c[3] * t['alpha']
        if isinstance((bc.get('dynamics') or {}).get('values'), list) and 'alpha' in t:
            bc['dynamics']['values'] = [r[:3] + [r[3] * t['alpha']] for r in bc['dynamics']['values']]
        e['videoTuned'] = t


def main(skin0, skin1, anim, base_png_dir, out):
    d0 = extract(skin0, anim, out + '.tmp0')
    d1 = extract(skin1, anim, out + '.tmp1')
    res = d0['vfx']['Characters/Varus/Skins/Skin0/Resources']['resourceMap']
    base_paths = {p.split('/')[-1].lower(): p for p in res.values()}
    keep0 = {k for k, v in d0['vfx'].items() if is_sys(v) and any(e.get('texture') or e.get('materialOverrideDefinitions') for e in v.get('complexEmitterDefinitionData', []))}  # 패시브(몸을 붉은 재질로 바꾸기)도 원작 그대로
    # 이름 바꾸기 표: skin1 경로 → 기본 스킨 이름표의 경로(대소문자는 이름표를 따른다)
    ren = {}
    for k, v in d1['vfx'].items():
        if not is_sys(v):
            continue
        nm = v['particleName'].replace('Varus_Skin01_', 'Varus_Base_')
        alt = v['particleName'].replace('Varus_Skin01_', 'Varus_')  # 기본 이름표에 Varus_Base_ 없이 있는 것(치명타 Varus_critAttack_*)
        ren[k] = base_paths.get(nm.lower()) or base_paths.get(alt.lower()) or ('Characters/Varus/Skins/Skin0/Particles/' + nm)
    base_png = {f.lower() for f in os.listdir(base_png_dir)}

    def tex_map(m):
        t = m.group(1)
        low = t.lower()
        if '/skins/skin01/' in low:
            fn = low.split('/')[-1].replace('skin01', 'base')
            png = re.sub(r'\.(tex|dds)$', '.png', fn)
            if png in base_png:  # 같은 이름의 기본 스킨 원작 텍스처
                return '"' + 'ASSETS/Characters/Varus/Skins/Base/Particles/' + t.split('/')[-1].replace('Skin01', 'Base').replace('skin01', 'base') + '"'
        return '"' + t + '"'

    out_vfx = {}
    for k, v in d0['vfx'].items():
        if not is_sys(v) or k in keep0:
            out_vfx[k] = v
    # 패시브 몸 재질: 원작 정의는 rate가 없어(기본 0) 이 엔진에선 입자가 안 생겨 재질이 바뀌지 않는다 - 강화 동안 켜 두도록 입자 하나를 끌 때까지 둔다
    for k in keep0:
        for e in out_vfx[k].get('complexEmitterDefinitionData', []):
            if e.get('materialOverrideDefinitions') and 'rate' not in e:
                e['rate'] = {'constantValue': 1.0, '__type': 'ValueFloat'}
                e['isSingleParticle'] = 1
                e['particleLifetime'] = {'constantValue': -1.0, '__type': 'ValueFloat'}
                e['videoTuned'] = {'hold': '강화 동안 재질 유지(rate 없음 → 입자 하나)'}
    for k, v in d1['vfx'].items():
        if not is_sys(v):
            continue
        nk = ren[k]
        if nk in keep0 or not any(e.get('texture') for e in v.get('complexEmitterDefinitionData', [])):
            continue  # 원작 기본 스킨 정의가 있거나(그대로 둔다), 그릴 것이 없는 몸 재질 정의
        s = json.dumps(v, ensure_ascii=False)
        for a, b in ren.items():
            s = s.replace('"' + a + '"', '"' + b + '"')
        v2 = json.loads(s)
        v2['particleName'] = nk.split('/')[-1]
        v2['particlePath'] = nk
        v2['objectPath'] = nk
        v2['portedFrom'] = k  # 원작 skin1 정의 그대로(이름·텍스처 경로만 기본 스킨으로, 색조만 기본 배색으로)
        if '_P_bow_glow_red' not in nk:  # 패시브 붉은 활 빛은 기본도 붉다(공식 영상 P1) - 색조를 돌리지 않는다
            recolor(v2)
        video_tune(v2['particleName'], v2)
        if '_P_bow_glow_red' not in nk:
            v2['recolored'] = 'skin1 호박색·파랑 → 기본 자홍·보라(색조만)'
        out_vfx[nk] = v2
    # 자식 이펙트 이름(effectKey Varus_X)은 기본 스킨 이름표로 찾는다 - 엔진이 이름표 키로 찾을 수 있게 그대로 둔다
    s = json.dumps(out_vfx, ensure_ascii=False)
    s = re.sub(r'"(ASSETS/[^"]+\.(?:tex|dds))"', tex_map, s, flags=re.I)
    # 메시 이름도 기본 스킨 이름으로(근사 모양을 이름 하나로 찾게)
    s = re.sub(r'ASSETS/Characters/Varus/Skins/Skin01/Particles/Varus_Skin01_([A-Za-z0-9_]+)\.scb', r'ASSETS/Characters/Varus/Skins/Base/Particles/Varus_Base_\1.scb', s)
    s = re.sub(r'ASSETS/Characters/Varus/Skins/Skin01/Particles/([A-Za-z0-9_]+)\.scb', r'ASSETS/Characters/Varus/Skins/Base/Particles/\1.scb', s)
    out_vfx = json.loads(s)
    data = {'vfx': out_vfx, 'animEvents': d0.get('animEvents', {})}
    with open(out, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    # 텍스처 파일: 기본 스킨은 받아 둔 폴더에서, 나머지는 CommunityDragon에서
    need = sorted({t.lower() for t in re.findall(r'"ASSETS/([^"]+\.(?:tex|dds))"', s, re.I)})
    base_out = os.path.join(ROOT, 'assets/lolvfx', BASE_DIR)
    if os.path.isdir(base_out):
        shutil.rmtree(base_out)
    skin1_out = os.path.join(ROOT, 'assets/lolvfx/assets/characters/varus/skins/skin01')
    if os.path.isdir(skin1_out):
        shutil.rmtree(skin1_out)
    got, fetched, missing = 0, 0, []
    for t in need:
        rel = 'assets/' + re.sub(r'\.(tex|dds)$', '.png', t)
        dst = os.path.join(ROOT, 'assets/lolvfx', rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        fn = rel.split('/')[-1]
        if rel.startswith(BASE_DIR) and fn in base_png:
            shutil.copy(os.path.join(base_png_dir, fn), dst)
            got += 1
            continue
        if os.path.exists(dst):
            got += 1
            continue
        r = subprocess.run(['curl', '-sf', '-o', dst, CD + rel], check=False)  # 프록시 설정을 따르는 curl로 받는다
        if r.returncode == 0:
            fetched += 1
        else:
            missing.append(rel + ' (curl ' + str(r.returncode) + ')')
    n = sum(1 for v in out_vfx.values() if is_sys(v))
    print(f'정의 {n}개(원작 skin0 {len(keep0)} + skin1에서 옮김 {n - len(keep0)}), 텍스처 {got + fetched}개(받음 {fetched}) → {out}')
    if missing:
        print('없는 텍스처:', '\n  '.join(missing))


if __name__ == '__main__':
    if len(sys.argv) != 6:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
