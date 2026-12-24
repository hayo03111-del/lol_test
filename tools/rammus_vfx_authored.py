#!/usr/bin/env python3
"""272차: 람머스 이펙트 데이터 만들기 - 원작 이름표·원작 텍스처로 손으로 쓴 정의.

람머스 skin0.bin에는 원작 이펙트 정의(VfxSystemDefinitionData)가 하나도 공개돼 있지 않다(이름표 mResourceResolver만 있다 -
Rammus_Q_hit_01 → Rammus_Base_Q_hit_01 등. 마스터 이·레넥톤과 같다). 원작 애니메이션 bin에도 이펙트 이벤트가 없다.
그래서 정의마다 원작 이름표와 원작 텍스처(characters/rammus/skins/base/particles)를 쓰고, 크기·색·시간·움직임은
공식 스킬 영상(ability_0033_Q1·W1·E1·R1 - P1은 공개 영상이 없다)을 보고 손으로 쓴다(정의마다 handAuthored 표시).

사용법: python3 -I tools/rammus_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/rammus_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/rammus/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/rammus/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402 - 같은 형식의 값 만들기 도우미

ez.TEX = 'ASSETS/Characters/Rammus/Skins/Base/Particles/'
MESH = 'ASSETS/Characters/Rammus/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash

# 공식 영상에서 뽑은 색
WHITE = [1.0, 1.0, 1.0]
GOLD = [1.0, 0.76, 0.28]        # Q 충돌 가시 빛살·구르기 반짝이(공식 Q1)
GOLD_W = [1.0, 0.93, 0.68]
RED = [1.0, 0.16, 0.08]         # W 껍질 처음(공식 W1 0.4~3초)·E 도발(공식 E1)·R 착지 예고(공식 R1)
RED_W = [1.0, 0.62, 0.55]
ORANGE = [1.0, 0.45, 0.14]      # R 여진 테두리(공식 R1 6~9초)
TEAL = [0.25, 1.0, 0.78]        # W 껍질 나중(공식 W1 4.5~6초)·W 끝(6.6초)
TEAL_W = [0.75, 1.0, 0.95]
SAND = [0.86, 0.68, 0.45]       # R 착지 모래 먼지(공식 R1 5.5초)
SAND_D = [0.55, 0.42, 0.28]


def em(name, texture, **k):
    """ezreal em + 메시(mesh=이름)·UV 흐름(uvscroll)."""
    mesh = k.pop('mesh', None)
    uvs = k.pop('uvscroll', None)
    e = ez.em(name, texture, **k)
    if mesh:
        e['primitive'] = {'mMesh': {'mSimpleMeshName': MESH + mesh + '.scb', '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
    if uvs:
        e['birthUvScrollRate'] = {'constantValue': [float(uvs[0]), float(uvs[1])], '__type': 'ValueVector2'}
    return e


def hold(rgb, a, inn=0.004):
    """켜 두는 동안 같은 밝기(끌 때 linger로 사라진다)."""
    return COL([(0, rgb + [0]), (inn, rgb + [a]), (1, rgb + [a])])


def flip(e, cols, rows, fps=0, rand=True):
    """원작 낱장 텍스처(cols×rows). fps > 0이면 차례로 넘기고, 아니면 입자마다 아무 칸이나."""
    e.update({'texDiv': [float(cols), float(rows)], 'numFrames': cols * rows, 'isRandomStartFrame': 1 if rand else 0})
    if fps:
        e['frameRate'] = float(fps)
    return e


def ground(name, texture, size, **k):
    """바닥에 눕힌 판(반폭 size)."""
    return em(name, texture, prim='quad', size=[size] * 3, rot=[90, 0, 0], local=True, pos=k.pop('pos', [0, 6, 0]), **k)


def system(name, emitters):
    path = 'Characters/Rammus/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def spikes(name, rgb, size, y=60, life=0.5):
    """가시 빛살(공식 Q1 6.4~6.7초: 충돌 자리에서 금빛 가시가 사방으로 뻗는다) - 원작 방사 빛살 텍스처(Common_HitEffect)와 별 모양 터짐(Splash).
    2·5차 녹화: 움직이는 방향으로 눕힌 입자, 길게 늘인 판(돌림이 먹지 않아 세로 한 줄로 겹쳤다)은 별 모양이 되지 않아 바꿨다."""
    return [
        em(name, 'Common_HitEffect', life=life, size=[size] * 3, pos=[0, y, 0], spin=[60, 0, 0],
           scale=[(0, [0.4] * 3), (0.2, [1.0] * 3), (1, [1.2] * 3)], color=COL([(0, rgb + [1]), (0.35, rgb + [0.95]), (1, rgb + [0])])),
        em(name + 'Star', 'Rammus_Base_Splash', life=life * 0.8, size=[size * 0.7] * 3, pos=[0, y, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           scale=[(0, [0.5] * 3), (1, [1.3] * 3)], color=COL([(0, GOLD_W + [1]), (0.4, rgb + [0.9]), (1, rgb + [0])])),
    ]


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타 ----------
    # 대상 가슴에 흰 칼자국(BA_tar_Slash)과 금빛 섬광
    add('Rammus_Base_BA_tar', [
        em('Slash', 'Rammus_Base_BA_tar_Slash', life=0.2, size=[100, 100, 100], pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=flash(WHITE)),
        em('Flash', 'Rammus_Base_Spark', life=0.18, size=[85, 85, 85], pos=[0, 90, 0], color=flash(GOLD_W, 0.9)),
    ])
    add('Rammus_Base_BA_tar_crit_01', [
        em('Slash', 'Rammus_Base_BA_tar_Slash', life=0.22, size=[100, 100, 100], pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=flash(WHITE)),
        em('Splash', 'Rammus_Base_Splash', life=0.25, size=[80, 80, 80], pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=flash(GOLD_W)),
        em('Flash', 'Common_HitEffect', life=0.22, size=[80, 80, 80], pos=[0, 90, 0], spin=[250, 0, 0], color=flash(GOLD, 0.9)),
    ])

    # ---------- Q 대회전 ----------
    # 구르는 동안(공식 Q1 1~6초): 공 뒤로 금빛 반짝이가 흩날리며 남는다(바닥에 붙지 않고 공중에서 떠오르다 사라진다)
    add('Rammus_Base_PB_buff', [
        # 2차 녹화: 반짝이가 작아 보이지 않았다(14 → 24). 8차 녹화: 텍스처가 큰 검은 판 가운데 작은 점이라 그래도 안 보였다 -
        #   공식 Q1 4.4~6초는 공 뒤로 금빛 점이 촘촘히 줄지어 남는다(24 → 70, 더 많이, 공 아래쪽에서)
        em('Sparkle', 'Rammus_Base_Spark_Round_Bloom', single=False, rate=90, life=0.8, life_rnd=[0.6, 1.2], size=[70, 70, 70],
           size_rnd=[[0.5, 1.3], None, None], sphere=40, pos=[0, 35, 0], vel=[0, 50, 0], vel_rnd=[[-0.5, 0.5], [0.2, 1], [-0.5, 0.5]],
           color=fade(GOLD, 1, 0.05, 0.4)),
        em('Dust', 'Common_DustCloud', single=False, rate=6, life=0.6, size=[40, 40, 40], size_rnd=[[0.7, 1.2], None, None], cyl=[30, 5],
           pos=[0, 15, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], blend=1, scale=[(0, [0.6] * 3), (1, [1.4] * 3)],
           color=fade(SAND, 0.35, 0.1, 0.4)),
    ])
    # 충돌(공식 Q1 6.4~6.8초): 람머스 자리에서 금빛 가시 빛살이 사방으로 뻗고 번쩍인다
    add('Rammus_Base_Q_hit_01', [
        # 5차 녹화: 0.25초는 너무 짧았다 - 공식 Q1 6.4~6.8초는 0.4초쯤 남는다
        flip(em('Blast', 'BlastShapes', rate=4, single=False, lifetime=0.05, life=0.4, size=[130, 130, 130], sphere=20, pos=[0, 70, 0],
                rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(GOLD_W)), 2, 2),
        em('Flash', 'Rammus_Base_Spark', life=0.35, size=[170, 170, 170], pos=[0, 70, 0], color=flash(GOLD_W)),
        *spikes('Spikes', GOLD, 210),  # 3차 녹화: 공식 Q1 6.5초는 가시가 람머스 몸의 두 배 넘게 뻗는다
    ])
    # 충돌 범위(공식 Q1 7.0초): 바닥에 흙먼지가 둥글게 퍼진다
    add('Rammus_Base_Q_AOE', [
        ground('Cloud', 'Rammus_Base_CloudRing', 250, life=0.7, blend=1, scale=[(0, [0.4] * 3), (0.4, [0.9] * 3), (1, [1.05] * 3)],
               color=fade(SAND, 0.55, 0.05, 0.4)),
        em('Dust', 'Common_DustCloud', rate=10, single=False, lifetime=0.05, life=0.8, size=[60, 60, 60], size_rnd=[[0.7, 1.3], None, None],
           cyl=[120, 5], pos=[0, 20, 0], vel=[200, 20, 200], vel_rnd=[[-1, 1], [0, 1], [-1, 1]], drag=[3, 3, 3], blend=1,
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], scale=[(0, [0.6] * 3), (1, [1.3] * 3)], color=fade(SAND, 0.45, 0.1, 0.4)),
    ])
    # 맞은 적마다: 금빛 별 모양 번쩍임
    add('Rammus_Base_Q_tar_01', [
        em('Splash', 'Rammus_Base_Splash', life=0.25, size=[70, 70, 70], pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=flash(GOLD_W)),
        em('Flash', 'Rammus_Base_Spark', life=0.18, size=[60, 60, 60], pos=[0, 90, 0], color=flash(GOLD_W, 0.9)),
    ])
    # 부딪치지 않고 멈출 때: 작은 흙먼지
    add('Rammus_Base_Q_stop_01', [
        em('Dust', 'Common_DustCloud', rate=5, single=False, lifetime=0.05, life=0.6, size=[40, 40, 40], cyl=[40, 5], pos=[0, 15, 0],
           vel=[100, 15, 100], vel_rnd=[[-1, 1], [0, 1], [-1, 1]], drag=[3, 3, 3], blend=1, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=fade(SAND, 0.4, 0.1, 0.4)),
    ])

    # ---------- W 몸 말아 웅크리기 ----------
    # 지속(공식 W1 0.4~6.3초): 몸을 둥글게 감싼 껍질에 실 같은 줄무늬가 얽혀 흐른다. 처음엔 붉고 흰 줄(0.4~3.4초),
    #   차츰 청록으로 바뀐다(3.4~4.4초부터 끝까지). 껍질 입자 수명 = W 지속 7초라 색이 시전 뒤 시간에 따라 바뀐다.
    #   시전 순간(0.4초)엔 껍질 전체가 붉게 번쩍인다.
    # 1차 녹화: 촘촘한 침식 무늬(Erosion)라 껍질이 꽉 찬 공처럼 보였다. 2차 녹화: E_SoftMult도 면을 거의 다 덮었다 -
    #   공식 W1은 속이 비치는 가는 실 줄무늬라 빈 바탕에 가는 금만 있는 원작 텍스처(Crater_Mesh_Erode - 갈라진 금)를 감는다
    # 3차 녹화: 금이 흐리고 성겼다 - 밝게, 껍질 셋(셋째는 다른 방향으로 돌린 것)
    shell_col = COL([(0, RED_W + [0]), (0.01, WHITE + [1]), (0.1, RED_W + [1]), (0.48, RED_W + [1]), (0.56, WHITE + [1]), (0.64, TEAL_W + [1]), (1, TEAL + [1])])
    rim_col = COL([(0, RED + [0]), (0.01, RED + [0.25]), (0.48, RED + [0.2]), (0.64, TEAL + [0.2]), (1, TEAL + [0.2])])
    add('Rammus_Base_W_buf_01', [
        em('Shell', 'Rammus_Base_Crater_Mesh_Erode', mesh='rammus_base_w_shell', life=7, size=[1, 1, 1], pos=[0, 55, 0], bind=1, linger=0.2,
           uvscroll=[0.12, 0.25], color=shell_col),
        em('Shell2', 'Rammus_Base_Crater_Mesh_Erode', mesh='rammus_base_w_shell_in', life=7, size=[1, 1, 1], pos=[0, 55, 0], bind=1, linger=0.2,
           uvscroll=[-0.18, -0.15], color=shell_col),
        em('Shell3', 'Rammus_Base_Crater_Mesh_Erode', mesh='rammus_base_w_shell_x', life=7, size=[1, 1, 1], pos=[0, 55, 0], bind=1, linger=0.2,
           uvscroll=[0.2, -0.1], color=shell_col),
        em('Rim', 'Rammus_Base_W_DeflectionRipples', life=7, size=[95, 95, 95], pos=[0, 55, 0], bind=1, linger=0.2, color=rim_col),
        em('Flash', 'Rammus_Base_W_DeflectionBubble', life=0.35, size=[78, 78, 78], pos=[0, 55, 0], bind=1,
           color=COL([(0, RED_W + [0]), (0.1, RED + [0.85]), (1, RED + [0])])),
    ])
    # 끝(공식 W1 6.6~6.8초): 청록·흰 빛 방울이 한 번 크게 번쩍이며 사라진다
    add('Rammus_Base_W_out_01', [
        em('Bubble', 'Rammus_Base_W_DeflectionBubble', life=0.35, size=[90, 90, 90], pos=[0, 55, 0], scale=[(0, [0.9] * 3), (1, [1.25] * 3)],
           color=COL([(0, TEAL_W + [0]), (0.1, TEAL_W + [1]), (0.5, TEAL + [0.8]), (1, TEAL + [0])])),
    ])
    # 반사 피해를 받은 적: 금빛 가시 조각(W_Spikes)이 튄다(공식 W1 3.0·4.4초 - 때린 적 쪽에 금빛 조각)
    add('Rammus_Base_W_RAA_tar_01', [
        flip(em('Spikes', 'Rammus_Base_W_Spikes', rate=5, single=False, lifetime=0.05, life=0.45, size=[22, 22, 22], sphere=20, pos=[0, 80, 0],
                vel=[120, 160, 120], vel_rnd=[[-1, 1], [0.3, 1], [-1, 1]], accel=[0, -600, 0], color=fade(GOLD, 1, 0.05, 0.6)), 2, 2),
        em('Flash', 'Rammus_Base_Spark', life=0.15, size=[45, 45, 45], pos=[0, 80, 0], color=flash(GOLD_W, 0.8)),
    ])

    # ---------- E 광란의 도발 ----------
    # 시전(공식 E1 2.7~3.2초): 대상에게 붉은 빛살이 X자로 번쩍이고(0.5초), 둘레로 금빛 고리가 퍼진다(0.67~1.0초)
    add('Rammus_Base_E_Beam', [
        # 1차 녹화: 빛살이 가늘어 거의 안 보였다 - 공식 E1 2.7초는 대상 키의 두 배가 넘는 굵은 X자
        *[em('Ray%d' % i, 'Rammus_Base_LensFlare_1', life=0.35, size=[340, 90, 340], nonuniform=True, pos=[0, 100, 0], rot=[r, 0, 0],
             color=COL([(0, RED_W + [1]), (0.3, RED + [1]), (1, RED + [0])])) for i, r in enumerate([40, -35])],  # 3차 녹화: 화면 판의 돌림은 첫 값
        em('Core', 'Rammus_Base_Glow', life=0.5, size=[110, 110, 110], pos=[0, 100, 0], color=COL([(0, RED_W + [1]), (0.3, RED + [0.9]), (1, RED + [0])])),
        em('Ring', 'Rammus_Base_SoccerShield', life=0.55, size=[190, 190, 190], pos=[0, 100, 0], delay=0.1,
           scale=[(0, [0.5] * 3), (1, [1.4] * 3)], color=COL([(0, GOLD + [0]), (0.1, GOLD + [0.9]), (0.5, ORANGE + [0.6]), (1, ORANGE + [0])])),
    ])
    # 도발된 동안(공식 E1 3.0~4.7초): 대상 머리 둘레에 붉은·주황 고리가 빙빙 돈다
    add('Rammus_Base_E_Buf', [
        *[em('Arc%d' % i, 'Rammus_Base_E_Buff', life=60, size=[55, 55, 55], pos=[0, 175, 0], bind=1, linger=0.2, rot=[120 * i, 0, 0],
             spin=[420, 0, 0], color=hold(RED, 1.0)) for i in range(3)],
        em('Glow', 'Rammus_Base_E_Solar_Tag', life=60, size=[75, 75, 75], pos=[0, 175, 0], bind=1, linger=0.2, color=hold(ORANGE, 0.75)),
    ])

    # ---------- R 지진 폭격 ----------
    # 착지 예고(공식 R1 5.0~5.4초): 내려앉을 자리에 붉은 고리가 반경까지 번지고 가운데에 붉은 가시 표식(R_Symbol)
    add('Rammus_Base_R_LandPositionIndicator', [
        ground('Ring', 'Rammus_Base_W_DeflectionRipples', 400, life=60, linger=0.15, scale=[(0, [0.5] * 3), (0.004, [1.0] * 3), (1, [1.0] * 3)],
               color=hold(RED, 0.7)),
        # 8차 녹화: 표식이 작았다 - 공식 R1 5.0초는 반경의 약 1/4(75 → 110)
        ground('Symbol', 'Rammus_Base_R_Symbol', 110, life=60, linger=0.15, color=hold(RED, 0.95), pos=[0, 8, 0]),
    ])
    # 도약 중(공식 R1 5.5~5.8초): 공 뒤로 모래빛 꼬리와 금빛 반짝이
    add('Rammus_Base_R_Jump', [
        # 2차 녹화: 꼬리·빛이 약했다 - 공식 R1 5.6~5.8초는 공이 환히 빛나고 뒤로 굵은 모래빛 꼬리가 남는다
        em('Trail', 'Rammus_Base_R_Dash_Trail_Trail', single=False, rate=150, life=0.35, size=[75, 75, 75], prim='trail', cutoff=700, tile=700,
           pos=[0, 60, 0], linger=0.35, color=COL([(0, GOLD_W + [1]), (0.4, SAND + [0.9]), (1, SAND + [0])])),
        em('Glow', 'Rammus_Base_Glow', life=60, size=[130, 130, 130], pos=[0, 60, 0], bind=1, linger=0.15, color=hold(GOLD_W, 0.85)),
        em('Sparkle', 'Rammus_Base_Spark_Round_Bloom', single=False, rate=70, life=0.5, size=[60, 60, 60], sphere=45, pos=[0, 60, 0],
           color=fade(GOLD, 1, 0.05, 0.4)),
    ])
    add('Rammus_Base_R_PB_glow', [
        em('Glow', 'Rammus_Base_Glow', life=60, size=[120, 120, 120], pos=[0, 60, 0], bind=1, linger=0.15, color=hold(GOLD_W, 0.7)),
    ])
    # 착지(공식 R1 5.9~6.4초): 흰·금빛 폭발, 모래 먼지가 반경까지 퍼지고 모래 기둥이 솟으며 돌 조각이 튄다
    add('Rammus_Base_R_AOE_1', [
        em('Flash', 'Rammus_Base_Spark', life=0.3, size=[260, 260, 260], pos=[0, 70, 0], color=flash(GOLD_W)),
        flip(em('Blast', 'BlastShapes', rate=6, single=False, lifetime=0.05, life=0.3, size=[140, 140, 140], sphere=40, pos=[0, 70, 0],
                rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(GOLD_W)), 2, 2),
        # 1차 녹화: 띠 텍스처를 바닥 판에 깔아 네모가 보였다 - 고리 판(rammus_base_r_shockwave_ring)에 감는다
        em('Wave', 'Rammus_Base_R_Ring_Shockwave', mesh='rammus_base_r_shockwave_ring', life=0.5, size=[1, 1, 1], pos=[0, 8, 0],
           scale=[(0, [0.2] * 3), (1, [1.0] * 3)], color=fade(SAND, 0.9, 0.05, 0.4)),
        ground('Crater', 'Rammus_Base_R_CraterObsi', 200, life=2.0, blend=1, color=fade(WHITE, 0.9, 0.03, 0.6)),
        # 2차 녹화: 모래 먼지가 약했다 - 공식 R1 6.0~6.4초는 반경 안이 모래빛 먼지로 덮인다
        ground('Cloud', 'Rammus_Base_CloudRing', 420, life=1.0, blend=1, scale=[(0, [0.3] * 3), (0.35, [0.95] * 3), (1, [1.05] * 3)],
               color=fade(SAND, 0.8, 0.05, 0.4)),
        flip(em('Smoke', 'Rammus_Base_R_Sand_Smoke', rate=40, single=False, lifetime=0.05, life=1.3, life_rnd=[0.7, 1.2], size=[150, 150, 150],
                size_rnd=[[0.7, 1.3], None, None], cyl=[60, 10], pos=[0, 30, 0], vel=[520, 30, 520], vel_rnd=[[-1, 1], [0, 1], [-1, 1]],
                drag=[2.2, 2.2, 2.2], blend=1, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], scale=[(0, [0.6] * 3), (1, [1.5] * 3)],
                color=fade(SAND, 0.9, 0.05, 0.4)), 2, 2),
        em('Column', 'Rammus_Base_SandStreaks', life=0.7, size=[110, 220, 110], nonuniform=True, pos=[0, 220, 0], blend=1,
           scale=[(0, [0.6, 0.4, 0.6]), (0.4, [1, 1, 1]), (1, [1.2, 1.2, 1.2])], color=fade(SAND, 0.8, 0.05, 0.5)),
        flip(em('Rocks', 'Rammus_Base_R_Rocks_2x2', rate=14, single=False, lifetime=0.05, life=0.9, size=[14, 14, 14], size_rnd=[[0.6, 1.4], None, None],
                cyl=[60, 5], pos=[0, 20, 0], vel=[300, 600, 300], vel_rnd=[[-1, 1], [0.5, 1], [-1, 1]], accel=[0, -1500, 0], blend=1,
                spin=[360, 0, 0], color=fade(SAND_D, 1, 0.02, 0.8)), 2, 2),
    ])
    # 대회전 중 착지(Q 피해·띄우기): 가운데에 금빛 가시 빛살이 더해진다
    add('Rammus_Base_R_AOE_2', [
        *spikes('Spikes', GOLD, 280),
        em('Flash', 'Rammus_Base_Spark', life=0.25, size=[200, 200, 200], pos=[0, 70, 0], color=flash(GOLD)),
    ])
    # 여진 동안(공식 R1 6.0~9.5초): 반경 둘레에 주황 테두리가 남고, 안쪽은 흙먼지가 깔려 일렁인다
    add('Rammus_Base_R_TremorAftershocks', [
        # 5차 녹화: 공식 R1 6~9초는 테두리가 더 붉고 안쪽 흙먼지가 짙다
        ground('Ring', 'Rammus_Base_W_DeflectionRipples', 410, life=60, linger=0.4, color=hold([1.0, 0.32, 0.12], 0.85)),
        ground('Floor', 'Common_DustCloud', 380, life=60, linger=0.4, blend=1, spin=[0, 0, 8], color=hold(SAND, 0.45)),
        em('Dust', 'Common_DustCloud', single=False, rate=7, life=1.2, size=[80, 80, 80], size_rnd=[[0.7, 1.3], None, None], cyl=[330, 5],
           pos=[0, 15, 0], vel=[0, 25, 0], blend=1, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], scale=[(0, [0.6] * 3), (1, [1.3] * 3)],
           color=fade(SAND, 0.4, 0.2, 0.5)),
    ])
    # 여진 한 번(3번): 땅울림 물결이 퍼지고 흙먼지가 인다
    add('Rammus_Base_R_Tremors_Hit', [
        em('Wave', 'Rammus_Base_R_Ring_Shockwave', mesh='rammus_base_r_shockwave_ring', life=0.6, size=[1, 1, 1], pos=[0, 8, 0],
           scale=[(0, [0.3] * 3), (1, [0.95] * 3)], color=fade(SAND, 0.6, 0.05, 0.4)),
        em('Dust', 'Common_DustCloud', rate=10, single=False, lifetime=0.05, life=0.9, size=[70, 70, 70], cyl=[300, 5], pos=[0, 15, 0],
           vel=[0, 40, 0], blend=1, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(SAND, 0.4, 0.1, 0.4)),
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
    data['vfx'] = hand
    data['animEvents'] = {}  # 원작 애니메이션 bin에 이펙트 이벤트가 없다
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'정의 {len(hand)}개(손으로 쓴 것) → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
