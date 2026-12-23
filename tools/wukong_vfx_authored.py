#!/usr/bin/env python3
"""192차: 오공 이펙트 데이터(assets/lolvfx/data/monkeyking_skin0.json)를 만든다.

기본 스킨(skin0.bin)에 들어 있는 원작 정의는 W 분신 재질(MonkeyKing_Base_W_copy_01) 하나뿐이다. 나머지 기본 스킨 정의는 여러 스킨 공용 bin
(MonkeyKing_Multi_Skins_...)에 있는데 CommunityDragon에 올라와 있지 않다(최신·9.1~14.1 확인, 쉔·모데카이저와 같은 상황).
대신 기본 스킨 텍스처(assets/characters/monkeyking/skins/base/particles, 89장)는 공개돼 있다.

그래서 두 가지로 만든다.
  1. 스킨 5번 정의(skin5.bin)를 바탕으로: 이 스킨의 평타 궤적·치명타 적중·E 근두운·E 적중·Q 강화·R 회전·W 분신 소멸 정의는
     기본 스킨 텍스처(Wukong_Base_*)를 그대로 쓰는 에미터가 많다 - 기본 스킨 정의를 고쳐 만든 것으로 보인다[추정].
     에미터 구조·크기·시간·회전은 그대로 두고, 스킨 전용 텍스처는 비슷한 기본 텍스처로 바꾸고(TEX_MAP), 바꿀 것이 없는 에미터는 뺀다.
     색은 공식 스킬 영상(ability_0062_Q1·W1·E1·R1)의 기본 스킨에 맞춰 고친다(RECOLOR). 스킨 5번이 직접 만든 "MonkeyKing_Base_BA_tar_02"는 그대로 쓴다.
  2. 스킨 5번에도 없는 것(Q 적중·방어력 감소 표시·Q 시전, W 시전 연기, R 적중·공중에 뜸, 대기 구름)은 기본 텍스처로 손으로 쓴다
     (정의마다 handAuthored 표시 - tools/ezreal_vfx_authored.py의 형식 도우미를 쓴다).
원작 메시(.scb)는 공개되지 않아 근사 모양을 src/vfx/lol_vfx_meshes.js(192차 절)에 둔다.

사용법: python3 -I tools/wukong_vfx_authored.py skin0.bin.json animations_skin0.bin.json skin5.bin.json assets/lolvfx/data/monkeyking_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/monkeyking/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/monkeyking/animations/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/monkeyking/skins/skin5.bin.json
"""
import copy
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402

BASE = 'ASSETS/Characters/MonkeyKing/Skins/Base/Particles/'
ez.TEX = BASE
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash
ROOT = 'Characters/MonkeyKing/Skins/Skin0/Particles/'

# 공식 영상에서 뽑은 색(기본 오공: 금빛·주황 불꽃, 붉은 테두리, 흰 구름)
GOLD = [1.0, 0.78, 0.3]
GOLD_W = [1.0, 0.92, 0.65]
ORANGE = [1.0, 0.5, 0.12]
RED = [0.85, 0.12, 0.05]
WHITE = [1.0, 1.0, 1.0]

