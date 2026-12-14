#!/usr/bin/env python3
"""170차: 노틸러스 이펙트 데이터 만들기 - 원작 정의 4개 + 원작 텍스처로 손으로 쓴 정의(164차 모데카이저와 같은 방식).

노틸러스 skin0.bin에 들어 있는 원작 정의(VfxSystemDefinitionData)는 4개뿐이다:
  Q_mis(닻·닻줄·바닥 빛·물보라 꼬리), Q_mis_tar(대상에 박힌 닻과 닻줄), Q_impact_miss(벽에 박힌 닻·흙), W_shield(보호막).
나머지(평타·패시브·Q 적중·W 시전·적중·E 폭발·R 표식·충격파·폭발)는 공개되지 않아, 원작 이름표(mResourceResolver)·원작 텍스처·
애니메이션 이벤트는 그대로 쓰고 크기·색·시간·움직임은 공식 스킬 영상(ability_0111_P1·Q1·W1·E1·R1)을 보고 손으로 쓴다(handAuthored 표시).
원작 메시(.scb)는 공개되지 않았다. 닻은 게임 모델(nautilus.glb)의 닻을 떼어 그리고(nautilus_lol_vfx.js), 보호막 공은 근사 모양이다.

사용법: python3 tools/nautilus_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/nautilus_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/nautilus/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/nautilus/animations/skin0.bin.json
쓰는 텍스처 목록만 보려면: python3 tools/nautilus_vfx_authored.py --textures
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402  같은 형식 도우미(F·V3·C3·COL·fade·flash·em)

ez.TEX = 'ASSETS/Characters/Nautilus/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash
MESH = 'ASSETS/Characters/Nautilus/Skins/Base/Particles/'

# 공식 영상에서 본 색(노틸러스는 청록 바닷물·초록 빛·검은 구덩이)
TEAL = [0.3, 1.0, 0.78]       # W 보호막·E 물기둥
TEAL_W = [0.75, 1.0, 0.92]
GREEN = [0.45, 1.0, 0.5]      # E·R 섬광, 패시브 표적
GREEN_D = [0.12, 0.55, 0.3]
BLUE = [0.25, 0.45, 1.0]      # R 표식 바닥 빛
WATER = [0.7, 0.9, 1.0]       # 평타 물보라
DUST = [0.62, 0.52, 0.38]     # 흙먼지(섞기 1)
DARK = [0.05, 0.08, 0.06]     # 구덩이(섞기 1, 어둡게)
RED = [1.0, 0.18, 0.1]        # W 눈빛
WHITE = [1.0, 1.0, 1.0]

USED = set()


def em(name, texture, **k):
    """ez.em + 노틸러스 전용 값(flipbook frames=(가로, 세로, 장수, 초당)·mesh=모양 이름). 쓴 텍스처를 모은다."""
    mesh = k.pop('mesh', None)
    USED.add(texture)
    e = ez.em(name, texture, **k)
    if 'frames' in k:
        c, r, n, fps = k['frames']
        e['texDiv'] = [float(c), float(r)]
        e['numFrames'] = int(n)
        e['frameRate'] = float(fps)
        if k.get('rand_frame'):
            e['isRandomStartFrame'] = 1
    if mesh:
        e['primitive'] = {'mMesh': {'mSimpleMeshName': MESH + mesh + '.scb', '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
    return e


def gquad(name, texture, hw, **k):
    """바닥에 눕힌 판(반폭 hw)."""
    return em(name, texture, prim='quad', size=[hw] * 3, rot=k.pop('rot', [90, 0, 0]), ground=True, **k)


def hold(rgb, a=1.0):
    return COL([(0, rgb + [a]), (1, rgb + [a])])


def system(name, emitters):
    path = 'Characters/Nautilus/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def sparks(name, rgb, n, speed, size, life=0.45, texture='Nautilus_Base_W_Sharp_Flash_12', up=0.0, delay=None, sphere=10, pos=None):
    k = dict(rate=n, life=life, life_rnd=[0.6, 1.2], size=[size, size, size], size_rnd=[[0.5, 1.2], None, None], sphere=sphere,
             vel=[speed, 0, 0], vel_rnd=[[0.4, 1.0], None, None], drag=[3, 3, 3], color=fade(rgb, 1, 0.05, 0.4))
    if up:
        k['accel'] = [0, up, 0]
    if delay is not None:
        k['delay'] = delay
    if pos:
        k['pos'] = pos
    return em(name, texture, **k)


def splash(name, rgb, n, speed, size, life=0.6, pos=None, a=0.85):
    """물방울(위로 튀었다가 떨어진다)."""
    return em(name, 'Nautilus_Base_BA_Waterbits', rate=n, life=life, life_rnd=[0.7, 1.1], size=[size] * 3, size_rnd=[[0.5, 1.2], None, None], sphere=15,
              pos=pos or [0, 30, 0], vel=[speed * 0.6, speed, 0], vel_rnd=[[0.3, 1.0], [0.6, 1.0], None], accel=[0, -900, 0],
              frames=(2, 2, 4, 0), rand_frame=True, color=fade(rgb, a, 0.05, 0.5))


def geyser(name, h, w, life=0.55, rgb=TEAL_W, a=0.9, delay=None):
    """세로로 솟는 물기둥(아래에서 솟아 위로 늘어난다) - 원작 R_WaterSpike32 텍스처."""
    k = dict(life=life, size=[w, h, w], nonuniform=True, pos=[0, h, 0], scale=[(0, [0.6, 0.2, 0.6]), (0.3, [1, 1, 1]), (1, [0.7, 1.15, 0.7])],
             color=COL([(0, rgb + [0]), (0.1, rgb + [a]), (0.55, rgb + [a * 0.7]), (1, rgb + [0])]))
    if delay is not None:
        k['delay'] = delay
    return em(name, 'Nautilus_Base_R_WaterSpike32', **k)


# W 보호막의 둥근 창(공식 W1 영상: 몸 둘레를 천천히 도는 놋쇠 테두리 창 6개, 안이 청록으로 빛난다). 원작 shields1과 같은 위치·회전 속도.
W_PORTHOLES = [
    em('Portholes', 'Nautilus_Base_W_Porthole', mesh='nautilus_w_portholes', blend=1, life=-1, bind=1, linger=0.15, size=[1, 1, 1], pos=[0, 90, 0],
       spin=[0, -65, 0], color=hold(WHITE)),
    em('PortGlow', 'Nautilus_Base_W_Blue_Green_Light_01', mesh='nautilus_w_portholes_glow', life=-1, bind=1, linger=0.15, size=[1, 1, 1], pos=[0, 90, 0],
       spin=[0, -65, 0], color=hold(TEAL, 1.0)),
]


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타 ----------
    # 휘두름(애니메이션 이벤트 Attack1~4 - 몸 기준 뼈): 공식 영상엔 거의 안 보이는 옅은 물빛 궤적
    for i in range(1, 5):
        add('Nautilus_Base_BA_Trail_%d' % i, [
            em('Swing', 'Nautilus_Base_Trail', mesh='nautilus_ha_swing_%s' % ('l' if i % 2 else 'r'), life=0.22, size=[1, 1, 1],
               color=COL([(0, WATER + [0]), (0.2, WATER + [0.35]), (1, WATER + [0])])),
        ])
    # 적중(공식 P1 영상 평타): 대상 몸에 흰 물빛 섬광과 물방울
    hit = [
        em('Flash', 'Nautilus_Base_BA_Hit_Tar_Sharp', life=0.22, size=[70] * 3, pos=[0, 80, 0], frames=(2, 2, 4, 0), rand_frame=True,
           scale=[(0, [0.6] * 3), (1, [1.2] * 3)], color=flash(WHITE)),
        em('Glow', 'Nautilus_BA_Hit2Ball32_02', life=0.25, size=[75] * 3, pos=[0, 80, 0], color=flash(WATER, 0.7)),
        splash('Drops', WATER, 7, 220, 10, pos=[0, 80, 0]),
    ]
    add('Nautilus_Base_BA_tar_02', hit)
    add('Nautilus_Base_BA_hit_01', hit)
    add('Nautilus_Base_BA_tar_crit_02', hit + [
        em('Big', 'Nautilus_Base_BA_Hit_Blend', life=0.3, size=[110] * 3, pos=[0, 80, 0], color=flash(WATER, 0.8)),
    ])

    # ---------- 패시브 강력한 일격 ----------
    # 내려찍기 궤적(애니메이션 이벤트 Passive)
    add('Nautilus_Base_P_AttackTrail', [
        em('Swing', 'Nautilus_Base_Trail', mesh='nautilus_ha_swing_down', life=0.28, size=[1, 1, 1],
           color=COL([(0, WATER + [0]), (0.2, WATER + [0.45]), (1, WATER + [0])])),
    ])
    # 적중(공식 P1 영상 1.7초): 닻이 땅을 찍어 흙과 물이 튄다
    add('Nautilus_Base_P_imp_01', [
        em('Flash', 'Nautilus_Base_BA_Hit_Tar_Sharp', life=0.25, size=[95] * 3, pos=[0, 70, 0], frames=(2, 2, 4, 0), rand_frame=True, color=flash(WHITE)),
        gquad('Splash', 'Nautilus_Base_P_Splash_Circular', 85, life=0.5, frames=(2, 2, 4, 0), rand_frame=True, scale=[(0, [0.5] * 3), (1, [1.3] * 3)],
              color=fade(WATER, 0.8, 0.05, 0.4)),
        em('Land', 'Nautilus_Base_P_Land_Splash', life=0.45, size=[60, 80, 60], nonuniform=True, pos=[0, 70, 0], frames=(2, 2, 4, 9),
           color=fade(WATER, 0.8, 0.05, 0.5)),
        splash('Drops', WATER, 10, 260, 11),
    ])
    add('Nautilus_Base_P_RavagingStrike_tar_01', S['Characters/Nautilus/Skins/Skin0/Particles/Nautilus_Base_P_imp_01']['complexEmitterDefinitionData'])
    # 속박(대상 발밑): 공식 P1 영상 - 초록 조준경 고리(반경 약 90)가 속박 시간 동안
    add('Nautilus_Base_P_root_02', [
        # 공식 P1 영상: 옅은 청록 저격 조준경(눈금이 앞뒤좌우) - 텍스처 눈금은 대각선이라 45° 돌린다
        gquad('Reticle', 'Nautilus_Base_R_Radar_Indicator_Test_13', 90, life=-1, bind=1, linger=0.25, rot=[90, 0, 45],
              color=hold([0.6, 1.0, 0.85], 0.75)),
        gquad('Glow', 'Nautilus_Base_W_Blue_Green_Light_01', 70, life=-1, bind=1, linger=0.25, color=hold(GREEN_D, 0.3)),
    ])

    # ---------- Q 닻줄 견인 ----------
    # 적에게 박힘(공식 Q1 영상 1.2초): 흙먼지와 물보라, 흰 섬광
    imp = [
        em('Flash', 'Nautilus_Base_BA_Hit_Tar_Sharp', life=0.25, size=[110] * 3, pos=[0, 80, 0], frames=(2, 2, 4, 0), rand_frame=True, color=flash(WHITE)),
        em('Dust', 'Nautilus_Base_R_GroundDust', rate=6, life=0.8, size=[55] * 3, size_rnd=[[0.7, 1.3], None, None], sphere=40, pos=[0, 30, 0],
           vel=[60, 40, 0], vel_rnd=[[0.3, 1], None, None], drag=[2, 2, 2], scale=[(0, [0.6] * 3), (1, [1.5] * 3)], blend=1, color=fade(DUST, 0.4, 0.1, 0.4)),
        em('Clumps', 'Nautilus_Base_Q_Clumps', rate=6, life=0.7, size=[9] * 3, sphere=20, pos=[0, 40, 0], vel=[150, 260, 0], vel_rnd=[[0.4, 1], [0.6, 1], None],
           accel=[0, -1000, 0], frames=(2, 2, 4, 0), rand_frame=True, blend=1, color=hold([1, 1, 1], 1)),
        splash('Drops', WATER, 8, 240, 10, pos=[0, 70, 0]),
    ]
    add('Nautilus_Base_Q_Impact', imp)
    add('Nautilus_Base_Q_imp_01', imp)
    # 끌려온 뒤(대상): 짧은 흙먼지
    add('Nautilus_Base_Q_drag_imp_01', imp[1:3])
    # 끌려가는 동안 발밑 흙먼지 꼬리(노틸러스·대상)
    add('Nautilus_Base_Q_DustTrail_01', [
        em('Dust', 'Nautilus_Base_R_GroundDust', single=False, rate=20, life=0.5, size=[28] * 3, size_rnd=[[0.7, 1.3], None, None], sphere=20, pos=[0, 12, 0],
           vel=[0, 30, 0], scale=[(0, [0.6] * 3), (1, [1.5] * 3)], blend=1, color=fade(DUST, 0.3, 0.1, 0.4)),
    ])

    # ---------- W 타이탄의 분노 ----------
    # 시전(공식 W1 영상 0.7초): 몸 둘레로 청록 물빛이 퍼지고 눈이 붉게 빛난다
    add('Nautilus_Base_W_cas', [
        em('Burst', 'Nautilus_Base_W_Ping_Light_03', life=0.45, size=[150] * 3, pos=[0, 80, 0], bind=1, scale=[(0, [0.5] * 3), (1, [1.3] * 3)], color=flash(TEAL, 0.8)),
        gquad('Ring', 'Nautilus_Base_R_Aqua_Nova_04', 110, life=0.45, bind=1, scale=[(0, [0.4] * 3), (1, [1.4] * 3)], color=flash(TEAL_W, 0.9)),
        em('Mist', 'Nautilus_Base_W_Poof_Storm', rate=8, life=0.6, size=[45] * 3, sphere=70, pos=[0, 70, 0], vel=[60, 30, 0], frames=(2, 2, 4, 0), rand_frame=True,
           color=fade(TEAL, 0.5, 0.1, 0.4)),
    ])
    # 눈빛(머리 뼈): 보호막이 있는 동안 붉은 눈(공식 W1 영상)
    add('Nautilus_Base_W_eyeglow', [
        em('Eye', 'Nautilus_Base_W_EyeLight', life=-1, size=[34] * 3, bind=1, linger=0.2, color=hold(RED, 0.9)),
    ])
    add('Nautilus_Base_W_eyeglow2', S['Characters/Nautilus/Skins/Skin0/Particles/Nautilus_Base_W_eyeglow']['complexEmitterDefinitionData'])
    # W 강화 평타 적중(공식 W1 영상 3.6초): 대상 발밑 초록 조준경 고리가 퍼지고 초록 빛이 터진다
    add('Nautilus_Base_W_proc_01', [
        gquad('Reticle', 'Nautilus_Base_W_Radar_Flash_01', 120, life=0.8, scale=[(0, [0.5] * 3), (0.2, [1] * 3), (1, [1.1] * 3)],
              color=COL([(0, GREEN + [0]), (0.1, GREEN + [1]), (0.6, GREEN + [0.7]), (1, GREEN + [0])])),
        gquad('Pulse', 'Nautilus_Base_R_Aqua_Nova_04', 130, life=0.5, scale=[(0, [0.3] * 3), (1, [1.3] * 3)], color=flash(TEAL_W, 0.8)),
        em('Flash', 'Nautilus_Base_W_Ping_Light_03', life=0.35, size=[110] * 3, pos=[0, 70, 0], color=flash(GREEN, 0.9)),
        sparks('Sparks', TEAL_W, 8, 260, 9, pos=[0, 70, 0]),
    ])
    add('Nautilus_Base_W_AOE_DOT_imp_01', [
        em('Flash', 'Nautilus_Base_W_Ping_Light_03', life=0.3, size=[70] * 3, pos=[0, 70, 0], color=flash(GREEN, 0.8)),
    ])
    # 보호막이 깨지거나 끝남: 청록 물보라
    add('Nautilus_Base_W_deactive', [
        em('Burst', 'Nautilus_Base_W_Ping_Light_03', life=0.35, size=[140] * 3, pos=[0, 90, 0], color=flash(TEAL, 0.7)),
        splash('Drops', TEAL_W, 12, 260, 11, pos=[0, 90, 0]),
    ])

    # ---------- E 역류 ----------
    # 시전(애니메이션 이벤트 Spell3 - 몸 기준 뼈): 발밑에 초록 물결
    add('Nautilus_Base_E_GroundCast', [
        gquad('Ripple', 'Nautilus_Base_R_Aqua_Nova_04', 140, life=0.5, scale=[(0, [0.3] * 3), (1, [1.4] * 3)], color=flash(TEAL_W, 0.8)),
        gquad('Glow', 'Nautilus_Base_W_Blue_Green_Light_01', 200, life=0.7, color=fade(GREEN_D, 0.6, 0.1, 0.5)),
    ])
    add('Nautilus_Base_E_cas', [
        em('Flash', 'Nautilus_Base_E_Impact_Flash', life=0.3, size=[160] * 3, pos=[0, 60, 0], color=flash(GREEN, 0.9)),
    ])
    # 폭발 한 자리(공식 E1 영상): 옅은 섬광 → 검은 구덩이(테두리 초록) + 솟는 흰 물기둥 + 옅은 초록 안개. 파동마다 고리 위 여러 자리에 낸다
    # 204차(공식 E1 영상 1.5~2초와 다시 비교): 섬광·테두리 빛이 진한 형광 초록 공처럼 보였다 - 원작은 검은 구덩이와 흰 물기둥이 주인공이고
    #   초록은 옅은 안개뿐이다. 섬광을 작고 옅게, 테두리 빛을 줄이고, 물기둥을 높였다.
    add('Nautilus_Base_E_impact', [
        em('Flash', 'Nautilus_Base_E_Impact_Flash', life=0.25, size=[60] * 3, pos=[0, 25, 0], color=flash([0.85, 1.0, 0.85], 0.4)),
        em('Core', 'Nautilus_Base_W_Ping_Light_03', life=0.2, size=[35] * 3, pos=[0, 20, 0], color=flash([0.9, 1.0, 0.9], 0.5)),
        gquad('Hole', 'Nautilus_Base_E_Ground_Hole2', 60, blend=1, life=0.9, scale=[(0, [0.5] * 3), (0.15, [1] * 3), (1, [1.05] * 3)],
              color=COL([(0, [1, 1, 1, 0]), (0.1, [1, 1, 1, 0.95]), (0.6, [1, 1, 1, 0.85]), (1, [1, 1, 1, 0])])),
        gquad('Rim', 'Nautilus_Base_E_GroundBurn', 66, life=0.8, color=fade(GREEN, 0.6, 0.08, 0.5)),
        gquad('RimGlow', 'Nautilus_Base_E_Impact_Flash', 64, life=0.5, color=fade(GREEN, 0.3, 0.1, 0.5)),
        gquad('Haze', 'Nautilus_Base_W_Blue_Green_Light_01', 110, life=1.0, color=fade(GREEN_D, 0.4, 0.15, 0.5)),
        geyser('Spike', 150, 40, life=0.65, a=0.85),
        em('Bolts', 'Nautilus_Base_E_Tar_Spikey', rate=3, life=0.4, size=[18, 40, 18], nonuniform=True, sphere=18, pos=[0, 40, 0], frames=(2, 2, 4, 0),
           rand_frame=True, vel=[0, 120, 0], color=fade(TEAL_W, 0.6, 0.05, 0.4)),
        splash('Drops', TEAL_W, 6, 200, 8, pos=[0, 20, 0], a=0.7),
    ])
    add('Nautilus_Base_E_impact_unit_tar', [
        em('Flash', 'Nautilus_Base_E_Impact_Flash', life=0.3, size=[90] * 3, pos=[0, 70, 0], color=flash(GREEN, 0.9)),
    ])
    # 둔화 중(대상): 몸에서 물이 흘러내린다
    add('Nautilus_Base_E_tar_02', [
        em('Drip', 'Nautilus_Base_E_Splash_4x2', single=False, rate=6, life=0.5, size=[16, 26, 16], nonuniform=True, cyl=[30, 80], pos=[0, 40, 0],
           vel=[0, -40, 0], frames=(4, 2, 8, 0), rand_frame=True, color=fade(TEAL, 0.7, 0.1, 0.5)),
    ])

    # ---------- R 폭뢰 ----------
    # 시전(애니메이션 이벤트 Spell4): 닻 끝 초록 빛
    add('Nautilus_Base_R_Cast_Trail', [
        em('Swing', 'Nautilus_Base_Trail', mesh='nautilus_ha_swing_down', life=0.3, size=[1, 1, 1], color=COL([(0, GREEN + [0]), (0.2, GREEN + [0.4]), (1, GREEN + [0])])),
    ])
    add('Nautilus_Base_R_GL_cas_01', [
        em('Flash', 'Nautilus_Base_R_Impact_Flash', life=0.35, size=[120] * 3, pos=[0, 40, 0], color=flash(GREEN, 0.9)),
        gquad('Ring', 'Nautilus_Base_R_Aqua_Nova_04', 120, life=0.4, scale=[(0, [0.3] * 3), (1, [1.3] * 3)], color=flash(TEAL_W, 0.8)),
    ])
    # 표식(대상, 충격파가 닿을 때까지): 공식 R1 영상 - 발밑 파란 빛, 초록 조준경 고리(반경 약 120), 머리 위 작은 조준경
    ind = [
        gquad('Blue', 'Nautilus_Base_W_Blue_Green_Light_01', 85, life=-1, bind=1, linger=0.15, color=hold(BLUE, 1.0)),
        gquad('Reticle', 'Nautilus_Base_R_Radar_Indicator_Test_12', 125, life=-1, bind=1, linger=0.15, scale=[(0, [1.5] * 3), (0.06, [1] * 3), (1, [1] * 3)],
              color=hold([0.7, 0.95, 0.8], 0.7)),  # 171차: 공식 R1 영상의 고리는 옅은 회록색
        gquad('Scan', 'Nautilus_Base_R_Radar_Scan_01', 120, life=-1, bind=1, linger=0.15, spin=[0, 0, 200], color=hold(GREEN, 0.35)),
        # 171차: 머리 위 조준경을 또렷하게(공식 R1 영상 - 청록 십자 조준경이 잘 보인다)
        em('Mark', 'Nautilus_Base_R_Radar_Indicator_Test_13', life=-1, size=[38] * 3, pos=[0, 260, 0], bind=1, linger=0.15, rot=[0, 0, 45],
           color=hold([0.45, 1.0, 0.8], 1.0)),
        em('MarkGlow', 'Nautilus_Base_R_Radar_Flash_02', life=-1, size=[30] * 3, pos=[0, 260, 0], bind=1, linger=0.15, color=hold(GREEN, 0.6)),
    ]
    for n in ('R_target_indicator', 'R_target_indicator_enemy', 'R_target_indicator_Start', 'R_target_indicator_Start_enemy'):
        add('Nautilus_Base_' + n, ind)
    # 충격파 머리(땅속을 달려가는 초록 빛, 공식 R1 영상): 초록 빛 + 작은 물기둥이 계속 솟는다
    add('Nautilus_Base_R_target_indicator_02', [
        em('Glow', 'Nautilus_Base_R_Impact_Flash', life=-1, size=[70] * 3, pos=[0, 20, 0], bind=1, linger=0.1, color=hold(GREEN, 0.9)),
        em('Spikes', 'Nautilus_Base_R_WaterSpike32', single=False, rate=10, life=0.35, size=[14, 60, 14], nonuniform=True, sphere=20, pos=[0, 60, 0],
           color=fade(TEAL_W, 0.8, 0.1, 0.5)),
        em('Dust', 'Nautilus_Base_R_GroundDust', single=False, rate=14, life=0.6, size=[35] * 3, sphere=25, pos=[0, 15, 0], blend=1, color=fade(DARK, 0.5, 0.1, 0.4)),
    ])
    add('Nautilus_Base_R_target_indicator_02_enemy', S['Characters/Nautilus/Skins/Skin0/Particles/Nautilus_Base_R_target_indicator_02']['complexEmitterDefinitionData'])
    # 지나가는 길의 폭발(0.264초마다): 검은 구덩이 + 물기둥 + 초록 섬광
    add('Nautilus_Base_R_sequence_impact', [
        gquad('Hole', 'Nautilus_Base_E_Ground_Hole2', 80, blend=1, life=1.0, color=COL([(0, [1, 1, 1, 0]), (0.1, [1, 1, 1, 0.9]), (0.6, [1, 1, 1, 0.7]), (1, [1, 1, 1, 0])])),
        em('Flash', 'Nautilus_Base_R_Impact_Flash', life=0.35, size=[100] * 3, pos=[0, 30, 0], color=flash(GREEN, 0.9)),
        geyser('Spike', 110, 22, life=0.6),
        splash('Drops', TEAL_W, 6, 220, 9, a=0.7),
    ])
    add('Nautilus_Base_R_sequence_impact_02', S['Characters/Nautilus/Skins/Skin0/Particles/Nautilus_Base_R_sequence_impact']['complexEmitterDefinitionData'])
    # 대상 폭발(공식 R1 영상 2.3초): 큰 초록 섬광 공, 검은 구덩이(반경 약 150), 높이 솟는 흰 물기둥, 흙
    add('Nautilus_Base_R_tar_impact', [
        gquad('Crater', 'Nautilus_Base_E_Ground_Hole2', 150, blend=1, life=1.8, scale=[(0, [0.5] * 3), (0.1, [1] * 3), (1, [1.05] * 3)],
              color=COL([(0, [1, 1, 1, 0]), (0.05, [1, 1, 1, 0.95]), (0.7, [1, 1, 1, 0.75]), (1, [1, 1, 1, 0])])),
        gquad('Ring', 'Nautilus_Base_R_GreenRing', 150, life=0.8, scale=[(0, [0.5] * 3), (1, [1.2] * 3)], color=fade(GREEN, 0.8, 0.05, 0.4)),
        em('Ball', 'Nautilus_Base_R_Impact_Flash', life=0.55, size=[210] * 3, pos=[0, 60, 0], scale=[(0, [0.5] * 3), (0.2, [1] * 3), (1, [1.1] * 3)], color=flash(TEAL_W, 1.0)),  # 171차: 공식은 밝은 청록·흰 빛 덩어리
        em('Core', 'Nautilus_Base_W_Sharp_Flash_12', life=0.35, size=[200] * 3, pos=[0, 60, 0], color=flash(WHITE)),
        geyser('Spike', 260, 40, life=1.1, rgb=WHITE, a=0.85),
        em('Smoke', 'Nautilus_Base_R_BurstSmoke', rate=6, life=1.0, size=[70] * 3, sphere=60, pos=[0, 40, 0], vel=[90, 60, 0], drag=[2, 2, 2],
           scale=[(0, [0.6] * 3), (1, [1.6] * 3)], blend=1, color=fade(DUST, 0.55, 0.1, 0.4)),
        em('Dirt', 'Nautilus_Base_R_Dirtbits', rate=10, life=0.8, size=[10] * 3, sphere=40, pos=[0, 40, 0], vel=[180, 380, 0], vel_rnd=[[0.4, 1], [0.6, 1], None],
           accel=[0, -1100, 0], frames=(2, 2, 4, 0), rand_frame=True, blend=1, color=hold([1, 1, 1], 1)),
        splash('Drops', TEAL_W, 14, 320, 12, a=0.8),
    ])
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
    # 원작 정의의 닻 메시(Nautilus_Base_Q_anchor*.scb)는 공개되지 않았다 - 닻은 게임 모델의 닻을 떼어 그린다(nautilus_lol_vfx.js).
    #   보호막의 둥근 창(common_viewport_shield_03.scb)도 몸 텍스처(nautilus_base_TX_CM)를 쓰는 메시라 그릴 수 없어 뺀다.
    drop = {'Nautilus_Base_Q_mis': {'anchor_base', 'anchor_base1'}, 'Nautilus_Base_Q_mis_tar': {'anchor_base'},
            'Nautilus_Base_Q_impact_miss': {'anchor_base'}, 'Nautilus_Base_W_shield': {'shields1', 'Temp_Mesh', 'Temp_Mesh1', 'sea_light2'}}
    # 보호막 공(Temp_Mesh·Temp_Mesh1 - W_Shield_Sphere.scb)은 원작에서 깊이 편향·특수 패스로 거의 보이지 않는다(공식 W1 영상에 청록 공이 없다).
    #   이 엔진에선 몸 전체를 덮는 진한 청록 공이 되어 뺀다. sea_light2(지름 190 고리)도 공식 영상에 보이지 않아 뺀다.
    #   대신 보이는 둥근 창을 손으로 만든 텍스처와 모양으로 그린다(아래).
    data['vfx']['Characters/Nautilus/Skins/Skin0/Particles/Nautilus_Base_W_shield']['complexEmitterDefinitionData'] += W_PORTHOLES
    # Q_mis의 초록 바닥 빛(GroundLight·Temp_GroundGlow·OverlayGlow·ground1)은 이 엔진에서 바닥에 눕지 않고 세로 판으로 서서 그려진다.
    #   공식 Q1 영상에서도 닻이 날아가는 동안 초록 빛은 보이지 않아 뺀다(원작은 바닥 장식 층 - navmesh 가림).
    drop['Nautilus_Base_Q_mis'] |= {'GroundLight', 'Temp_GroundGlow', 'Temp_GroundGlow1', 'OverlayGlow', 'ground1'}
    # 171차 검토(공식 Q1 영상과 비교): 날아가는 닻 둘레의 청록 물보라 덩어리(Flecks·Flecks1 - 알파 섞기 판 15장이 겹친다)는 공식 영상에 없다.
    #   대상에 박힌 닻줄의 흙먼지(dust_01 - 땅높이에서 생기는 지름 70~126 판 약 20장)는 땅에 아래쪽이 잘려 회색 네모로 보였다.
    #   흙먼지는 손으로 쓴 Q_Impact·Q_DustTrail_01(작은 흙덩이·옅은 먼지)이 맡는다.
    drop['Nautilus_Base_Q_mis'] |= {'Flecks', 'Flecks1'}
    drop['Nautilus_Base_Q_mis_tar'] |= {'dust_01'}
    for v in data['vfx'].values():
        if not isinstance(v, dict) or v.get('__type') != 'VfxSystemDefinitionData':
            continue
        names = drop.get(v.get('particleName') or '')
        if names:
            v['complexEmitterDefinitionData'] = [e for e in v.get('complexEmitterDefinitionData', []) if e.get('emitterName') not in names]
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData')
    print(f'정의 {n}개(원작 {n - len(hand)} + 손으로 쓴 것 {len(hand)}) → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) == 2 and sys.argv[1] == '--textures':
        build()
        print(' '.join(sorted(USED)))
    elif len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    else:
        main(*sys.argv[1:])
