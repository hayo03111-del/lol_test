#!/usr/bin/env python3
"""197차: 다리우스 이펙트 데이터(assets/lolvfx/data/darius_skin0.json)를 만든다.

기본 스킨(skin0.bin)의 원작 정의는 2개뿐이다(W 도끼날 빛 W_weapon_03, R 몸에 튄 피 R_blood_spatter_self).
나머지 기본 정의는 여러 스킨 공용 bin에 있어 CommunityDragon에 없다. 그래서 기본 텍스처만 쓰는 스킨 정의를 옮겨 온다
(tools/skin_vfx_port.py):
  1. 스킨 1번(대영주 다리우스): Q 휘두름·적중, W·E·R 정의 거의 전부가 기본 폴더 텍스처만 쓴다 - 기본 정의를 고쳐 만든 것으로 보인다[추정].
  2. 스킨 3번(노르드 왕 다리우스): 스킨 1번에 없는 Q 시전 고리(Q_Ring_Windup)와 R 적중(R_tar). 스킨 전용 텍스처는 같은 역할의 기본 텍스처로 바꾸고,
     얼음 조각·서리 연기처럼 기본에 없는 것은 뺀다(TEX_MAP·DROP).
색은 스킨 1번이 이미 기본과 같은 붉은색이라 그대로 둔다. 원작 메시(.scb)는 공개되지 않아 메시 에미터는 뺀다.

사용법: python3 -I tools/darius_vfx_authored.py <bin 폴더> assets/lolvfx/data/darius_skin0.json
  <bin 폴더>: skin0.json, skin1.json, skin3.json (https://raw.communitydragon.org/latest/game/data/characters/darius/skins/skinN.bin.json)
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import skin_vfx_port as sp  # noqa: E402

BASE = 'ASSETS/Characters/Darius/Skins/Base/Particles/'
ROOT = 'Characters/Darius/Skins/Skin0/Particles/'
# 가져올 정의(기본 이름의 뒷부분) - 앞의 스킨부터 찾는다
WANT = ['Q_Ring_Windup', 'Q_Ring', 'Q_aoe_cast', 'Q_tar', 'Q_tar_inner', 'Q_impact_spray',
        'W_weapon_01', 'W_weapon_02', 'W_weapon_03', 'W_weapon_04', 'W_tar',
        'E_weapon_trigger', 'E_tar', 'E_tar_02', 'E_tar_unit_trail', 'E_Axegrab_Collision',
        'R_cast_axe', 'R_tar', 'R_tar_02', 'R_tar_03', 'R_blood_spatter_self', 'R_Ready', 'r_refresh_01']
SOURCES = [('skin0', 'Base'), ('skin1', 'Skin01'), ('skin3', 'Skin03')]
# 스킨 전용 텍스처 → 기본 텍스처(확장자 없이). None이면 그 에미터를 뺀다.
TEX_MAP = {
    'darius_skin03_q_innerring_blur': 'Darius_Base_Q_InnerRing_Blur',  # 시전 고리(같은 배치의 두 띠)
}
# 빼는 에미터: (정의 뒷부분, 에미터) - 스킨 3번의 서리·얼음(기본 다리우스에는 없다)
DROP = {
    'R_tar': {'rocky_debris_02_Darius_NorseKing', 'frost_Darius_NorseKing', 'frost_02_Darius_NorseKing', 'frost_03_Darius_NorseKing',
              'frost_04_Darius_NorseKing', 'Dust_01_Darius_NorseKing', 'Dust_02_Darius_NorseKing'},
}


def rename_refs(obj, skin_tag):
    """텍스처가 아닌 문자열(자식 이펙트 이름·경로)의 스킨 이름을 기본 이름으로"""
    if isinstance(obj, dict):
        return {k: rename_refs(v, skin_tag) for k, v in obj.items()}
    if isinstance(obj, list):
        return [rename_refs(v, skin_tag) for v in obj]
    if isinstance(obj, str) and not obj.upper().startswith('ASSETS/'):
        n = re.sub(r'Skins/Skin\d+/', 'Skins/Skin0/', obj)
        return re.sub(skin_tag, 'Base', n, flags=re.I)
    return obj


def main(bin_dir, out_path):
    porter = sp.Porter('darius', BASE, TEX_MAP)
    bins = {k: json.load(open(os.path.join(bin_dir, k + '.json'), encoding='utf8')) for k, _ in SOURCES}
    out, rmap, report = {}, {}, []
    for want in WANT:
        done = False
        for key, tag in SOURCES:
            for nm, sysdef in sp.systems(bins[key]).items():
                if not nm or nm.lower() != ('darius_%s_%s' % (tag, want)).lower():
                    continue
                s, dropped = porter.port(rename_refs(sysdef, tag), 'Darius_Base_' + want, ROOT, DROP.get(want, set()))
                if s:
                    s['portedFrom'] = key
                    out[ROOT + 'Darius_Base_' + want] = s
                    rmap['Darius_Base_' + want] = ROOT + 'Darius_Base_' + want
                    report.append('%-24s %s  에미터 %d개, 뺀 것 %s' % (want, key, len(s['complexEmitterDefinitionData']), dropped or '-'))
                    done = True
                break
            if done:
                break
        if not done:
            report.append('%-24s 없음' % want)
    data = {'vfx': out, 'animEvents': {}, 'resourceMap': rmap}
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print('\n'.join(report))
    if porter.missing:
        print('없는 텍스처:', {k: sorted(v) for k, v in porter.missing.items()})
    print('정의 %d개 → %s' % (len(out), out_path))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