# 스킨 5번 텍스처 → 기본 텍스처(파일 이름만, 확장자 .tex). None이면 그 에미터를 뺀다.
TEX_MAP = {
    'monkeyking_skin05_smoke': 'MonkeyKing_Base_P_Smoke01',
    'monkeyking_skin05_r_clouds': 'Wukong_Base_Clouds',
    'monkeyking_skin05_r_clouds2': 'Wukong_Base_Clouds2',
    'monkeyking_skin05_r_lens-rainbow': 'MonkeyKing_Flare-Rainbow_white_05',
    'monkeyking_skin05_lens-rainbow': 'MonkeyKing_Flare-Rainbow_white_05',
    'monkeyking_skin05_hit_flash2': 'MonkeyKing_Base_E_Impact_Flash',
    'monkeyking_skin05_hit_flash_2x2': 'MonkeyKing_Base_E_Impact_Flash',
    'monkeyking_skin05_hit_sparks': 'MonkeyKing_Skin05_Hit_Sparks',  # 기본 폴더에 같은 이름이 있다
    'monkeyking_skin05_bigglow02': 'BigGlow02',
    'monkeyking_skin05_nova': 'MonkeyKing_Blast_Nova_23',
    'monkeyking_skin05_glow-soft': 'Wukong_Base_Glow',
    'monkeyking_skin05_flame_sparks': 'MonkeyKing_Base_P_Sparks',
    'monkeyking_skin05_i_flame': 'MonkeyKing_Flames02',
    'monkeyking_skin05_q_staff_twirl': 'MonkeyKing_staff_twirl_04',
    'monkeyking_skin05_white_fill': 'Wukong_Base_White',
    'monkeyking_skin05_meshglow': 'Wukong_Base_Glow',
    'monkeyking_skin05_r_wind': 'MonkeyKing_Base_E_Mis_self_01_Wind',
    'wukong_skin05_gradient': 'MonkeyKing_color-rampdown',
}
# 스킨 5번 전용 메시는 모양을 알 수 없어(.scb 미공개, 기본 스킨에 없는 장식) 그 에미터를 뺀다. 기본 메시(Wukong_Base_*, MonkeyKing_Base_*)는 근사 모양이 있다.
BASE_MESHES = {'wukong_base_ba_01_swipe', 'wukong_base_ba_02_swipe', 'wukong_base_ba_03_swipe', 'wukong_base_nimbussides', 'monkeyking_base_e_airhelix'}

