#!/usr/bin/env python3
"""169차: 럭스 이펙트 데이터 만들기 - 원작 이름표·원작 텍스처로 손으로 쓴 정의.

럭스 skin0.bin에는 원작 정의(VfxSystemDefinitionData)가 하나도 없다. 이름표(mResourceResolver)만 있고 정의는 여러 스킨 공용 bin에 있는데,
CommunityDragon 내려받기 목록에 없다(이즈리얼 162차·모데카이저 164차와 같다). 그래서 원작 이름표(Lux_Base_Q_mis 등)·원작 텍스처
(characters/lux/skins/base/particles)·애니메이션 이벤트(Spell1 → Lux_Q_cas, 지팡이 끝 뼈)는 그대로 쓰고, 크기·색·시간·움직임은
공식 스킬 영상(ability_0099_P1·Q1·W1·E1·R1)을 보고 손으로 쓴다(정의마다 handAuthored 표시).
E 테두리만은 원작 메시 이름(Lux_Base_E_Indicator.scb - 벡스 E 원작 정의가 같은 메시·텍스처를 쓴다)을 쓴다(근사 고리: src/vfx/lol_vfx_meshes.js).

사용법: python3 tools/lux_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/lux_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/lux/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/lux/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402 - 같은 형식의 값 만들기 도우미

ez.TEX = 'ASSETS/Characters/Lux/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash
MESH = 'ASSETS/Characters/Lux/Skins/Base/Particles/'

# 공식 영상에서 뽑은 색(럭스는 흰빛·금빛에 무지개 반짝이)
WHITE = [1.0, 0.98, 0.92]
GOLD = [1.0, 0.82, 0.42]
GOLD_W = [1.0, 0.93, 0.7]
ORANGE = [1.0, 0.6, 0.25]
PINK = [1.0, 0.5, 0.85]
PINK_W = [1.0, 0.8, 0.95]
GREEN = [0.55, 1.0, 0.55]
GREEN_W = [0.8, 1.0, 0.8]
CYAN = [0.5, 0.95, 1.0]
BLUE = [0.45, 0.7, 1.0]
VIOLET = [0.75, 0.55, 1.0]
RAINBOW = [PINK, GREEN, CYAN, VIOLET, GOLD]
# 207차 4차: Q 속박 고리의 진한 색(공식 Q1 영상)
QPINK = [1.0, 0.25, 0.85]
QVIOLET = [0.62, 0.3, 1.0]
QGREEN = [0.35, 1.0, 0.45]
QCYAN = [0.3, 0.9, 1.0]


def em(name, texture, **k):
    """ezreal em + 메시(mesh=이름)."""
    mesh = k.pop('mesh', None)
    e = ez.em(name, texture, **k)
    if mesh:
        e['primitive'] = {'mMesh': {'mSimpleMeshName': MESH + mesh + '.scb', '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
    return e


def gquad(name, texture, hw, hl, **k):
    """바닥에 눕힌 판: 반폭 hw, 반길이 hl(시스템 앞 방향으로 길다)."""
    k.setdefault('rot', [90, 0, 0])
    return em(name, texture, prim='quad', size=[hw, hl, hw], nonuniform=True, local=True, ground=True, **k)


def fquad(name, texture, hw, hl, z=None, x=0, y=4, **k):
    """바닥에 눕힌 긴 판(R 섬광·예고선): 텍스처 가로(u)가 폭 방향이 되게 눕힌다(rot [90,0,90] - 판의 X축이 시스템 앞).
    gquad(rot [90,0,0])는 텍스처 가로가 길이 방향이라 폭 방향으로 흐려지는 기둥 텍스처가 길이 방향으로 흐려졌다(1차 녹화: 앞 절반이 안 보임)."""
    return em(name, texture, prim='quad', size=[hl, hw, hl], nonuniform=True, rot=[90, 0, 90], local=True, ground=True,
              pos=[x, y, hl if z is None else z], **k)


def hring(name, texture, r, y, **k):
    """공중에 수평으로 눕힌 판(머리 높이 고리 등)."""
    return em(name, texture, prim='quad', size=[r, r, r], rot=[90, 0, 0], local=True, pos=[0, y, 0], **k)


def motes(prefix, n, life, size, sphere, speed=0, pos=None, texture='Lux_Base_E_Mote', single=False, up=0.0, colors=RAINBOW, a=1.0, lifetime=None):
    """무지개 반짝이: 색마다 에미터 하나(원작은 색 텍스처로 입자마다 색을 고르지만 이 엔진 형식으로는 색별 에미터가 간단하다)."""
    out = []
    for i, rgb in enumerate(colors):
        k = dict(single=single, rate=n, life=life, life_rnd=[0.6, 1.2], size=[size, size, size], size_rnd=[[0.5, 1.3], None, None],
                 sphere=sphere, color=fade(rgb, a, 0.1, 0.5))
        if lifetime is not None:  # 212차: 내보내기를 멈출 시각 - 없으면 시스템을 끌 때까지 계속 나온다(끄지 않는 이펙트는 영원히 남았다)
            k['lifetime'] = lifetime
        if speed:
            k['vel'] = [speed, 0, 0]
            k['vel_rnd'] = [[-1.0, 1.0], [-1.0, 1.0], [-1.0, 1.0]]
            k['drag'] = [2, 2, 2]
        if up:
            k['accel'] = [0, up, 0]
        if pos:
            k['pos'] = pos
        out.append(em('%s%d' % (prefix, i), texture, **k))
    return out


def burst(prefix, n, speed, size, life=0.5, pos=None, texture='Lux_Base_E_Small_Mote', colors=RAINBOW):
    """사방으로 튀는 반짝이(한 번)."""
    out = []
    for i, rgb in enumerate(colors):
        k = dict(rate=n, life=life, life_rnd=[0.6, 1.2], size=[size, size, size], size_rnd=[[0.5, 1.3], None, None], sphere=10,
                 vel=[speed, speed, speed], vel_rnd=[[-1.0, 1.0], [-0.3, 1.0], [-1.0, 1.0]], drag=[3, 3, 3], color=fade(rgb, 1, 0.05, 0.4))
        if pos:
            k['pos'] = pos
        out.append(em('%s%d' % (prefix, i), texture, **k))
    return out


def cycle(a, keys=None):
    """무지개로 도는 색(Q 속박 고리 - 공식 영상에서 분홍·초록·하늘색으로 바뀐다)."""
    seq = keys or [PINK, GREEN, CYAN, PINK, GREEN, CYAN, PINK]
    n = len(seq) - 1
    pts = [(0, seq[0] + [0])] + [(0.04 + 0.88 * i / n, rgb + [a]) for i, rgb in enumerate(seq)] + [(1, seq[-1] + [0])]
    return COL(pts)


def system(name, emitters):
    path = 'Characters/Lux/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타 ----------
    # 탄(공식 P1 영상): 작은 흰빛·분홍 별이 반짝이를 흘리며 날아간다
    add('Lux_Base_BA_mis', [
        # 4차(맵을 켠 녹화와 공식 P1 대조): 공식 탄은 보랏빛 별 - 1차는 작은 흰 점이라 거의 안 보였다
        em('Core', 'Lux_Base_Q_Spark', life=5, size=[50, 50, 50], bind=1, linger=0.05, color=COL([(0, WHITE + [1]), (1, WHITE + [1])])),
        em('Glow', 'Lux_Base_Soft-Glow', life=5, size=[75, 75, 75], bind=1, linger=0.05, color=COL([(0, QVIOLET + [0.9]), (1, QVIOLET + [0.9])])),
        em('Flare', 'Lux_Base_E_Flare', life=5, size=[35, 35, 35], bind=1, linger=0.05, spin=[400, 0, 0], color=COL([(0, WHITE + [0.9]), (1, WHITE + [0.9])])),
    ] + motes('Mote', 18, 0.3, 6, 8, colors=[PINK, CYAN, GREEN]))
    add('Lux_Base_BA_tar', [
        em('Flash', 'Lux_Base_HitEffect', life=0.2, size=[60, 60, 60], pos=[0, 90, 0], color=flash(WHITE)),
        em('Glow', 'Lux_Base_Soft-Glow', life=0.3, size=[90, 90, 90], pos=[0, 90, 0], color=flash(QVIOLET, 0.9)),
    ] + burst('Bit', 2, 160, 6, pos=[0, 90, 0], colors=[PINK, CYAN]))
    add('Lux_Base_BA_tar_crit', [
        em('Flash', 'Lux_Base_HitEffect', life=0.25, size=[95, 95, 95], pos=[0, 90, 0], color=flash(WHITE)),
        em('Glow', 'Lux_Base_Soft-Glow', life=0.3, size=[85, 85, 85], pos=[0, 90, 0], color=flash(GOLD_W, 0.9)),
        em('Star', 'Lux_Base_StarFilter_01', life=0.3, size=[80, 80, 80], pos=[0, 90, 0], spin=[90, 0, 0], color=flash(WHITE)),
    ] + burst('Bit', 3, 240, 7, pos=[0, 90, 0]))

    # ---------- 패시브 광채 ----------
    # 표식(공식 P1 영상): 대상 머리 위에 작은 무지개 별이 천천히 돈다. 표식이 끝나거나 터지면 끈다(수명 60초)
    add('Lux_Base_P_debuff', [
        em('Star', 'Lux_Base_StarFilter_01', life=60, size=[48, 48, 48], pos=[0, 215, 0], spin=[60, 0, 0], linger=0.2, bind=1,
           color=COL([(0, WHITE + [0]), (0.003, WHITE + [1]), (1, WHITE + [1])])),
        em('Core', 'Lux_Base_W_Star_Flash', life=60, size=[30, 30, 30], pos=[0, 215, 0], linger=0.2, bind=1, color=COL([(0, WHITE + [0]), (0.003, WHITE + [0.9]), (1, WHITE + [0.9])])),
        em('Glow', 'Lux_Base_Soft-Glow', life=60, size=[50, 50, 50], pos=[0, 215, 0], linger=0.2, bind=1, color=COL([(0, GOLD_W + [0]), (0.003, GOLD_W + [0.35]), (1, GOLD_W + [0.35])])),
    ] + motes('Mote', 4, 0.6, 5, 30, pos=[0, 200, 0], colors=[PINK, GREEN, CYAN], a=0.8))
    # 터뜨림(평타·R): 대상에 흰빛 섬광과 무지개 별, 반짝이
    add('Lux_Base_P_tar', [
        em('Flash', 'Lux_Base_HitEffect', life=0.3, size=[120, 120, 120], pos=[0, 100, 0], color=flash(WHITE)),
        em('Glow', 'Lux_Base_Soft-Glow', life=0.35, size=[120, 120, 120], pos=[0, 100, 0], color=flash(GOLD_W, 0.9)),
        em('Star', 'Lux_Base_StarFilter_01', life=0.4, size=[130, 130, 130], pos=[0, 100, 0], spin=[120, 0, 0],
           scale=[(0, [0.5] * 3), (1, [1.2] * 3)], color=flash(WHITE)),
        em('Ray', 'Lux_Base_P_RainbowRay', life=0.35, size=[90, 120, 90], nonuniform=True, pos=[0, 150, 0], color=flash(WHITE, 0.8)),
    ] + burst('Bit', 3, 300, 8, pos=[0, 100, 0]))

    # ---------- Q 빛의 속박 ----------
    # 시전(애니메이션 이벤트 Spell1 → Lux_Q_cas, 지팡이 끝 뼈): 지팡이 끝에 무지개 고리가 잠깐 번진다(공식 Q1 영상 0~0.25초)
    add('Lux_Base_Q_cas', [
        # 2차: 공식은 럭스 키만 한 고리(1차 60 → 110)
        em('Prism', 'Lux_Base_W_Prism', life=0.4, size=[110, 110, 110], bind=1, scale=[(0, [0.5] * 3), (0.4, [1] * 3), (1, [1.15] * 3)], color=fade(WHITE, 1, 0.1, 0.5)),
        em('Glow', 'Lux_Base_Soft-Glow', life=0.3, size=[80, 80, 80], bind=1, color=flash(GOLD_W, 0.9)),
        em('Star', 'Lux_Base_StarFilter_01', life=0.35, size=[100, 100, 100], bind=1, spin=[200, 0, 0], color=flash(WHITE)),
    ])
    # 탄(공식 Q1 영상): 밝은 흰빛·금빛 별 머리에 무지개 반짝이가 꼬리처럼 남는다
    add('Lux_Base_Q_mis', [
        # 2차: 1차는 흰 공처럼 보였다 - 빛 번짐을 줄이고 별 빛살(StarFilter 무지개 별)을 키운다
        em('Core', 'Lux_Base_HitEffect', life=5, size=[60, 60, 60], bind=1, linger=0.05, spin=[300, 0, 0], color=COL([(0, WHITE + [1]), (1, WHITE + [1])])),
        em('Glow', 'Lux_Base_Soft-Glow', life=5, size=[50, 50, 50], bind=1, linger=0.05, color=COL([(0, GOLD + [0.55]), (1, GOLD + [0.55])])),
        em('Flare', 'Lux_Base_StarFilter_01', life=5, size=[75, 75, 75], bind=1, linger=0.05, spin=[180, 0, 0], color=COL([(0, WHITE + [1]), (1, WHITE + [1])])),
        em('Trail', 'Lux_Base_Q_Trail', single=False, rate=60, life=0.25, size=[30, 30, 30], prim='ctrail', cutoff=260, tile=260, linger=0.25,
           color=COL([(0, GOLD_W + [0.8]), (1, PINK + [0])])),
    ] + motes('Mote', 50, 0.55, 15, 30, speed=40))
    # 속박(공식 Q1 영상 0.5~2.5초): 머리 높이와 발밑에 고리가 두 겹(반지름 약 90), 색이 분홍·초록·하늘색으로 돌고 안에 세로 빛줄기.
    #   수명 2초 = 속박 시간(럭스 Q rootDurationSec). 처음에 흰빛 섬광.
    # 2차: 공식(zQ1·zQ2)은 맞는 순간 대상을 감싸는 금빛·무지개 원통(Q_Buf_Cylinder)이 0.4초 번쩍이고, 그 뒤 고리 두 겹(발밑·머리 위,
    #   반지름 약 120)과 그 사이 무지개 세로 빛줄기가 남는다. 1차의 Q_Tar_Cap은 텍스처 알파가 낮아(최대 46) 고리가 거의 안 보여
    #   알파가 높은 W_Glow_Outer 고리 + 무지개 W_Prism 고리로 바꿨다.
    streaks = []
    for i, rgb in enumerate([PINK, GREEN, CYAN, GOLD_W, VIOLET]):
        # 3차: 끝이 딱 잘린 막대처럼 보여(Beam_Core_Mult) 위아래가 흐려지는 Width_Indicator_1로, 더 가늘고 짧고 많이
        streaks.append(em('Streak%d' % i, 'Lux_Base_R_Width_Indicator_1', single=False, rate=14, lifetime=1.85, life=0.4, life_rnd=[0.6, 1.2],
                          size=[6, 40, 6], size_rnd=[None, [0.6, 1.3], None], nonuniform=True, cyl=[100, 170], pos=[0, 15, 0], bind=1,
                          color=fade(rgb, 0.9, 0.2, 0.6)))
    add('Lux_Base_Q_tar', [
        em('Flash', 'Lux_Base_HitEffect', life=0.3, size=[130, 130, 130], pos=[0, 100, 0], color=flash(WHITE)),
        em('Capsule', 'Lux_Base_Q_Buf_Cylinder', life=0.45, size=[115, 150, 115], nonuniform=True, pos=[0, 110, 0], bind=1, color=fade(GOLD_W, 0.8, 0.05, 0.4)),
        em('CapsuleGlow', 'Lux_Base_Soft-Glow', life=0.45, size=[130, 170, 130], nonuniform=True, pos=[0, 110, 0], bind=1, color=fade(GOLD_W, 0.4, 0.05, 0.4)),
        # 3차: 공식 고리는 선명하다 - 무지개 W_Prism을 진하게, 번지는 W_Glow_Outer는 옅게
        # 4차(맵을 켠 녹화와 공식 Q1 대조): 공식 고리는 진한 분홍·보라 / 초록·하늘색이고 금빛이 거의 없다 - 색 고리를 진하게, 무지개(금빛 섞임) 고리는 옅게
        hring('RingLow', 'Lux_Base_W_Glow_Outer', 125, 6, life=2.0, bind=1, color=cycle(1.0, [QPINK, QVIOLET, QPINK, QVIOLET, QPINK, QVIOLET, QPINK])),
        hring('RingLow2', 'Lux_Base_W_Glow_Outer', 112, 6, life=2.0, bind=1, color=cycle(0.8, [QVIOLET, QPINK, QVIOLET, QPINK, QVIOLET, QPINK, QVIOLET])),
        hring('RingLowPrism', 'Lux_Base_W_Prism', 118, 6, life=2.0, bind=1, color=fade(PINK_W, 0.45, 0.05, 0.85)),
        hring('RingHigh', 'Lux_Base_W_Glow_Outer', 120, 200, life=2.0, bind=1, color=cycle(1.0, [QGREEN, QCYAN, QGREEN, QCYAN, QGREEN, QCYAN, QGREEN])),
        hring('RingHigh2', 'Lux_Base_W_Glow_Outer', 108, 200, life=2.0, bind=1, color=cycle(0.8, [QCYAN, QGREEN, QCYAN, QGREEN, QCYAN, QGREEN, QCYAN])),
        hring('RingHighPrism', 'Lux_Base_W_Prism', 113, 200, life=2.0, bind=1, color=fade(GREEN_W, 0.45, 0.05, 0.85)),
        em('Body', 'Lux_Base_Soft-Glow', life=2.0, size=[100, 130, 100], nonuniform=True, pos=[0, 100, 0], bind=1, color=fade(PINK_W, 0.2, 0.05, 0.8)),
    ] + streaks + motes('Mote', 6, 0.6, 9, 90, pos=[0, 100, 0], up=60, lifetime=1.85))

    # ---------- W 프리즘 보호막 ----------
    # 지팡이(공식 W1 영상): 흰 반짝이 구 둘이 초록 꼬리를 끌며 갔다가 돌아온다
    wand = [
        # 4차(맵을 켠 녹화와 공식 W1 대조): 공식 지팡이는 크고 밝은 흰 구 둘(약 70 떨어짐)과 굵은 연두 꼬리 - 1차는 작고 흐렸다
        em('Core', 'Lux_Base_W_Star_Flash', life=5, size=[75, 75, 75], bind=1, linger=0.05, spin=[500, 0, 0], color=COL([(0, WHITE + [1]), (1, WHITE + [1])])),
        em('Core2', 'Lux_Base_W_Star_Flash', life=5, size=[60, 60, 60], bind=1, linger=0.05, pos=[0, 0, -70], spin=[-400, 0, 0], color=COL([(0, WHITE + [1]), (1, WHITE + [1])])),
        em('Glow', 'Lux_Base_W_Glow', life=5, size=[80, 80, 80], bind=1, linger=0.05, color=COL([(0, CYAN + [1]), (1, CYAN + [1])])),
        em('Glow2', 'Lux_Base_Soft-Glow', life=5, size=[70, 70, 70], bind=1, linger=0.05, pos=[0, 0, -70], color=COL([(0, GREEN_W + [0.8]), (1, GREEN_W + [0.8])])),
        em('Trail', 'Lux_Base_Q_Trail', single=False, rate=60, life=0.45, size=[40, 40, 40], prim='ctrail', cutoff=450, tile=450, linger=0.45,
           color=COL([(0, WHITE + [1]), (0.3, GREEN_W + [0.9]), (1, GREEN + [0])])),
    ] + motes('Mote', 45, 0.55, 9, 25, colors=[GREEN, CYAN, GREEN_W, PINK])
    add('Lux_Base_W_mis', wand)
    add('Lux_Base_W_mis_return', wand)
    # 보호막(공식 W1 영상): 처음 0.4초 무지개 거품(크게 번쩍)이 몸을 감싸고, 그 뒤 금빛 테두리 거품이 2.5초 남는다
    add('Lux_Base_W_tar_shield', [
        em('Flash', 'Lux_Base_W_Flash', life=0.3, size=[144, 144, 144], bind=1, pos=[0, 100, 0], color=flash(WHITE, 0.8)),
        em('Prism', 'Lux_Base_W_Prism', life=0.7, size=[138, 138, 138], bind=1, pos=[0, 100, 0], scale=[(0, [0.7] * 3), (0.3, [1] * 3), (1, [1] * 3)],
           color=COL([(0, WHITE + [0]), (0.08, WHITE + [1]), (0.5, WHITE + [0.7]), (1, WHITE + [0])])),
        # 4차(공식 W1 0.5초): 처음 0.6초는 진한 무지개 거품(분홍·초록·하늘)이 금빛 테두리보다 앞선다 - 금빛은 그 뒤에 차오른다
        em('RainbowFill', 'Lux_Base_W_BW_Shield_2D', life=0.8, size=[130, 130, 130], bind=1, pos=[0, 100, 0],
           color=COL([(0, PINK_W + [0]), (0.06, QPINK + [0.75]), (0.35, QGREEN + [0.65]), (0.65, QCYAN + [0.5]), (1, PINK + [0])])),
        em('RainbowRim', 'Lux_Base_W_Glow_Outer', life=0.8, size=[138, 138, 138], bind=1, pos=[0, 100, 0],
           color=COL([(0, QPINK + [0]), (0.06, QPINK + [0.9]), (0.35, QGREEN + [0.9]), (0.65, QCYAN + [0.8]), (1, QPINK + [0])])),
        em('Bubble', 'Lux_Base_W_BW_Shield_2D', life=2.5, size=[120, 120, 120], bind=1, pos=[0, 100, 0],
           color=COL([(0, GOLD_W + [0]), (0.2, GOLD_W + [0.1]), (0.32, GOLD_W + [0.4]), (0.85, GOLD_W + [0.4]), (1, GOLD_W + [0])])),
        em('Rim', 'Lux_Base_W_Glow_Outer', life=2.5, size=[134, 134, 134], bind=1, pos=[0, 100, 0],
           color=COL([(0, GOLD + [0]), (0.2, GOLD + [0.2]), (0.32, GOLD + [0.85]), (0.85, GOLD + [0.8]), (1, GOLD + [0])])),
    ] + motes('Mote', 6, 0.7, 6, 80, pos=[0, 100, 0], colors=[GOLD_W, GREEN, PINK], a=0.8))

    # ---------- E 광휘의 특이점 ----------
    # 탄(공식 E1 영상): 작은 흰 별
    add('Lux_Base_E_mis', [
        em('Core', 'Lux_Base_E_Flare', life=5, size=[60, 60, 60], bind=1, linger=0.05, spin=[300, 0, 0], color=COL([(0, WHITE + [1]), (1, WHITE + [1])])),
        em('Glow', 'Lux_Base_Soft-Glow', life=5, size=[60, 60, 60], bind=1, linger=0.05, color=COL([(0, GOLD_W + [0.75]), (1, GOLD_W + [0.75])])),
        em('Trail', 'Lux_Base_Q_Trail', single=False, rate=60, life=0.25, size=[18, 18, 18], prim='ctrail', cutoff=200, tile=200, linger=0.25,
           color=COL([(0, WHITE + [0.7]), (1, PINK + [0])])),
    ] + motes('Mote', 20, 0.35, 7, 12, colors=[PINK, CYAN, GREEN]))

    # 영역(공식 E1 영상): 얇은 파란 테두리(반지름 310 - 원작 E_Indicator 메시·indicator_blue 텍스처), 안에 흰빛·연두빛이 소용돌이치고
    #   반짝이가 피어오른다. 터질 때까지(최대 5초) - 수명 60초, 터지면 끈다.
    def zone(ring_tex):
        hold = lambda rgb, a: COL([(0, rgb + [0]), (0.004, rgb + [a]), (1, rgb + [a])])  # noqa: E731
        return [
            em('Ring', ring_tex, mesh='Lux_Base_E_Indicator', blend=4, life=60, size=[20.1, 20.1, 20.1], ground=True, linger=0.15,
               scale=[(0, [0.3] * 3), (0.002, [1] * 3), (1, [1] * 3)], color=hold([1, 1, 1], 1.0)),
            # 4차(맵을 켠 녹화와 공식 E1 대조): 공식은 테두리 가까이까지 연두빛 노란빛이 차 있다 - 1차는 가운데만 밝았다
            gquad('Glow', 'Lux_Base_Soft-Glow', 330, 330, life=60, linger=0.15, color=hold([0.85, 1.0, 0.6], 0.42)),
            gquad('Fill', 'Lux_Base_E_Glow', 300, 300, life=60, linger=0.15, color=hold([0.8, 1.0, 0.55], 0.16)),
            # 2차: 공식은 소용돌이가 돈다(1차는 멈춘 동심원) - 판을 돌리고 연두빛을 조금 진하게
            # 3차: 2차는 판 가장자리가 또렷한 초록 원판이 됐다(텍스처가 불투명 원판) - 아주 옅게
            gquad('Swirl', 'Lux_Base_Ring_00_Erosion', 290, 290, life=60, linger=0.15, spin=[0, 0, 40], color=hold(GREEN, 0.16)),
            gquad('Swirl2', 'Lux_Base_Ring_00_Erosion', 220, 220, life=60, linger=0.15, rot=[90, 0, 60], spin=[0, 0, -70], color=hold(GREEN_W, 0.12)),
            gquad('Inner', 'Lux_Base_E_Glow', 170, 170, life=60, linger=0.15, color=hold(WHITE, 0.35)),
            em('Core', 'Lux_Base_E_Flare', life=60, size=[55, 55, 55], pos=[0, 40, 0], spin=[40, 0, 0], linger=0.15, color=hold(WHITE, 0.9)),
            em('CoreGlow', 'Lux_Base_Soft-Glow', life=60, size=[70, 70, 70], pos=[0, 40, 0], linger=0.15, color=hold(GOLD_W, 0.5)),
        ] + motes('Mote', 14, 1.0, 9, 260, pos=[0, 20, 0], up=60, texture='Lux_Base_E_Mote', colors=[WHITE, GREEN_W, PINK_W], a=0.8)
    add('Lux_Base_E_tar_aoe_green', zone('Lux_Base_E_Indicator_blue'))
    add('Lux_Base_E_tar_aoe_red', zone('Lux_Base_E_Indicator_red'))
    # 폭발(공식 E1 영상): 흰빛·노란 원판이 번쩍(0.1초) → 분홍 가운데에 흰 꽃잎 조각이 사방으로 튄다
    add('Lux_Base_E_tar_nova', [
        # 2차: 1차는 흰 덩어리였다 - 공식처럼 흰빛은 짧게(0.12초), 분홍 가운데·흰 꽃잎을 진하게
        em('Flash', 'Lux_Base_Soft-Glow', life=0.15, size=[320, 320, 320], pos=[0, 60, 0], color=flash(GOLD_W, 0.9)),
        em('FlashCore', 'Lux_Base_HitEffect', life=0.12, size=[220, 220, 220], pos=[0, 60, 0], color=flash(WHITE, 0.9)),
        em('Nova', 'Lux_Base_E_Flash', life=0.55, size=[260, 260, 260], pos=[0, 60, 0], scale=[(0, [0.6] * 3), (1, [1.2] * 3)], color=fade(PINK, 1, 0.1, 0.4)),
        em('PinkGlow', 'Lux_Base_Soft-Glow', life=0.5, size=[230, 230, 230], pos=[0, 50, 0], color=fade(PINK, 0.8, 0.15, 0.4)),
        gquad('Petals', 'Lux_Base_E_Flame_Ring', 330, 330, life=0.5, scale=[(0, [0.5] * 3), (0.4, [1] * 3), (1, [1.15] * 3)], color=fade(WHITE, 1, 0.08, 0.45)),
        gquad('Petals2', 'Lux_Base_E_Flame_Ring', 300, 300, life=0.5, rot=[90, 0, 45], scale=[(0, [0.4] * 3), (0.4, [0.9] * 3), (1, [1.1] * 3)], color=fade(PINK_W, 1, 0.08, 0.45)),
        gquad('Ground', 'Lux_Base_E_Circle_Normal', 330, 330, life=0.4, scale=[(0, [0.6] * 3), (1, [1.1] * 3)], color=flash(WHITE, 0.8)),
        em('Shards', 'Lux_Base_Light_Sparks', rate=16, life=0.45, life_rnd=[0.6, 1.0], size=[40, 40, 40], size_rnd=[[0.6, 1.2], None, None], sphere=60,
           pos=[0, 40, 0], vel=[700, 0, 700], vel_rnd=[[-1.0, 1.0], None, [-1.0, 1.0]], drag=[3, 3, 3], dir=True, color=fade(WHITE, 1, 0.05, 0.4)),
    ] + burst('Bit', 6, 550, 10, pos=[0, 40, 0]))
    add('Lux_Base_E_tar_hit', [
        em('Flash', 'Lux_Base_HitEffect', life=0.25, size=[90, 90, 90], pos=[0, 90, 0], color=flash(PINK_W)),
        em('Glow', 'Lux_Base_Soft-Glow', life=0.3, size=[80, 80, 80], pos=[0, 90, 0], color=flash(PINK, 0.8)),
    ])

    # ---------- R 최후의 섬광 ----------
    # 시전(1초, 지팡이 끝): 고리 빛이 모이며 밝아진다(공식 R1 영상 0~1초)
    add('Lux_Base_R_cas', [
        em('Glow', 'Lux_Base_R_Glow', life=1.0, size=[90, 90, 90], bind=1, scale=[(0, [0.4] * 3), (0.85, [1] * 3), (1, [1.3] * 3)], color=fade(GOLD_W, 1, 0.2, 0.9)),
        em('Prism', 'Lux_Base_W_Prism', life=1.0, size=[75, 75, 75], bind=1, spin=[90, 0, 0], scale=[(0, [1.5] * 3), (0.9, [0.6] * 3), (1, [1.4] * 3)], color=fade(WHITE, 0.9, 0.15, 0.9)),
        em('Star', 'Lux_Base_StarFilter_01', life=1.0, size=[80, 80, 80], bind=1, spin=[150, 0, 0], scale=[(0, [0.3] * 3), (1, [1.1] * 3)], color=fade(WHITE, 1, 0.3, 0.9)),
        em('Gather', 'Lux_Base_R_Mote', single=False, rate=40, lifetime=0.9, life=0.35, size=[10, 10, 10], sphere=120, color=fade(GOLD_W, 1, 0.2, 0.6),
           vel=[0, 0, 0]),
    ])
    # 예고(시전 1초 동안, 바닥): 가운데 얇은 주황 선 + 양옆 연두 선(폭 200). 점점 밝은 노란 연두 → 분홍빛 흰색이 된다.
    #   원작 이름 R_mis_beam_middle에 붙였다(원작에서 이 이름이 무엇을 그리는지는 정의가 공개되지 않아 모른다)
    L = 1700  # 사거리 3400의 절반
    # 2차: 1차 선이 너무 굵고 진했다 - 공식(zR1)은 양옆이 아주 가는 옅은 연두 선, 가운데는 주황 선이 점점 굵은 노란 연두 빛 → 끝에 분홍빛 흰색
    side = COL([(0, GREEN + [0]), (0.15, GREEN + [0.35]), (0.8, GREEN_W + [0.5]), (1, GREEN_W + [0])])
    add('Lux_Base_R_mis_beam_middle', [
        fquad('Center', 'Lux_Base_R_Beam_Core_Mult', 3.5, L, life=1.08, color=COL([(0, ORANGE + [0]), (0.15, ORANGE + [0.9]), (0.55, [1.0, 0.9, 0.3, 1]), (0.85, PINK_W + [1]), (1, WHITE + [0.6])])),
        fquad('SideL', 'Lux_Base_R_Beam_Core_Mult', 2, L, x=-100, life=1.0, color=side),
        fquad('SideR', 'Lux_Base_R_Beam_Core_Mult', 2, L, x=100, life=1.0, color=side),
        fquad('Grow', 'Lux_Base_R_RedBeam_Mask', 45, L, y=5, life=1.0, scale=[(0, [1, 0.2, 1]), (0.5, [1, 0.7, 1]), (1, [1, 1, 1])],
              color=COL([(0, GOLD + [0]), (0.3, [0.85, 1.0, 0.35, 0.35]), (0.65, [0.85, 1.0, 0.35, 0.6]), (0.9, PINK_W + [0.6]), (1, PINK_W + [0.3])])),
        fquad('Haze', 'Lux_Base_R_Width_Indicator_1', 110, L, y=3, life=1.0, color=COL([(0, GOLD + [0]), (0.5, GOLD + [0.06]), (0.95, GOLD_W + [0.2]), (1, GOLD_W + [0])])),
    ])
    # 섬광(공식 R1 영상 1.15~1.45초): 처음 아주 넓은 노란 흰빛 기둥(폭 약 300)이 번쩍 → 좁은 금빛 기둥이 0.4초 남으며 흐려진다, 무지개 반짝이
    # 2차: 공식(zR1) 순서 - 분홍빛 흰 기둥(폭 약 200)이 번쩍 → 아주 넓은 노란 빛(폭 약 400)과 가운데 선 → 좁은 노란 기둥이 흐려지며 무지개 반짝이
    sparkles = []
    for i, z in enumerate((300, 900, 1500, 2100, 2700, 3200)):
        sparkles += motes('Spark%d_' % i, 10, 0.5, 10, 110, pos=[0, 60, z], speed=120, colors=[PINK, GREEN, CYAN, GOLD_W], lifetime=0.6)
    # 3차(207차, 공식 R1 영상 10fps): 흰 섬광 → 아주 짧은 빨간 기둥(약 0.15초, 가운데 흰 선) → 넓은 노란 흰빛 기둥 → 노란 빛이 0.4초쯤 남으며 흐려진다.
    #   예전엔 빨간 단계가 없었고 노란 기둥이 0.5초 만에 사라졌다.
    RED = [1.0, 0.18, 0.15]
    add('Lux_Base_R_mis_beam', [
        fquad('Blast', 'Lux_Base_R_LazurBeam04', 110, L, y=44, life=0.12, color=COL([(0, PINK_W + [1]), (0.5, WHITE + [0.9]), (1, WHITE + [0])])),
        fquad('Red', 'Lux_Base_R_LazurBeam01', 80, L, y=45, life=0.36, color=COL([(0, RED + [0]), (0.12, RED + [1]), (0.65, RED + [1]), (0.85, [1.0, 0.5, 0.3, 0.5]), (1, RED + [0])])),
        fquad('RedCore', 'Lux_Base_R_LazurBeam04', 14, L, y=49, life=0.36, color=COL([(0, WHITE + [0]), (0.15, WHITE + [0.9]), (0.7, PINK_W + [0.8]), (1, WHITE + [0])])),
        fquad('Wide', 'Lux_Base_R_RedBeam_Mask', 230, L, y=42, life=0.8, color=COL([(0, GOLD_W + [0]), (0.28, GOLD_W + [0]), (0.4, [1.0, 0.97, 0.55, 0.95]), (0.5, [1.0, 0.92, 0.4, 0.55]), (0.8, GOLD + [0.2]), (1, GOLD + [0])])),
        fquad('Main', 'Lux_Base_R_LazurBeam01', 110, L, y=46, life=0.75, color=COL([(0, GOLD_W + [0]), (0.3, GOLD_W + [0]), (0.4, WHITE + [1]), (0.55, [1.0, 0.92, 0.3, 0.7]), (1, GOLD + [0])])),
        fquad('Core', 'Lux_Base_R_LazurBeam04', 28, L, y=48, life=0.7, color=COL([(0, WHITE + [0]), (0.32, WHITE + [0]), (0.42, WHITE + [1]), (0.6, WHITE + [0.6]), (1, GOLD_W + [0])])),
        fquad('Edge', 'Lux_Base_R_LazurBeam02', 120, L, y=47, life=0.7, color=COL([(0, GREEN_W + [0]), (0.3, GREEN_W + [0]), (0.4, GREEN_W + [0.45]), (1, GREEN_W + [0])])),
        em('Muzzle', 'Lux_Base_R_Glow', life=0.4, size=[200, 200, 200], pos=[0, 100, 40], color=flash(WHITE)),
        em('MuzzleStar', 'Lux_Base_StarFilter_01', life=0.4, size=[180, 180, 180], pos=[0, 100, 40], spin=[90, 0, 0], color=flash(WHITE)),
    ] + sparkles)
    # 맞은 대상(공식 R1 영상): 흰 고리가 번지고 금빛 섬광
    add('Lux_Base_R_tar', [
        em('Ring', 'Lux_Base_E_Glow', life=0.4, size=[110, 110, 110], pos=[0, 100, 0], scale=[(0, [0.3] * 3), (1, [1.3] * 3)], color=flash(WHITE)),
        em('Flash', 'Lux_Base_HitEffect', life=0.3, size=[130, 130, 130], pos=[0, 100, 0], color=flash(WHITE)),
        em('Glow', 'Lux_Base_Soft-Glow', life=0.4, size=[140, 140, 140], pos=[0, 100, 0], color=flash(GOLD, 0.9)),
    ] + burst('Bit', 3, 300, 8, pos=[0, 100, 0]))
    return S


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    hand = build()
    for p in hand:
        assert p not in data['vfx'], '원작 정의와 이름이 겹친다: ' + p
    data['vfx'].update(hand)
    # 2×2 칸 텍스처(빛 조각 4장): 입자마다 아무 칸이나
    for v in hand.values():
        for e in v['complexEmitterDefinitionData']:
            if e['texture'].endswith('Lux_Base_Light_Sparks.tex'):
                e.update({'texDiv': [2.0, 2.0], 'numFrames': 4, 'isRandomStartFrame': 1})
    # 애니메이션 이벤트는 원작 이름표 열쇠(Lux_Q_cas)로 적혀 있다 - 이름표(mResourceResolver)로 정의 이름(Lux_Base_Q_cas)으로 바꾼다
    skin = json.load(open(skin_path, encoding='utf8'))
    rmap = {}
    for v in (skin.values() if isinstance(skin, dict) else []):
        if isinstance(v, dict) and isinstance(v.get('resourceMap'), dict):
            rmap.update({k: t.rsplit('/', 1)[-1] for k, t in v['resourceMap'].items()})
    data['animEvents'] = {clip: [[rmap.get(n, n)] + rest for n, *rest in lst] for clip, lst in data.get('animEvents', {}).items()}
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if v.get('__type') == 'VfxSystemDefinitionData')
    print(f'정의 {n}개(원작 {n - len(hand)} + 손으로 쓴 것 {len(hand)}) → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
