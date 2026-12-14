#!/usr/bin/env python3
"""187차: 올라프 이펙트 데이터 만들기 - 원작 정의 2개 + 원작 이름표·텍스처로 손으로 쓴 정의.

올라프 skin0.bin에 공개된 원작 정의(VfxSystemDefinitionData)는 E 시전(Olaf_Base_E_cas)·Q 도끼(Olaf_Base_Q_mis)뿐이다
(나머지 정의는 여러 스킨 공용 bin(Olaf_Multi_Skins)에 있는데 CommunityDragon에 없다 - 블리츠크랭크·럭스와 같다).
  - 두 정의는 그대로 쓴다. Q 도끼 메시(Olaf_Base_Q_olaf_axe_02.scb)는 공개되지 않아 메시 에미터를 빼고(DROP),
    도끼는 olaf.js가 올라프 모델에서 떼어 낸 진짜 도끼(오른 무기 뼈에 묶인 삼각형)로 그린다.
  - 나머지(평타 휘두르기·적중, Q 시전·꼬리·적중·둔화·꽂힌 도끼·흙먼지·줍기, W, E 휘두르기·적중, R)는 원작 이름표
    (skin0.bin mResourceResolver - Olaf_Q_tar → Olaf_Base_Q_tar 등)와 원작 텍스처(characters/olaf/skins/base/particles)를 쓰고,
    크기·색·시간·움직임은 공식 스킬 영상(ability_0002_P1·Q1·W1·E1·R1)을 보고 손으로 쓴다(정의마다 handAuthored 표시).
  - 원작 애니메이션 이벤트(평타 휘두르기 1~3·치명타, Q 시전, E 손 빛·휘두르기)는 그대로 쓴다.

사용법: python3 -I tools/olaf_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/olaf_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/olaf/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/olaf/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402 - 같은 형식의 값 만들기 도우미

ez.TEX = 'ASSETS/Characters/Olaf/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash

# 원작 정의에서 뺄 에미터
DROP = {
    # DefaultMaterialOverride·DefaultMaterialOverride1: 도끼 메시(.scb 비공개) - olaf.js가 모델에서 떼어 낸 도끼를 그린다
    #   (자식 Olaf_Q_ChildTrail도 이 에미터에 달려 있어 olaf.js가 따로 낸다)
    # Temp_GroundGlow·Temp_GroundGlow1(Q_Shape 바닥 빛 300×220)·GoodOne·GoodOne1(땅 연기 200×150): 블리츠크랭크 Q(178차)와 같은
    #   바닥 판인데 이 엔진은 둘째 텍스처(가림)를 쓰지 않아 큰 띠로 보인다 - 공식 Q1 영상에 바닥 띠가 없어 뺀다
    'Olaf_Base_Q_mis': {'DefaultMaterialOverride', 'DefaultMaterialOverride1', 'Temp_GroundGlow', 'Temp_GroundGlow1', 'GoodOne', 'GoodOne1'},
}

# 공식 영상에서 뽑은 색
WHITE = [1.0, 1.0, 1.0]
CYAN = [0.3, 1.0, 0.88]
CYAN_W = [0.75, 1.0, 0.95]
TEAL = [0.1, 0.75, 0.8]
BLOOD = [0.42, 0.02, 0.03]
BLOOD_L = [0.62, 0.05, 0.05]
CORAL = [1.0, 0.2, 0.2]
CORAL_W = [1.0, 0.45, 0.38]
HOTPINK = [1.0, 0.2, 0.32]
GOLD = [1.0, 0.72, 0.25]
GOLD_W = [1.0, 0.9, 0.6]
ORANGE = [1.0, 0.45, 0.12]
RAGE = [1.0, 0.2, 0.08]
RAGE_W = [1.0, 0.55, 0.3]
VIOLET = [0.62, 0.25, 1.0]
VIOLET_W = [0.9, 0.7, 1.0]
PINK = [1.0, 0.35, 0.95]
DUST = [0.55, 0.47, 0.38]

em = ez.em


def gquad(name, texture, hw, hl, **k):
    """바닥에 눕힌 판."""
    k.setdefault('rot', [90, 0, 0])
    return em(name, texture, prim='quad', size=[hw, hl, hw], nonuniform=True, local=True, ground=True, **k)


def hold(rgb, a, inn=0.004):
    """켜 두는 동안 같은 밝기(끌 때 linger로 사라진다)."""
    return COL([(0, rgb + [0]), (inn, rgb + [a]), (1, rgb + [a])])


def system(name, emitters):
    path = 'Characters/Olaf/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def blood(name, n, speed, size, pos, splat=0, splat_size=40, life=0.55):
    """핏방울(공식 W1 영상 평타: 검붉은 핏방울이 튀고 바닥에 얼룩이 남는다). 원작 피 텍스처가 공개되지 않아
    흰 조각(Q_BitsDissolve)·잎 모양(Leaf)을 검붉게 물들여 쓴다."""
    out = [em(name, 'Olaf_Base_Q_BitsDissolve_01', rate=n, life=life, life_rnd=[0.6, 1.2], size=[size] * 3, size_rnd=[[0.6, 1.4], None, None],
              sphere=15, pos=pos, vel=[speed, speed * 0.8, speed], vel_rnd=[[-1, 1], [0.1, 1], [-1, 1]], accel=[0, -1100, 0],
              rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(BLOOD_L, 1, 0.03, 0.7))]
    if splat:
        out.append(gquad(name + 'Splat', 'Olaf_Base_Leaf', splat_size, splat_size, rate=splat, life=1.6, life_rnd=[0.7, 1.2],
                         size_rnd=[[0.6, 1.3], None, None], cyl=[60, 0], pos=[0, 3, 0], rot_rnd=[None, [0, 360], None], delay=0.08,
                         color=COL([(0, BLOOD + [0]), (0.05, BLOOD + [0.9]), (0.6, BLOOD + [0.8]), (1, BLOOD + [0])])))
    return out


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타 ----------
    # 휘두르기(원작 애니메이션 이벤트 Olaf_BA_Swipe_1~3·Crit, Root 뼈): 공식 영상에는 휘두르는 궤적이 거의 보이지 않는다 - 옅은 흰 궤적만
    for i, (pz, rx) in enumerate([(90, 0), (90, 180), (100, 90)], 1):
        add('Olaf_Base_BA_Swipe_%d' % i, [
            em('Arc', 'Olaf_Base_BA_Trail', life=0.16, size=[95, 55, 55], nonuniform=True, pos=[0, 110, pz], rot=[0, 0, rx], local=True,
               scale=[(0, [0.7] * 3), (1, [1.15] * 3)], color=flash(WHITE, 0.35)),
        ])
    add('Olaf_Base_BA_Swipe_Crit', [
        em('Arc', 'Olaf_Base_BA_Trail', life=0.2, size=[130, 70, 70], nonuniform=True, pos=[0, 110, 100], rot=[0, 0, 30], local=True,
           scale=[(0, [0.7] * 3), (1, [1.2] * 3)], color=flash(GOLD_W, 0.5)),
    ])
    # 적중(공식 W1 영상 1.0·2.0·4.25초, 199차에 P1 영상 9.7~10.7초로 다시 맞춤): 대상 몸에 붉은 빛 덩이 + 큰 검붉은 핏방울이
    # 몸 너비보다 넓게 사방으로 튀고 0.2초쯤 머문다, 바닥에 얼룩
    add('Olaf_Base_BA_tar_01', [
        em('Flash', 'Common_HitEffect', life=0.15, size=[70, 70, 70], pos=[0, 100, 0], color=flash([1.0, 0.55, 0.5], 0.9)),
        em('Glow', 'Olaf_Base_W_Glow_01', life=0.24, size=[95, 95, 95], pos=[0, 100, 0], color=flash([1.0, 0.2, 0.22], 0.85)),
    ] + blood('Blood', 18, 330, 19, [0, 100, 0], splat=3, splat_size=36, life=0.45))
    # 치명타(공식 W1 영상 3.25초, P1 영상 10.0·11.2초): 대상 몸통만 한 금빛·흰 섬광이 크게, 피가 더 많이
    add('Olaf_Base_BA_tar_crit_01', [
        em('Flash', 'Orange_Attack_Buf_10', life=0.22, size=[170, 170, 170], pos=[0, 100, 0], spin=[90, 0, 0], color=flash(GOLD_W)),
        em('Glow', 'Olaf_Base_W_Glow_01', life=0.25, size=[170, 170, 170], pos=[0, 100, 0], color=flash([1.0, 0.85, 0.55], 0.95)),
        em('Core', 'Flare-OmniMax', life=0.16, size=[110, 110, 110], pos=[0, 100, 0], color=flash(WHITE, 0.9)),
    ] + blood('Blood', 22, 360, 19, [0, 100, 0], splat=4, splat_size=40, life=0.45))

    # ---------- Q 역류 ----------
    # 시전(원작 애니메이션 이벤트 Olaf_Q_cas - 무기 뼈): 던지는 손에 청록 빛
    add('Olaf_Base_Q_cas', [
        # 207차 비교: 공식 Q1 0.2~0.3초는 치켜든 도끼에 청록 불꽃이 붙어 있는데 녹화에서는 도끼를 들기 전에 빛이 꺼졌다 -
        #   더 오래, 도끼(무기 뼈)를 따라가게(bind 1), 도끼 뒤로 청록 알갱이(불꽃)가 흘러 남게. 둥근 빛을 크게(95) 하면 흐린 공처럼 보여 작게 둔다
        em('Glow', 'Olaf_Base_Q_Glow_01', life=0.55, size=[62, 62, 62], bind=1, color=fade(CYAN, 0.95, 0.05, 0.6)),
        em('Flame', 'Olaf_Base_Q_Small_Mote', single=False, rate=90, lifetime=0.45, life=0.35, life_rnd=[0.6, 1.2], size=[34, 34, 34],
           size_rnd=[[0.5, 1.3], None, None], sphere=18, vel=[0, 60, 0], vel_rnd=[[-1, 1], [0, 1], [-1, 1]], blend=4, color=fade(CYAN, 1, 0.05, 0.5)),
        em('Spark', 'Olaf_Base_Q_Small_Mote', rate=8, life=0.4, life_rnd=[0.6, 1.2], size=[14, 14, 14], sphere=20,
           vel=[120, 160, 120], vel_rnd=[[-1, 1], [0, 1], [-1, 1]], drag=[2, 2, 2], color=fade(CYAN_W, 1, 0.05, 0.5)),
    ])
    # 날아가는 도끼 뒤 반짝이(원작 자식 이름표 Olaf_Q_ChildTrail): 공식 Q1 영상 0.7~1.4초 - 도끼가 지나간 자리에 청록 반짝이가
    #   남아 천천히 떠오르다 사라진다(약 0.8초). 도끼를 따라가는 시스템에서 입자는 제자리에 남는다(bind 0).
    # 1차 녹화: 반짝이(크기 16)가 작고 파랗게 보였다(Q_Small_Mote는 가운데 점이 작다, SparkMote는 텍스처가 파랗다) - 크게·더하기 블렌드·청록으로
    add('Olaf_Base_Q_ChildTrail', [
        em('Motes', 'Olaf_Base_Q_Small_Mote', single=False, rate=80, life=0.8, life_rnd=[0.6, 1.2], size=[42, 42, 42], size_rnd=[[0.5, 1.3], None, None],
           sphere=40, vel=[0, 120, 0], vel_rnd=[[-0.4, 0.4], [0.4, 1.2], [-0.4, 0.4]], drag=[1.5, 1.5, 1.5], blend=4, color=fade(CYAN_W, 1, 0.05, 0.55)),
    ])
    # 적중(공식 Q1 영상 0.95~1.4초): 대상 발밑에서 청록 빛살이 사방으로 터지고, 청록 반짝이가 대상 둘레로 솟아오른다
    add('Olaf_Base_Q_tar', [
        # 207차 비교: 공식 적중은 흰빛보다 진한 청록 - 터짐을 청록으로, 몸을 두르는 청록 고리(약 0.4초)를 더한다
        em('Burst', 'Common_Shadow_Step_17', life=0.35, size=[120, 120, 120], pos=[0, 70, 0], scale=[(0, [0.5] * 3), (1, [1.3] * 3)],
           color=flash(CYAN, 1.0)),
        em('Halo', 'Ring_Cas', life=0.45, size=[110, 110, 110], pos=[0, 90, 0], scale=[(0, [0.7] * 3), (1, [1.6] * 3)], color=flash(CYAN, 1.0)),
        em('Star', 'Olaf_Base_Q_Impact_04', life=0.25, size=[140, 140, 140], pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=flash(CYAN_W)),
        em('Glow', 'Olaf_Base_Q_Glow_01', life=0.4, size=[140, 140, 140], pos=[0, 70, 0], color=flash(TEAL, 0.8)),
        gquad('Ground', 'Olaf_Base_Q_Glow_01', 130, 130, life=0.5, color=flash(CYAN, 0.6)),
        # 1차 녹화: 솟는 반짝이가 거의 안 보였다 - 공식(0.95~1.4초)처럼 많이·크게
        # 207차 비교: 공식은 몸 높이 두 배쯤까지 진한 청록 알갱이가 분수처럼 솟는다 - 더 빠르게, 진한 청록
        em('Rise', 'Olaf_Base_Q_Small_Mote', rate=90, life=0.9, life_rnd=[0.6, 1.2], size=[44, 44, 44], size_rnd=[[0.5, 1.3], None, None],
           cyl=[60, 60], pos=[0, 20, 0], vel=[0, 520, 0], vel_rnd=[[-0.3, 0.3], [0.4, 1.2], [-0.3, 0.3]], drag=[1.2, 1.2, 1.2], blend=4,
           color=fade(CYAN, 1, 0.05, 0.55)),
    ])
    # 둔화(원작 이름표 olaf_waterLog_Slow - 정의 비공개라 이 이름으로 손으로 쓴다): 둔화 동안 발밑에서 청록 반짝이가 조금씩 오른다
    add('Olaf_Base_Q_slow', [
        em('Motes', 'Olaf_Base_Q_Small_Mote', single=False, rate=10, life=0.7, life_rnd=[0.6, 1.2], size=[30, 30, 30], cyl=[45, 0], pos=[0, 10, 0],
           vel=[0, 120, 0], vel_rnd=[None, [0.5, 1.2], None], bind=1, blend=4, color=fade(CYAN_W, 0.9, 0.1, 0.5)),
        gquad('Pool', 'Olaf_Base_Q_Glow_01', 70, 70, life=60, bind=1, linger=0.3, color=hold(TEAL, 0.35)),
    ])
    # 꽂힌 도끼(원작 이름표 Olaf_Q_Axe_Ally): 공식 Q1 영상 1.5~5초 - 도끼 머리 밑 바닥에 파란 반원 표시(도끼는 olaf.js가 그린다)
    # 202차: 공식 영상에서 표시는 날 밑의 작은 파란 원(지름 약 80)이고 1.5초쯤마다 나타났다 사라진다(1.5초 없음·3초 있음·4초 없음·5초 있음)
    add('Olaf_Base_Q_Axe_Ally', [
        gquad('Ring', 'Ring_Cas', 40, 40, single=False, rate=0.7, life=1.3, pos=[0, 3, 0], scale=[(0, [0.75] * 3), (1, [1.1] * 3)],
              color=COL([(0, [0.3, 0.5, 1.0, 0]), (0.2, [0.3, 0.5, 1.0, 0.95]), (0.7, [0.3, 0.5, 1.0, 0.8]), (1, [0.3, 0.5, 1.0, 0])])),
        gquad('Glow', 'Olaf_Base_Q_Glow_01', 38, 38, single=False, rate=0.7, life=1.3, pos=[0, 2, 0],
              color=COL([(0, [0.2, 0.45, 1.0, 0]), (0.2, [0.2, 0.45, 1.0, 0.6]), (0.7, [0.2, 0.45, 1.0, 0.45]), (1, [0.2, 0.45, 1.0, 0])])),
    ])
    # 도끼가 꽂힐 때 흙먼지(원작 이름표 Olaf_Q_Axe_Smoke)
    add('Olaf_Base_Q_Axe_Smoke', [
        em('Dust', 'Olaf_Base_Q_GroundSmoke02', rate=5, life=0.6, life_rnd=[0.7, 1.2], size=[40, 40, 40], size_rnd=[[0.7, 1.3], None, None],
           sphere=20, pos=[0, 20, 0], vel=[90, 60, 90], vel_rnd=[[-1, 1], [0.2, 1], [-1, 1]], drag=[3, 3, 3],
           scale=[(0, [0.6] * 3), (1, [1.6] * 3)], color=fade(DUST, 0.55, 0.05, 0.4)),
    ])
    # 도끼를 주울 때(원작 이름표 Olaf_Q_buf_pickup): 몸에 청록 섬광 고리 + 솟는 반짝이
    add('Olaf_Base_Q_buf_pickup', [
        em('Ring', 'Ring_Cas', life=0.35, size=[60, 60, 60], pos=[0, 90, 0], scale=[(0, [0.6] * 3), (1, [1.8] * 3)], color=flash(CYAN_W, 0.9)),
        em('Glow', 'Olaf_Base_Q_Glow_01', life=0.4, size=[120, 120, 120], pos=[0, 100, 0], color=flash(CYAN, 0.7)),
        em('Rise', 'Olaf_Base_Q_Small_Mote', rate=30, life=0.8, life_rnd=[0.6, 1.2], size=[36, 36, 36], cyl=[50, 60], pos=[0, 20, 0],
           vel=[0, 220, 0], vel_rnd=[None, [0.5, 1.2], None], bind=1, blend=4, color=fade(CYAN_W, 1, 0.05, 0.5)),
    ])

    # ---------- W 버티기 ----------
    # 발동(공식 W1 영상 3.25초): 올라프 둘레에 금빛·주황 고리 빛이 확 퍼지고 십자 빛살이 번쩍
    add('Olaf_Base_W_cas', [
        # 207차 비교: 공식은 몸에 크고 밝은 금빛·흰 빛살이 터지는데 녹화는 고리·빛살이 약했다 - 크게·밝게
        em('Ring', 'Olaf_W_Enhanced_PulseWave', life=0.4, size=[130, 130, 130], pos=[0, 100, 0], scale=[(0, [0.5] * 3), (1, [1.5] * 3)],
           color=flash(GOLD_W, 1.0)),
        em('Rays', 'Orange_Attack_Buf_10', life=0.35, size=[230, 230, 230], pos=[0, 110, 0], spin=[60, 0, 0], color=flash(GOLD_W)),
        em('Glow', 'Olaf_Base_W_Glow_01', life=0.4, size=[210, 210, 210], pos=[0, 100, 0], color=flash(GOLD, 0.95)),
    ])
    # 202차(공식 W1 영상 3.45~3.6초 확대): 발동 때 두 도끼(무기 뼈마다) 둘레에 주황·빨강 고리 두 겹이 퍼진다 - 원작 이름표 없음, olaf.js가 뼈마다 낸다
    add('Olaf_Base_W_cas_weap', [
        # 207차 비교: 녹화에서는 발동 빛에 묻혀 거의 안 보였다 - 공식(W1 영상 3.45~3.8초)은 몸통만 한 주황 원판이 발동 빛보다 조금 늦게 퍼진다.
        #   크게, 0.15초 늦게, 원판(빛)을 채워서
        em('Ring', 'Olaf_W_Enhanced_PulseWave', life=0.45, size=[120, 120, 120], delay=0.15, scale=[(0, [0.5] * 3), (1, [1.2] * 3)], color=flash(ORANGE, 1.0)),
        em('Ring2', 'Olaf_W_Enhanced_PulseWave', life=0.5, size=[85, 85, 85], delay=0.21, scale=[(0, [0.4] * 3), (1, [1.2] * 3)], color=flash(RAGE, 0.95)),
        em('Glow', 'Olaf_Base_W_Glow_01', life=0.45, size=[130, 130, 130], delay=0.15, scale=[(0, [0.6] * 3), (1, [1.1] * 3)],
           color=fade([1.0, 0.35, 0.1], 1.0, 0.1, 0.5)),
    ])
    # 지속(원작 이름표 Olaf_W_buf_blood - 무기 뼈마다). 202차: 공식 W1 영상 3.6~8.6초 확대 - 도끼에 보라·분홍 전기가 튀고(5초 내내)
    #   핏방울이 떨어진다. 붉은 빛은 거의 안 보인다(옅게).
    add('Olaf_Base_W_buf_blood', [
        em('Glow', 'Olaf_Base_W_Glow_01', life=60, size=[35, 35, 35], bind=1, linger=0.2, color=hold(RAGE, 0.25)),
        em('Arc', 'Common_Lightning_03', single=False, rate=9, life=0.14, life_rnd=[0.7, 1.3], size=[22, 40, 22], nonuniform=True, sphere=18, bind=1,
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], blend=4, color=flash(VIOLET_W, 1.0)),
        em('ArcPink', 'Common_Lightning_03', single=False, rate=5, life=0.12, size=[16, 32, 16], nonuniform=True, sphere=22, bind=1,
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], blend=4, color=flash(PINK, 0.9)),
        em('Drip', 'Olaf_Base_W_Small_Mote', single=False, rate=8, life=0.5, life_rnd=[0.6, 1.2], size=[9, 9, 9], sphere=25,
           accel=[0, -500, 0], color=fade(BLOOD_L, 1, 0.05, 0.6)),
    ])
    # 보호막(원작 이름표 Olaf_W_shield): 몸을 감싸는 금빛 막(2.5초 - 보호막이 끝나면 끈다)
    add('Olaf_Base_W_shield', [
        # 1차 녹화: 금빛 고리가 보호막 내내 또렷했다 - 공식 W1 영상은 발동 때만 고리가 보인다(202차: 더 옅게)
        # 207차 비교: 0.1로 옅게 해도 몸 둘레 고리가 회색 테로 남아 보였다 - 공식에는 지속 고리가 없어 뺀다
        em('Fill', 'Olaf_Base_W_Glow_01', life=60, size=[110, 110, 110], pos=[0, 100, 0], bind=1, linger=0.25, color=hold(ORANGE, 0.07)),
    ])
    # 202차: 흡혈 회복(공식 W1·P1 영상 4.6~8.6초) - 평타로 체력을 회복할 때 올라프 몸에 초록 반짝이가 몇 개 솟는다
    add('Olaf_Base_P_lifesteal', [
        em('Motes', 'Olaf_Base_W_Small_Mote', single=False, rate=14, lifetime=0.25, life=0.6, life_rnd=[0.7, 1.2], size=[14, 14, 14],
           size_rnd=[[0.6, 1.3], None, None], cyl=[45, 90], pos=[0, 40, 0], vel=[0, 110, 0], vel_rnd=[None, [0.5, 1.2], None], bind=1, blend=4,
           color=fade([0.35, 1.0, 0.35], 1, 0.08, 0.5)),
    ])

    # ---------- E 무모한 강타 ----------
    # 휘두르기(원작 이름표 Olaf_E_Swipe): 공식 E1 영상 1.45초 - 대상에 분홍·보라 번개가 하늘에서 내리꽂힌다.
    #   원작 애니메이션 이벤트는 Spell3 14프레임(0.47초)인데 피해는 시전 0.25초에 들어가 번개가 늦게 보였다(2차 녹화) - olaf.js가 피해 순간 대상 자리에 낸다
    add('Olaf_Base_E_Swipe', [
        # 1차 녹화: 가는 보라 줄로 보였다 - 공식은 굵은 분홍 번개(흰 가운데)
        # 202차: 번개 판이 카메라를 봐서 아래 절반이 대상보다 화면 아래로 뚫고 내려갔다 - 공식처럼 대상에서 끝나게 위로 올린다
        # 207차 비교: 아직 가늘고 보랏빛이었다 - 굵게. 텍스처 가장자리가 푸른빛이라 분홍·자홍을 곱하면 보라로 보여 파랑을 덜어 낸 색으로,
        #   공식처럼 짧게(약 0.15초)
        em('Bolt', 'Common_Lightning_03', life=0.17, size=[220, 300, 220], nonuniform=True, pos=[0, 480, 0], blend=4, color=flash(HOTPINK, 1.0)),
        em('BoltCore', 'Common_Lightning_03', life=0.14, size=[100, 300, 100], nonuniform=True, pos=[0, 480, 0], blend=4, color=flash(WHITE, 0.9)),
        em('Rays', 'Orange_Attack_Buf_10', life=0.2, size=[150, 150, 150], pos=[0, 90, 0], spin=[90, 0, 0], color=flash(WHITE, 0.9)),
        em('Flash', 'Olaf_Base_W_Glow_01', life=0.2, size=[110, 110, 110], pos=[0, 80, 0], color=flash(VIOLET, 1.0)),
    ])
    # 적중(공식 E1 영상 1.5~1.9초): 대상에 흰·보라 섬광, 보라 반짝이가 흩어지고 피가 튄다
    add('Olaf_Base_E_tar', [
        em('Flash', 'Flare-OmniMax', life=0.25, size=[140, 140, 140], pos=[0, 90, 0], color=flash(VIOLET_W)),
        em('Arcs', 'Olaf_Base_W_BitsDissolve_01', rate=6, life=0.25, life_rnd=[0.6, 1.2], size=[55, 55, 55], sphere=40, pos=[0, 90, 0],
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(VIOLET_W)),
        em('Motes', 'Olaf_Base_W_Small_Mote', rate=14, life=0.9, life_rnd=[0.6, 1.2], size=[12, 12, 12], sphere=40, pos=[0, 90, 0],
           vel=[220, 220, 220], vel_rnd=[[-1, 1], [0, 1], [-1, 1]], drag=[2, 2, 2], color=fade(VIOLET_W, 1, 0.05, 0.6)),
        gquad('Ground', 'Olaf_Base_W_Glow_01', 110, 110, life=0.6, color=fade(VIOLET, 0.6, 0.05, 0.4)),
        # 207차 비교: 공식은 번개 뒤 대상 둘레에 보라 네 갈래 별빛이 흩어져 반짝인다
        em('Glints', 'Olaf_Base_Q_Impact_04', rate=8, life=0.5, life_rnd=[0.6, 1.2], size=[55, 55, 55], size_rnd=[[0.6, 1.3], None, None],
           sphere=100, pos=[0, 110, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], blend=4, color=fade(VIOLET_W, 1, 0.1, 0.5)),
    ] + blood('Blood', 34, 380, 19, [0, 90, 0], splat=5, splat_size=44, life=0.6))  # 202차: 공식 E1 영상 0.53~0.73초 - 피가 많이 크게 튄다

    # ---------- R 라그나로크 ----------
    # 사용(공식 R1 영상 2.3초): 몸에 붉은·주황 섬광
    add('Olaf_Base_R_cas', [
        em('Flash', 'Orange_Attack_Buf_10', life=0.3, size=[150, 150, 150], pos=[0, 110, 0], spin=[80, 0, 0], color=flash(RAGE_W)),
        em('Glow', 'Olaf_Base_W_Glow_01', life=0.45, size=[170, 170, 170], pos=[0, 100, 0], color=flash(RAGE, 0.9)),
        em('Embers', 'Olaf_Base_R_Small_Mote', rate=20, life=0.7, life_rnd=[0.6, 1.2], size=[12, 12, 12], cyl=[60, 120], pos=[0, 30, 0],
           vel=[0, 200, 0], vel_rnd=[[-0.4, 0.4], [0.5, 1.2], [-0.4, 0.4]], color=fade(GOLD_W, 1, 0.05, 0.5)),
    ])
    # 지속(공식 R1 영상 2.5~9초): 몸 전체가 붉은·주황빛으로 물든다(몸에 덧칠 - 가장자리는 더 밝다)
    att = em('Body', 'Olaf_Base_R_Red_Overlay', life=60, size=[1, 1, 1], bind=1, linger=0.3, blend=1, color=hold(CORAL, 0.45))
    # 202차: 영상처럼 분홍빛 도는 진한 빨강. 207차 비교: 더하기 블렌드라 주황 피부·노란 머리에 빨강이 더해져 살구색으로 떴다 -
    #   알파 블렌드(1)로 몸을 붉게 덮는다(0.6은 몸 모양이 안 보여 0.45), 가장자리 반사도 낮춘다(0.8이면 바랜 분홍)
    att['primitive'] = {'__type': 'VfxPrimitiveAttachedMesh'}
    att['reflectionDefinition'] = {'reflectionOpacityDirect': 0.0, 'reflectionOpacityGlancing': 0.55, 'reflectionFresnel': 0.5,
                                   'reflectionFresnelColor': CORAL_W + [1.0], '__type': 'VfxReflectionDefinitionData'}
    add('Olaf_Base_R_buf', [att])
    # 무기(원작 이름표 Olaf_R_buff_weap - 무기 뼈마다): 도끼에 금빛 십자 반짝임이 번갈아 번쩍
    add('Olaf_Base_R_buff_weap', [
        em('Glint', 'Orange_Attack_Buf_10', single=False, rate=3, life=0.35, size=[55, 55, 55], size_rnd=[[0.6, 1.2], None, None], sphere=25, bind=1,
           spin=[90, 0, 0], color=flash(GOLD_W)),
        em('Glow', 'Olaf_Base_W_Glow_01', life=60, size=[40, 40, 40], bind=1, linger=0.2, color=hold(ORANGE, 0.4)),
    ])
    return S


# 칸 나뉜 텍스처(입자마다 아무 칸이나): 파일 이름 → (가로, 세로)
SHEETS = {
    'olaf_base_q_bitsdissolve_01': (2, 2), 'olaf_base_w_bitsdissolve_01': (2, 2), 'olaf_base_leaf': (2, 2), 'olaf_base_q_impact_04': (2, 2),
    'olaf_base_sparkmote': (2, 2), 'olaf_base_q_groundsmoke02': (1, 2), 'common_lightning_03': (2, 1),
}


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    for v in data['vfx'].values():
        if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData':
            names = DROP.get(v.get('particleName') or '', set())
            v['complexEmitterDefinitionData'] = [e for e in v.get('complexEmitterDefinitionData', []) if e.get('emitterName') not in names]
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
