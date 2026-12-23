#!/usr/bin/env python3
"""178차: 블리츠크랭크 이펙트 데이터 만들기 - 원작 Q 정의 + 원작 이름표·텍스처로 손으로 쓴 정의.

블리츠크랭크 skin0.bin에 공개된 원작 정의(VfxSystemDefinitionData)는 Q 손(Blitzcrank_Base_Q_mis)·끌어올 때(Q_mis_return)뿐이다
(나머지 정의는 여러 스킨 공용 bin에 있는데 CommunityDragon에 없다 - 럭스·이즈리얼과 같다).
  - Q 두 정의는 그대로 쓴다. 원작 메시(.scb - 주먹·사슬·소용돌이·원뿔)는 공개되지 않아 메시 에미터만 뺀다(아래 DROP).
    주먹·사슬은 blitzcrank.js가 그리는 모양(원작 주먹·사슬 텍스처를 입힘)이 대신한다.
  - 나머지(평타·패시브 보호막·Q 시전·W·E·R·등 뒤 증기)는 원작 이름표(skin0.bin mResourceResolver의 이름 - Blitzcrank_Base_E_buf 등)와
    원작 텍스처(characters/blitzcrank/skins/base/particles)를 쓰고, 크기·색·시간·움직임은 공식 스킬 영상(ability_0053_P1·Q1·W1·E1·R1)을
    보고 손으로 쓴다(정의마다 handAuthored 표시).
  - 원작 애니메이션 bin에는 감정 표현·죽음 소리 이벤트뿐이라 스킬 이펙트는 전부 blitzcrank.js가 낸다.

사용법: python3 -I tools/blitzcrank_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/blitzcrank_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/blitzcrank/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/blitzcrank/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402 - 같은 형식의 값 만들기 도우미

ez.TEX = 'ASSETS/Characters/Blitzcrank/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash
MESH = 'ASSETS/Characters/Blitzcrank/Skins/Base/Particles/'

# 원작 정의에서 뺄 에미터: 원작 메시(.scb)가 공개되지 않은 것(주먹·사슬은 blitzcrank.js가 그린다)과 다른 스킨용
DROP = {
    # GoodOne·GoodOne1(땅 연기 Q_GroundSmoke02 200×150): 날아가는 손을 따라 큰 주황·푸른 연기 띠가 생겨(178차 1차 녹화) 공식 Q1 영상에 없는 모습이라 뺀다
    # Temp_GroundGlow1(Q_Shape U자 바닥 빛 500×280, 손 뒤 200): 2차 녹화에서 손을 따라가는 큰 주황 U자 띠로 보였다 - 공식 영상엔 없다
    #   (원작은 둘째 텍스처(textureMult)로 가리는 것으로 보이는데 이 엔진은 바닥 판의 둘째 텍스처를 쓰지 않는다)
    'Blitzcrank_Base_Q_mis': {'cable', 'fist', 'fist_open', 'SwirlMeshTrail', 'Pierce_L', 'Pierce_R', 'Conemesh_CAS_SMOL', 'GoodOne', 'GoodOne1',
                              'Temp_GroundGlow1',
                              # 264차: glowOverlay(E_Glow_01 220×200 파란 빛) - 녹화에서 날아가는 손 둘레에 푸른 구름으로 남았다. 공식 Q1 영상 0.4~0.7초의 손에는 없다.
                              'glowOverlay',
                              # 264차 2차 녹화: 남은 푸른 전기 조각(statics, 파랑 65)이 손 둘레에 옅은 푸른 안개로 남았다 - 공식 손에는 없다
                              'statics'},
    # 264차: GoodOne·GoodOne1(땅 연기 200×150) - 끌려오는 대상 뒤로 갈색 연기 띠가 길게 남았다(공식 영상은 내려앉는 자리에 옅은 먼지뿐). Q_mis와 같은 이유로 뺀다.
    'Blitzcrank_Base_Q_mis_return': {'cable', 'fist', 'fist_incog', 'GoodOne', 'GoodOne1'},
}
# 다른 스킨·다른 챔피언 정의(이 저장소에서 쓰지 않는다)
SKIP_SYSTEMS = {'Blitzcrank_Base_Q_mis_01', 'Bard_Base_P_Meep_Upgrade_Eyeglow'}

# 공식 영상에서 뽑은 색
WHITE = [1.0, 1.0, 1.0]
STEAM = [0.92, 0.92, 0.9]
GOLD = [1.0, 0.78, 0.28]
GOLD_W = [1.0, 0.9, 0.6]
ORANGE = [1.0, 0.5, 0.15]
VIOLET = [0.62, 0.42, 1.0]
VIOLET_W = [0.85, 0.75, 1.0]
BLOOD = [0.75, 0.05, 0.05]
BLUE = [0.45, 0.55, 1.0]
BLUE_W = [0.8, 0.88, 1.0]
CYAN = [0.55, 0.85, 1.0]
VIOLET_D = [0.55, 0.25, 0.95]  # 264차: Q 소용돌이(공식 Q1 영상 - 진한 보라)
PINK = [1.0, 0.45, 0.85]
E_BLUE = [0.22, 0.18, 1.0]  # 264차: E 주먹(공식 E1 영상 - 분홍기 없는 짙은 남보라)


def em(name, texture, **k):
    """ezreal em + 메시(mesh=이름)."""
    mesh = k.pop('mesh', None)
    e = ez.em(name, texture, **k)
    if mesh:
        e['primitive'] = {'mMesh': {'mSimpleMeshName': MESH + mesh + '.scb', '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
    return e


def gquad(name, texture, hw, hl, **k):
    """바닥에 눕힌 판."""
    k.setdefault('rot', [90, 0, 0])
    return em(name, texture, prim='quad', size=[hw, hl, hw], nonuniform=True, local=True, ground=True, **k)


def hold(rgb, a, inn=0.004):
    """켜 두는 동안 같은 밝기(끌 때 linger로 사라진다)."""
    return COL([(0, rgb + [0]), (inn, rgb + [a]), (1, rgb + [a])])


def system(name, emitters):
    path = 'Characters/Blitzcrank/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def SHIELD_COL(a):
    """264차: 보호막 격자 - 흰색에서 1.5초(수명 60초의 0.025)에 걸쳐 금빛으로."""
    return COL([(0, WHITE + [0]), (0.004, WHITE + [a]), (0.025, GOLD + [a]), (1, GOLD + [a])])


def steam_puffs(prefix, rate, pos, life=1.1, size=22, up=140, a=0.55, lifetime=None, drift=None):
    """등 뒤 배기관 증기(공식 영상 전부: 흰 증기가 두 관에서 뭉게뭉게 올라가 뒤로 흩어진다)."""
    k = dict(single=False, rate=rate, life=life, life_rnd=[0.7, 1.2], size=[size, size, size], size_rnd=[[0.7, 1.3], None, None],
             pos=pos, sphere=4, vel=[0, up, 0], vel_rnd=[[-0.15, 0.15], [0.7, 1.2], [-0.15, 0.15]], drag=[1.2, 1.2, 1.2],
             spin=[40, 0, 0], spin_rnd=[[-1, 1], None, None], scale=[(0, [0.6] * 3), (1, [2.4] * 3)],
             color=COL([(0, STEAM + [0]), (0.12, STEAM + [a]), (0.55, STEAM + [a * 0.6]), (1, STEAM + [0])]))
    if lifetime is not None:
        k['lifetime'] = lifetime
    if drift:
        k['accel'] = drift
    return em(prefix, 'Blitzcrank_Base_Q_Smoke_01', **k)


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 등 뒤 증기(이름표 I_steam) ----------
    # 공식 영상 전부: 등 위 배기관 둘(가운데에서 좌우 약 25, 높이 약 250, 뒤로 약 40)에서 흰 증기가 쉼 없이 오른다. 켜 두고 죽으면 끈다.
    #   2×2 칸 연기 텍스처(Q_Smoke_01)를 입자마다 아무 칸이나 쓴다(main에서 texDiv).
    add('Blitzcrank_Base_I_steam', [
        steam_puffs('SteamL', 3.5, [-26, 250, -40], drift=[0, 0, -40]),
        steam_puffs('SteamR', 3.5, [26, 250, -40], drift=[0, 0, -40]),
    ])

    # ---------- 평타 ----------
    # 적중(공식 P1 영상): 대상에 작은 흰빛·주황 불꽃이 튄다
    add('Blitzcrank_Base_BA_tar', [
        em('Flash', 'Blitzcrank_Base_Z_HitEffect', life=0.18, size=[60, 60, 60], pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=flash(WHITE)),
        em('Glow', 'Blitzcrank_Base_Q_Glow_01', life=0.2, size=[55, 55, 55], pos=[0, 90, 0], color=flash(GOLD_W, 0.7)),
        em('Sparks', 'Blitzcrank_Base_Q_Impact_03', rate=6, life=0.25, life_rnd=[0.6, 1.2], size=[9, 9, 9], sphere=10, pos=[0, 90, 0],
           vel=[320, 320, 320], vel_rnd=[[-1, 1], [-0.2, 1], [-1, 1]], drag=[4, 4, 4], color=flash(GOLD_W)),
    ])

    # ---------- 패시브 마나 보호막 ----------
    # 발동(공식 P1 영상 1.0~1.3초): 가슴에 보라·흰빛 섬광 → 금빛 격자 구(반지름 약 150)가 펼쳐진다
    add('Blitzcrank_Base_P_cas_shield', [
        em('Flash', 'Blitzcrank_Base_Z_flare-sun_02', life=0.3, size=[110, 110, 110], pos=[0, 130, 0], spin=[120, 0, 0], color=flash(VIOLET_W)),
        em('Glow', 'Blitzcrank_Base_P_cas_shield_glow', life=0.35, size=[170, 170, 170], pos=[0, 120, 0], scale=[(0, [0.4] * 3), (1, [1.1] * 3)],
           color=flash(GOLD_W, 0.8)),
        em('Ring', 'Blitzcrank_Base_P_cas_shield_outer', life=0.35, size=[160, 160, 160], pos=[0, 120, 0], scale=[(0, [0.3] * 3), (1, [1.0] * 3)],
           color=flash(GOLD, 1.0)),
    ])
    # 보호막(공식 P1 영상): 금빛 격자 구가 몸을 감싸고 보호막이 있는 동안 남는다(수명 60초 - 보호막이 사라지면 끈다).
    #   원작 격자 텍스처(Z_ShieldGrid - 세로 줄)를 구 메시 둘(세로줄·가로줄 - src/vfx/lol_vfx_meshes.js 근사 구)에 입혔다.
    add('Blitzcrank_Base_P_Shield_01', [
        # 266차: 공식 P1 영상은 기운 원 여러 개가 엮인 털실 공 모양이다 - 경선·위선 격자 구 둘을 대원 20개 메시(근사) 하나로 바꿨다.
        #   처음엔 흰 줄이었다가 1.5초쯤에 걸쳐 금빛으로 바뀐다(264차 색 그대로). 구는 몸을 넉넉히 감싼다(×1.12), 천천히 돈다.
        em('Rings', 'Blitzcrank_Base_Z_ShieldGrid', mesh='Blitzcrank_Base_P_Shield_Rings', blend=4, life=60, size=[1, 1, 1], pos=[0, 115, 0], bind=1, linger=0.25,
           spin=[0, 25, 0], scale=[(0, [0.65] * 3), (0.004, [1.12] * 3), (1, [1.12] * 3)], color=SHIELD_COL(1.0)),
        # 264차: 녹화에서 안쪽 채움 빛이 몸을 주황으로 물들였다 - 공식은 몸 색이 그대로다(0.18 → 0.07)
        em('Fill', 'Blitzcrank_Base_P_cas_shield_glow', life=60, size=[185, 185, 185], pos=[0, 115, 0], bind=1, linger=0.25, color=hold(GOLD_W, 0.07)),
    ])
    # 보호막이 맞을 때(공식 P1 영상 4.5초): 가슴 앞에 주황 불꽃이 번쩍
    add('Blitzcrank_Base_P_Shield_hit_01', [
        # 2차 녹화: 공식(P1 4.5초)의 주황 폭발보다 작았다
        em('Burst', 'Blitzcrank_Base_Q_Impact_04', life=0.3, size=[110, 110, 110], pos=[0, 120, 40], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=flash([1.0, 0.55, 0.2])),
        em('Glow', 'Blitzcrank_Base_Q_Glow_01', life=0.35, size=[130, 130, 130], pos=[0, 120, 40], color=flash(ORANGE, 1.0)),
    ])

    # ---------- Q 로켓 손 ----------
    # 시전(0.25초 시전 끝, 오른 손목): 손목에 흰·주황 섬광과 증기 한 번(공식 Q1 영상 0.75초 - 손이 떠날 때 손목에서 증기가 뿜어진다)
    add('Blitzcrank_Base_Q_cas', [
        em('Flash', 'Blitzcrank_Base_Z_HitEffect', life=0.2, size=[70, 70, 70], color=flash(GOLD_W)),
        em('Glow', 'Blitzcrank_Base_Q_Glow_01', life=0.25, size=[80, 80, 80], color=flash(ORANGE, 0.8)),
        steam_puffs('Puff', 14, [0, 0, 0], life=0.6, size=18, up=90, a=0.6, lifetime=0.1),
    ])

    # 264차: 끌려온 대상(공식 Q1 영상 0.4~0.9초 - 맞힌 순간부터 기절이 끝날 때까지): 머리 위에 보라 소용돌이가 돌고, 몸에 분홍빛이 감돈다.
    #   원작 소용돌이 텍스처는 공개되지 않아 손으로 그린 것(tools/blitzcrank_spiral_tex.py)을 쓴다. blitzcrank.js가 기절 시간만큼 켠다.
    add('Blitzcrank_Base_Q_tar_stun', [
        # 266차: 공식 Q1 영상의 소용돌이는 머리 위에 바닥과 나란히 눕혀 있어(위에서 비스듬히 보면 납작한 타원) 수평으로 돈다 - 화면을 보는 판에서
        #   눕힌 판으로 바꿨다. 색은 밝은 연보라(텍스처 가운데) → 짙은 보라(텍스처 테두리).
        em('Spiral', 'Blitzcrank_Hand_Q_Spiral', blend=1, prim='quad', nonuniform=True, local=True, life=60, size=[48, 48, 48], pos=[0, 235, 0], bind=1,
           linger=0.15, rot=[90, 0, 0], spin=[0, -420, 0], color=hold([0.78, 0.5, 1.0], 1.0)),
        em('SpiralGlow', 'Blitzcrank_Base_Q_Glow_01', life=60, size=[55, 55, 55], pos=[0, 235, 0], bind=1, linger=0.15, color=hold(VIOLET, 0.35)),
        em('Body', 'Blitzcrank_Base_Q_Glow_01', life=60, size=[90, 90, 90], pos=[0, 110, 0], bind=1, linger=0.15, color=hold(PINK, 0.4)),
    ])

    # ---------- W 폭주 ----------
    # 발동(공식 W1 영상 1.5초): 배기관에서 증기가 세게 뿜어지고 몸 주위에 흰 빛줄기가 번쩍
    add('Blitzcrank_Base_W_cas', [
        steam_puffs('BurstL', 30, [-26, 250, -40], life=0.9, size=26, up=260, a=0.7, lifetime=0.2),
        steam_puffs('BurstR', 30, [26, 250, -40], life=0.9, size=26, up=260, a=0.7, lifetime=0.2),
        # 1차 녹화: W_mis_glow(둥근 네모 빛)가 흰 네모로 보였다 - 둥근 빛으로
        em('Flash', 'Blitzcrank_Base_Q_Glow_01', life=0.25, size=[120, 120, 120], pos=[0, 130, 0], color=flash(WHITE, 0.5)),
    ])
    # 폭주 중(공식 W1 영상 1.5~6.5초): 몸 주위에서 흰·은빛 빛줄기(속도선)가 뒤로 길게 흘러가고 빛 조각이 반짝인다.
    #   몸을 따라가는 시스템(방향 = 블리츠크랭크가 보는 쪽)에서 입자는 뒤(-Z)로 날아가고 남는다(bind 0) - 달릴 때 뒤에 선이 남는다.
    lines = []
    # 1차 녹화: 폭 10으로는 텍스처(검은 바탕에 가는 줄 몇 개)가 거의 안 보였다 - 폭 36, 더 많이·밝게
    # 264차: 공식 W1 영상 1.5~5.5초 - 줄이 몸 길이만큼 길고 촘촘하며, 흰 줄에 초록·분홍·파랑 무지갯빛이 돈다. 녹화에서는 짧고 옅어 거의 안 보였다.
    for i, (rgb, a) in enumerate([(WHITE, 1.0), (BLUE_W, 1.0), ([1.0, 0.8, 0.95], 0.9), ([0.8, 1.0, 0.85], 0.9)]):
        lines.append(em('Lines%d' % i, 'Blitzcrank_Base_Z_overdrivelines', single=False, rate=30, life=0.4, life_rnd=[0.7, 1.2],
                        size=[20, 200, 20], size_rnd=[None, [0.6, 1.4], None], nonuniform=True, cyl=[85, 200], pos=[0, 20, 10], local=True,
                        vel=[0, 0, -420], vel_rnd=[None, None, [0.7, 1.3]], dir=True,
                        color=fade(rgb, a, 0.1, 0.5)))
        # 266차: 공식 W1 영상은 줄이 몸 등 뒤에서 시작해 뒤로만 나란히 흐른다. 원기둥(반지름 85)에서 나오면 몸 앞·옆에도 줄이 보였다
        #   → 등 뒤 상자(좌우 ±70, 높이 ±90, 앞뒤 ±25, 중심 몸 뒤 60)에서 나온다.
        lines[-1]['SpawnShape'] = {'Size': [70.0, 90.0, 25.0], 'flags': 1, '__type': 'VfxShapeBox'}
        lines[-1]['EmitterPosition'] = ez.V3([0, 120, -60])
    add('Blitzcrank_Base_W_buf', lines + [
        em('Glints', 'Blitzcrank_Base_E_Sparkles_01', single=False, rate=10, life=0.4, life_rnd=[0.6, 1.2], size=[12, 12, 12], size_rnd=[[0.6, 1.3], None, None],
           sphere=110, pos=[0, 110, 0], vel=[0, 0, -200], local=True, color=fade(WHITE, 0.9, 0.1, 0.5)),
        steam_puffs('SteamL', 6, [-26, 250, -40], life=0.9, size=20, up=180, a=0.5, drift=[0, 0, -120]),
        steam_puffs('SteamR', 6, [26, 250, -40], life=0.9, size=20, up=180, a=0.5, drift=[0, 0, -120]),
    ])
    # 폭주가 끝난 둔화(공식 W1 영상 6.5~8초): 발밑에 금빛 전기 줄이 지지직 남는다(1.5초)
    add('Blitzcrank_Base_W_Overdrive_Tires_01', [
        em('Sparks%d' % i, 'Blitzcrank_Base_W_lightning02', single=False, rate=7, lifetime=1.4, life=0.35, life_rnd=[0.6, 1.2],
           size=[32, 32, 32], size_rnd=[[0.6, 1.3], None, None], cyl=[45, 0], pos=[x, 12, -20], rot=[90, 0, 0], rot_rnd=[None, None, [0, 360]],
           prim='quad', ground=True, color=fade(rgb, 1.0, 0.05, 0.5))
        for i, (x, rgb) in enumerate([(-30, GOLD), (30, GOLD_W)])
    ])

    # ---------- E 강철 주먹 ----------
    # 준비(공식 E1 영상 1.0~4.0초): 두 주먹·팔뚝을 보라 전기가 감싸고 지지직거린다. 손 뼈마다 하나(R_hand·L_hand), 강화가 끝나면 끈다.
    fist = [
        # 2차 녹화: 공식보다 작고 분홍빛이었다 - 더 크고 진한 보라로
        # 264차: 공식 E1 영상 0.3~1.6초 - 주먹과 팔뚝 전체를 짙은 남보라 빛이 감싸고, 흰·파란 번개 줄이 그 위를 기어다닌다.
        #   녹화에서는 주먹에 분홍빛 도는 흰 공이 붙어 있었다(가운데 별빛이 너무 밝고 빛이 작았다).
        em('Glow', 'Blitzcrank_Base_E_Glow_01', life=60, size=[150, 150, 150], bind=1, linger=0.15, color=hold(E_BLUE, 1.0)),
        em('Core', 'Blitzcrank_Base_Z_flare-sun_02', life=60, size=[32, 32, 32], bind=1, linger=0.15, spin=[90, 0, 0], color=hold(BLUE_W, 0.35)),
        em('Arcs', 'Blitzcrank_Base_E_BitsDissolve_01', single=False, rate=30, life=0.18, life_rnd=[0.6, 1.2], size=[62, 62, 62], size_rnd=[[0.6, 1.3], None, None],
           sphere=45, bind=1, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(BLUE_W, 0.6)),
        # 2차 녹화: 번개가 겹쳐 주먹이 희게 보였다 - 번개는 옅게, 남보라 빛을 한 겹 더
        em('Bolts', 'Blitzcrank_Base_W_lightning02', single=False, rate=20, life=0.14, life_rnd=[0.6, 1.2], size=[55, 55, 55], size_rnd=[[0.6, 1.3], None, None],
           sphere=55, bind=1, rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(BLUE_W, 0.7)),
        em('Halo', 'Blitzcrank_Base_Q_Glow_01', life=60, size=[120, 120, 120], bind=1, linger=0.15, color=hold(VIOLET_D, 0.6)),
        em('Sparks', 'Blitzcrank_Base_E_Sparkles_01', single=False, rate=12, life=0.3, size=[12, 12, 12], sphere=45, bind=0.6,
           vel=[90, 90, 90], vel_rnd=[[-1, 1], [-1, 1], [-1, 1]], color=fade(VIOLET_W, 1, 0.05, 0.4)),
    ]
    add('Blitzcrank_Base_E_pfist_01', fist)
    add('Blitzcrank_Base_E_pfist_02', fist)
    # 몸(공식 E1 영상): 가슴·어깨에 옅은 보라빛
    add('Blitzcrank_Base_E_buf', [
        em('Body', 'Blitzcrank_Base_E_Glow_01', life=60, size=[120, 120, 120], pos=[0, 150, 0], bind=1, linger=0.15, color=hold(E_BLUE, 0.25)),
    ])
    # 적중(공식 E1 영상 4.2초): 대상에 보라 섬광(흰 가운데) + 위로 솟는 전기
    # 264차: 공식 E1 영상 2.0~2.1초 - 올려 치는 순간 대상 발치에 주황 별빛이 터지고 파란 빛은 잠깐뿐이다. 녹화에서는 큰 보라 빛 덩어리였다.
    add('Blitzcrank_Base_E_tar_1', [
        em('Flash', 'Blitzcrank_Base_Q_Impact_04', life=0.25, size=[120, 120, 120], pos=[0, 50, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=flash([1.0, 0.6, 0.3])),
        em('Glow', 'Blitzcrank_Base_E_Glow_01', life=0.2, size=[110, 110, 110], pos=[0, 100, 0], color=flash(E_BLUE, 0.7)),
        em('Ring', 'Blitzcrank_R_Shockwave', life=0.3, size=[90, 90, 90], pos=[0, 100, 0], scale=[(0, [0.3] * 3), (1, [1.3] * 3)], color=flash(BLUE_W, 0.6)),
        em('Arcs', 'Blitzcrank_Base_E_BitsDissolve_01', rate=6, life=0.25, life_rnd=[0.6, 1.2], size=[55, 55, 55], sphere=50, pos=[0, 110, 0],
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(VIOLET_W)),
    ])
    # 피(공식 E1 영상 4.2~4.5초): 발밑에서 붉은 핏방울이 튄다(원작 mAfterEffectKey)
    add('Blitzcrank_Base_E_tar_blood', [
        # 2차 녹화: 핏방울이 작아 거의 안 보였다
        em('Splat', 'Blitzcrank_Base_Q_Flecks_01', rate=22, life=0.5, life_rnd=[0.6, 1.2], size=[20, 20, 20], size_rnd=[[0.6, 1.3], None, None],
           sphere=20, pos=[0, 70, 0], vel=[260, 220, 260], vel_rnd=[[-1, 1], [0.2, 1], [-1, 1]], accel=[0, -900, 0], color=fade(BLOOD, 1, 0.05, 0.6)),
        em('Mist', 'Blitzcrank_Base_Q_Glow_01', life=0.35, size=[90, 90, 90], pos=[0, 70, 0], color=flash(BLOOD, 0.9)),
        # 264차: 공식 E1 영상 2.1~2.4초 - 바닥에 튄 핏자국이 잠깐 남는다
        gquad('Pool', 'Blitzcrank_Base_Q_Flecks_01', 70, 70, blend=1, life=0.9, rot=[90, 0, 0], rot_rnd=[None, None, [0, 360]], pos=[0, 3, 0],
              color=COL([(0, BLOOD + [0]), (0.1, BLOOD + [0.9]), (0.6, BLOOD + [0.7]), (1, BLOOD + [0])])),
    ])

    # ---------- R 정전기장 ----------
    # 기본 지속 효과 - 가슴에 옅은 파란 빛(공식 R1 영상 0~3초: R이 재사용 대기 중이 아니면 몸이 파르스름하다)
    add('Blitzcrank_Base_R_idle_ChestGlow', [
        # 1차 녹화: 가슴에 흰 공처럼 너무 밝았다 - 작고 옅은 푸른빛으로
        em('Glow', 'Blitzcrank_Base_R_Glow_Blue', life=60, size=[45, 45, 45], pos=[0, 150, 25], bind=1, linger=0.3, color=hold(BLUE, 0.3)),
        em('Arcs', 'Blitzcrank_Base_R_r_arcs', single=False, rate=3, life=0.15, size=[40, 40, 40], sphere=60, pos=[0, 140, 0], bind=1,
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(BLUE_W, 0.9)),
    ])
    # 감전 표식(평타 뒤 1초): 대상 머리 위에 파란 전기 공이 지지직(원작 이름표 R_ZapTargetIndicator)
    add('Blitzcrank_Base_R_ZapTargetIndicator', [
        # 1차 녹화: Z_zapglow는 세로 띠 텍스처라 보라 기둥으로 보였다 - 둥근 파란 빛으로
        em('Ball', 'Blitzcrank_Base_R_Glow_Blue', life=1.0, size=[40, 40, 40], pos=[0, 200, 0], bind=1, color=fade(BLUE, 0.8, 0.1, 0.85)),
        em('Arcs', 'Blitzcrank_Base_Z_zapball5', single=False, rate=10, lifetime=1.0, life=0.12, size=[45, 45, 45], pos=[0, 200, 0], bind=1,
           rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(BLUE_W, 0.9)),
    ])
    # 감전(공식 R1 영상 1.5초): 하늘에서 보라·파란 번개가 대상에 내리꽂히고 반짝이가 흩어진다
    bolt_h = 900
    add('Blitzcrank_Base_R_tar_passive', [
        em('Bolt', 'Blitzcrank_Base_Z_lightningbolt', life=0.22, size=[60, bolt_h / 2, 60], nonuniform=True, pos=[0, bolt_h / 2, 0],
           color=COL([(0, BLUE_W + [1]), (0.4, VIOLET_W + [1]), (1, VIOLET + [0])])),
        # 1차 녹화: 번개 둘레 빛이 넓은 보라 기둥이었다 - 공식은 번개 둘레에 얇게 번진다
        em('BoltGlow', 'Blitzcrank_Base_R_proc_lightning_glow', life=0.2, size=[38, bolt_h / 2, 38], nonuniform=True, pos=[0, bolt_h / 2, 0],
           color=flash(VIOLET, 0.45)),
        em('Impact', 'Blitzcrank_Base_Z_zapspark', life=0.3, size=[110, 110, 110], pos=[0, 90, 0], spin=[150, 0, 0], color=flash(VIOLET_W)),
        em('Glow', 'Blitzcrank_Base_R_Glow_Blue', life=0.35, size=[120, 120, 120], pos=[0, 80, 0], color=flash(BLUE, 0.9)),
        em('Motes', 'Blitzcrank_Base_R_small_mote', rate=14, life=0.7, life_rnd=[0.6, 1.2], size=[9, 9, 9], size_rnd=[[0.6, 1.3], None, None], sphere=50,
           pos=[0, 90, 0], vel=[150, 150, 150], vel_rnd=[[-1, 1], [0, 1], [-1, 1]], drag=[2, 2, 2], color=fade(BLUE_W, 1, 0.05, 0.5)),
    ])
    # 사용(공식 R1 영상 4.0~4.4초): 반경 600 안에 흰·푸른 번개 그물이 번쩍 퍼지고, 가운데를 가로지르는 가로 섬광, 바닥 충격파 고리
    arcs = []
    # 1차 녹화: 번개 그물이 너무 빽빽해 흰 판처럼 보였다(46장) - 공식은 듬성듬성한 흰 번개 줄이 원을 이룬다
    # 264차: 공식 R1 영상 3.4~4.3초 - 번개 줄이 길고 크게 휘며 0.6초쯤 남고, 끝으로 갈수록 보라·파란 줄로 바뀐다. 녹화에서는 작은 번개 뭉치가
    #   빽빽하게 0.25초만 보여 격자처럼 보였다. 수를 줄이고 크게·길게, 뒤에 보라 줄을 더한다.
    for i, (rgb, n, sz, dl) in enumerate([(WHITE, 7, 300, 0), (BLUE_W, 5, 340, 0.05), ([0.8, 1.0, 0.85], 2, 280, 0.1), (VIOLET, 4, 320, 0.3)]):
        arcs.append(em('Web%d' % i, 'Blitzcrank_Base_Z_zapball5', rate=n, life=0.55, life_rnd=[0.7, 1.2], size=[sz, sz, sz], size_rnd=[[0.7, 1.3], None, None],
                       cyl=[380, 0], pos=[0, 60, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(rgb, 1.0, 0.05, 0.5), **({'delay': dl} if dl else {})))
    add('Blitzcrank_Base_R_cas', arcs + [
        em('Bolts', 'Blitzcrank_Base_R_Elec_01', rate=8, life=0.35, life_rnd=[0.6, 1.2], size=[110, 110, 110], size_rnd=[[0.6, 1.3], None, None],
           cyl=[300, 0], pos=[0, 80, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=fade(BLUE_W, 1.0, 0.05, 0.45)),
        em('Flare', 'Blitzcrank_Base_Z_jayce_hit_flash', life=0.3, size=[420, 60, 60], nonuniform=True, pos=[0, 120, 0], color=flash(BLUE_W, 1.0)),
        # 2차 녹화: 가운데 빛 덩이가 블리츠크랭크를 가렸다 - 공식은 가로 섬광 아래 몸이 보인다
        # 264차: 3차 녹화에서도 가운데 흰 빛이 몸을 덮었다(90 → 60, 0.8 → 0.45)
        em('Core', 'Blitzcrank_Base_Z_zapspark', life=0.25, size=[60, 60, 60], pos=[0, 120, 0], color=flash(WHITE, 0.45)),
        gquad('Shock', 'Blitzcrank_R_Shockwave', 600, 600, life=0.4, scale=[(0, [0.2] * 3), (0.6, [1] * 3), (1, [1.05] * 3)], color=fade(BLUE_W, 0.8, 0.05, 0.4)),
        gquad('Ground', 'Blitzcrank_Base_R_Glow_Blue', 600, 600, life=0.4, color=flash(BLUE, 0.35)),
    ])
    # 맞은 대상(공식 R1 영상 4.4~5.5초): 파란·흰 반짝이가 피어오르며 흩어진다
    add('Blitzcrank_Base_R_tar', [
        em('Flash', 'Blitzcrank_Base_Z_zapspark', life=0.25, size=[90, 90, 90], pos=[0, 100, 0], color=flash(WHITE)),
        # 264차: 공식 R1 영상 3.4초 - 맞는 순간 대상 몸에 흰 가운데의 큰 파란 빛 공(지름 약 몸만 하다)
        em('Ball', 'Blitzcrank_Base_R_Glow_Blue', life=0.3, size=[130, 130, 130], pos=[0, 100, 0], color=flash(BLUE, 1.0)),
        # 1차 녹화: 반짝이(크기 9)가 거의 안 보였다 - 크게. 2차: 별 반짝이(E_Sparkles_01)는 텍스처가 청록이라 초록빛이 돌았다.
        #   3차: 흰 점(R_small_mote)은 텍스처 가운데 점이 작아 안 보였다 - 공식처럼 흰·푸른 별(Z_zapspark)로
        em('Motes', 'Blitzcrank_Base_Z_zapspark', single=False, rate=24, lifetime=0.8, life=0.8, life_rnd=[0.6, 1.2], size=[22, 22, 22],
           size_rnd=[[0.6, 1.4], None, None], cyl=[60, 120], pos=[0, 40, 0], vel=[0, 110, 0], vel_rnd=[[-0.5, 0.5], [0.5, 1.2], [-0.5, 0.5]], bind=1,
           color=fade(BLUE_W, 1, 0.05, 0.5)),
        em('Gold', 'Blitzcrank_Base_Z_zapspark', single=False, rate=8, lifetime=0.6, life=0.6, size=[16, 16, 16], cyl=[60, 100], pos=[0, 40, 0],
           vel=[0, 90, 0], bind=1, color=fade(GOLD, 1, 0.05, 0.5)),
    ])
    return S


# 칸 나뉜 텍스처(입자마다 아무 칸이나): 파일 이름 → (가로, 세로)
SHEETS = {
    'blitzcrank_base_q_smoke_01': (2, 2), 'blitzcrank_base_q_impact_03': (2, 2), 'blitzcrank_base_q_impact_04': (2, 2),
    'blitzcrank_base_q_flecks_01': (2, 2), 'blitzcrank_base_e_bitsdissolve_01': (2, 2), 'blitzcrank_base_e_sparkles_01': (2, 2),
    'blitzcrank_base_w_lightning02': (3, 3), 'blitzcrank_base_r_elec_01': (2, 4), 'blitzcrank_base_r_r_arcs': (2, 2),
}


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    for p in [p for p, v in data['vfx'].items() if isinstance(v, dict) and v.get('particleName') in SKIP_SYSTEMS]:
        del data['vfx'][p]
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
    # 애니메이션 이벤트(감정 표현·죽음 소리뿐) - 스킬 이펙트가 없어 비운다
    data['animEvents'] = {}
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if v.get('__type') == 'VfxSystemDefinitionData')
    print(f'정의 {n}개(원작 {n - len(hand)} + 손으로 쓴 것 {len(hand)}) → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