# 스킨 5번 정의 → 기본 이름(스킨 5번에서 가져올 것)
FROM_SKIN5 = {
    'MonkeyKing_Skin05_BA_01_Swipe': 'MonkeyKing_Base_BA_01_Swipe',
    'MonkeyKing_Skin05_BA_02_Swipe': 'MonkeyKing_Base_BA_02_Swipe',
    'MonkeyKing_Skin05_BA_03_Swipe': 'MonkeyKing_Base_BA_03_Swipe',
    'MonkeyKing_Base_BA_tar_02': 'MonkeyKing_Base_BA_tar_01',
    'MonkeyKing_Skin05_BA_tar_crit_01': 'MonkeyKing_Base_BA_tar_crit_01',
    'MonkeyKing_Skin05_E_Mis_self_01': 'MonkeyKing_Base_E_Mis_self_01',
    # 192차: E 적중은 스킨 5번 정의(주황 섬광·바닥 그림자 판)가 기본 스킨 영상(붉은 빛)과 달라 직접 쓴다(hand의 E_tar_01)
    'MonkeyKing_Skin05_Q_Buf_A': 'MonkeyKing_Base_Q_Buf_A',
    'MonkeyKing_Skin05_Q_Buf_B': 'MonkeyKing_Base_Q_Buf_B',
    'MonkeyKing_Skin05_R_Cas_01': 'MonkeyKing_Base_R_Cas_01',
    'MonkeyKing_Skin05_R_Cas_glow_01': 'MonkeyKing_Base_R_Cas_glow_01',
    'MonkeyKing_Skin05_W_death_ally_01': 'MonkeyKing_Base_W_death_ally_01',
    'MonkeyKing_Skin05_W_death_enemy_01': 'MonkeyKing_Base_W_death_enemy_01',
    'MonkeyKing_Skin05_W_Tar_Decoy_01': 'MonkeyKing_Base_W_Tar_Decoy_01',
}
# 가져온 정의에서 더 뺄 에미터(영상의 기본 스킨에 없는 것): 이름 → 이유
DROP = {
    # 스킨 5번의 푸른 밤하늘 배경(BG: 짙은 남색 원판) - 기본 스킨 R에는 바닥이 어두워지지 않는다(공식 R1 영상)
    'MonkeyKing_Base_R_Cas_01': {'BG', 'ForecastDust', 'Cloud1'},
    'MonkeyKing_Base_E_Mis_self_01': {'BG1'},
    'MonkeyKing_Base_BA_tar_crit_01': {'Glow'},  # 스킨 5번의 보라 섬광(0.05초)
}
# 색 고치기: (정의, 에미터) → 새 birthColor(RGBA). 영상의 기본 스킨 색.
RECOLOR = {
    # E 근두운: 스킨 5번은 푸른 흰 구름 - 기본은 흰 구름(공식 E1 영상)
    ('MonkeyKing_Base_E_Mis_self_01', 'BG2'): [1.0, 1.0, 1.0, 1.0],
    ('MonkeyKing_Base_E_Mis_self_01', 'MainTrail1'): [1.0, 0.97, 0.9, 0.85],
    ('MonkeyKing_Base_E_Mis_self_01', 'Mesh1'): [1.0, 1.0, 1.0, 0.45],
    ('MonkeyKing_Base_E_Mis_self_01', 'AirHelix'): [1.0, 0.95, 0.8, 0.5],
    # R: 바깥 테두리 금빛, 안쪽 붉은 갈색 흐림(공식 R1 영상)
    # 264차: 공식 R1 영상 1.3~2.3초 - 고리 안은 회색 먼지 흐림에 붉은빛이 옅게 돌 뿐인데, 녹화에서 진한 붉은 띠로 보였다(0.45 → 0.22)
    ('MonkeyKing_Base_R_Cas_01', 'borderspinadd1'): [0.8, 0.18, 0.08, 0.22],
    # 264차: 시작 순간 빨아들이는 판(R_Suck 700)이 녹화에서 초록빛으로 번졌다(스킨 5번 색) - 공식은 옅은 금빛
    ('MonkeyKing_Base_R_Cas_01', 'PraxisSuck1'): [1.0, 0.85, 0.5, 0.3],
    # 264차: 2차 녹화 - 고리 가운데 무지개 별빛(staff_spin5, 300)이 오공 몸에 주황 덩어리로 계속 겹쳤다. 공식 R1 영상 가운데는 회색 먼지 흐림이다(0.56 → 0.18).
    ('MonkeyKing_Base_R_Cas_01', 'staff_spin5'): [0.55, 0.46, 0.35, 0.18],
    # 264차: 평타 적중 - 공식 W1 영상 0.7초(분신·오공 평타)는 분홍·자홍 빛 덩어리에 붉은 베기 자국이다. 스킨 5번의 흰 별빛은 너무 희고 컸다.
    ('MonkeyKing_Base_BA_tar_01', 'Center1'): [1.0, 0.42, 0.62, 0.7],
    ('MonkeyKing_Base_BA_tar_01', 'BG'): [0.95, 0.25, 0.4, 0.55],
    ('MonkeyKing_Base_BA_tar_01', 'Glow'): [1.0, 0.5, 0.7, 0.6],
    # 264차: 평타 휘두름 자국 - 녹화에서 어두운 갈색 호로 보였다(스킨 5번 색 0.52·0.32·0.03). 공식은 붉은·주황으로 빛나는 호.
    ('MonkeyKing_Base_BA_01_Swipe', 'WeaponStreak1'): [0.95, 0.2, 0.06, 0.8],
    ('MonkeyKing_Base_BA_01_Swipe', 'WeaponStreakadd'): [1.0, 0.5, 0.18, 1.0],
    ('MonkeyKing_Base_BA_02_Swipe', 'WeaponStreak'): [1.0, 0.35, 0.1, 0.85],
    # 194차: 가운데 별빛(shineRing1, 카메라를 보는 판 220) - 2차 녹화에서 오공 몸통에 주황 덩어리로 계속 보였다. 공식 R1 영상은 가운데가 옅게 밝을 뿐이라 불투명도를 0.36→0.12로 낮춘다.
    ('MonkeyKing_Base_R_Cas_01', 'shineRing1'): [1.0, 1.0, 1.0, 0.12],
}
# 수명 동안의 색(Color)을 흰색으로, 불투명도는 배로(최대 1), 크기는 배율로: (정의, 에미터) → (불투명도 배율, 크기 배율)
# E 근두운의 구름 연기: 스킨 5번은 옅은 푸른 연기(최대 0.42) - 공식 E1 영상의 기본 스킨은 크고 진한 흰 구름
WHITEN = {
    # 264차: 공식 E1 영상 0.4~0.7초 - 오공 몸보다 넓은 뭉게구름. 녹화에서는 가는 흰 줄과 작은 연기뿐이었다(1.3 → 1.8배).
    ('MonkeyKing_Base_E_Mis_self_01', 'smoke2'): (2.5, 1.8),
}
# 264차: 가져온 정의에 더할 에미터(공식 영상에 있는데 스킨 5번 정의에 없는 것) - 정의 이름 → em 목록을 만드는 함수(아래 extra())


