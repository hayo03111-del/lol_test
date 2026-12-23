"""259차: 원작 머리 위 체력바(LoLFloatingInfoBars)를 원작 파츠 그대로 쓰기 위한 자료를 만든다.

원작(CommunityDragon latest):
  - clientstates/gameplay/ux/lol/lolfloatinginfobars/uibase.cdtb.bin.json : 요소마다 위치·크기(1600x1200 기준 픽셀), 텍스처, 아틀라스 UV
  - gameplay.lolfloatinginfobars.bin.json : 종류별 바 구성(챔피언·미니언 소/중/대·구조물·몬스터·에픽·에픽 구조물), 눈금 규칙
  - assets/ux/floatinghealthbars/spotlighthealthbaratlas.png : 바 그림 아틀라스(512x512)
출력:
  - assets/ux/hpbar/fhb_atlas.png      아틀라스 그대로
  - assets/ux/hpbar/fhb_layout.json    쓰는 요소의 원작 위치·크기·UV(테두리 기준 상대 좌표)
  - assets/ux/hpbar/fhb.css            그 값으로 만든 CSS(index.html이 읽는다)
사용법: python3 -I tools/fetch_hpbars.py <캐시 폴더>
"""
import json, os, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'ux' / 'hpbar'
CD = 'https://raw.communitydragon.org/latest/game/'
FILES = {
    'uibase.json': 'clientstates/gameplay/ux/lol/lolfloatinginfobars/uibase.cdtb.bin.json',
    'gameplay.json': 'gameplay.lolfloatinginfobars.bin.json',
    'atlas.png': 'assets/ux/floatinghealthbars/spotlighthealthbaratlas.png',
}
UA = {'User-Agent': 'lol-test-tools'}


def get(cache, name):
    p = Path(cache) / name
    if not p.exists():
        req = urllib.request.Request(CD + FILES[name], headers=UA)
        p.write_bytes(urllib.request.urlopen(req, timeout=60).read())
    return p


# 쓰는 요소: (묶음, 요소 이름) → 기준 테두리 요소. 좌표는 기준 테두리 왼쪽 위에서 잰다.
GROUPS = {
    'champ': ('ChampBars', 'Borders/ChampFHB_Border_Default', [
        'Borders/ChampFHB_Border_Default', 'Borders/ChampFHB_LevelBox_Default_Self', 'Borders/ChampFHB_LevelBox_Default_Blue',
        'Borders/ChampFHB_LevelBox_Default_Red', 'Text/ChampFHB_Text_Level', 'Text/ChampFHB_Text_Name',
        'Meters/ChampHP_BarTextureGreen', 'Meters/ChampHP_BarTextureBlue', 'Meters/ChampHP_BarTextureRed',
        'Meters/ChampHP_AShieldBarTexture', 'Meters/ChampHP_BarFade', 'Meters/ChampHP_BarFadeEnemy',
        'TicksTips/ChampHP_Tick', 'TicksTips/ChampHP_MicroTick',
        'ParTypeData/ChampPAR_BarTextureBlue', 'ParTypeData/ChampPAR_BarTextureRed', 'ParTypeData/ChampPAR_BarTextureYellow',
        'ParTypeData/ChampPAR_BarTextureWhite', 'ParTypeData/ChampPAR_BarTextureGrey']),
    'minionS': ('FHBMinionSmall', 'MinionSmallFHB_Border_Default', ['MinionSmallFHB_Border_Default', 'MinionSmallHP_BarTexture', 'MinionSmallHP_Tick']),
    'minionM': ('FHBMinionMed', 'MinionMedFHB_Border_Default', ['MinionMedFHB_Border_Default', 'MinionMedHP_BarTexture', 'MinionMedHP_Tick']),
    'minionL': ('FHBMinionLarge', 'MinionLargeFHB_Border_Default', ['MinionLargeFHB_Border_Default', 'MinionLargeHP_BarTexture', 'MinionLargeHP_Tick']),
    'struct': ('FHBStructure', 'StructureFHB_Border_Default', ['StructureFHB_Border_Default', 'StructureHP_BarTexture', 'StructureHP_BarFade', 'StructureHP_Tick']),
    'epicStruct': ('FHBEpicStructure', 'EpicStructureFHB_Border_Default', ['EpicStructureFHB_Border_Default', 'EpicStructureHP_BarTexture', 'EpicStructureHP_BarFade', 'EpicStructureHP_Tick']),
    'obj': ('FHBObj', 'ObjFHB_Border_Default', ['ObjFHB_Border_Default', 'ObjHP_BarTexture', 'ObjHP_BarFade', 'ObjHP_ValueText', 'ObjHP_Tick']),
    'epic': ('FHBEpic', 'EpicFHB_Border_Default', ['EpicFHB_Border_Default', 'EpicHP_BarTexture', 'EpicHP_BarFade', 'EpicHP_ValueText', 'EpicHP_Tick']),
}


