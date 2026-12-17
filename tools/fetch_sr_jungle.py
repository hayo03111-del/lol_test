#!/usr/bin/env python3
"""248차: 협곡 정글 몬스터 원작 메시·텍스처를 받아 게임이 읽는 작은 바이너리로 바꾼다.

원작 파츠: CommunityDragon(latest)
  - 메시: game/assets/characters/<몬스터>/skins/base/<skn 이름>/<서브메시>.obj (원작 .skn을 OBJ로 푼 것, 묶인 자세)
  - 텍스처: skin0.bin의 skinMeshProperties.texture(.tex → CommunityDragon이 푼 .png)
  - 숨길 서브메시: skin0.bin initialSubmeshToHide
뼈대(.skl)·동작(.anm)은 공개되지 않아 정적 메시다(움직임은 게임 쪽에서 근사).

출력: assets/jungle/<몬스터>.bin, assets/jungle/<텍스처>.webp
  .bin 형식(리틀 엔디언): 'LJM1', u32 꼭짓점 수, u32 번호 수, f32 min[3], f32 max[3],
  위치 u16×3(min~max 양자화), 법선 i8×3(+1 채움), uv i16×2(/4096), 번호(u16, 꼭짓점이 65535개 넘으면 u32)
사용법: python3 tools/fetch_sr_jungle.py [출력 폴더=assets/jungle]
"""
import io, json, math, os, struct, sys, urllib.request, re

CD = 'https://raw.communitydragon.org/latest/'
# 몬스터: (skn 폴더 경로, 보일 서브메시 OBJ들, skin0 bin 경로)
MONSTERS = {
    'sru_blue': 'sru_blue/skins/base/sru_blue',
    'sru_red': 'sru_red/skins/base/sru_red',
    'sru_gromp': 'sru_gromp/skins/base/sru_gromp',
    'sru_murkwolf': 'sru_murkwolf/skins/base/sru_murkwolf',
    'sru_murkwolfmini': 'sru_murkwolfmini/skins/base/sru_murkwolfmini',
    'sru_razorbeak': 'sru_razorbeak/skins/base/sru_razorbeak',
    'sru_razorbeakmini': 'sru_razorbeakmini/skins/base/sru_razorbeak',
    'sru_krug': 'sru_krug/skins/base/sru_krug',
    'sru_krugmini': 'sru_krugmini/skins/base/sru_krug',
    'sru_crab': 'sru_crab/skins/base/sru_crab',
    # 249차: 우물 파츠 - 우물 오벨리스크(파랑 order5, 빨강 chaos5), 상점 주인(파랑 south, 빨강 north)
    'sruap_turret_order5': 'sruap_turret_order5/skins/base/sruap_turret_order5',
    'sruap_turret_chaos5': 'sruap_turret_chaos5/skins/base/sruap_turret_chaos5',
    'sru_storekeepersouth': 'sru_storekeepersouth/skins/base/sru_storekeepersouth',
    'sru_storekeepernorth': 'sru_storekeepernorth/skins/base/sru_storekeepernorth',
    # 253차: 에픽 몬스터·공허 유충·식물 - 경로 None은 skin0.bin의 simpleSkin(.skn) 경로를 그대로 쓴다(원소 용은 sru_dragon_air 메시를 함께 쓴다)
    'sru_baron': None, 'sru_riftherald': None, 'sru_horde': None,
    'sru_dragon_air': None, 'sru_dragon_fire': None, 'sru_dragon_earth': None, 'sru_dragon_water': None,
    'sru_dragon_hextech': None, 'sru_dragon_chemtech': None, 'sru_dragon_elder': None,
    'sru_plant_health': None, 'sru_plant_satchel': None, 'sru_plant_vision': None,
    # 255차: 공허 진드기(유충 "무리"가 부른다)
    'sru_horde_mini': None,
    # 258차: 포탑 수정 과성장(2026 시즌) 결정
    'turretovergrowth': None,
}


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'lol-test-tools'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def skin_props(m):
    d = json.loads(get(f'{CD}game/data/characters/{m}/skins/skin0.bin.json'))
    sk = [v for v in d.values() if isinstance(v, dict) and v.get('__type') == 'SkinCharacterDataProperties'][0]
    return sk.get('skinMeshProperties', {})


