#!/usr/bin/env python3
"""162차: 이즈리얼 이펙트 데이터 만들기 - 원작 정의를 손으로 다시 쓴다.

이즈리얼은 다른 챔피언(그웬·벡스 등)과 달리 이펙트 정의(VfxSystemDefinitionData)가 CommunityDragon에 공개되지 않았다
(skin0.bin이 가리키는 여러 스킨 공용 bin(Ezreal_Multi_Skins_...)이 내려받기 목록에 없다 - 최신·12~15 패치 모두 확인).
공개된 것은 다음뿐이다:
  - 원작 텍스처 36장(assets/characters/ezreal/skins/base/particles/*.png)
  - 이펙트 이름표(skin0.bin의 mResourceResolver - Ezreal_Q_mis → Ezreal_Base_Q_mis 등)
  - 애니메이션 이벤트(animations/skin0.bin - 클립별 이펙트·프레임·뼈)
그래서 이름·텍스처·애니메이션 이벤트는 원작 그대로 쓰고, 에미터(크기·색·시간·움직임)는 공식 스킬 영상(ability_0081_Q1·W1·E1·R1)을
보고 손으로 만든다. 같은 엔진(src/vfx/lol_vfx_engine.js)이 그리도록 원작 형식(VfxSystemDefinitionData)으로 쓴다.

사용법: python3 tools/ezreal_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/ezreal_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/ezreal/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/ezreal/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys

TEX = 'ASSETS/Characters/Ezreal/Skins/Base/Particles/'


def tex(name):
    return TEX + name + '.tex'


# ---------- 값 ----------
def F(c, rnd=None):
    v = {'constantValue': float(c), '__type': 'ValueFloat'}
    if rnd:
        v['dynamics'] = {'probabilityTables': [{'keyTimes': [0.0, 1.0], 'keyValues': list(map(float, rnd)), '__type': 'VfxProbabilityTableData'}],
                         'times': [0.0], 'values': [float(c)], '__type': 'VfxAnimatedFloatVariableData'}
    return v


def V3(c, rnd=None):
    c = [float(x) for x in c]
    v = {'constantValue': c, '__type': 'ValueVector3'}
    if rnd:
        tabs = [({'keyTimes': [0.0, 1.0], 'keyValues': list(map(float, r)), '__type': 'VfxProbabilityTableData'} if r else {'__type': 'VfxProbabilityTableData'}) for r in rnd]
        v['dynamics'] = {'probabilityTables': tabs, 'times': [0.0], 'values': [c], '__type': 'VfxAnimatedVector3fVariableData'}
    return v


def C3(keys):
    """크기 곡선: [(t, [x, y, z]), ...] - 입자 수명 0~1."""
    return {'dynamics': {'times': [float(t) for t, _ in keys], 'values': [[float(x) for x in v] for _, v in keys], '__type': 'VfxAnimatedVector3fVariableData'}, '__type': 'ValueVector3'}


def COL(keys):
    """색 곡선: [(t, [r, g, b, a]), ...] - 입자 수명 0~1."""
    return {'dynamics': {'times': [float(t) for t, _ in keys], 'values': [[float(x) for x in v] for _, v in keys], '__type': 'VfxAnimatedColorVariableData'}, '__type': 'ValueColor'}


def fade(rgb, a=1.0, inn=0.1, out=0.6):
    """빨리 나타나 out부터 사라지는 색."""
    return COL([(0, rgb + [0]), (inn, rgb + [a]), (out, rgb + [a * 0.8]), (1, rgb + [0])])


def flash(rgb, a=1.0):
    """태어나자마자 가장 밝고 곧 사라지는 색(섬광)."""
    return COL([(0, rgb + [a]), (0.25, rgb + [a * 0.7]), (1, rgb + [0])])


GOLD = [1.0, 0.82, 0.32]
GOLD_W = [1.0, 0.93, 0.62]
CYAN = [0.45, 0.92, 1.0]
CYAN_W = [0.8, 0.98, 1.0]
TEAL = [0.35, 0.95, 0.8]
AMBER = [1.0, 0.7, 0.22]
ORANGE = [1.0, 0.62, 0.16]


def em(name, texture, **k):
    """에미터 하나(원작 VfxEmitterDefinitionData 형식). 크기(birthScale0)는 화면 판의 반폭(LoL 단위)."""
    e = {'emitterName': name, 'texture': tex(texture), 'blendMode': k.get('blend', 0),
         'rate': F(k.get('rate', 1)), 'particleLifetime': F(k.get('life', 0.5), k.get('life_rnd')),
         'birthScale0': V3(k.get('size', [50, 50, 50]), k.get('size_rnd')), 'isUniformScale': 0 if k.get('nonuniform') else 1,
         'miscRenderFlags': 1, 'disableBackfaceCull': True, 'pass': k.get('pass', 10), '__type': 'VfxEmitterDefinitionData'}
    if k.get('single', True):
        e['isSingleParticle'] = 1
    if 'lifetime' in k:
        e['lifetime'] = float(k['lifetime'])
    elif k.get('single', True) and k.get('delay'):
        # 213차: 단일 입자 에미터의 끝 시각은 (지연 없이) 입자 수명이라 늦게 시작하면 한 번도 나오지 않았다 - 지연 + 수명으로 둔다
        e['lifetime'] = float(k['delay']) + float(k.get('life', 0.5))
    if 'delay' in k:
        e['timeBeforeFirstEmission'] = float(k['delay'])
    if 'scale' in k:
        e['scale0'] = C3(k['scale']) if isinstance(k['scale'][0], tuple) else V3(k['scale'])
    e['Color'] = k.get('color') or fade(GOLD)
    if 'birth_color' in k:
        e['birthColor'] = {'constantValue': [float(x) for x in k['birth_color']], '__type': 'ValueColor'}
    if 'rot' in k:
        e['birthRotation0'] = V3(k['rot'], k.get('rot_rnd'))
    if 'spin' in k:
        e['birthRotationalVelocity0'] = V3(k['spin'], k.get('spin_rnd'))
    if 'vel' in k:
        e['birthVelocity'] = V3(k['vel'], k.get('vel_rnd'))
    if 'drag' in k:
        e['birthDrag'] = V3(k['drag'])
    if 'accel' in k:
        e['birthAcceleration'] = V3(k['accel'])
    if 'pos' in k:
        e['EmitterPosition'] = V3(k['pos'])
    if 'sphere' in k:
        e['SpawnShape'] = {'radius': float(k['sphere']), 'flags': 1 if k.get('fill', True) else 0, '__type': 'VfxShapeSphere'}
    if 'cyl' in k:
        e['SpawnShape'] = {'radius': float(k['cyl'][0]), 'height': float(k['cyl'][1]), 'flags': 0, '__type': 'VfxShapeCylinder'}
    if k.get('bind'):
        e['bindWeight'] = F(k['bind'])
    if k.get('linger') is not None:
        e['particleLinger'] = float(k['linger'])
    if k.get('dir'):
        e['isDirectionOriented'] = 1
    if k.get('local'):  # 시스템 방향(발사 방향)을 따라 눕힌 판
        e['isLocalOrientation'] = 1
        e['particleIsLocalOrientation'] = 1
    if k.get('ground'):
        e['isGroundLayer'] = 1
    prim = k.get('prim')
    if prim == 'quad':
        e['primitive'] = {'__type': 'VfxPrimitiveArbitraryQuad'}
    elif prim in ('trail', 'ctrail'):
        tr = {'mMode': 0, 'mCutoff': float(k.get('cutoff', 200)), 'mBirthTilingSize': V3([k.get('tile', k.get('cutoff', 200)), 0, 0]), '__type': 'VfxTrailDefinitionData'}
        e['primitive'] = {'mTrail': tr, '__type': 'VfxPrimitiveCameraTrail' if prim == 'ctrail' else 'VfxPrimitiveArbitraryTrail'}
    return e


def pal(e, ramp):
    """213차: 팔레트 - 텍스처 밝기(휘도)를 색 띠(ramp)로 바꿔 칠한다. 원작 텍스처 모양은 그대로 두고 색만 원작 영상에 맞춘다."""
    e['paletteDefinition'] = {'paletteTexture': tex(ramp), 'paletteCount': 1, '__type': 'VfxPaletteDefinitionData'}
    return e


def system(name, emitters, scale_note=''):
    path = 'Characters/Ezreal/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def sparks(name, rgb, n, speed, size, life=0.45, texture='Ezreal_Base_Z_Glow', delay=None, up=0.0):
    k = dict(rate=n, life=life, life_rnd=[0.6, 1.2], size=[size, size, size], size_rnd=[[0.5, 1.2], None, None], sphere=10,
             vel=[speed, 0, 0], vel_rnd=[[0.4, 1.0], None, None], drag=[3, 3, 3], color=fade(rgb, 1, 0.05, 0.4))
    if up:
        k['accel'] = [0, up, 0]
    if delay is not None:
        k['delay'] = delay
    return em(name, texture, **k)


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타 ----------
    # 손끝 금빛 섬광(애니메이션 이벤트 Ezreal_BA_cas - 왼손 능력 뼈)
    add('Ezreal_Base_BA_cas', [
        em('Flash', 'Ezreal_Base_Z_Flare-Sun', life=0.22, size=[55, 55, 55], scale=[(0, [0.6] * 3), (1, [1.2] * 3)], color=flash(GOLD_W)),
        em('Glow', 'Common_Glow-Soft', life=0.25, size=[40, 40, 40], color=flash(GOLD, 0.8)),
    ])
    # 금빛 탄(공식 영상 평타 - 노란 빛 덩이 + 짧은 꼬리)
    add('Ezreal_Base_BA_mis', [
        em('Core', 'Ezreal_Base_BA_Glow', life=3, size=[34, 34, 34], bind=1, linger=0.05, color=COL([(0, GOLD_W + [1]), (1, GOLD_W + [1])])),
        em('Trail', 'Common_Glow-Soft', single=False, rate=60, life=0.18, size=[16, 16, 16], prim='ctrail', cutoff=150, tile=150, linger=0.18,
           color=COL([(0, GOLD + [0.9]), (1, GOLD + [0])])),
    ])
    add('Ezreal_Base_BA_tar', [
        em('Flash', 'Ezreal_Base_Z_Flare-Sun', life=0.25, size=[60, 60, 60], color=flash(GOLD_W)),
        sparks('Sparks', GOLD, 6, 260, 7),
    ])
    add('Ezreal_Base_BA_crit_mis', S['Characters/Ezreal/Skins/Skin0/Particles/Ezreal_Base_BA_mis']['complexEmitterDefinitionData'])
    add('Ezreal_Base_BA_crit_tar', [
        em('Flash', 'Ezreal_Base_Z_Flare-Sun', life=0.3, size=[90, 90, 90], color=flash(GOLD_W)),
        em('Ring', 'Ezreal_Base_Z_Ring', life=0.3, size=[30, 30, 30], scale=[(0, [1] * 3), (1, [3] * 3)], color=flash(GOLD, 0.9)),
        sparks('Sparks', GOLD, 10, 340, 8),
    ])

    # ---------- Q 신비한 화살 ----------
    # 시전: 왼손 장갑에 하늘색 빛(Ezreal_Q_bow01 - 왼손 뼈)
    # 213차: 공식 Q1 영상(시전 0.1~0.2초)을 확대하면 손에 원작 활(ezreal_base_bow.skn, 펴진 자세 그대로)이 녹청색으로 잠깐 나타났다가
    # 하늘색으로 바뀌며 사라진다(활 폭 ≈ 이즈리얼 키의 1.2배). 손 위치 + 조준 방향에 둔다(런타임 'hand').
    qbow = em('Bow', 'Ezreal_R_Bow_Shade_213', life=0.4, size=[1.25, 1.25, 1.25], local=True, pos=[0, 0, 10],
              color=COL([(0, [0.7, 1.25, 0.8, 0]), (0.12, [0.7, 1.25, 0.8, 1]), (0.45, [0.8, 1.05, 1.1, 1]), (1, [0.8, 1.05, 1.1, 0])]))
    qbow['primitive'] = {'mMesh': {'mSimpleMeshName': 'ASSETS/Characters/Ezreal/Skins/Base/Particles/ezreal_base_bow.skn', '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
    qbow['texAddressModeBase'] = 2
    qbow['birthUVOffset'] = {'constantValue': [0.6, 0.0], '__type': 'ValueVector2'}  # 처음부터 다 보이게(텍스처 u > 1 = 완성된 활)
    add('Ezreal_Base_Q_bow', [
        qbow,
        em('Flare', 'Common_Flare-Rainbow_Blue_Green_02', life=0.35, size=[70, 70, 70], scale=[(0, [0.5] * 3), (0.3, [1] * 3), (1, [0.8] * 3)], color=fade(CYAN_W, 1, 0.15, 0.4)),
        em('Glow', 'Common_Glow-Soft', life=0.35, size=[45, 45, 45], color=fade(CYAN, 0.8, 0.15, 0.4)),
    ])
    # 탄: 공식 Q1 영상(1.0초) - 길이 약 250의 밝은 하늘색 혜성. 머리는 흰빛, 뒤로 넓은 청록 연기 꼬리(폭 약 90)가 길게 남는다.
    # 213차: 꼬리 - 공식 영상은 마름모 사슬이 아니라 물결치는 녹청 불꽃이다. 원작 꼬리 텍스처(Q_Mis_Trail, 꼬인 물결)를 꼬리 길이에 한 번만 펴고
    # 원작 침식 텍스처(Q_Erode)로 군데군데 깎아 불꽃 조각처럼 보이게 한다(예전엔 340마다 되풀이해 사슬처럼 보였다).
    qsmoke = em('Smoke', 'Ezreal_Base_Q_Mis_Trail', single=False, rate=90, life=0.34, size=[44, 44, 44], prim='ctrail', cutoff=320, tile=320, linger=0.34,
                color=COL([(0, [0.55, 1.0, 0.85, 1.0]), (0.5, [0.45, 0.95, 0.75, 0.7]), (1, [0.4, 0.9, 0.7, 0])]))
    qsmoke['alphaErosionDefinition'] = {'erosionMapName': tex('Ezreal_Base_Q_Erode'), 'erosionDriveCurve': {'dynamics': {'times': [0.0, 1.0], 'values': [0.15, 0.85], '__type': 'VfxAnimatedFloatVariableData'}, '__type': 'ValueFloat'},
                                       'erosionMapChannelMixer': {'constantValue': [1.0, 0.0, 0.0, 0.0], '__type': 'ValueColor'},  # 침식 텍스처는 회색 단계(알파는 다 불투명)
                                       'erosionFeatherIn': 0.25, 'erosionFeatherOut': 0.25, '__type': 'VfxAlphaErosionDefinitionData'}
    add('Ezreal_Base_Q_mis', [
        qsmoke,
        em('Glow', 'Common_Glow-Soft', single=False, rate=90, life=0.2, size=[26, 26, 26], prim='ctrail', cutoff=200, tile=200, linger=0.2,
           color=COL([(0, CYAN + [0.9]), (1, CYAN + [0])])),
        em('Bolt', 'Common_Glow-Soft', prim='quad', life=5, size=[44, 190, 44], nonuniform=True, rot=[90, 0, 0], local=True, bind=1, linger=0.05,
           color=COL([(0, CYAN + [1]), (1, CYAN + [1])])),
        em('Core', 'Common_Glow-Soft', prim='quad', life=5, size=[18, 120, 18], nonuniform=True, rot=[90, 0, 0], local=True, bind=1, linger=0.05,
           color=COL([(0, [1, 1, 1, 1]), (1, [1, 1, 1, 1])])),
        em('Head', 'Common_Flare-Rainbow_Blue_Green_02', life=5, size=[58, 58, 58], bind=1, linger=0.05, spin=[400, 0, 0],
           color=COL([(0, [1, 1, 1, 1]), (1, [1, 1, 1, 1])])),
        em('HeadGlow', 'Common_Glow-Soft', life=5, size=[60, 60, 60], bind=1, linger=0.05, color=COL([(0, CYAN_W + [0.9]), (1, CYAN_W + [0.9])])),
    ])
    # 적중: 하늘색 섬광 + 사방으로 튀는 파편(원작 Q_Hit_Spark)
    add('Ezreal_Base_Q_tar', [
        # 공식 Q1 영상(1.1초) - 가운데 흰빛 + 가시처럼 사방으로 뻗는 하늘색 섬광(지름 약 260), 청록 조각이 멀리 튄다
        em('Flash', 'Common_Crystal-Flash', life=0.3, size=[130, 130, 130], pos=[0, 60, 0], scale=[(0, [0.7] * 3), (0.25, [1.05] * 3), (1, [1.3] * 3)], color=flash([0.55, 1.0, 0.95], 0.9)),
        em('Core', 'Ezreal_Base_Z_Flare-Sun', life=0.2, size=[42, 42, 42], pos=[0, 60, 0], color=flash([0.8, 1.0, 1.0], 0.85)),  # 213차: 공식은 흰 덩어리가 아니라 청록 섬광 + 가시
        em('Glow', 'Common_Glow-Soft', life=0.4, size=[120, 120, 120], pos=[0, 60, 0], color=flash(TEAL, 0.5)),
        em('Spikes', 'Ezreal_Base_Q_Hit_Spark', single=True, rate=30, life=0.24, life_rnd=[0.7, 1.2], size=[60, 60, 60], size_rnd=[[0.6, 1.2], None, None],
           sphere=10, pos=[0, 60, 0], vel=[700, 0, 0], vel_rnd=[[0.5, 1], None, None], drag=[6, 6, 6], dir=True, color=flash(CYAN_W)),
        # 213차: 공식 Q1 영상(적중 0.1~0.3초) - 섬광 뒤 짧은 흰 줄기들이 고리처럼 바깥으로 퍼지며 잠시 남는다
        em('RingStreaks', 'Ezreal_Base_Q_Hit_Spark', single=True, rate=30, life=0.42, life_rnd=[0.8, 1.1], size=[34, 34, 34], size_rnd=[[0.7, 1.2], None, None],
           sphere=45, pos=[0, 50, 0], vel=[330, 0, 0], vel_rnd=[[0.7, 1], None, None], drag=[2.5, 2.5, 2.5], dir=True, delay=0.06,
           color=COL([(0, CYAN_W + [0]), (0.15, [1, 1, 1, 1]), (0.6, CYAN_W + [0.8]), (1, CYAN_W + [0])])),
        em('Spark', 'Ezreal_Base_Q_Hit_Spark', single=True, rate=22, life=0.5, life_rnd=[0.6, 1.2], size=[30, 30, 30], size_rnd=[[0.6, 1.2], None, None],
           sphere=10, pos=[0, 60, 0], vel=[650, 0, 0], vel_rnd=[[0.4, 1], None, None], drag=[4, 4, 4], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None], color=flash(CYAN_W)),
        sparks('Flecks', TEAL, 14, 520, 8, life=0.6),
    ])

    # ---------- W 정수의 흐름 ----------
    # 시전: 손 둘레 금빛 반짝이(Ezreal_W_Cas)
    add('Ezreal_Base_W_Cas', [
        em('Glow', 'Ezreal_Base_W_Cas_Tex', life=0.4, size=[30, 60, 30], nonuniform=True, color=fade(GOLD_W, 1, 0.1, 0.4)),
        sparks('Sparks', GOLD_W, 12, 220, 6, life=0.55),
    ])
    # 탄: 공식 W1 영상 - 금빛 구(지름 약 90) + 둘레를 도는 소용돌이·고리, 짧은 꼬리
    add('Ezreal_Base_W_mis', [
        em('Orb', 'Ezreal_Base_W_Orb', life=5, size=[44, 44, 44], bind=1, linger=0.05, color=COL([(0, [1, 1, 1, 1]), (1, [1, 1, 1, 1])])),
        em('Spin', 'Ezreal_Base_W_SpinTex', life=5, size=[58, 58, 58], bind=1, linger=0.05, spin=[-540, 0, 0], color=COL([(0, GOLD_W + [1]), (1, GOLD_W + [1])])),
        em('Ring', 'Ezreal_Base_W_RingGlow', life=5, size=[62, 62, 62], bind=1, linger=0.05, color=COL([(0, GOLD + [0.8]), (1, GOLD + [0.8])])),
        em('Trail', 'Common_Glow-Soft', single=False, rate=60, life=0.22, size=[26, 26, 26], prim='ctrail', cutoff=170, tile=170, linger=0.22,
           color=COL([(0, GOLD + [0.8]), (1, GOLD + [0])])),
        em('Bits', 'Ezreal_Base_Z_Glow', single=False, rate=30, life=0.5, size=[6, 6, 6], sphere=40, vel=[0, 40, 0], color=fade(GOLD_W, 1, 0.1, 0.4)),
    ])
    # 표식(4초): 공식 W1 영상 - 대상 허리 둘레의 노란 고리(반지름 약 70)와 그 위를 도는 금빛 조각
    add('Ezreal_Base_W_tar', [
        em('Ring', 'Ezreal_Base_Z_Ring', prim='quad', life=-1, size=[76, 76, 76], rot=[90, 0, 0], pos=[0, 70, 0], linger=0.2,
           color=COL([(0, AMBER + [1]), (1, AMBER + [1])])),
        em('RingIn', 'Ezreal_Base_Z_Ring', prim='quad', life=-1, size=[68, 68, 68], rot=[90, 0, 0], pos=[0, 70, 0], linger=0.2,
           color=COL([(0, GOLD_W + [0.8]), (1, GOLD_W + [0.8])])),
        em('RingGlow', 'Ezreal_Base_W_RingGlow', prim='quad', single=False, rate=2.5, life=0.8, size=[82, 82, 82], rot=[90, 0, 0], pos=[0, 70, 0],
           scale=[(0, [0.9] * 3), (1, [1.08] * 3)], color=fade(GOLD_W, 0.9, 0.3, 0.6)),
        em('Lines', 'Ezreal_Base_W_MeshLines', prim='quad', life=-1, size=[64, 64, 64], rot=[90, 0, 0], spin=[0, 120, 0], pos=[0, 70, 0], linger=0.2,
           color=COL([(0, GOLD + [0.5]), (1, GOLD + [0.5])])),
        em('Bits', 'Ezreal_Base_Z_Glow', single=False, rate=12, life=0.7, size=[7, 7, 7], cyl=[74, 30], pos=[0, 55, 0], vel=[0, 45, 0], color=fade(GOLD_W, 1, 0.1, 0.4)),
    ])
    add('Ezreal_Base_W_tar_objects', S['Characters/Ezreal/Skins/Skin0/Particles/Ezreal_Base_W_tar']['complexEmitterDefinitionData'])
    # 폭발: 공식 W1 영상 - 큰 금빛 섬광(지름 약 250) + 하늘색 파편(터뜨린 Q의 빛), 바닥에 퍼지는 고리
    add('Ezreal_Base_W_hit', [
        em('Flash', 'Ezreal_Base_Z_GlowFlare', life=0.35, size=[150, 150, 150], scale=[(0, [0.6] * 3), (0.3, [1] * 3), (1, [1.1] * 3)], color=flash(GOLD_W)),
        em('Ball', 'Ezreal_Base_Z_Ball01', life=0.3, size=[110, 110, 110], pos=[0, 40, 0], color=flash(GOLD_W)),
        em('Sun', 'Ezreal_Base_Z_Flare-Sun', life=0.4, size=[130, 130, 130], color=flash(GOLD)),
        em('Wave', 'EZVGU_Tristana_Skin12_BA_Rings', prim='quad', life=0.45, size=[40, 40, 40], rot=[90, 0, 0], pos=[0, 10, 0], ground=True,
           scale=[(0, [1] * 3), (1, [3.6] * 3)], color=flash(GOLD, 0.9)),
        sparks('Sparks', GOLD_W, 18, 420, 8, life=0.6),
        sparks('Slivers', CYAN_W, 10, 360, 18, life=0.35, texture='Ezreal_Base_Z_Sliver'),
    ])
    add('Ezreal_Base_W_hit_Objects', S['Characters/Ezreal/Skins/Skin0/Particles/Ezreal_Base_W_hit']['complexEmitterDefinitionData'])

    # ---------- E 비전 이동 ----------
    # 출발 자리: 공식 E1 영상 - 떠난 자리에 큰 금빛 별 섬광(지름 약 120)이 남고 반짝이가 흩어진다
    add('Ezreal_Base_E_cas', [
        em('Star', 'Ezreal_Base_Z_Flare-Sun', life=0.5, size=[165, 165, 165], pos=[0, 80, 0], scale=[(0, [0.6] * 3), (0.2, [1] * 3), (1, [0.7] * 3)], color=flash(GOLD_W)),
        em('Glow', 'Ezreal_Base_Z_Glow', life=0.5, size=[120, 120, 120], pos=[0, 80, 0], color=flash(GOLD, 1.0)),
        sparks('Sparks', GOLD_W, 26, 230, 8, life=0.9, up=60),
    ])
    # 도착 자리: 공식 E1 영상 - 이즈리얼 둘레에 금빛 반짝이 고리와 작은 섬광
    add('Ezreal_Base_E_end', [
        em('Glow', 'Ezreal_Base_Z_GlowFlare', life=0.4, size=[90, 90, 90], pos=[0, 80, 0], scale=[(0, [0.6] * 3), (1, [1.6] * 3)], color=flash(GOLD_W, 0.9)),
        em('Burst', 'Ezreal_Base_Z_Ring', prim='quad', life=0.4, size=[40, 40, 40], rot=[90, 0, 0], pos=[0, 10, 0], ground=True,
           scale=[(0, [1] * 3), (1, [2.6] * 3)], color=flash(GOLD, 0.9)),
        em('Ring', 'Ezreal_Base_Z_Glow', single=True, rate=24, life=0.9, life_rnd=[0.6, 1], size=[7, 7, 7], cyl=[70, 120], vel=[0, 60, 0], color=fade(GOLD_W, 1, 0.05, 0.5)),
    ])
    # 유도탄: 공식 E1 영상 - 길쭉한 금빛 화살(길이 약 90) + 꼬리
    add('Ezreal_Base_E_mis', [
        em('Bolt', 'Common_Glow-Soft', prim='quad', life=5, size=[32, 115, 32], nonuniform=True, rot=[90, 0, 0], local=True, bind=1, linger=0.05, color=COL([(0, GOLD + [1]), (1, GOLD + [1])])),
        em('Core', 'Common_Glow-Soft', prim='quad', life=5, size=[14, 65, 14], nonuniform=True, rot=[90, 0, 0], local=True, bind=1, linger=0.05, color=COL([(0, [1, 1, 1, 1]), (1, [1, 1, 1, 1])])),
        em('Head', 'Ezreal_Base_Z_Flare-Sun', life=5, size=[52, 52, 52], bind=1, linger=0.05, color=COL([(0, GOLD_W + [1]), (1, GOLD_W + [1])])),
        em('Trail', 'Common_Glow-Soft', single=False, rate=60, life=0.25, size=[20, 20, 20], prim='ctrail', cutoff=240, tile=240, linger=0.25,
           color=COL([(0, GOLD + [0.9]), (1, GOLD + [0])])),
    ])
    add('Ezreal_Base_E_tar', [
        em('Flash', 'Ezreal_Base_Z_Flare-Sun', life=0.32, size=[105, 105, 105], pos=[0, 60, 0], color=flash(GOLD_W)),
        em('Glow', 'Common_Glow-Soft', life=0.35, size=[80, 80, 80], pos=[0, 60, 0], color=flash(GOLD, 0.7)),
        sparks('Sparks', GOLD, 14, 340, 8),
    ])

    # ---------- R 정조준 일격 ----------
    # 213차: 공식 R1 영상(사용자 제공 ability_0081_R1.webm, 0.05초 간격)을 다시 보고 처음부터 다시 만들었다.
    #   원작 순서(시전 시작 = 0초, 발사 = 1초):
    #   0.25초 손에 금빛 반짝이 → 0.33~0.8초 흰 하늘색 칼날 줄기 8개가 뒤·옆으로 부채꼴로 뻗었다가 휘어 앞쪽으로 모이며 연노랑이 된다
    #   → 0.5~1.0초 몸 둘레에 하늘색 번개 모양 활(가지가 뻗은 줄기)이 바닥과 나란히 생긴다 → 0.75~1.0초 앞쪽에 금빛 화살이 자라난다
    #   → 1.0초 발사: 큰 금빛 섬광 + 뒤로 흩어지는 하늘색 파편(R_launch, 코드에서 발사 순간에 낸다).
    # 원작 애니메이션 이벤트 R_bow_01은 Spell4 0프레임에 발밑(조준 방향을 본다)에서 나오므로 위치는 이즈리얼 기준, 앞 = +Z.
    # 213차(사용자 요청 "원래 있는 이펙트 파츠를 써서"): 원작 활 메시(ezreal_base_bow.skn, 폭 194, 바닥과 나란히, 가운데 가시가 조준 방향)와
    # 원작 텍스처(단색 Z_Color-Hold·화살 R_Bow_Arrow)로 다시 만든다. 활 메시의 뼈 애니메이션(.anm)은 공개되지 않아,
    # 공식 영상 0.45~0.8초의 "휘어진 하늘색 조각들이 돌며 모여 활이 되는" 모습을 같은 메시 여러 벌이 돌며 줄어들어 겹치는 것으로 낸다.
    BOWM = 'ASSETS/Characters/Ezreal/Skins/Base/Particles/ezreal_base_bow_drawn.skn'  # 원작 활 메시를 당긴 자세로 구부린 것(lol_vfx_mesh_data.js)
    BOW_POS, BOW_K = [0, 0, 20], 2.4  # 213차: 왼손(l_gauntlet) 기준 - 공식 영상의 활은 폭이 이즈리얼 키의 1.5배쯤이고 가운데가 손에 있다

    def bow_mesh(name, tex_name, delay, life, color, rot=None, spin=None, scale=None, k=BOW_K):
        kw = dict(life=life, size=[k, k, k], local=True, pos=BOW_POS, delay=delay, color=color)
        if rot is not None:
            kw['rot'] = rot
        if spin is not None:
            kw['spin'] = spin
        if scale is not None:
            kw['scale'] = scale
        e = em(name, tex_name, **kw)
        e['primitive'] = {'mMesh': {'mSimpleMeshName': BOWM, '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
        return e

    # 활은 원작 활 메시 한 벌만 쓴다(복사본·테두리 겹을 두면 활이 두 개로 보인다 - 사용자 지적).
    # 0.45초에 크게 나타나 손으로 줄어들며 자리 잡고(원작 영상의 펼쳐졌다 모이는 모습), 발사 뒤 사라진다.
    blades = []
    # 213차(사용자: 하얗고 평평하다): 원작 활 메시는 단면이 둥근 관이고(uv의 v가 둘레, u가 손 0.46 → 활 끝 0),
    # 원작 텍스처 R_Bow_Solid는 u를 따라 '검정 → 밝은 띠 → 회색'이라 u를 흘리면 활이 손에서 활 끝으로 번져 나간다.
    # 그 u 모양을 그대로 따르고 v(둘레)에 음영(윗면 가운데 흰빛 → 가장자리 진한 하늘색)을 넣은 텍스처(Ezreal_R_Bow_Shade_213)를 만들어 쓴다.
    bow = bow_mesh('Bow', 'Ezreal_R_Bow_Shade_213', 0.45, 0.77,
                   COL([(0, [1, 1, 1, 1]), (0.8, [1, 1, 1, 1]), (1, [1, 1, 1, 0])]))
    bow['texAddressModeBase'] = 2  # 고정(밖은 가장자리 색) - 흘린 뒤 u > 1이 회색(완성된 활)으로 남게
    bow['birthUvScrollRate'] = {'constantValue': [2.2, 0.0], '__type': 'ValueVector2'}
    bow['uvScrollClamp'] = True
    bolt = [bow]
    add('Ezreal_Base_R_bow', [
        # 0.25초: 손 둘레 금빛 반짝이
        em('Spark', 'Ezreal_Base_Z_Glow', single=True, rate=16, life=0.35, life_rnd=[0.6, 1], size=[7, 7, 7], sphere=35, local=True, pos=[0, 0, 0],
           vel=[0, 60, 0], delay=0.22, color=fade(GOLD_W, 1, 0.05, 0.4)),
        em('HandFlash', 'Ezreal_Base_Z_Flare-Sun', life=0.3, size=[55, 55, 55], local=True, pos=[0, 0, 0], delay=0.22, color=flash(GOLD_W, 0.9)),
    ] + blades + bolt + [
        # 칼날 줄기가 모일 때 둘레에 남는 연노랑 반짝이
        em('Motes', 'Ezreal_Base_Z_Glow', single=True, rate=26, life=0.6, life_rnd=[0.5, 1], size=[6, 6, 6], sphere=110, local=True, pos=[0, -10, -30],
           vel=[0, 30, 0], delay=0.45, color=fade(GOLD_W, 1, 0.05, 0.4)),
        # 0.75~1.0초: 앞쪽에 자라나는 금빛 화살(길쭉한 빛 + 끝 섬광)
        # 0.75~1.0초 금빛 화살(원작 R_Bow_Arrow - 화살촉이 텍스처 왼쪽이라 판을 -90도 돌려 촉이 조준 방향을 보게 한다)
        em('Arrow', 'Ezreal_Base_R_Bow_Arrow', prim='quad', life=0.32, size=[175, 60, 60], nonuniform=True, local=True, rot=[90, 0, -90], pos=[0, 0, 110], delay=0.7,
           scale=[(0, [0.3, 0.3, 0.3]), (0.85, [1, 1, 1]), (1, [1.1, 1.1, 1.1])], color=COL([(0, [1, 0.85, 0.35, 0]), (0.3, [2.0, 1.7, 0.7, 1]), (1, [2.4, 2.1, 1.0, 1])])),
        em('ArrowTip', 'Ezreal_Base_Z_Flare-Sun', life=0.3, size=[60, 60, 60], local=True, pos=[0, 0, 10], delay=0.75,
           scale=[(0, [0.3] * 3), (1, [1.1] * 3)], color=COL([(0, GOLD_W + [0]), (0.3, GOLD_W + [1]), (1, GOLD_W + [1])])),
        em('Glow', 'Common_Glow-Soft', life=0.55, size=[130, 130, 130], local=True, pos=[0, -20, 0], delay=0.48, color=fade(CYAN, 0.35, 0.3, 0.7)),
    ])
    # 발사 순간(1초): 앞쪽 큰 금빛 섬광 + 뒤로 흩어지는 하늘색 파편·금빛 반짝이
    add('Ezreal_Base_R_launch', [
        em('Flash', 'Ezreal_Base_Z_GlowFlare', life=0.3, size=[210, 210, 210], local=True, pos=[0, 0, 80], scale=[(0, [0.6] * 3), (0.25, [1] * 3), (1, [1.2] * 3)], color=flash(GOLD_W)),
        em('Sun', 'Ezreal_Base_Z_Flare-Sun', life=0.3, size=[170, 170, 170], local=True, pos=[0, 0, 80], color=flash([1.0, 0.92, 0.5])),
        em('Glow', 'Common_Glow-Soft', life=0.35, size=[200, 200, 200], local=True, pos=[0, 0, 40], color=flash(GOLD, 0.8)),
        em('Bits', 'Ezreal_Base_Z_Glow', single=True, rate=24, life=0.7, life_rnd=[0.5, 1], size=[7, 7, 7], sphere=70, local=True, pos=[0, 0, -20],
           vel=[0, 60, -120], color=fade(CYAN_W, 1, 0.05, 0.4)),
        em('Motes', 'Ezreal_Base_Z_Glow', single=True, rate=24, life=0.9, life_rnd=[0.5, 1], size=[7, 7, 7], sphere=90, local=True, pos=[0, -20, 0],
           vel=[0, 50, 0], color=fade(GOLD_W, 1, 0.05, 0.4)),
    ])
    # 왼손 장갑 빛(Ezreal_R_Gauntlet_Glow - 14프레임)
    add('Ezreal_Base_R_Gauntlet_Glow', [
        em('Flare', 'Ezreal_Base_Z_Flare-Sun', life=0.5, size=[70, 70, 70], scale=[(0, [0.4] * 3), (0.3, [1] * 3), (1, [0.6] * 3)], color=fade(GOLD_W, 1, 0.1, 0.5)),
        em('Glow', 'Ezreal_Base_Z_Glow', life=0.5, size=[50, 50, 50], color=fade(GOLD, 0.9, 0.1, 0.5)),
    ])
    # 탄: 공식 R1 영상(1.1~1.7초) - 진행 방향으로 볼록한 큰 금노랑 초승달(속은 주황·분홍빛), 앞 가운데 흰 빛점,
    # 뒤로 아주 길고 넓은 반투명 금빛 불꽃 꼬리(길이 약 700), 흩날리는 금빛 불티. 원작 텍스처 R_Mis_Glow는 주황이라 금 팔레트(밝기 → 금주황·금·레몬·흰빛)로 칠한다.
    add('Ezreal_Base_R_mis', [
        em('Flame', 'Common_Glow-Soft', single=False, rate=60, life=0.5, size=[150, 150, 150], prim='trail', rot=[90, 0, 0], local=True, cutoff=760, tile=760, linger=0.5,
           color=COL([(0, [1.0, 0.9, 0.4, 0.55]), (0.5, [1.0, 0.82, 0.3, 0.3]), (1, [1.0, 0.75, 0.2, 0])])),
        em('Under', 'Common_Glow-Soft', prim='quad', life=60, size=[160, 190, 190], nonuniform=True, rot=[90, -90, 0], local=True, pos=[0, 0, 40], bind=1, linger=0.05,
           color=COL([(0, [1.0, 0.88, 0.4, 0.6]), (1, [1.0, 0.88, 0.4, 0.6])])),
        pal(em('Crescent', 'Ezreal_Base_R_Mis_Glow', prim='quad', life=60, size=[230, 230, 230], rot=[90, -90, 0], local=True, bind=1, linger=0.05,
               color=COL([(0, [1, 1, 1, 1]), (1, [1, 1, 1, 1])])), 'Ezreal_R_Ramp_Gold_213'),
        em('Point', 'Ezreal_Base_Z_Flare-Sun', life=60, size=[62, 62, 62], local=True, pos=[0, 20, 165], bind=1, linger=0.05,
           color=COL([(0, [1, 1, 0.85, 1]), (1, [1, 1, 0.85, 1])])),
        em('PointGlow', 'Common_Glow-Soft', life=60, size=[80, 80, 80], local=True, pos=[0, 20, 150], bind=1, linger=0.05,
           color=COL([(0, GOLD_W + [0.8]), (1, GOLD_W + [0.8])])),
        em('Embers', 'Ezreal_Base_Z_Glow', single=False, rate=45, life=0.9, life_rnd=[0.5, 1], size=[8, 8, 8], size_rnd=[[0.5, 1.3], None, None], sphere=120,
           vel=[0, 40, 0], color=fade(GOLD, 1, 0.05, 0.4)),
    ])
    add('Ezreal_Base_R_tar', [
        # 공식 R1 영상(1.5~1.9초): 금빛 섬광 + 사방으로 튀는 금빛 불티, 그 자리에 잠시 남아 떠오르는 반짝이
        em('Flash', 'Ezreal_Base_Z_Flare-Sun', life=0.35, size=[130, 130, 130], pos=[0, 70, 0], color=flash(GOLD_W)),
        em('Glow', 'Common_Glow-Soft', life=0.4, size=[110, 110, 110], pos=[0, 70, 0], color=flash(GOLD, 0.8)),
        sparks('Sparks', GOLD_W, 22, 380, 8, life=0.55),
        em('Motes', 'Ezreal_Base_Z_Glow', single=True, rate=18, life=1.0, life_rnd=[0.5, 1], size=[7, 7, 7], sphere=70, pos=[0, 60, 0],
           vel=[0, 70, 0], color=fade(GOLD_W, 1, 0.05, 0.4)),
    ])
    return S


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    # 원작 이펙트 이름표(mResourceResolver)와 애니메이션 이벤트는 공개 bin에서 그대로 뽑는다(정의는 0개로 나온다)
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    data['vfx'].update(build())
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if v.get('__type') == 'VfxSystemDefinitionData')
    print(f'손으로 쓴 정의 {n}개 → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