def main():
    cache = sys.argv[1] if len(sys.argv) > 1 else None
    if not cache:
        print(__doc__); sys.exit(1)
    os.makedirs(cache, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
    ui = json.loads(get(cache, 'uibase.json').read_text())
    gp = json.loads(get(cache, 'gameplay.json').read_text())
    (OUT / 'fhb_atlas.png').write_bytes(get(cache, 'atlas.png').read_bytes())
    base = 'ClientStates/Gameplay/UX/LoL/LoLFloatingInfoBars/UIBase/'

    def el(group, name):
        v = ui[base + group + '/' + name]
        r = v['Position']['UIRect']; td = v.get('TextureData') or {}
        return {'x': r['Position'][0], 'y': r['Position'][1], 'w': r['Size'][0], 'h': r['Size'][1],
                'uv': td.get('mTextureUV'), 'perPixelX': bool(v.get('PerPixelUvsX')), 'color': v.get('Color') or v.get('mColor')}

    layout = {}
    for key, (group, ref, names) in GROUPS.items():
        r = el(group, ref); g = {}
        for n in names:
            e = el(group, n); e['x'] -= r['x']; e['y'] -= r['y']; g[n.split('/')[-1]] = e
        layout[key] = g
    # 챔피언 눈금 규칙(HealthBarTickStyleHero): 큰 눈금 1000마다, 그 사이 작은 눈금 수(최대 체력 기준, 기본 9 = 100마다)
    hero = next(v for v in gp.values() if isinstance(v, dict) and v.get('Scene', '').endswith('/ChampBars'))
    layout['champTicks'] = [[t['minHealth'], t['microTicksBetween']] for t in hero['Healthbar']['TickStyle']['MicroTickPerStandardTickData']]
    # 팀 색: 회색 미니언·구조물·몬스터 바는 엔진이 팀 색을 곱한다. 값은 공개되지 않아 같은 아틀라스의 챔피언 파랑·빨강 바 가운데 줄 색을 쓴다.
    try:
        from PIL import Image
        im = Image.open(OUT / 'fhb_atlas.png').convert('RGBA')
        def mid(uv):
            y = int((uv[1] + uv[3]) / 2); xs = range(int(uv[0]) + 4, int(uv[2]) - 4)
            px = [im.getpixel((x, y)) for x in xs]
            return [round(sum(p[i] for p in px) / len(px)) for i in range(3)]
        layout['tint'] = {'ally': mid(layout['champ']['ChampHP_BarTextureBlue']['uv']), 'enemy': mid(layout['champ']['ChampHP_BarTextureRed']['uv'])}
    except ImportError:
        layout['tint'] = {'ally': [64, 140, 220], 'enemy': [210, 60, 50]}
    (OUT / 'fhb_layout.json').write_text(json.dumps(layout, indent=1))
    (OUT / 'fhb.css').write_text(make_css(layout))
    print('ok', {k: len(v) for k, v in layout.items() if isinstance(v, dict)})


def spr(e, extra=''):
    u0, v0 = e['uv'][0], e['uv'][1]
    tw, th = e['uv'][2] - e['uv'][0], e['uv'][3] - e['uv'][1]
    # 원작 PerPixelUvsX: 바 폭이 줄면 그림은 그대로 두고 잘라 낸다(늘이지 않는다). 아닌 요소는 요소 크기에 맞춰 늘인다.
    if e['perPixelX'] or (tw == e['w'] and th == e['h']):
        return f"background:url(fhb_atlas.png) {-u0}px {-v0}px no-repeat;{extra}"
    sx, sy = e['w'] / tw, e['h'] / th
    return f"background:url(fhb_atlas.png) {-u0 * sx:.2f}px {-v0 * sy:.2f}px / {512 * sx:.2f}px {512 * sy:.2f}px no-repeat;{extra}"


def box(e):
    return f"left:{e['x']:g}px;top:{e['y']:g}px;width:{e['w']:g}px;height:{e['h']:g}px;"


def make_css(L):
    c = L['champ']; t = L['tint']
    ally = 'rgb(%d,%d,%d)' % tuple(t['ally']); enemy = 'rgb(%d,%d,%d)' % tuple(t['enemy'])
    hp = c['ChampHP_BarTextureGreen']
    fade, fadeE = c['ChampHP_BarFade'], c['ChampHP_BarFadeEnemy']
    # 원작 BarFade 색 값(Color)은 BGRA 순서로 읽는다(아군/내 것 빨강 255,0,0 / 적 노랑 255,223,12).
    def bgra(col): return 'rgb(%d,%d,%d)' % (col[2], col[1], col[0]) if col else '#fff'
    out = ['/* 259차: 원작 LoLFloatingInfoBars(uibase.bin) 값으로 만든 머리 위 체력바 - tools/fetch_hpbars.py가 만든다. 손으로 고치지 않는다. */']
    B = c['ChampFHB_Border_Default']
    out.append(f".champBar .cb-row{{position:relative;display:block;width:{B['w']:g}px;height:{B['h']:g}px;padding:0;border:0;border-radius:0;box-shadow:none;background:none;}}")
    out.append(f".champBar .cb-row::before{{content:'';position:absolute;left:0;top:0;width:{B['w']:g}px;height:{B['h']:g}px;{spr(B)}z-index:0;}}")
    lv = c['ChampFHB_LevelBox_Default_Blue']; tx = c['ChampFHB_Text_Level']
    out.append(f".champBar .cb-lvl{{position:absolute;{box(lv)}{spr(lv)}border:0;display:block;padding-top:{tx['y'] - lv['y']:g}px;box-sizing:border-box;text-align:center;font:700 11px/{tx['h']:g}px sans-serif;color:#fff;z-index:1;}}")
    out.append(f".champBar.self .cb-lvl{{{spr(c['ChampFHB_LevelBox_Default_Self'])}}}")
    out.append(f".champBar.enemy .cb-lvl{{{spr(c['ChampFHB_LevelBox_Default_Red'])}}}")
    out.append(".champBar .cb-main{position:absolute;left:0;top:0;display:block;}")
    out.append(f".champBar .cb-hp{{position:absolute;{box(hp)}background:none;overflow:hidden;z-index:1;}}")
    out.append(f".champBar .cb-fill{{{spr(hp)}}} .champBar .cb-fill::after{{display:none;}}")
    out.append(f".champBar.self .cb-fill{{{spr(c['ChampHP_BarTextureGreen'])}}}")
    out.append(f".champBar.ally .cb-fill{{{spr(c['ChampHP_BarTextureBlue'])}}}")
    out.append(f".champBar.enemy .cb-fill{{{spr(c['ChampHP_BarTextureRed'])}}}")
    out.append(f".champBar .cb-shield{{{spr(c['ChampHP_AShieldBarTexture'])}}}")
    out.append(f".champBar .cb-trail{{{spr(fade)}background-color:{bgra(fade['color'])};background-blend-mode:multiply;}}")
    out.append(f".champBar.enemy .cb-trail{{background-color:{bgra(fadeE['color'])};}}")
    tk, mt = c['ChampHP_Tick'], c['ChampHP_MicroTick']
    # 원작 눈금: 큰 눈금(ChampHP_Tick 2x11, 바 전체 높이) 1000마다, 작은 눈금(ChampHP_MicroTick 1x6, 바 위쪽) 그 사이 n개. 색은 검정(인스턴스 효과라 색 값이 없다).
    out.append(f".champBar .cb-ticks{{background-repeat:repeat-x;background-image:repeating-linear-gradient(90deg,transparent 0 calc(var(--tM,1000px) - {tk['w']:g}px),#000 calc(var(--tM,1000px) - {tk['w']:g}px) var(--tM,1000px)),"
               f"repeating-linear-gradient(90deg,transparent 0 calc(var(--tm,1000px) - {mt['w']:g}px),rgba(0,0,0,.85) calc(var(--tm,1000px) - {mt['w']:g}px) var(--tm,1000px));background-size:100% 100%,100% {mt['h']:g}px;}}")
    out.append(f".champBar .cb-ticks.no-minor{{background-image:repeating-linear-gradient(90deg,transparent 0 calc(var(--tM,1000px) - {tk['w']:g}px),#000 calc(var(--tM,1000px) - {tk['w']:g}px) var(--tM,1000px));background-size:100% 100%;}}")
    out.append(".champBar .cb-ticks.no-minor.no-major{background-image:none;}")
    out.append(".champBar .cb-name{position:absolute;left:%gpx;top:%gpx;width:%gpx;height:%gpx;line-height:%gpx;margin:0;text-align:center;overflow:hidden;}" % (c['ChampFHB_Text_Name']['x'], c['ChampFHB_Text_Name']['y'], c['ChampFHB_Text_Name']['w'], c['ChampFHB_Text_Name']['h'], c['ChampFHB_Text_Name']['h']))
    out.append(".champBar{position:relative;width:%gpx;height:%gpx;display:block;}" % (B['w'], B['h']))
    pb = c['ChampPAR_BarTextureBlue']
    out.append(f".champBar .cb-res{{position:absolute;{box(pb)}background:none;overflow:hidden;z-index:1;}}")
    # 267차: furyLow = 레넥톤 분노 50 미만(원작 흰 바). 50 이상은 rage(붉은 바)
    for mode, key in [('mana', 'Blue'), ('rage', 'Red'), ('energy', 'Yellow'), ('flow', 'White'), ('fury', 'Red'), ('heat', 'Grey'), ('furyLow', 'White')]:
        out.append(f".champBar .cb-resfill.{mode}{{{spr(c['ChampPAR_BarTexture' + key])}}}")
    # 미니언(소: 근거리·원거리, 중: 대포, 대: 슈퍼) - 회색 바 × 팀 색
    for key, sel in [('minionS', '.lolBar.minionBar'), ('minionM', '.lolBar.minionBar.siege'), ('minionL', '.lolBar.minionBar.super')]:
        g = L[key]; nm = {'minionS': 'MinionSmall', 'minionM': 'MinionMed', 'minionL': 'MinionLarge'}[key]
        b, bar = g[nm + 'FHB_Border_Default'], g[nm + 'HP_BarTexture']
        out.append(f"{sel}{{width:{b['w']:g}px !important;height:{b['h']:g}px;border:0;box-shadow:none;background:none;overflow:visible;}}")
        out.append(f"{sel}::before{{content:'';position:absolute;left:0;top:0;width:{b['w']:g}px;height:{b['h']:g}px;{spr(b)}}}")
        out.append(f"{sel} .fill,{sel} .trail{{left:{bar['x']:g}px;top:{bar['y']:g}px;bottom:auto;height:{bar['h']:g}px;max-width:{bar['w']:g}px;}}")
        out.append(f"{sel} .fill{{{spr(bar)}background-blend-mode:multiply;}} {sel} .fill::after{{display:none;}}")
        out.append(f"{sel} .trail{{display:none;}}")
        out.append(f"{sel} .fill,{sel} .trail{{--barw:{bar['w']:g}px;}}")
    out.append(f".lolBar.minionBar.ally .fill{{background-color:{ally};}} .lolBar.minionBar.enemy .fill{{background-color:{enemy};}}")
    # 정글 몬스터(큰 캠프 = Obj, 에픽 = Epic, 작은 몬스터는 미니언 소 바)
    for key, sel, nm in [('obj', '.lolBar.minionBar.monster.fhb-obj', 'Obj'), ('epic', '.lolBar.minionBar.monster.fhb-epic', 'Epic')]:
        g = L[key]; b, bar, val, fd = g[nm + 'FHB_Border_Default'], g[nm + 'HP_BarTexture'], g[nm + 'HP_ValueText'], g[nm + 'HP_BarFade']
        out.append(f"{sel}{{width:{b['w']:g}px !important;height:{b['h']:g}px;}}")
        out.append(f"{sel}::before{{width:{b['w']:g}px;height:{b['h']:g}px;{spr(b)}}}")
        out.append(f"{sel} .fill,{sel} .trail{{--barw:{bar['w']:g}px;left:{bar['x']:g}px;top:{bar['y']:g}px;height:{bar['h']:g}px;max-width:{bar['w']:g}px;}}")
        out.append(f"{sel} .fill{{{spr(bar)}background-color:{enemy};background-blend-mode:multiply;}}")
        out.append(f"{sel} .trail{{display:block;{spr(fd)}background-color:#f3e3b2;background-blend-mode:multiply;}}")
        out.append(f"{sel} .fhb-val{{display:block;position:absolute;{box(val)}font:700 {max(8, val['h'] - 1):g}px/{val['h']:g}px sans-serif;color:#f0e6d2;text-align:center;text-shadow:0 1px 1px #000;}}")
    out.append(".lolBar .fhb-val{display:none;}")
    # 구조물(포탑·억제기) / 에픽 구조물(넥서스)
    for key, sel, nm in [('struct', '.structLabel .lolBar.structBar', 'Structure'), ('epicStruct', '.structLabel.nexus .lolBar.structBar', 'EpicStructure')]:
        g = L[key]; b, bar, fd = g[nm + 'FHB_Border_Default'], g[nm + 'HP_BarTexture'], g[nm + 'HP_BarFade']
        out.append(f"{sel}{{width:{b['w']:g}px;height:{b['h']:g}px;border:0;border-radius:0;box-shadow:none;background:none;overflow:visible;}}")
        out.append(f"{sel}::before{{content:'';position:absolute;left:0;top:0;width:{b['w']:g}px;height:{b['h']:g}px;{spr(b)}}}")
        out.append(f"{sel} .fill,{sel} .trail,{sel} .sbar-ticks{{left:{bar['x']:g}px;top:{bar['y']:g}px;bottom:auto;height:{bar['h']:g}px;max-width:{bar['w']:g}px;overflow:hidden;}}")
        out.append(f"{sel} .sbar-ticks{{width:{bar['w']:g}px;}} {sel} .fill,{sel} .trail{{--barw:{bar['w']:g}px;}}")
        out.append(f"{sel} .fill{{{spr(bar)}background-blend-mode:multiply;}} {sel} .fill::after{{display:none;}}")
        out.append(f"{sel} .trail{{{spr(fd)}background-color:#f3e3b2;background-blend-mode:multiply;}}")
    out.append(f".structBar.ally .fill{{background-color:{ally} !important;}} .structBar.enemy .fill{{background-color:{enemy} !important;}}")
    return '\n'.join(out) + '\n'


if __name__ == '__main__':
    main()