def load_obj(text):
    v, vt, vn, faces = [], [], [], []
    for line in text.splitlines():
        s = line.split()
        if not s:
            continue
        if s[0] == 'v':
            v.append([float(x) for x in s[1:4]])
        elif s[0] == 'vt':
            vt.append([float(x) for x in s[1:3]])
        elif s[0] == 'vn':
            vn.append([float(x) for x in s[1:4]])
        elif s[0] == 'f':
            faces.append([[int(i) if i else 0 for i in (c.split('/') + ['', '', ''])[:3]] for c in s[1:4]])
    return v, vt, vn, faces


def build(objs):
    key, pos, uv, nrm, idx = {}, [], [], [], []
    for v, vt, vn, faces in objs:
        base = id(v)
        for f in faces:
            for vi, ti, ni in f:
                k = (base, vi, ti, ni)
                if k not in key:
                    key[k] = len(pos)
                    pos.append(v[vi - 1])
                    uv.append(vt[ti - 1] if ti else [0, 0])
                    nrm.append(vn[ni - 1] if ni else [0, 1, 0])
                idx.append(key[k])
    return pos, uv, nrm, idx


def pack(pos, uv, nrm, idx):
    mn = [min(p[i] for p in pos) for i in range(3)]
    mx = [max(p[i] for p in pos) for i in range(3)]
    out = io.BytesIO()
    out.write(b'LJM1' + struct.pack('<II', len(pos), len(idx)) + struct.pack('<6f', *mn, *mx))
    for p in pos:
        out.write(struct.pack('<3H', *[round((p[i] - mn[i]) / ((mx[i] - mn[i]) or 1) * 65535) for i in range(3)]))
    for n in nrm:
        l = math.sqrt(sum(c * c for c in n)) or 1
        out.write(struct.pack('<4b', *[max(-127, min(127, round(c / l * 127))) for c in n], 0))
    for t in uv:
        out.write(struct.pack('<2h', *[max(-32767, min(32767, round(c * 4096))) for c in t]))
    fmt = '<%dH' % len(idx) if len(pos) < 65536 else '<%dI' % len(idx)
    out.write(struct.pack(fmt, *idx))
    return out.getvalue()


def main():
    from PIL import Image
    outdir = sys.argv[1] if len(sys.argv) > 1 else 'assets/jungle'
    os.makedirs(outdir, exist_ok=True)
    manifest = {}
    only = set(sys.argv[2:])
    for m, path in MONSTERS.items():
        if only and m not in only:
            continue
        sm = skin_props(m)
        if path is None:
            path = re.sub(r'^assets/characters/', '', re.sub(r'\.skn$', '', sm['simpleSkin'].lower()))
        hide = set(x.lower() for x in (sm.get('initialSubmeshToHide') or '').replace(' ', ',').split(',') if x)
        listing = get(f'{CD}game/assets/characters/{path}/').decode('utf8', 'replace')
        names = sorted(set(re.findall(r'([A-Za-z0-9_]+)\.obj', listing)))
        objs = []
        for n in names:
            if n.lower() in hide:
                continue
            objs.append(load_obj(get(f'{CD}game/assets/characters/{path}/{n}.obj').decode('utf8')))
        pos, uv, nrm, idx = build(objs)
        data = pack(pos, uv, nrm, idx)
        open(os.path.join(outdir, m + '.bin'), 'wb').write(data)
        tex = sm['texture'].lower()
        tname = os.path.splitext(os.path.basename(tex))[0]
        tpath = os.path.join(outdir, tname + '.webp')
        if not os.path.exists(tpath):
            img = Image.open(io.BytesIO(get(CD + 'game/' + os.path.splitext(tex)[0] + '.png')))
            if max(img.size) > 512:
                img.thumbnail((512, 512), Image.LANCZOS)
            img.save(tpath, 'WEBP', quality=82)
        manifest[m] = {'mesh': m + '.bin', 'texture': tname + '.webp', 'skinScale': sm.get('skinScale', 1.0), 'submeshes': [n for n in names if n.lower() not in hide]}
        print(m, len(pos), 'verts', len(idx) // 3, 'tris', len(data), 'bytes', tname)
    print(json.dumps(manifest, indent=1))


if __name__ == '__main__':
    main()