def _whiten(e, alpha_mul, size_mul):
    c = e.get('Color')
    if c:
        def fix(v):
            return [1.0, 1.0, 1.0, min(1.0, v[3] * alpha_mul)]
        if 'constantValue' in c:
            c['constantValue'] = fix(c['constantValue'])
        d = c.get('dynamics')
        if d and d.get('values'):
            d['values'] = [fix(v) for v in d['values']]
    b = e.get('birthScale0')
    if b and size_mul != 1.0:
        if 'constantValue' in b:
            b['constantValue'] = [x * size_mul for x in b['constantValue']]
        d = b.get('dynamics')
        if d and d.get('values'):
            d['values'] = [[x * size_mul for x in v] for v in d['values']]


def _lower_base(path):
    return path.replace('\\', '/').split('/')[-1].lower().rsplit('.', 1)[0]


def _retex(e):
    """에미터의 텍스처·메시를 기본 스킨 것으로 바꾼다. 쓸 수 없으면 False."""
    s = json.dumps(e)
    for m in re.findall(r'"(ASSETS/[^"]+?\.(?:tex|dds))"', s):
        b = _lower_base(m)
        if 'skin05' in b or b.startswith('wukong_skin05'):
            new = TEX_MAP.get(b)
            if not new:
                return False
            s = s.replace('"' + m + '"', '"' + BASE + new + '.tex"')
        elif 'cubemap' in b:
            return False  # 반사 맵(이 엔진은 쓰지 않는다)
    for m in re.findall(r'"(ASSETS/[^"]+?\.(?:scb|sco|skn))"', s):
        if _lower_base(m) not in BASE_MESHES:
            return False
    e.clear()
    e.update(json.loads(s))
    return True


def from_skin5(skin5):
    out = {}
    for v in skin5.values():
        if not isinstance(v, dict) or v.get('__type') != 'VfxSystemDefinitionData':
            continue
        name = FROM_SKIN5.get(v.get('particleName'))
        if not name:
            continue
        s = copy.deepcopy(v)
        drop = DROP.get(name, set())
        ems = []
        for e in s.get('complexEmitterDefinitionData', []):
            if e.get('emitterName') in drop or not _retex(e):
                continue
            rc = RECOLOR.get((name, e.get('emitterName')))
            if rc:
                e['birthColor'] = {'constantValue': rc, '__type': 'ValueColor'}
            wh = WHITEN.get((name, e.get('emitterName')))
            if wh:
                _whiten(e, *wh)
            ems.append(e)
        ems += EXTRA_FN().get(name, [])  # 264차
        s['complexEmitterDefinitionData'] = ems
        s.pop('simpleEmitterDefinitionData', None)
        path = ROOT + name
        s.update({'particleName': name, 'particlePath': path, 'objectPath': path, 'fromSkin5': 1})
        out[path] = s
    return out


