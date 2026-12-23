#!/usr/bin/env python3
"""190차: 레넥톤 이펙트 데이터 만들기 - 원작 정의 1개 + 원작 이름표·텍스처로 손으로 쓴 정의.

레넥톤 skin0.bin에 공개된 원작 정의(VfxSystemDefinitionData)는 W 칼 달구기(Renekton_Base_W_Weapon_Hot_01) 하나뿐이다
(나머지는 여러 스킨 공용 bin(Renekton_Multi_Skins)에 있는데 CommunityDragon에 없다 - 올라프·블리츠크랭크와 같다. 10.1~14.1 패치도 같다).
  - W 칼 달구기는 그대로 쓴다: 'lines'(초록·무지개 가시 줄) + 'White_Weapon'(몸 재질 덮어쓰기 - 칼만 주황으로 칠한 같은 배치의
    몸 텍스처 renekton_base_w_override로 바꾼다. 엔진의 텍스처 바꾸기는 190차에 넣었다).
  - 나머지(평타 휘두르기·적중, Q 시전·바닥·적중, W 분노 휘두르기, E 시전·분노·적중, R 시전·지속·무기·끝)는 원작 이름표
    (skin0.bin mResourceResolver - Renekton_Q_cas → Renekton_Base_Q_cas 등)와 원작 텍스처(characters/renekton/skins/base/particles)를 쓰고,
    크기·색·시간·움직임은 공식 스킬 영상(ability_0058_P1·Q1·W1·E1·R1)을 보고 손으로 쓴다(정의마다 handAuthored 표시).
  - 원작 애니메이션 이벤트(평타 휘두르기 1·2·치명타, W 휘두르기, E 손 빛)는 그대로 쓴다.

사용법: python3 -I tools/renekton_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/renekton_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/renekton/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/renekton/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402 - 같은 형식의 값 만들기 도우미

ez.TEX = 'ASSETS/Characters/Renekton/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash
em = ez.em
MESH = 'ASSETS/Characters/Renekton/Skins/Base/Particles/'


def mesh_em(name, texture, mesh, **k):
    """메시 입자(근사 모양 - src/vfx/lol_vfx_meshes.js)."""
    e = ez.em(name, texture, **k)
    e['primitive'] = {'mMesh': {'mSimpleMeshName': MESH + mesh + '.scb', '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
    return e

# 공식 영상에서 뽑은 색
WHITE = [1.0, 1.0, 1.0]
SWIPE = [0.92, 0.9, 0.8]       # Q 회전 베기 고리(흰빛에 살짝 누런)
BLOOD = [0.38, 0.01, 0.02]
BLOOD_L = [0.6, 0.04, 0.04]
HIT = [1.0, 0.62, 0.3]         # 적중 섬광(주황·노랑)
RAGE = [1.0, 0.25, 0.1]
TEAL = [0.15, 0.85, 0.7]
TEAL_W = [0.6, 1.0, 0.9]
GREEN = [0.35, 1.0, 0.55]
SAND = [0.86, 0.82, 0.72]
BLACK = [0.02, 0.02, 0.02]


def gquad(name, texture, hw, hl, **k):
    """바닥에 눕힌 판."""
    k.setdefault('rot', [90, 0, 0])
    return em(name, texture, prim='quad', size=[hw, hl, hw], nonuniform=True, local=True, ground=True, **k)


def hold(rgb, a, inn=0.004):
    """켜 두는 동안 같은 밝기(끌 때 linger로 사라진다)."""
    return COL([(0, rgb + [0]), (inn, rgb + [a]), (1, rgb + [a])])


def system(name, emitters):
    path = 'Characters/Renekton/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def splat(name, size, pos, n=1, delay=0.0, life=0.7):
    """피 뭉치(공식 Q1·E1·P1 영상: 맞은 대상 몸에 붉은 덩굴 모양 피가 확 퍼졌다 사라진다).
    원작 텍스처 Renekton_Base_Q_tar_blood(붉은 덩굴 무늬 2×2칸, 텍스처 색 그대로)를 화면을 보게 그리고,
    Renekton_Base_Q_tar_webfluid32(흰 덩굴 무늬)를 검붉게 칠해 안쪽을 채운다(알파 섞기).
    1차 녹화: webfluid32만 검붉게 칠하니 작고 어두워 거의 안 보였다."""
    grow = [(0, [0.45] * 3), (0.15, [1.0] * 3), (1, [1.12] * 3)]
    return [
        em(name, 'Renekton_Base_Q_tar_blood', rate=n, life=life, life_rnd=[0.85, 1.15], size=[size] * 3, size_rnd=[[0.85, 1.15], None, None],
           pos=pos, sphere=8, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], blend=1, delay=delay, scale=grow,
           color=COL([(0, WHITE + [0]), (0.05, WHITE + [1]), (0.55, WHITE + [0.95]), (1, WHITE + [0])])),
        em(name + 'Fill', 'Renekton_Base_Q_tar_webfluid32', rate=n, life=life * 0.85, life_rnd=[0.85, 1.15], size=[size * 0.85] * 3,
           pos=pos, sphere=8, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], blend=1, delay=delay, scale=grow,
           color=COL([(0, BLOOD_L + [0]), (0.05, BLOOD_L + [1]), (0.5, BLOOD + [0.9]), (1, BLOOD + [0])])),
    ]


def drops(name, n, speed, size, pos, life=0.55):
    """튀는 핏방울(공식 P1 영상 1.3초: 대상 둘레로 검붉은 조각이 튀어 떨어진다) - 원작 텍스처 Common_BlurDrops_Maroon(검붉은 방울 4×4칸)."""
    return [em(name, 'Common_BlurDrops_Maroon', rate=n, life=life, life_rnd=[0.6, 1.2], size=[size] * 3, size_rnd=[[0.6, 1.4], None, None],
               sphere=20, pos=pos, vel=[speed, speed * 0.7, speed], vel_rnd=[[-1, 1], [0.1, 1], [-1, 1]], accel=[0, -1300, 0],
               blend=1, color=fade(WHITE, 1, 0.03, 0.7))]


def build():
    S = {}

    def flip(e, cols, rows, fps):
        """원작 낱장 텍스처(cols×rows)를 차례로 넘긴다(시작 장은 무작위)."""
        e.update({'texDiv': [float(cols), float(rows)], 'numFrames': cols * rows, 'frameRate': float(fps), 'isRandomStartFrame': True})
        return e

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타 ----------
    # 휘두르기(원작 애니메이션 이벤트 Renekton_BA_01_Swipe·02·Crit, 레이아웃 뼈 = 발밑): 공식 P1 영상은 칼 궤적이 거의 보이지 않는다 - 옅은 흰 궤적
    for i, (rz, pz) in enumerate([(20, 95), (160, 95)], 1):
        add('Renekton_Base_BA_0%d_Swipe' % i, [
            em('Arc', 'Renekton_Base_BA_Trail', life=0.17, size=[110, 70, 70], nonuniform=True, pos=[0, 105, pz], rot=[0, 0, rz], local=True,
               scale=[(0, [0.7] * 3), (1, [1.15] * 3)], color=flash(WHITE, 0.4)),
        ])
    add('Renekton_Base_BA_Crit_Swipe', [
        em('Arc', 'Renekton_Base_BA_Trail', life=0.2, size=[140, 85, 85], nonuniform=True, pos=[0, 105, 100], rot=[0, 0, 40], local=True,
           scale=[(0, [0.7] * 3), (1, [1.2] * 3)], color=flash(WHITE, 0.6)),
    ])
    # 적중(공식 P1 영상 1.1~1.5초): 대상 가슴에 주황 섬광이 번쩍이고 검붉은 피가 퍼지며 핏방울이 튄다
    add('Renekton_Base_BA_tar_01', [
        # 2차 녹화: 주황 섬광이 너무 짧고 작아 안 보였다(공식 P1 영상 1.1초: 대상 가슴에 주황 빛이 또렷하다)
        em('Flash', 'Common_HitEffect', life=0.24, size=[85, 85, 85], pos=[0, 100, 0], color=flash(HIT, 1.0)),
        em('Glow', 'Common_Flare-Rainbow_Yellow_03', life=0.22, size=[70, 70, 70], pos=[0, 100, 0], color=flash(HIT, 0.8)),
    ] + splat('Blood', 75, [0, 100, 0], life=0.6) + drops('Drops', 12, 300, 30, [0, 100, 0]))
    add('Renekton_Base_BA_tar_crit_01', [
        em('Flash', 'Common_HitEffect', life=0.2, size=[95, 95, 95], pos=[0, 100, 0], color=flash(HIT, 1.0)),
        em('Glow', 'Common_Flare-Rainbow_Yellow_03', life=0.22, size=[90, 90, 90], pos=[0, 100, 0], color=flash(HIT, 0.9)),
    ] + splat('Blood', 100, [0, 100, 0], life=0.75) + drops('Drops', 20, 360, 34, [0, 100, 0]))

    # ---------- Q 맹렬한 칼날 ----------
    # 1차 녹화: 원작 텍스처 Q_OuterRing(알파 섞기)이 고리 안을 어둡게 덮어 뺐다.
    # 시전(공식 Q1 영상 0.9~1.6초): 레넥톤 둘레로 반투명한 흰 회전 베기 고리가 Q 반경(400)만큼 펼쳐지며 돈다.
    #   원작 텍스처 Renekton_Base_Q_Erode_01(소용돌이 고리 무늬, 알파 없음 → 더하기)을 허리 높이에 눕혀 빠르게 돌린다.
    # 2차 녹화: 모서리를 지우려고 둥근 빛(R_buf_Aura_Self)을 둘째 층으로 곱했더니 바깥 고리까지 지워져 거의 안 보였다 - 빼고 둔다
    #   (Q_Erode_01 모서리 값은 5/255 정도라 어두운 시험 바닥에서만 옅게 보인다).
    def q_cas(name, rgb, a, extra=()):
        add(name, [
            # 267차: 눕힌 판(반폭 400·330)은 텍스처 가장자리가 비쳐 네모 테두리가 보였다 - 같은 크기의 가장자리가 사라지는 원판 메시(근사)로
            mesh_em('Swirl', 'Renekton_Base_Q_Erode_01', 'Renekton_Base_Q_Swirl_Disc', size=[4, 4, 4], local=True, life=0.42, pos=[0, 70, 0],
                    spin=[0, -900, 0], scale=[(0, [0.55] * 3), (0.35, [1.0] * 3), (1, [1.04] * 3)],
                    color=COL([(0, rgb + [0]), (0.1, rgb + [a]), (0.55, rgb + [a * 0.6]), (1, rgb + [0])])),
            mesh_em('Swirl2', 'Renekton_Base_Q_Erode_01', 'Renekton_Base_Q_Swirl_Disc', size=[3.3, 3.3, 3.3], local=True, life=0.36, pos=[0, 95, 0],
                    spin=[0, -1100, 0], delay=0.05, scale=[(0, [0.6] * 3), (0.4, [1.0] * 3), (1, [1.05] * 3)],
                    color=COL([(0, rgb + [0]), (0.1, rgb + [a * 0.8]), (0.5, rgb + [a * 0.45]), (1, rgb + [0])])),
        ] + list(extra))
    q_cas('Renekton_Base_Q_cas', SWIPE, 0.55)
    # 분노(50 이상) 강화: 같은 고리가 붉게, 칼끝 불꽃이 더해진다(공식 영상에 분노 Q는 없다 - 원작 텍스처 q_cas_rage_*만 보고 정한 값)
    q_cas('Renekton_Base_Q_cas_rage', [1.0, 0.55, 0.4], 0.7, extra=[
        # 267차: 이 텍스처는 꼬리 띠라 평평한 판에 붙이면 네모 테두리가 보였다 - 한 바퀴 띠 메시(근사)에 둘러 돈다
        mesh_em('Fire', 'Renekton_Base_Q_cas_rage_Renekton_Runewars_Swipe', 'Renekton_Base_Q_Rage_Band', size=[1, 1, 1],
                life=0.35, pos=[0, 80, 0], spin=[0, -1000, 0], scale=[(0, [0.6] * 3), (0.4, [1.0] * 3), (1, [1.05] * 3)],
                color=flash(RAGE, 0.9)),
    ])
    # 적중(공식 Q1 영상 1.0~1.6초): 맞은 대상마다 크고 검붉은 피 뭉치 + 핏방울
    add('Renekton_Base_Q_tar', splat('Blood', 110, [0, 90, 0], life=0.9) + splat('Blood2', 80, [0, 110, 0], delay=0.06, life=0.8)
        + drops('Drops', 16, 380, 34, [0, 90, 0], life=0.7))

    # ---------- W 무자비한 포식자 ----------
    # 원작 정의 Renekton_Base_W_Weapon_Hot_01(칼 달구기)는 그대로 쓴다.
    # 분노 강화 W 셋째 휘두르기(원작 애니메이션 이벤트 Renekton_W_Swipe_Rage, Spell2b 24프레임): 붉은 궤적(원작 텍스처 Renekton_Base_W_Trail_Rage)
    add('Renekton_Base_W_Swipe_Rage', [
        em('Arc', 'Renekton_Base_W_Trail_Rage', life=0.22, size=[150, 90, 90], nonuniform=True, pos=[0, 110, 100], rot=[0, 0, 90], local=True,
           scale=[(0, [0.7] * 3), (1, [1.2] * 3)], color=flash(RAGE, 0.9)),
    ])
    # 칼 흰 빛(원작 애니메이션 이벤트 Renekton_W_Weapon_White_01 - E 모션 0프레임 오른손): 공식 E1 영상에 손에 옅은 흰 빛이 잠깐 보인다
    add('Renekton_Base_W_Weapon_White_01', [
        em('Glow', 'Renekton_Base_Z_Glow', life=0.3, size=[55, 55, 55], color=flash(WHITE, 0.55)),
    ])

    # ---------- E 베고 썰기 ----------
    # 돌진(공식 E1 영상 0.3~0.6초): 칼이 지나간 자리에 옅은 흰 베기 궤적, 발밑에 옅은 흙먼지(4차 녹화: 먼지 구름이 진해 절반으로)
    add('Renekton_Base_E_cas', [
        em('Arc', 'Renekton_Base_BA_Trail', life=0.25, size=[150, 80, 80], nonuniform=True, pos=[0, 100, 60], rot=[0, 0, 10], local=True,
           scale=[(0, [0.7] * 3), (1, [1.25] * 3)], color=flash(WHITE, 0.5)),
        em('Wind', 'Renekton_Base_E_cas_SpiralWind', single=False, rate=40, life=0.3, size=[60, 60, 60], size_rnd=[[0.7, 1.2], None, None],
           pos=[0, 80, 0], sphere=30, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(WHITE, 0.35, 0.1, 0.4)),
        em('Dust', 'Renekton_Base_Oriental_Dust_2x2', single=False, rate=30, life=0.6, life_rnd=[0.7, 1.2], size=[45, 45, 45],
           size_rnd=[[0.7, 1.3], None, None], sphere=25, pos=[0, 20, 0], vel=[0, 60, 0], vel_rnd=[[-1, 1], [0.3, 1], [-1, 1]], blend=1,
           scale=[(0, [0.6] * 3), (1, [1.3] * 3)], color=fade(SAND, 0.22, 0.05, 0.4)),
    ])
    # 분노 강화 E2(원작 텍스처 Renekton_Base_E_rage_SpiralWind - 주황 불꽃 4×2칸): 공식 영상에 분노 E는 없다
    add('Renekton_Base_E_rage', [
        em('Fire', 'Renekton_Base_E_rage_SpiralWind', single=False, rate=45, life=0.3, life_rnd=[0.7, 1.2], size=[60, 60, 60],
           size_rnd=[[0.7, 1.2], None, None], sphere=35, pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(RAGE, 0.9, 0.05, 0.5)),
        em('Arc', 'Renekton_Base_W_Trail_Rage', life=0.25, size=[150, 80, 80], nonuniform=True, pos=[0, 100, 60], rot=[0, 0, 10], local=True,
           scale=[(0, [0.7] * 3), (1, [1.25] * 3)], color=flash(RAGE, 0.8)),
    ])
    # 적중(공식 E1 영상 0.4·2.6초): 맞은 대상에 검붉은 피 뭉치 + 핏방울
    # 267차: 공식 E1 영상 1.4·3.0초 - 피 뭉치가 대상 몸보다 크다(녹화에서는 작고 어두워 잘 안 보였다, 100 → 140)
    add('Renekton_Base_E_tar', splat('Blood', 140, [0, 100, 0], life=0.8) + drops('Drops', 14, 340, 32, [0, 100, 0], life=0.6))

    # ---------- R 강신 ----------
    # 변신(공식 R1 영상 1.2~2.2초): 발밑에서 청록 고리가 무지개 가장자리와 함께 퍼지고, 청록 연기가 솟는다
    add('Renekton_Base_R_cas', [
        # 1차 녹화: 무지개 물결(Distort-Ripples)이 분홍·파랑 원판으로 진하게 덮였다 - 공식은 청록 고리 가장자리에만 무지개가 비친다
        # 267차: 공식 R1 영상 1.0~1.6초 - 발밑 청록 소용돌이 고리가 몸보다 넓고 진하며, 바깥 가장자리에 무지갯빛 테가 또렷하다.
        #   녹화에서는 흰빛 원판이 옅게 비쳐 청록 고리가 거의 안 보였다 → 고리는 진한 청록·두 겹, 무지개 물결은 더 크고 진하게, 가운데 청록 섬광.
        gquad('Ripple', 'Renekton_Base_R_buf_Distort-Ripples', 175, 175, life=0.7, pos=[0, 4, 0], blend=4,
              scale=[(0, [0.55] * 3), (0.45, [1.1] * 3), (1, [1.25] * 3)], color=COL([(0, TEAL + [0]), (0.1, TEAL + [0.3]), (0.6, TEAL + [0.18]), (1, TEAL + [0])])),  # 2차 녹화: 파랑·보라 원판이 됐다 - 옅게, 청록으로
        gquad('Ring', 'Renekton_Base_R_buf_Renekton_R_Ripples_01', 165, 165, life=0.8, pos=[0, 6, 0], spin=[0, 0, 260],
              scale=[(0, [0.5] * 3), (0.5, [1.0] * 3), (1, [1.1] * 3)], color=fade(TEAL, 1.0, 0.08, 0.5)),
        gquad('Ring2', 'Renekton_Base_R_buf_Renekton_R_Ripples_01', 130, 130, life=0.8, pos=[0, 8, 0], spin=[0, 0, -320], rot=[90, 0, 120],
              scale=[(0, [0.5] * 3), (0.5, [1.0] * 3), (1, [1.1] * 3)], color=fade(TEAL_W, 0.9, 0.08, 0.5)),
        gquad('Flash', 'Renekton_Base_R_buf_Aura_Self', 160, 160, life=0.6, pos=[0, 10, 0], color=flash(TEAL, 1.0)),
        # 267차: 녹화에서 머리 위 청록 연기 덩어리가 2초까지 남았다 - 공식은 1.4초쯤 사라지는 옅은 기둥(1.2 → 0.8초, 진하기 0.45 → 0.32)
        em('Smoke', 'Renekton_Base_R_buf_Aura_Self', single=False, rate=30, lifetime=0.9, life=0.8, life_rnd=[0.7, 1.2], size=[50, 50, 50],
           size_rnd=[[0.7, 1.3], None, None], cyl=[60, 60], pos=[0, 60, 0], vel=[0, 260, 0], vel_rnd=[[-0.3, 0.3], [0.5, 1.1], [-0.3, 0.3]],
           scale=[(0, [0.6] * 3), (1, [2.0] * 3)], color=fade(TEAL, 0.32, 0.1, 0.4)),
        em('Sparks', 'Renekton_Base_R_buf_Renekton_R_Waterdrop_Teal_01', single=False, rate=40, lifetime=1.0, life=0.8, life_rnd=[0.6, 1.2],
           size=[18, 18, 18], size_rnd=[[0.6, 1.3], None, None], cyl=[70, 120], pos=[0, 40, 0], vel=[0, 220, 0],
           vel_rnd=[[-0.5, 0.5], [0.4, 1.2], [-0.5, 0.5]], color=fade(TEAL_W, 1, 0.05, 0.5)),
        # 머리 위 소벡 문양(공식 R1 영상 1.5~2.1초: 청록 문양이 머리 위에 잠깐 떠 있다가 사라진다)
        em('Sobek', 'Renekton_Base_R_cas_SobekSymbol', life=1.0, delay=0.25, size=[45, 45, 45], pos=[0, 420, 0], bind=1,
           color=COL([(0, GREEN + [0]), (0.1, GREEN + [1]), (0.75, GREEN + [0.9]), (1, GREEN + [0])])),
    ])
    # 지속(공식 R1 영상 1.75초~): 몸 둘레에 흰 긁힌 무늬 원판(모래 폭풍)이 돌고, 더 넓게 검은 풍뎅이(점)가 날아다닌다. 몸에 청록 반짝이
    #   1차 녹화: 고리 텍스처(R_Ripples_01)·누런 모래 덩이(R_Sand)로는 어둡고 누렇게 보였다 - 공식은 흰 긁힌 무늬가 채워진 원판이다.
    #   원작 텍스처 Renekton_Base_R_buf_BumpLight(검은 바탕에 흰 긁힌 무늬 원판)를 더하기로 돌린다.
    #   4차 녹화(실제 맵): 가운데가 하얗게 빛나는 원판이 됐다 - 공식은 비쳐 보이는 거친 무늬라 밝기를 절반 아래로.
    add('Renekton_Base_R_buf', [
        # 267차: 공식 R1 영상 2~8초 - 흰 모래 줄무늬가 녹화보다 밝다(0.4 → 0.5)
        gquad('Storm', 'Renekton_Base_R_buf_BumpLight', 175, 175, life=60, bind=1, linger=0.4, pos=[0, 8, 0], spin=[0, 0, 150], color=hold(SAND, 0.5)),
        gquad('Storm2', 'Renekton_Base_R_buf_BumpLight', 150, 150, life=60, bind=1, linger=0.4, pos=[0, 30, 0], spin=[0, 0, -230], rot=[90, 0, 70],
              color=hold(WHITE, 0.22)),
        gquad('Edge', 'Renekton_Base_R_buf_Renekton_R_Ripples_01', 185, 185, life=60, bind=1, linger=0.4, pos=[0, 12, 0], spin=[0, 0, 120],
              color=hold(WHITE, 0.5)),
        # 267차: 원작 텍스처 Renekton_Base_R_Scarab은 2×2 날갯짓 낱장(풍뎅이 4자세)인데 한 칸에 멈춰 있었다 → 초당 16장 날갯짓.
        #   공식 영상의 검은 점은 모래 폭풍 둘레에 더 촘촘하다(12 → 22개/초, 반지름 300 → 230).
        flip(em('Scarab', 'Renekton_Base_R_Scarab', single=False, rate=22, life=1.6, life_rnd=[0.7, 1.2], size=[26, 26, 26],
           size_rnd=[[0.7, 1.2], None, None], cyl=[230, 150], pos=[0, 60, 0], vel=[60, 25, 60], vel_rnd=[[-1, 1], [-0.5, 1], [-1, 1]],
           blend=1, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(BLACK, 0.95, 0.1, 0.6)), 2, 2, 16),
        em('Motes', 'Renekton_Base_R_buf_Renekton_R_Waterdrop_Teal_02', single=False, rate=10, life=0.8, life_rnd=[0.6, 1.2],
           size=[16, 16, 16], cyl=[60, 140], pos=[0, 40, 0], vel=[0, 90, 0], bind=1, color=fade(TEAL_W, 0.9, 0.1, 0.5)),
    ])
    # 무기(원작 이름표 Renekton_R_weapon - 무기 뼈): 칼에 청록 초승달 빛(원작 텍스처 Renekton_Base_R_weapon_shockwaves_teal)
    add('Renekton_Base_R_weapon', [
        em('Glow', 'Renekton_Base_R_weapon_Shockwaves_Teal', life=60, size=[70, 70, 70], bind=1, linger=0.3, color=hold(TEAL_W, 0.55)),
    ])
    # 끝(원작 이름표 Renekton_R_end): 청록 연기가 흩어진다
    add('Renekton_Base_R_end', [
        em('Smoke', 'Renekton_Base_R_buf_Aura_Self', rate=12, life=0.8, life_rnd=[0.7, 1.2], size=[70, 70, 70], cyl=[60, 80], pos=[0, 60, 0],
           vel=[0, 140, 0], vel_rnd=[[-0.5, 0.5], [0.4, 1.0], [-0.5, 0.5]], scale=[(0, [0.7] * 3), (1, [1.6] * 3)], color=fade(TEAL, 0.4, 0.1, 0.4)),
    ])
    return S


# 칸 나뉜 텍스처(입자마다 아무 칸이나): 파일 이름 → (가로, 세로)
SHEETS = {
    'renekton_base_q_tar_webfluid32': (2, 2), 'renekton_base_r_scarab': (2, 2), 'renekton_base_e_rage_spiralwind': (4, 2), 'renekton_base_oriental_dust_2x2': (2, 2), 'renekton_base_q_tar_blood': (2, 2), 'common_blurdrops_maroon': (4, 4),
}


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
    for v in hand.values():
        for e in v['complexEmitterDefinitionData']:
            key = e['texture'].rsplit('/', 1)[-1].rsplit('.', 1)[0].lower()
            if key in SHEETS:
                cx, cy = SHEETS[key]
                e.update({'texDiv': [float(cx), float(cy)], 'numFrames': cx * cy, 'isRandomStartFrame': 1})
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if v.get('__type') == 'VfxSystemDefinitionData')
    print(f'정의 {n}개(원작 {n - len(hand)} + 손으로 쓴 것 {len(hand)}) → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
