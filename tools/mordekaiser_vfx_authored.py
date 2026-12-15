#!/usr/bin/env python3
"""164차: 모데카이저 이펙트 데이터 만들기 - 원작 정의 12개 + 원작 텍스처로 손으로 쓴 정의.

모데카이저 skin0.bin에 들어 있는 원작 정의(VfxSystemDefinitionData)는 12개뿐이다:
  패시브 오라(Passive_buf_AOE·_Ally)·끝(Passive_Buff_End)·적중(Passive_Hit_Streak·_Linger), W 보호막(W_Shields)·회복(W_Shield_Consume),
  Q·R 철퇴 빛(Q_Mace·R_Mace - 몸에 그림), 죽음(Death), 귀환(Recall_Stairs) 등.
나머지(Q 내려찍기·E 손아귀·R 죽음의 세계·평타 적중)는 여러 스킨 공용 bin(Mordekaiser_Multi_Skins_...)에 있는데,
CommunityDragon 내려받기 목록에 없다(최신·12~14 패치 확인, 이즈리얼 162차와 같다. 9.20·10.x 옛 bin도 정의 12개 이하).
그래서 그 이펙트는 원작 이름표(mResourceResolver)·원작 텍스처·애니메이션 이벤트는 그대로 쓰고, 크기·색·시간·움직임은
공식 스킬 영상(ability_0082_Q1·W1·E1·R1·P1)을 보고 손으로 쓴다(정의마다 handAuthored 표시).
원작 메시(.scb)는 공개되지 않아 src/vfx/lol_vfx_meshes.js에 근사 모양(mordekaiser_*)을 둔다.

사용법: python3 tools/mordekaiser_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/mordekaiser_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/mordekaiser/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/mordekaiser/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402 - 같은 형식의 값 만들기 도우미(F·V3·C3·COL·fade·flash·em)를 쓴다

ez.TEX = 'ASSETS/Characters/Mordekaiser/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash
MESH = 'ASSETS/Characters/Mordekaiser/Skins/Base/Particles/'

# 공식 영상에서 뽑은 색(모데카이저는 초록·청록·검은 연기)
GREEN = [0.3, 1.0, 0.55]
GREEN_D = [0.1, 0.65, 0.35]
Q_IND = [0.3, 1.0, 0.4]  # 215차: Q 예고 테두리(공식 영상의 밝은 초록)
Q_TEAL = [0.25, 1.0, 0.75]
E_TEAL = [0.15, 1.0, 0.62]  # 218차: 공식 E 구덩이의 청록빛 초록
E_TEAL_D = [0.05, 0.75, 0.48]
E_POOL = [0.24, 2.3, 1.3]  # 219차: 구덩이 바닥색 - 공식 E1 프레임 중앙값 ≈ (15,145,85). Ground_B 텍스처가 어두워(≈0.25) 그만큼 곱해 둔다
E_HAND = [0.32, 1.12, 0.52]  # 219차: 단색 텍스처(Common_Color-Hold)에 공식 E1 0.5~0.6초 손 색(연두, 반투명)
E_HAND_C = [0.8, 1.1, 0.85]  # 219차: 손 - 구덩이보다 밝은 연두빛. 손 메시 UV 자리의 Ground_B_Glow 밝기가 ≈0.27(밝은 곳 ≈0.8) - 밝은 곳이 하얗게 날아가지 않게 연두빛으로
E_TEAL_B = [0.25, 1.9, 1.15]  # 더하기 빛(1 넘김 = 밝게)
PIT_OPEN = [(0, [1, 1, 0.02]), (0.18, [1, 1, 1]), (0.68, [1, 1, 1]), (0.8, [0.82, 1, 0.55]), (0.92, [0.62, 1, 0.04]), (1, [0.55, 1, 0.02])]  # 218차: 펼침 0.12초 · 접힘 0.45~0.6초. 222차: 접힐 때 양옆도 안쪽으로 오므라든다
PIT_GROW = [(0, [1, 1, 0.2]), (0.25, [1, 1, 1]), (1, [1, 1, 1])]  # 216차: E 구덩이가 길이 방향으로 펼쳐진다(0.17초)  # 215차: Q 충전 구(공식 영상의 청록)
CYAN = [0.4, 1.0, 0.85]
CYAN_W = [0.82, 1.0, 0.96]
DARK = [0.55, 0.45, 0.55]  # 빼기(blend 2): 바닥·몸을 어둡게


def em(name, texture, **k):
    """ezreal em + 메시(mesh=이름)·빼기 섞기(blend=2)·UV 흐름(uvscroll)."""
    mesh = k.pop('mesh', None)
    uvs = k.pop('uvscroll', None)
    e = ez.em(name, texture, **k)
    if mesh:
        e['primitive'] = {'mMesh': {'mSimpleMeshName': MESH + mesh + '.scb', '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
    if uvs:
        e['birthUvScrollRate'] = {'constantValue': [float(uvs[0]), float(uvs[1])], '__type': 'ValueVector2'}
    return e


def gquad(name, texture, hw, hl, **k):
    """바닥에 눕힌 판: 반폭 hw, 반길이 hl(시스템 앞 방향으로 길다)."""
    return em(name, texture, prim='quad', size=[hw, hl, hw], nonuniform=True, rot=[90, 0, 0], local=True, ground=True, **k)


def gquad_up(name, texture, hw, hl, **k):
    """215차: 바닥에 눕힌 판인데 텍스처 위쪽이 시스템 앞(조준 방향)을 향한다 - 반폭 hw(옆), 반길이 hl(앞).
    ArbitraryQuad는 텍스처 위 = 로컬 +X라 gquad(rot [90,0,0])로 깔면 세로로 긴 원작 바닥 텍스처(Q 예고·금)가 옆으로 90° 돌아간다."""
    return em(name, texture, prim='quad', size=[hl, hw, hl], nonuniform=True, rot=[90, -90, 0], local=True, ground=True, **k)


def sparks(name, rgb, n, speed, size, life=0.5, texture='Mordekaiser_Base_Embers', up=0.0, delay=None, sphere=20):
    k = dict(rate=n, life=life, life_rnd=[0.6, 1.2], size=[size, size, size], size_rnd=[[0.5, 1.2], None, None], sphere=sphere,
             vel=[speed, 0, 0], vel_rnd=[[0.4, 1.0], None, None], drag=[3, 3, 3], color=fade(rgb, 1, 0.05, 0.4))
    if up:
        k['accel'] = [0, up, 0]
    if delay is not None:
        k['delay'] = delay
    return em(name, texture, **k)


def system(name, emitters):
    path = 'Characters/Mordekaiser/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타 ----------
    # 철퇴 휘두름(애니메이션 이벤트 AutoAttack_L2R_A·R2L_A - 몸 기준 뼈): 앞쪽 반원 초록 궤적
    for side in ('L2R', 'R2L'):
        add('Mordekaiser_Base_AutoAttack_%s_A' % side, [
            em('Swipe', 'Mordekaiser_Base_AutoAttackSwipe', mesh='mordekaiser_ha_swipe_' + side.lower(), life=0.22, size=[1, 1, 1],
               color=COL([(0, GREEN + [0]), (0.15, GREEN + [0.9]), (0.5, GREEN_D + [0.6]), (1, GREEN_D + [0])])),
        ])
    # 적중(공식 P1 영상 평타): 대상에 초록·청록 섬광과 불티, 가운데가 잠깐 어두워진다
    hit = [
        em('Dark', 'Mordekaiser_Base_Z_darkFuzz', blend=2, life=0.3, size=[70, 70, 70], pos=[0, 90, 0], color=flash(DARK, 0.8)),
        em('Flash', 'Mordekaiser_Base_Z_Flash', life=0.22, size=[85, 85, 85], pos=[0, 90, 0], scale=[(0, [0.6] * 3), (1, [1.2] * 3)], color=flash(CYAN_W)),
        em('Glow', 'Mordekaiser_Z_SoftSphere', life=0.3, size=[80, 80, 80], pos=[0, 90, 0], color=flash(GREEN, 0.7)),
        sparks('Sparks', GREEN, 8, 280, 8),
    ]
    add('Mordekaiser_Base_BA_tar_L2R', hit)
    add('Mordekaiser_Base_BA_tar_R2L', hit)

    # ---------- Q 말살 ----------
    # 예고(공식 Q1 영상 0.4~0.9초): 철퇴가 떨어질 자리에 들쭉날쭉한 초록 테두리(원작 Q_GroundWarning)가 깔린다. 길이 ≈ 사거리, 끝 폭 ≈ 320
    # 215차: 공식 Q1 프레임 대조 - 예고는 모데카이저 앞 0.35~1.0 구간(가운데 ≈ 430)의 사다리꼴 물결 테두리이고, 가로·세로가 비슷하다
    #   (예전 반길이 330은 모데카이저 발밑부터 길게 늘어져 손톱 자국 같았다). 색은 밝은 초록(흰빛 겹침 없음).
    add('Mordekaiser_Base_Q_IndicatorTrap', [
        gquad_up('Edge', 'Mordekaiser_Q_GroundWarning_A', 180, 285, pos=[0, 0, -60], life=0.6, color=COL([(0, Q_IND + [0]), (0.12, [0.45, 1.6, 0.6, 1]), (0.8, Q_IND + [1]), (1, Q_IND + [0])])),
        gquad_up('EdgeGlow', 'Mordekaiser_Q_GroundWarning_A', 190, 295, pos=[0, 0, -60], life=0.6, color=COL([(0, Q_IND + [0]), (0.12, Q_IND + [0.5]), (0.8, Q_IND + [0.4]), (1, Q_IND + [0])])),
        gquad_up('Fill', 'Mordekaiser_Q_GroundWarning_B', 175, 280, pos=[0, 0, -60], life=0.6, color=COL([(0, GREEN_D + [0]), (0.2, GREEN_D + [0.45]), (0.8, GREEN_D + [0.4]), (1, GREEN_D + [0])])),
    ])
    # 철퇴 충전(애니메이션 이벤트 Spell1 - 철퇴 뼈): 철퇴 머리에 초록 빛이 모인다
    # 215차: 빛이 철퇴를 따라가게(bind) - 예전엔 낸 자리에 남아 철퇴가 내려간 뒤 허공에 초록 공이 떠 있었다
    add('Mordekaiser_Base_Q_Mace_Charge', [
        em('Glow', 'Mordekaiser_Z_SoftSphere', life=0.5, bind=1, size=[110, 110, 110], scale=[(0, [0.4] * 3), (0.7, [1] * 3), (1, [1.2] * 3)], color=fade(Q_TEAL, 0.8, 0.3, 0.8)),
        em('Flare', 'Mordekaiser_Base_Z_Flash', life=0.5, bind=1, size=[70, 70, 70], spin=[200, 0, 0], color=fade(CYAN_W, 1, 0.4, 0.8)),
        em('Wisps', 'Mordekaiser_Base_Z_wisps_blend', single=False, rate=30, life=0.4, size=[30, 30, 30], sphere=50, vel=[0, 60, 0], color=fade(GREEN, 0.8, 0.1, 0.5)),
    ])
    # 167차: 내려찍기 직전 몸 전체를 감싸는 큰 초록 구(공식 Q1 영상 0.5초). 원작 이름이 아닌 이 저장소의 이름(정의 공개 안 됨)
    add('Mordekaiser_Base_Q_Charge_Body', [
        em('Orb', 'Mordekaiser_Z_SoftSphere', life=0.55, size=[190, 210, 190], nonuniform=True, pos=[0, 120, 0],
           scale=[(0, [0.5] * 3), (0.55, [1] * 3), (1, [1.1] * 3)], color=COL([(0, Q_TEAL + [0]), (0.3, Q_TEAL + [0.8]), (0.7, Q_TEAL + [0.65]), (1, Q_TEAL + [0])])),
        em('Core', 'Mordekaiser_Base_Z_Flash', life=0.45, size=[120, 120, 120], pos=[0, 130, 0], spin=[150, 0, 0], color=fade(CYAN_W, 0.7, 0.4, 0.8)),
        em('Motes', 'Mordekaiser_Base_W_Small_Mote', single=False, rate=40, lifetime=0.4, life=0.4, size=[14, 14, 14], sphere=160, pos=[0, 120, 0],
           vel=[0, 50, 0], color=fade(GREEN, 1, 0.1, 0.5)),
    ])
    # 208차: 휘두름 자국(공식 Q1 영상 0.70~0.83초 - 철퇴가 머리 위에서 땅으로 내려오는 길을 따라 굵은 초록 불꽃 자국이 남는다).
    #   원작 이름이 아닌 이 저장소의 이름(정의 공개 안 됨). 철퇴 뼈에 붙여 내려찍기 직전 0.1초쯤 낸다(mordekaiser.js)
    add('Mordekaiser_Base_Q_Swing', [
        em('Smear', 'Mordekaiser_Base_E_Cast_Trail', single=False, rate=90, life=0.22, size=[95, 95, 95], prim='trail', rot=[90, 0, 0], local=True,
           cutoff=700, tile=700, linger=0.25, color=COL([(0, CYAN_W + [1]), (0.3, GREEN + [0.9]), (1, GREEN_D + [0])])),
        em('Head', 'Mordekaiser_Z_SoftSphere', life=0.2, size=[110, 110, 110], bind=1, color=fade(CYAN, 0.9, 0.2, 0.5)),
    ])
    # R 시전 때 철퇴 머리 빛(원작 애니메이션 이벤트 R_Mace_Head - 정의는 공개되지 않음): Q 충전과 같은 빛을 조금 길고 크게
    add('Mordekaiser_Base_R_Mace_Head', [
        em('Glow', 'Mordekaiser_Z_SoftSphere', life=0.8, size=[140, 140, 140], scale=[(0, [0.4] * 3), (0.5, [1] * 3), (1, [1.2] * 3)], color=fade(CYAN, 0.8, 0.2, 0.7)),
        em('Flare', 'Mordekaiser_Base_Z_Flash', life=0.6, size=[90, 90, 90], spin=[200, 0, 0], color=fade(CYAN_W, 1, 0.3, 0.7)),
    ])
    # 내려찍기(공식 Q1 영상 0.9초): 별 모양 청록 섬광(원작 Q_GroundHitGlow) + 바닥 금(Q_GroundHit, 어둡게 1초 남음) + 흙먼지·불티
    impact = [
        # 222차: 앞뒤로 길게(반길이 205 → 285, 가운데를 모데카이저 쪽으로 60) - 판정(앞 625)을 덮게. 예고(IndicatorTrap)도 같게.
        # 222차: 텍스처 가장자리 알파(≈61)가 남아 네모 판 테두리가 비쳐 보였다 - alphaRef로 옅은 가장자리를 잘라 내고(사라질 때도 금이 안쪽부터
        #   줄어든다), 너무 진하고 오래 남던 어두운 자국을 옅고 짧게(1.3초 → 0.9초)
        dict(gquad_up('Crack', 'Mordekaiser_Q_GroundHit', 180, 285, pos=[0, 0, -60], blend=2, life=0.9, color=COL([(0, DARK + [0.75]), (0.5, DARK + [0.6]), (1, DARK + [0])])), alphaRef=60),
        # 167차: 금이 0.7초쯤 또렷이 남는다(공식) - 어두운 청록 알파 층을 겹친다
        # 215차: 공식의 금 자리는 회색 돌빛(검은 청록이 아니다)
        dict(gquad_up('CrackShade', 'Mordekaiser_Q_GroundHit', 180, 285, pos=[0, 0, -60], blend=1, life=0.85, color=COL([(0, [0.22, 0.25, 0.24, 0.7]), (0.5, [0.2, 0.23, 0.22, 0.6]), (1, [0.2, 0.23, 0.22, 0])])), alphaRef=60),
        # 208차 비교: 공식은 땅에 별 모양 청록 금빛이 터지는데 녹화에서는 둥근 흰 공(Flash·Glow·MegaFlash)이 덮어 별이 안 보였다 -
        #   둥근 빛은 작고 옅게, 별은 크게 두 겹
        gquad_up('Star', 'Mordekaiser_Q_GroundHitGlow', 200, 240, life=0.45, color=flash(CYAN_W)),
        gquad_up('Star2', 'Mordekaiser_Q_GroundHitGlow', 180, 220, life=0.6, color=fade(CYAN, 0.9, 0.05, 0.6)),
        em('Flash', 'Mordekaiser_Base_Z_Flash', life=0.1, size=[90, 90, 90], pos=[0, 60, 0], color=flash(CYAN_W, 0.7)),
        # 공식 Q1 영상 0.80~0.83초: 땅에서 위로 뾰족한 흰·청록 빛살이 선다 - 별 텍스처를 세워서(화면을 보는 판)
        em('Spikes', 'Mordekaiser_Q_GroundHitGlow', life=0.22, size=[150, 210, 150], nonuniform=True, pos=[0, 150, 0], color=flash(CYAN_W, 1.0)),
        em('Glow', 'Mordekaiser_Z_SoftSphere', life=0.35, size=[150, 150, 150], pos=[0, 40, 0], color=flash(CYAN, 0.45)),
        em('Dust', 'Mordekaiser_Q_Impact_Dust', single=False, rate=10, lifetime=0.1, life=0.9, size=[70, 110, 70], nonuniform=True, sphere=90,
           vel=[0, 120, 0], drag=[2, 2, 2], color=fade(GREEN_D, 0.5, 0.1, 0.4)),
        sparks('Sparks', CYAN, 18, 520, 10, life=0.6),
    ]
    add('Mordekaiser_Base_Q_Impact', impact)
    # 대상이 하나뿐일 때(원작 Q_Impact_Mega): 같은 모양을 더 밝고 크게
    add('Mordekaiser_Base_Q_Impact_Mega', impact + [
        em('MegaFlash', 'Mordekaiser_Base_Z_Flash', life=0.15, size=[120, 120, 120], pos=[0, 80, 0], spin=[120, 0, 0], color=flash(CYAN_W, 0.6)),
    ])
    # 208차 비교: 대상 적중 섬광이 둥근 흰 공으로 내려찍기 별을 덮었다(공식은 땅의 별 모양 금빛이 주인공) - 작고 짧게
    add('Mordekaiser_Base_Q_Hit', [
        em('Flash', 'Mordekaiser_Base_Z_Flash', life=0.12, size=[60, 60, 60], pos=[0, 90, 0], color=flash(CYAN_W, 0.7)),
        sparks('Sparks', CYAN, 8, 320, 8),
    ])
    add('Mordekaiser_Base_Q_Hit_Empowered', [
        em('Flash', 'Mordekaiser_Base_Z_Flash', life=0.12, size=[70, 70, 70], pos=[0, 90, 0], color=flash(CYAN_W, 0.7)),
        em('Glow', 'Mordekaiser_Z_SoftSphere', life=0.25, size=[70, 70, 70], pos=[0, 90, 0], color=flash(GREEN, 0.5)),
        sparks('Sparks', CYAN, 14, 380, 9),
    ])

    # ---------- W 불굴 ----------
    # 원작 W_Shields의 투구 불꽃(자식 이펙트 W_Shield_helmFlame - 정의 비공개): 머리 위로 피어오르는 초록 불꽃(공식 W1 영상)
    add('Mordekaiser_Base_W_Shield_helmFlame', [
        em('Flame', 'Mordekaiser_Base_Z_wisps_blend', single=False, rate=18, life=0.6, life_rnd=[0.7, 1], size=[32, 32, 32], sphere=15,
           vel=[0, 110, 0], spin=[0, 0, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(GREEN, 0.9, 0.1, 0.4)),
        em('Glow', 'Mordekaiser_Z_SoftSphere', life=6, size=[45, 45, 45], color=COL([(0, GREEN + [0.5]), (1, GREEN + [0.5])])),
    ])
    # 걸음 자국(애니메이션 이벤트 Spell2_Walk - 발 뼈)
    add('Mordekaiser_Base_W_footstep', [
        gquad('Print', 'Mordekaiser_Base_W_Footstep_Dist_A', 35, 35, life=0.5, color=fade(GREEN, 0.5, 0.05, 0.3)),
        sparks('Bits', GREEN, 3, 60, 5, life=0.4, up=60, sphere=10),
    ])

    # ---------- E 죽음의 손아귀 ----------
    # 시전: 왼손 초록 빛(원작 E_HandGlow - 손 뼈)
    add('Mordekaiser_Base_E_HandGlow', [
        em('Glow', 'Mordekaiser_Z_SoftSphere', life=0.6, size=[70, 70, 70], color=fade(GREEN, 0.9, 0.15, 0.6)),
        em('Flare', 'Mordekaiser_Base_Z_Flash', life=0.4, size=[50, 50, 50], color=fade(CYAN_W, 1, 0.2, 0.5)),
    ])
    add('Mordekaiser_Base_E_Cast_Ground', [
        gquad('Glow', 'Mordekaiser_R_Spotlight', 90, 90, life=0.4, scale=[(0, [0.6] * 3), (1, [1.2] * 3)], color=flash(GREEN, 0.7)),
    ])
    # 손아귀 구덩이(공식 E1 영상 0.45~1.2초): 대상 쪽 끝에서 모데카이저 쪽으로 길쭉한 초록 캡슐(원작 E_Ground_B·_Glow·_Edge),
    #   안은 밝은 초록에 어두운 그물 무늬, 테두리는 진한 초록 - 판정 직사각형(길이 800·폭 200)보다 조금 넓게 보인다
    # 208차 비교: 공식은 손에서 나간 초록 구슬을 따라 구덩이가 먼 끝까지 펼쳐지고(0.2초), 먼 끝에서 손톱 손이 솟아(0.55~0.8초)
    #   끌어당길 때 모데카이저 쪽으로 쓸려 오며 구덩이가 사라진다(0.85~1.0초). 녹화는 구덩이가 한 번에 다 깔리고 손톱이 처음부터 있었고
    #   끌어당긴 뒤에도 0.5초 남았다 - 길이 방향으로 펼치고(0.17초), 손톱은 0.3초 늦게, 수명 0.7초(판정 0.5초 + 쓸려 가는 0.2초)
    # 218차: 공식 E1 영상(10fps)을 처음부터 다시 보고 순서대로 다시 만들었다. 시스템 원점 = 구덩이의 모데카이저 쪽 끝, -Z = 먼 끝.
    #   0.0~0.12초  모데카이저 쪽에서 밝은 청록 빛이 먼 끝으로 훑고 가며 구덩이가 펼쳐진다(Open + Z 크기 0 → 1)
    #   0.12~0.45초 짙은 청록 웅덩이(어두운 얼룩) + 얇고 어두운 들쭉날쭉 테두리, 먼 끝에 바닥에 엎드린 어두운 손(손가락이 모데카이저 쪽)
    #   0.22~0.45초 손이 밝은 초록으로 일어선다
    #   0.45~0.62초 손이 모데카이저 쪽으로 쓸어 오고 구덩이가 먼 끝부터 접혀 온다(Z 크기 1 → 0) - 판정(0.5초)의 섬광·혼은 E_aoe_Splash·E_Spirit
    add('Mordekaiser_Base_E_aoe', [
        em('Open', 'Mordekaiser_Z_SoftSphere', life=0.14, size=[330, 330, 330], local=True, pos=[0, 25, -80], vel=[0, 0, -5600],
           color=COL([(0, CYAN_W + [0.95]), (0.7, [0.3, 1.0, 0.75, 0.8]), (1, [0.3, 1.0, 0.75, 0])])),
        em('Pool', 'Mordekaiser_Base_E_Ground_B', mesh='mordekaiser_e_pit_floor', blend=1, life=0.66, size=[1, 1, 1], local=True, pos=[0, 2, 0], scale=PIT_OPEN, nonuniform=True,
           color=COL([(0, E_POOL + [0]), (0.08, E_POOL + [0.6]), (0.7, E_POOL + [0.55]), (0.88, E_POOL + [0]), (1, E_POOL + [0])])),  # 219차: 공식 구덩이는 밝은 초록(≈ 20,175,100) - 예전엔 어두워 맵 위에서 잘 안 보였다
        em('Glow', 'Mordekaiser_Base_E_Ground_B_Glow', mesh='mordekaiser_e_pit_floor', life=0.66, size=[1, 1, 1], local=True, pos=[0, 3, 0], scale=PIT_OPEN, nonuniform=True,
           color=COL([(0, E_TEAL_B + [0]), (0.08, E_TEAL_B + [1.0]), (0.7, E_TEAL_B + [0.9]), (0.88, E_TEAL_B + [0]), (1, E_TEAL_B + [0])])),
        em('Blotch', 'Mordekaiser_Base_E_CausticShade_Add', mesh='mordekaiser_e_pit_floor', blend=1, life=0.66, size=[1, 1, 1], local=True, pos=[0, 4, 0], scale=PIT_OPEN, nonuniform=True, uvscroll=[0.0, 0.25],
           color=COL([(0, [0.0, 0.3, 0.2, 0]), (0.1, [0.0, 0.3, 0.2, 0.18]), (0.7, [0.0, 0.3, 0.2, 0.15]), (0.88, [0.0, 0.3, 0.2, 0]), (1, [0.0, 0.3, 0.2, 0])])),  # 공식 구덩이의 어두운 청록 얼룩
        em('Rim', 'Mordekaiser_Base_E_Ground_B_Glow_Edge', mesh='mordekaiser_e_pit_floor', life=0.66, size=[1, 1, 1], local=True, pos=[0, 5, 0], scale=PIT_OPEN, nonuniform=True,
           color=COL([(0, E_TEAL + [0]), (0.08, E_TEAL + [0.2]), (0.7, E_TEAL + [0.18]), (0.88, E_TEAL + [0]), (1, E_TEAL + [0])])),
        em('Ledge', 'Mordekaiser_E_Ledge', mesh='mordekaiser_e_pit_rim', blend=1, life=0.66, size=[1, 1, 1], local=True, pos=[0, 6, 0], scale=PIT_OPEN, nonuniform=True,
           color=COL([(0, [0.25, 0.55, 0.42, 0]), (0.08, [0.25, 0.55, 0.42, 0.4]), (0.7, [0.25, 0.55, 0.42, 0.35]), (0.88, [0.25, 0.55, 0.42, 0]), (1, [0.25, 0.55, 0.42, 0])])),  # 얇고 어두운 들쭉날쭉 테두리
        # 220차: 손(원작 손 메시의 손바닥 + 보통 길이 손가락 - lol_vfx_meshes.js _mordeEHand). 공식 E1 영상(10fps)의 손동작을 순서대로:
        #   0.4초 손바닥이 대상 자리에 엎드려 손가락이 먼 끝으로 펴진 어두운 초록 손 → 0.5초 밝은 연두로 비치며 손가락이 들린다
        #   → 0.6초 손가락이 위로 말려 대상을 움켜쥔다 → 0.7초 쥔 주먹이 구덩이와 함께 모데카이저 쪽으로 끌려온다.
        #   손바닥 가운데(메시 Z ≈ 200)가 -600, 손끝이 먼 끝(-825) 안쪽.
        em('HandShadow', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_flat_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, 6, -800], **{'pass': 12},
           delay=0.06, life=0.16, color=COL([(0, [0.02, 0.32, 0.18, 0]), (0.3, [0.02, 0.32, 0.18, 0.6]), (0.8, [0.02, 0.32, 0.18, 0.55]), (1, [0.02, 0.32, 0.18, 0])])),
        # 222차: 솟고 말리는 손(우리 방식) - 0.18~0.31초 손목을 축으로 손이 바닥(웅덩이) 아래에서 일어서며 솟고(Rise1~4),
        #   0.31~0.45초 손가락이 끝부터 감기며 대상을 움켜쥔다(Curl1~4). 단계마다 메시가 다르다(lol_vfx_meshes.js MORDE_E_HAND_STAGES).
        #   손은 바닥에 붙어 있다(높이 8 - 222차 처음엔 22로 떠 보였다). 단계끼리 0.03초 겹쳐 앞 손이 사라지며 다음 손이 나타난다(겹침이 없으면 30fps에서 손이 한 프레임씩 비어 깜빡였다).
        em('HandRise1', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_rise1_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, -45, -800], **{'pass': 12},
           delay=0.18, life=0.0625, color=COL([(0, E_HAND + [0]), (0.48, E_HAND + [0.62]), (0.52, E_HAND + [0.62]), (1, E_HAND + [0])])),
        em('HandRise1Core', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_rise1_inner', blend=1, size=[1, 1, 1], local=True, pos=[15, -44, -800], **{'pass': 12},
           delay=0.18, life=0.0625, color=COL([(0, E_HAND_C + [0]), (0.48, E_HAND_C + [0.3]), (0.52, E_HAND_C + [0.3]), (1, E_HAND_C + [0])])),
        em('HandRise2', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_rise2_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, -18, -800], **{'pass': 12},
           delay=0.2125, life=0.0625, color=COL([(0, E_HAND + [0]), (0.48, E_HAND + [0.62]), (0.52, E_HAND + [0.62]), (1, E_HAND + [0])])),
        em('HandRise2Core', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_rise2_inner', blend=1, size=[1, 1, 1], local=True, pos=[15, -17, -800], **{'pass': 12},
           delay=0.2125, life=0.0625, color=COL([(0, E_HAND_C + [0]), (0.48, E_HAND_C + [0.3]), (0.52, E_HAND_C + [0.3]), (1, E_HAND_C + [0])])),
        em('HandRise3', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_rise3_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, 0, -800], **{'pass': 12},
           delay=0.245, life=0.0625, color=COL([(0, E_HAND + [0]), (0.48, E_HAND + [0.62]), (0.52, E_HAND + [0.62]), (1, E_HAND + [0])])),
        em('HandRise3Core', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_rise3_inner', blend=1, size=[1, 1, 1], local=True, pos=[15, 1, -800], **{'pass': 12},
           delay=0.245, life=0.0625, color=COL([(0, E_HAND_C + [0]), (0.48, E_HAND_C + [0.3]), (0.52, E_HAND_C + [0.3]), (1, E_HAND_C + [0])])),
        em('HandRise4', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_rise4_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, 8, -800], **{'pass': 12},
           delay=0.2775, life=0.0625, color=COL([(0, E_HAND + [0]), (0.48, E_HAND + [0.62]), (0.52, E_HAND + [0.62]), (1, E_HAND + [0])])),
        em('HandRise4Core', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_rise4_inner', blend=1, size=[1, 1, 1], local=True, pos=[15, 9, -800], **{'pass': 12},
           delay=0.2775, life=0.0625, color=COL([(0, E_HAND_C + [0]), (0.48, E_HAND_C + [0.3]), (0.52, E_HAND_C + [0.3]), (1, E_HAND_C + [0])])),
        em('HandCurl1', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_curl1_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, 8, -800], **{'pass': 12},
           delay=0.31, life=0.065, color=COL([(0, E_HAND + [0]), (0.462, E_HAND + [0.62]), (0.538, E_HAND + [0.62]), (1, E_HAND + [0])])),
        em('HandCurl1Core', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_curl1_inner', blend=1, size=[1, 1, 1], local=True, pos=[15, 9, -800], **{'pass': 12},
           delay=0.31, life=0.065, color=COL([(0, E_HAND_C + [0]), (0.462, E_HAND_C + [0.3]), (0.538, E_HAND_C + [0.3]), (1, E_HAND_C + [0])])),
        em('HandCurl2', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_curl2_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, 8, -800], **{'pass': 12},
           delay=0.345, life=0.065, color=COL([(0, E_HAND + [0]), (0.462, E_HAND + [0.62]), (0.538, E_HAND + [0.62]), (1, E_HAND + [0])])),
        em('HandCurl2Core', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_curl2_inner', blend=1, size=[1, 1, 1], local=True, pos=[15, 9, -800], **{'pass': 12},
           delay=0.345, life=0.065, color=COL([(0, E_HAND_C + [0]), (0.462, E_HAND_C + [0.3]), (0.538, E_HAND_C + [0.3]), (1, E_HAND_C + [0])])),
        em('HandCurl3', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_curl3_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, 8, -800], **{'pass': 12},
           delay=0.38, life=0.065, color=COL([(0, E_HAND + [0]), (0.462, E_HAND + [0.62]), (0.538, E_HAND + [0.62]), (1, E_HAND + [0])])),
        em('HandCurl3Core', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_curl3_inner', blend=1, size=[1, 1, 1], local=True, pos=[15, 9, -800], **{'pass': 12},
           delay=0.38, life=0.065, color=COL([(0, E_HAND_C + [0]), (0.462, E_HAND_C + [0.3]), (0.538, E_HAND_C + [0.3]), (1, E_HAND_C + [0])])),
        em('HandCurl4', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_curl4_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, 8, -800], **{'pass': 12},
           delay=0.415, life=0.064, color=COL([(0, E_HAND + [0]), (0.469, E_HAND + [0.62]), (0.531, E_HAND + [0.62]), (1, E_HAND + [0])])),
        em('HandCurl4Core', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_curl4_inner', blend=1, size=[1, 1, 1], local=True, pos=[15, 9, -800], **{'pass': 12},
           delay=0.415, life=0.064, color=COL([(0, E_HAND_C + [0]), (0.469, E_HAND_C + [0.3]), (0.531, E_HAND_C + [0.3]), (1, E_HAND_C + [0])])),
        em('HandSweep', 'Mordekaiser_Z_SoftSphere', mesh='mordekaiser_e_hand_fist_outer', blend=1, size=[1, 1, 1], local=True, pos=[15, 8, -800], **{'pass': 12},
           delay=0.449, life=0.165, vel=[0, 0, 3150],  # 쥔 주먹(손바닥 -600)이 구덩이가 접히는 0.165초 동안 모데카이저 앞(-80)까지
           color=COL([(0, E_HAND + [0]), (0.15, E_HAND + [0.62]), (0.6, E_HAND + [0.5]), (1, E_HAND + [0])])),  # 222차: 말림 끝 손(Curl4)과 겹쳐 나타난다
        em('Souls', 'Mordekaiser_Base_Z_wisps_blend', single=False, rate=40, lifetime=0.5, life=0.5, size=[35, 35, 35], sphere=180, pos=[0, 0, -420],
           vel=[0, 90, 0], color=fade(E_TEAL, 0.6, 0.1, 0.4)),
    ])
    # 208차: 손에서 먼 끝으로 날아가는 초록 구슬(공식 E1 영상 0.15~0.35초) - 이 저장소의 이름(정의 공개 안 됨)
    add('Mordekaiser_Base_E_Cast_Orb', [
        em('Head', 'Mordekaiser_Z_SoftSphere', life=5, size=[80, 80, 80], bind=1, linger=0.05, pos=[0, 60, 0], color=COL([(0, CYAN + [1]), (1, CYAN + [1])])),
        em('Trail', 'Mordekaiser_Base_E_Cast_Trail', single=False, rate=60, life=0.2, size=[55, 55, 55], prim='trail', rot=[90, 0, 0], local=True,
           cutoff=400, tile=400, linger=0.2, pos=[0, 40, 0], color=COL([(0, CYAN_W + [0.9]), (1, GREEN + [0])])),
    ])
    # 끌어당기는 혼(공식 E1 영상 1.0~1.2초): 구덩이 끝에서 모데카이저 쪽으로 초록 혼이 빠르게 날아간다
    add('Mordekaiser_Base_E_Spirit', [
        # 208차 비교: 공식은 둥근 혼이 아니라 먼 끝의 손톱 손이 바닥을 쓸며 모데카이저 쪽으로 온다(뒤에 초록 잔상) - 손톱 판을 진행 방향으로 눕혀 끌고 온다
        em('Claw', 'Mordekaiser_Q_GroundHit', prim='quad', size=[150, 170, 150], nonuniform=True, rot=[90, 0, 0], local=True, ground=True, pos=[0, 3, 0],
           life=5, bind=1, linger=0.08, color=COL([(0, GREEN + [1]), (1, GREEN + [1])])),
        em('ClawGlow', 'Mordekaiser_Z_SoftSphere', life=5, size=[110, 60, 110], nonuniform=True, bind=1, linger=0.08, pos=[0, 40, 0], color=COL([(0, GREEN + [0.7]), (1, GREEN + [0.7])])),
        em('Trail', 'Mordekaiser_Base_E_Cast_Trail', single=False, rate=60, life=0.3, size=[130, 130, 130], prim='trail', rot=[90, 0, 0], local=True,
           cutoff=500, tile=500, linger=0.3, pos=[0, 40, 0], color=COL([(0, GREEN + [0.9]), (1, GREEN_D + [0])])),
    ])
    add('Mordekaiser_Base_E_aoe_Splash', [
        em('Flash', 'Mordekaiser_Base_Z_Flash', life=0.3, size=[160, 160, 160], pos=[0, 50, 0], color=flash(CYAN_W, 0.9)),
        em('Glow', 'Mordekaiser_Z_SoftSphere', life=0.4, size=[180, 180, 180], pos=[0, 40, 0], color=flash(GREEN, 0.8)),
        sparks('Sparks', GREEN, 12, 380, 9),
    ])
    add('Mordekaiser_Base_E_aoe_Enemy', S['Characters/Mordekaiser/Skins/Skin0/Particles/Mordekaiser_Base_E_aoe']['complexEmitterDefinitionData'])

    # ---------- R 죽음의 세계 ----------
    # 215차: 공식 R1 영상 프레임 대조로 다시 만든다.
    #   시전·혼령: 흰 섬광이 아니라 모데카이저에서 대상까지 이어지는 어두운 연기 꼬리 + 가는 청록 줄기, 앞머리는 원작 R_Wispy(2×2 플립북) 청록 혼.
    #   적중: 대상 발밑에 들쭉날쭉한 청록 튐(둥근 빛 Z_SoftSphere를 원작 R_Ground_A_Errode로 깎는다)과 소용돌이(R_Malestrom·R_Tendrils), 흰빛은 작게.
    def wispy(e, fps=12):
        e['texDiv'] = [2.0, 2.0]; e['numFrames'] = 4; e['frameRate'] = float(fps); e['isRandomStartFrame'] = True
        return e

    def erode(e, a0=0.1, a1=0.9, feather=0.12):
        e['alphaErosionDefinition'] = {'erosionMapName': ez.tex('Mordekaiser_R_Ground_A_Errode'),
                                       'erosionDriveCurve': {'dynamics': {'times': [0.0, 1.0], 'values': [a0, a1], '__type': 'VfxAnimatedFloatVariableData'}, '__type': 'ValueFloat'},
                                       'erosionMapChannelMixer': {'constantValue': [1.0, 0.0, 0.0, 0.0], '__type': 'ValueColor'},
                                       'erosionFeatherIn': feather, 'erosionFeatherOut': feather, '__type': 'VfxAlphaErosionDefinitionData'}
        return e

    def splash(life, hw, a0=0.05):
        return [
            erode(gquad('Splash', 'Mordekaiser_Z_SoftSphere', hw, hw, life=life, scale=[(0, [0.5] * 3), (0.2, [1] * 3), (1, [1.1] * 3)],
                        color=COL([(0, CYAN + [0]), (0.08, [0.45, 1.6, 1.3, 1]), (0.6, CYAN + [0.9]), (1, CYAN + [0])])), a0, 0.95),
            erode(gquad('SplashFill', 'Mordekaiser_Z_SoftSphere', hw * 0.8, hw * 0.8, blend=1, life=life,
                        color=COL([(0, [0.1, 0.55, 0.48, 0]), (0.1, [0.1, 0.55, 0.48, 0.7]), (0.6, [0.1, 0.55, 0.48, 0.5]), (1, [0.1, 0.55, 0.48, 0])])), a0, 0.9),
        ]
    add('Mordekaiser_Base_R_Cast', [
        em('Dark', 'Mordekaiser_Base_Z_darkFuzz', blend=2, life=0.7, size=[170, 200, 170], nonuniform=True, pos=[0, 110, 0], color=fade(DARK, 1.0, 0.1, 0.5)),
        wispy(em('Smoke', 'Mordekaiser_Base_R_Wispy', single=False, rate=26, lifetime=0.45, life=0.8, size=[70, 70, 70], sphere=60, pos=[0, 100, 0],
                 vel=[0, 70, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(CYAN, 0.55, 0.1, 0.4))),
    ])
    add('Mordekaiser_Base_R_Wraith', [
        wispy(em('Head', 'Mordekaiser_Base_R_Wispy', life=5, size=[95, 95, 95], bind=1, linger=0.05, pos=[0, 100, 0], color=COL([(0, CYAN + [1]), (1, CYAN + [1])]))),
        em('Core', 'Mordekaiser_Z_SoftSphere', life=5, size=[40, 40, 40], bind=1, linger=0.05, pos=[0, 100, 0], color=COL([(0, CYAN_W + [0.8]), (1, CYAN_W + [0.8])])),
        em('Trail', 'Mordekaiser_Base_E_Cast_Trail', single=False, rate=60, life=0.35, size=[22, 22, 22], prim='ctrail', cutoff=500, tile=500,
           linger=0.35, pos=[0, 100, 0], color=COL([(0, CYAN_W + [1]), (0.5, CYAN + [0.8]), (1, CYAN + [0])])),
        em('DarkTrail', 'Mordekaiser_Base_Z_darkFuzz', blend=2, single=False, rate=70, life=0.7, size=[110, 110, 110], size_rnd=[[0.7, 1.2], None, None],
           pos=[0, 80, 0], sphere=25, color=fade(DARK, 1.0, 0.05, 0.6)),
        em('DarkWisp', 'Mordekaiser_Base_Z_darkFuzz', blend=1, single=False, rate=40, life=0.6, size=[80, 80, 80], pos=[0, 90, 0], sphere=30,
           color=COL([(0, [0.03, 0.12, 0.1, 0]), (0.1, [0.03, 0.12, 0.1, 0.55]), (1, [0.03, 0.12, 0.1, 0])])),
    ])
    add('Mordekaiser_Base_R_Wraith_Impact', splash(0.9, 150) + [
        gquad('Vortex', 'Mordekaiser_Base_R_Malestrom', 120, 120, life=0.8, spin=[0, 0, 0], color=fade(CYAN, 0.8, 0.1, 0.5)),
        em('Swirl', 'Mordekaiser_Base_R_Tendrils', prim='quad', life=0.7, size=[150, 70, 150], nonuniform=True, pos=[0, 80, 0], spin=[300, 0, 0],
           color=fade(CYAN, 0.55, 0.1, 0.6)),
        wispy(em('Wisps', 'Mordekaiser_Base_R_Wispy', rate=8, single=False, lifetime=0.2, life=0.8, size=[90, 90, 90], sphere=50, pos=[0, 90, 0], vel=[0, 60, 0],
                 rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(CYAN, 1, 0.1, 0.5))),
        em('Glow', 'Mordekaiser_Z_SoftSphere', life=0.7, size=[200, 220, 200], nonuniform=True, pos=[0, 100, 0], color=flash(CYAN, 0.8)),
        em('Flash', 'Mordekaiser_Base_Z_Flash', life=0.25, size=[110, 110, 110], pos=[0, 100, 0], color=flash(CYAN_W, 0.7)),
        sparks('Sparks', CYAN, 10, 320, 8, life=0.6),
    ])
    # 세계 안(공식 R1 영상 1.4~6.6초): 두 챔피언을 밑에서 비추는 청록 빛 기둥 - 바닥 빛(원작 R_Spotlight)과 몸을 감싸는 빛, 피어오르는 혼
    def realm_aura(bright):
        return [
            gquad('Spot', 'Mordekaiser_R_Spotlight', 170, 170, life=60, linger=0.3, color=COL([(0, CYAN + [0]), (0.003, CYAN + [0.7 * bright]), (1, CYAN + [0.7 * bright])])),
            em('Body', 'Mordekaiser_Z_SoftSphere', life=60, size=[150, 230, 150], nonuniform=True, pos=[0, 110, 0], linger=0.3,
               color=COL([(0, CYAN + [0]), (0.003, CYAN + [0.45 * bright]), (1, CYAN + [0.45 * bright])])),
            em('Wisps', 'Mordekaiser_Base_R_Wispy', single=False, rate=10, life=1.2, size=[50, 50, 50], sphere=70, pos=[0, 40, 0], vel=[0, 90, 0],
               rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(CYAN, 0.6, 0.15, 0.5)),
        ]
    add('Mordekaiser_Base_R_Morde_Aura_Self', realm_aura(0.35) + [
        # 215차: 공식 영상의 모데카이저는 세계 안에서 검은 연기에 덮인 어두운 혼령이다
        em('DarkBody', 'Mordekaiser_Base_Z_darkFuzz', blend=2, life=60, size=[150, 220, 150], nonuniform=True, pos=[0, 120, 0], linger=0.3,
           color=COL([(0, DARK + [0]), (0.003, DARK + [0.7]), (1, DARK + [0.7])])),
        em('DarkSmoke', 'Mordekaiser_Base_Z_darkFuzz', blend=1, single=False, rate=8, life=1.4, size=[90, 90, 90], sphere=60, pos=[0, 80, 0], vel=[0, 50, 0],
           color=COL([(0, [0.03, 0.1, 0.09, 0]), (0.2, [0.03, 0.1, 0.09, 0.45]), (1, [0.03, 0.1, 0.09, 0])])),
    ])
    add('Mordekaiser_Base_R_Victim_Aura_Enemy', realm_aura(1.0))
    # 나올 때(공식 R1 영상 6.6~7.2초): 하늘로 솟는 청록 빛줄기(원작 R_BeamMult) + 섬광
    ex = [
        # 167차: 공식은 가늘고 아래가 밝은 기둥 + 땅의 초록 튐
        em('Beam', 'Mordekaiser_Base_R_BeamMult', life=0.7, size=[42, 420, 42], nonuniform=True, pos=[0, 420, 0],
           scale=[(0, [0.5, 1, 1]), (0.2, [1, 1, 1]), (1, [0.4, 1, 1])], color=fade(CYAN, 1, 0.05, 0.5)),
        em('BeamCore', 'Mordekaiser_Base_E_Cast_Beam', life=0.6, size=[30, 200, 30], nonuniform=True, pos=[0, 200, 0],
           color=fade(CYAN_W, 1, 0.05, 0.5)),
        em('BaseGlow', 'Mordekaiser_Z_SoftSphere', life=0.6, size=[120, 160, 120], nonuniform=True, pos=[0, 60, 0], color=flash(CYAN_W, 0.9)),
        # 167차: E_Ground_Shockwave는 고리 메시용 띠 텍스처라 판에 깔면 줄무늬 네모가 돼 둥근 빛(R_Spotlight)을 쓴다
        gquad('SplashGlow', 'Mordekaiser_R_Spotlight', 140, 140, life=0.6, scale=[(0, [0.4] * 3), (0.4, [1] * 3), (1, [1.2] * 3)], color=flash(GREEN, 1)),
        gquad('SplashDark', 'Mordekaiser_Q_GroundHit', 120, 120, blend=1, life=0.9, color=COL([(0, [0.02, 0.15, 0.08, 0.8]), (0.5, [0.02, 0.15, 0.08, 0.6]), (1, [0.02, 0.15, 0.08, 0])])),
        sparks('SplashBits', GREEN, 14, 380, 10, life=0.6),
        # 215차: 공식 영상은 나올 때도 발밑에 들쭉날쭉한 청록 튐이 펼쳐진다
    ] + splash(0.8, 170) + [
        em('Flash', 'Mordekaiser_Base_Z_Flash', life=0.3, size=[180, 180, 180], pos=[0, 90, 0], color=flash(CYAN_W)),
        sparks('Bits', CYAN, 12, 200, 9, life=0.8, up=120),
    ]
    add('Mordekaiser_Base_R_Morde_Exit', ex)
    add('Mordekaiser_Base_R_Victim_Exit', ex)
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
    # 167차: 원작 W_Shields의 fesnelAdd는 가장자리 빛(반사)이 있는 몸 덮개다. 몸 전체가 불투명한 연두색이 됐다(공식은 옅은 청록 윤기).
    #   168차: 엔진이 fresnel 값으로 색을 가장자리 쪽으로 줄이게 됐지만, 이 값(0.25)은 완만해 여전히 몸 대부분이 진한 연두색이라 색을 0.4배로 줄인다.
    for v in data['vfx'].values():
        if v.get('__type') == 'VfxSystemDefinitionData' and (v.get('particleName') or '').endswith('W_Shields'):
            for e in v.get('complexEmitterDefinitionData', []):
                # 시작·끝 섬광(startFlash2·endflash)도 같은 몸 덮개 - 짧은 섬광이라 덜 줄인다(0.5배)
                k = {'fesnelAdd': 0.4, 'startFlash2': 0.5, 'endflash': 0.5}.get(e.get('emitterName'))
                if k:
                    col = e['Color']
                    if 'constantValue' in col:
                        col['constantValue'] = [c * k for c in col['constantValue'][:3]] + col['constantValue'][3:]
                    col['dynamics']['values'] = [[c * k for c in x[:3]] + x[3:] for x in col['dynamics']['values']]
    # 원작 패시브 오라의 Reflection_Avatar(몸에 덧씌우는 반사 재질)는 이 엔진에서 돔 위를 덮는 어두운 덩어리로 그려져 뺀다
    for v in data['vfx'].values():
        if v.get('__type') == 'VfxSystemDefinitionData' and 'Passive_buf_AOE' in (v.get('particleName') or ''):
            v['complexEmitterDefinitionData'] = [e for e in v.get('complexEmitterDefinitionData', []) if e.get('emitterName') != 'Reflection_Avatar']
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if v.get('__type') == 'VfxSystemDefinitionData')
    print(f'정의 {n}개(원작 {n - len(hand)} + 손으로 쓴 것 {len(hand)}) → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