def em(name, texture, **k):
    mesh = k.pop('mesh', None)
    e = ez.em(name, texture, **k)
    if mesh:
        e['primitive'] = {'mMesh': {'mSimpleMeshName': BASE + mesh + '.scb', '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
    return e


def system(name, emitters):
    path = ROOT + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def sparks(name, rgb, n, speed, size, life=0.45, texture='Wukong_Base_Sparkles', up=0.0, pos=None):
    k = dict(rate=n, life=life, life_rnd=[0.6, 1.2], size=[size, size, size], size_rnd=[[0.5, 1.2], None, None], sphere=15,
             vel=[speed, 0, 0], vel_rnd=[[0.4, 1.0], None, None], drag=[3, 3, 3], color=fade(rgb, 1, 0.05, 0.4))
    if up:
        k['accel'] = [0, up, 0]
    if pos:
        k['pos'] = pos
    return em(name, texture, **k)


def extra():
    """264차: 스킨 5번 정의에 덧붙이는 에미터."""
    # Q 켤 때(공식 Q1 영상 3.7초 = 켠 뒤 0.2초): 여의봉 양 끝에서 오공 몸만 한 금빛 별빛이 번쩍한다. 녹화에서는 작은 불티뿐이었다.
    star = [em('CastStar', 'Wukong_Base_Glow2', life=0.3, size=[130, 130, 130], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(GOLD_W)),
            em('CastRays', 'Wukong_Base_R_Suck_flash', life=0.22, size=[85, 85, 85], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], spin=[200, 0, 0],
               color=flash(ORANGE, 0.85))]
    # E 근두운(공식 E1 영상 0.4~0.7초): 오공 아래 흰 구름 뭉치가 몸보다 넓게 부풀었다 흩어진다
    puffs = [em('Puffs', 'Wukong_Base_Clouds', single=False, rate=40, lifetime=0.3, life=0.5, life_rnd=[0.7, 1.2], size=[75, 75, 75],
                size_rnd=[[0.7, 1.3], None, None], sphere=70, pos=[0, 30, 0], vel=[0, 30, 0], drag=[2, 2, 2], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
                scale=[(0, [0.6] * 3), (1, [1.4] * 3)], color=COL([(0, WHITE + [0]), (0.1, WHITE + [0.95]), (0.6, WHITE + [0.7]), (1, WHITE + [0])]))]
    return {'MonkeyKing_Base_Q_Buf_A': star, 'MonkeyKing_Base_Q_Buf_B': star, 'MonkeyKing_Base_E_Mis_self_01': puffs}


def EXTRA_FN():
    return extra()


def hand():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # Q 시전(애니메이션 이벤트 Crit - 이 저장소는 Spell1에 건다): 봉 끝에 금빛 섬광
    add('MonkeyKing_Base_Q_Cas_01', [
        em('Flash', 'Wukong_Base_Glow2', life=0.3, size=[90, 90, 90], spin=[300, 0, 0], color=flash(GOLD_W)),
        em('Glow', 'Wukong_Base_Glow', life=0.35, size=[70, 70, 70], color=flash(ORANGE, 0.8)),
    ])
    # 264차: Q 강화 평타 휘두름(공식 Q1 영상 4.85~4.95초): 머리 위에서 내려치는 여의봉 끝에 금빛 호가 남는다. 녹화에는 아무것도 없었다.
    #   여의봉 양 끝 뼈에 하나씩(wukong.js가 내려치기 직전에 낸다)
    add('MonkeyKing_Base_Q_Swing', [
        # 266차: 공식 Q1 영상 1.6초(내려치기) - 자국은 여의봉 길이만큼 긴 가는 금빛 초승달 선이다. 녹화에서는 굵고 짧은 쐐기였다(폭 60 → 26, 0.2 → 0.3초).
        em('Smear', 'Wukong_Base_Trail', single=False, rate=120, life=0.3, size=[26, 26, 26], prim='trail', rot=[90, 0, 0], local=True,
           cutoff=900, tile=900, linger=0.3, color=COL([(0, GOLD_W + [1]), (0.4, GOLD + [0.95]), (1, ORANGE + [0])])),
        em('Head', 'Wukong_Base_Glow', life=0.2, size=[38, 38, 38], bind=1, color=fade(GOLD_W, 0.9, 0.2, 0.5)),
        # 같은 순간 여의봉 끝에서 금빛 불티가 흩어진다
        em('Sparks', 'Wukong_Base_Glow', single=False, rate=40, life=0.35, life_rnd=[0.6, 1.2], size=[7, 7, 7], sphere=20, vel=[0, 60, 0],
           vel_rnd=[[-2, 2], [0, 2], [-2, 2]], color=fade(GOLD_W, 1, 0.1, 0.5)),
    ])
    # Q 적중(공식 Q1 영상 4.3초): 대상 몸에 큰 금빛·주황 폭발과 불티
    add('MonkeyKing_Base_Q_tar_01', [
        # 192차: 공식 Q1 영상 6.3초 - 채운 섬광이 아니라 대상을 감싸는 붉은·주황 고리(속이 비었다)와 불티. 예전 채운 원판(Glow·Nova)은 뺐다.
        em('Swirl', 'Wukong_Base_Swirl', life=0.45, size=[85, 85, 85], pos=[0, 80, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], spin=[540, 0, 0],
           scale=[(0, [0.7] * 3), (1, [1.15] * 3)], color=COL([(0, ORANGE + [0]), (0.08, ORANGE + [1]), (0.5, RED + [0.85]), (1, RED + [0])])),
        # 194차: 공식 Q1 영상 5.05~5.3초 - 대상 허리 높이를 눕혀 감싸는 금빛·주황 고리(위에서 보면 타원)가 0.3초쯤 돈다.
        # 192차의 Swirl(카메라를 보는 판)은 1차 녹화에서 거의 보이지 않았다. 반달 텍스처 둘을 마주 보게 눕혀 닫힌 고리로 만든다.
        # 264차: 공식 Q1 영상 5.0~5.3초 - 고리가 대상 몸보다 한참 넓다(120 → 150)
        *[em('HitRing%d' % i, tx, prim='quad', life=0.45, size=[150, 150, 150], pos=[0, 75, 0], rot=[90, 0, a], spin=[0, 0, 420],
             scale=[(0, [0.75] * 3), (0.3, [1.0] * 3), (1, [1.1] * 3)], color=COL([(0, c + [0]), (0.1, c + [1]), (0.6, c + [0.8]), (1, c + [0])]))
          for i, (tx, a, c) in enumerate([('Wukong_Base_Swirl', 0, GOLD), ('Wukong_Base_Swirl', 180, ORANGE), ('Wukong_Base_Swirl3', 90, GOLD_W)])],
        em('Burst', 'Wukong_Base_R_Suck_flash', life=0.18, size=[45, 45, 45], pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(ORANGE, 0.6)),
        sparks('Sparks', GOLD, 10, 380, 24, pos=[0, 90, 0]),
    ])
    # E 적중(공식 E1 영상 2.2초·5.3초·6.6초): 대상 몸에 붉은 빛 덩어리와 작은 불티 - 바닥 판·주황 별빛은 없다
    add('MonkeyKing_Base_E_tar_01', [
        em('RedGlow', 'Wukong_Base_Glow', life=0.4, size=[75, 75, 75], pos=[0, 90, 0], scale=[(0, [0.8] * 3), (1, [1.2] * 3)],
           color=COL([(0, RED + [0]), (0.1, RED + [1]), (0.6, RED + [0.7]), (1, RED + [0])])),
        em('Core', 'MonkeyKing_Base_E_Impact_Flash', life=0.2, size=[45, 45, 45], pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash([1.0, 0.45, 0.35], 0.8)),
        sparks('Sparks', ORANGE, 8, 300, 20, pos=[0, 90, 0]),
        # 264차: 공식 E1 영상 0.9~1.1초 - 맞는 순간 금빛 별빛이 터지고, 뒤이어 검붉은 연기 가닥이 말려 올라간다(녹화엔 없었다)
        em('Star', 'Wukong_Base_Glow2', life=0.25, size=[110, 110, 110], pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(GOLD_W, 0.9)),
        # 2차 녹화: 가닥이 작아 거의 안 보였다(32 → 48)
        em('Ink', 'MonkeyKing_Base_P_Smoke01', single=False, rate=50, lifetime=0.15, life=0.6, life_rnd=[0.7, 1.2], size=[48, 48, 48],
           size_rnd=[[0.6, 1.3], None, None], sphere=45, pos=[0, 80, 0], vel=[0, 140, 0], vel_rnd=[[-0.6, 0.6], [0.5, 1.2], [-0.6, 0.6]], drag=[2, 2, 2],
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], spin=[120, 0, 0], spin_rnd=[[-1, 1], None, None], blend=1, delay=0.08,
           scale=[(0, [0.6] * 3), (1, [1.5] * 3)], color=COL([(0, [0.4, 0.03, 0.03, 0]), (0.15, [0.4, 0.03, 0.03, 0.95]), (0.7, [0.2, 0.02, 0.02, 0.7]), (1, [0.1, 0, 0, 0])])),
    ])
    # Q 방어력 감소(공식 Q1 영상 4.3~7초): 대상 발밑에 붉은 고리(MonkeyKing_ArmorDebuff), 머리 위에 금 간 방패(원작 텍스처 공용 Jarvan 방패)
    add('MonkeyKing_Base_Q_Tar_debuff_01', [
        # 194차: 텍스처가 위아래 반달 둘뿐이라 하나만 쓰면 고리가 끊겨 보였다(1차 녹화) - 공식 영상은 꽃잎 넷의 닫힌 붉은 고리. 90도 돌린 것을 하나 더 겹친다.
        *[em('Ring%s' % n, 'MonkeyKing_ArmorDebuff', prim='quad', rot=[90, 0, a], ground=True, life=3.0, size=[80, 80, 80], spin=[0, 0, 120],
             # 264차: 공식 W1 영상 4.0~7.0초 - 발밑 고리는 옅은 붉은 선이다. 녹화에서는 진한 붉은 고리가 3초 내내 보였다(1 → 0.5).
             color=COL([(0, RED + [0]), (0.05, RED + [0.55]), (0.85, RED + [0.45]), (1, RED + [0])])) for n, a in (('', 0), ('2', 90))],
        # 264차: 공식 W1 영상 4.0~6.0초 - 금 간 붉은 방패는 머리 위가 아니라 대상 몸 옆(허리 높이)에 떠 있다
        em('Shield', 'Jarvan_Base_P_Armor_Shred', life=3.0, size=[30, 30, 30], pos=[75, 110, 0],
           color=COL([(0, [1, 1, 1, 0]), (0.05, [1, 1, 1, 1]), (0.85, [1, 1, 1, 1]), (1, [1, 1, 1, 0])])),
    ])
    # W 시전(공식 W1 영상 1.2초): 오공이 사라지는 자리에 금빛 연기 뭉치(같은 편은 밝게, 적에겐 연기만)
    puff = [
        em('Poof', 'MonkeyKing_poof', single=False, rate=14, lifetime=0.1, life=0.7, life_rnd=[0.7, 1.2], size=[70, 70, 70], size_rnd=[[0.7, 1.3], None, None],
           sphere=50, pos=[0, 70, 0], vel=[0, 90, 0], drag=[2, 2, 2], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], spin=[60, 0, 0],
           scale=[(0, [0.6] * 3), (1, [1.3] * 3)], color=COL([(0, GOLD_W + [0]), (0.1, GOLD_W + [0.85]), (0.6, GOLD + [0.5]), (1, GOLD + [0])])),
        sparks('Sparkles', GOLD_W, 10, 150, 26, life=0.7, up=60, pos=[0, 80, 0]),
    ]
    add('MonkeyKing_Base_W_cas_ally_01', puff)
    add('MonkeyKing_Base_W_cas_enemy_01', puff[:1])
    # 분신 소멸(공식 W1 영상 6.5초): 금빛 연기와 원숭이 문장(MonkeyKing_MK_Symbol). 스킨 5번 정의는 스킨 전용 메시뿐이라 기본 텍스처로 쓴다.
    # 194차: 1차 녹화에서 문장이 오공 몸의 1/6쯤으로 작았다(텍스처의 가운데 1/3만 문장) - 공식 영상은 몸통 크기 문장과 몸만 한 연기·금빛 섬광.
    # 264차: 공식 W1 영상 5.4~5.9초 - 연기는 금빛이 아니라 흰 회색이고, 몸 높이의 두 배쯤 기둥처럼 솟는다. 문장은 작게 나타나 커진다.
    #   녹화에서는 금빛 연기 덩어리가 문장 옆에 낮게 흩어졌다.
    death = [em('Poof', 'MonkeyKing_poof', single=False, rate=26, lifetime=0.25, life=0.8, life_rnd=[0.7, 1.2], size=[95, 95, 95], size_rnd=[[0.7, 1.3], None, None],
                 cyl=[40, 60], pos=[0, 60, 0], vel=[0, 260, 0], vel_rnd=[[-0.2, 0.2], [0.6, 1.2], [-0.2, 0.2]], drag=[1.5, 1.5, 1.5],
                 rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], spin=[60, 0, 0],
                 scale=[(0, [0.6] * 3), (1, [1.5] * 3)], color=COL([(0, WHITE + [0]), (0.1, [0.95, 0.95, 0.9, 0.85]), (0.6, [0.8, 0.8, 0.78, 0.5]), (1, [0.7, 0.7, 0.7, 0])])),
             sparks('Sparkles', GOLD_W, 22, 160, 26, life=0.9, up=160, pos=[0, 100, 0])] + [
        em('Flash', 'Wukong_Base_Glow2', life=0.3, size=[110, 110, 110], pos=[0, 100, 0], color=flash(GOLD_W, 0.8)),
        em('Symbol', 'MonkeyKing_MK_Symbol_05', life=0.8, size=[160, 160, 160], pos=[0, 110, 0], vel=[0, 40, 0], drag=[1, 1, 1],
           scale=[(0, [0.35] * 3), (0.3, [1.0] * 3), (1, [1.05] * 3)],
           color=COL([(0, [1, 1, 1, 0]), (0.1, [1, 1, 1, 1]), (0.7, [1, 1, 1, 0.9]), (1, [1, 1, 1, 0])])),
    ]
    add('MonkeyKing_Base_W_death_ally_01', death)
    add('MonkeyKing_Base_W_death_enemy_01', death)
    # R 적중: 붉은 베기 섬광과 금빛 불티(공식 R1 영상)
    add('MonkeyKing_Base_R_tar_01', [
        # 264차: 공식 R1 영상 - 맞는 대상에 큰 빛이 없다. 녹화에서는 가까이 선 대상의 주황 빛이 오공 몸 가운데에 계속 겹쳐 보였다(밝기를 낮춘다).
        em('Swipe', 'MonkeyKing_Skin05_R_Hit_Swipe', life=0.2, size=[80, 80, 80], pos=[0, 80, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(GOLD_W, 0.6)),
        em('Glow', 'Wukong_Base_Glow', life=0.2, size=[50, 50, 50], pos=[0, 80, 0], color=flash(ORANGE, 0.35)),
        sparks('Sparks', GOLD, 6, 300, 22, life=0.35, pos=[0, 80, 0]),
    ])
    # R 공중에 뜸: 대상 발밑 먼지
    add('MonkeyKing_Base_R_tar_dir_01', [
        em('Dust', 'MonkeyKing_Base_P_Smoke01', single=False, rate=10, lifetime=0.1, life=0.6, size=[60, 60, 60], sphere=40, vel=[0, 80, 0], drag=[2, 2, 2],
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade([0.75, 0.68, 0.55], 0.6, 0.1, 0.5)),
    ])
    # 대기 동작 3(애니메이션 이벤트 Idle3): 발밑 작은 흰 구름
    add('MonkeyKing_Base_Idle_cloud_01', [
        em('Cloud', 'Wukong_Base_Clouds', single=False, rate=12, lifetime=0.6, life=1.0, size=[45, 35, 45], sphere=30, pos=[0, 15, 0], vel=[0, 20, 0],
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(WHITE, 0.7, 0.2, 0.6)),
    ])
    return S


def main(skin_path, anim_path, skin5_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    import subprocess
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    skin5 = json.load(open(skin5_path, encoding='utf8'))
    vfx = data['vfx']
    vfx.update(from_skin5(skin5))
    for p, s in hand().items():
        if p not in vfx:  # 스킨 5번에서 가져온 것이 먼저(W 분신 소멸은 스킨 5번 것이 스킨 전용 메시뿐이라 비어 있으면 손으로 쓴 것)
            vfx[p] = s
        elif not vfx[p].get('complexEmitterDefinitionData'):
            vfx[p] = s
    # W 분신 소멸: 스킨 5번 정의에서 남는 것이 바닥 빛·구름뿐이라 손으로 쓴 것을 쓴다
    for nm in ('MonkeyKing_Base_W_death_ally_01', 'MonkeyKing_Base_W_death_enemy_01', 'MonkeyKing_Base_W_Tar_Decoy_01'):
        hp = {k: v for k, v in hand().items() if k == ROOT + nm}
        if hp:
            vfx.update(hp)
    rmap = {}
    for v in vfx.values():
        if isinstance(v, dict) and v.get('__type') == 'ResourceResolver':
            rmap.update(v.get('resourceMap') or {})
    names = {v.get('particleName') for v in vfx.values() if isinstance(v, dict)}
    ev_out = {}
    for clip, lst in (data.get('animEvents') or {}).items():
        keep = []
        for ev in lst:
            nm = rmap.get(ev[0], ev[0])
            nm = nm.split('/')[-1] if isinstance(nm, str) else nm
            if nm in names and not re.search(r'emote|death', nm, re.I):
                keep.append([nm] + ev[1:])
        if keep:
            ev_out[clip] = keep
    data['animEvents'] = ev_out
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in vfx.values() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData')
    print(f'정의 {n}개, 애니메이션 이벤트 {sum(len(v) for v in ev_out.values())}개 → {out_path}')
    for v in vfx.values():
        if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData':
            print('  ', v['particleName'], len(v.get('complexEmitterDefinitionData', [])), 'skin5' if v.get('fromSkin5') else ('hand' if v.get('handAuthored') else 'orig'))


if __name__ == '__main__':
    if len(sys.argv) != 5:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
