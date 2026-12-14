#!/usr/bin/env python3
"""197차: 가렌 R(데마시아의 정의) 원작 이펙트 데이터(assets/lolvfx/data/garen_skin0.json)를 만든다.

공식 영상과 비교하면 가렌 Q·W·E는 지금 이펙트(115차 텍스처 이펙트)가 원작과 비슷하고, R만 크게 달랐다
(반구가 2~3배 크고 바닥 균열이 일찍 사라짐). 그래서 R만 원작 정의 형식으로 바꾼다.

기본 스킨 원작 정의는 여러 스킨 공용 bin에 있어 CommunityDragon에 없다. 스킨 6번(강철 군단 가렌)의 R 정의는
텍스처·메시가 모두 기본 폴더(Skins/Base/Particles)에 있어 기본 정의를 고쳐 만든 것으로 보인다[추정].
이 정의를 옮기고(tools/skin_vfx_port.py) 스킨 전용 텍스처(Garen_Steel_*·Garen_SteelLegion_*)를 같은 역할의 기본 텍스처로 바꾼다(TEX_MAP).
강철 군단의 파란 번개(lightning*)는 기본 가렌에 없어 뺀다.
메시(.scb)는 공개되지 않아 src/vfx/lol_vfx_meshes.js의 근사 모양을 쓴다(MESHES).

사용법: python3 -I tools/garen_vfx_authored.py <bin 폴더> assets/lolvfx/data/garen_skin0.json
  <bin 폴더>: skin6.json (https://raw.communitydragon.org/latest/game/data/characters/garen/skins/skin6.bin.json)
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import skin_vfx_port as sp  # noqa: E402
from darius_vfx_authored import rename_refs  # noqa: E402

BASE = 'ASSETS/Characters/Garen/Skins/Base/Particles/'
ROOT = 'Characters/Garen/Skins/Skin0/Particles/'
WANT = ['R_Indicator', 'R_Sword_Tar', 'R_Tar_Impact']
SOURCES = [('skin6', 'Skin06')]
TEX_MAP = {
    'garen_steellegion_sword': 'Garen_Base_R_Sword_Plane',
    'garen_steellegion_sword_fire': 'Garen_Base_R_Sword_Plane_Fire',
    'garen_steel_r_lightbar': 'Garen_Base_R_Lightbar',
    'garen_steel_q_tar_ring': 'Garen_Base_Q_Tar_Ring',
    'garen_steel_q_land_nova': 'Garen_Base_Q_Land_Nova',
    'garen_steellegion_ground_decal_01': 'Garen_Base_R_Ground_Decal_Gold',
    'garen_steel_r_explosion_scroll': 'Garen_Base_R_Explosion_Scroll',
    'garen_steel_r_praxis_scroll': 'Garen_Base_R_Praxis_Scroll',
    'garen_steel_r_spikes': 'Garen_Base_R_Spikes',
    'garen_steel_r_blue_glow': 'Garen_Base_W_Ground_Glow_Gold',  # 강철 군단의 파란 빛 → 기본의 금빛 빛
}
MESHES = ['Garen_Base_R_Sword_Plane', 'Garen_ezreal_pulsefire_muzzle_cone', 'Garen_HA_AP_sphere_geo', 'Garen_Base_R_Praxis']
DROP = {
    'R_Indicator': {'lightning', 'lightning_sword', 'lightning_plane', 'lightning_branches', 'lightning_branches2'},
    'R_Tar_Impact': {'lightning'},
}


def main(bin_dir, out_path):
    porter = sp.Porter('garen', BASE, TEX_MAP, MESHES)
    bins = {k: json.load(open(os.path.join(bin_dir, k + '.json'), encoding='utf8')) for k, _ in SOURCES}
    out, rmap, report = {}, {}, []
    for want in WANT:
        done = False
        for key, tag in SOURCES:
            for nm, sysdef in sp.systems(bins[key]).items():
                if not nm or nm.lower() != ('garen_%s_%s' % (tag, want)).lower():
                    continue
                s, dropped = porter.port(rename_refs(sysdef, tag), 'Garen_Base_' + want, ROOT, DROP.get(want, set()))
                if s:
                    for e in s['complexEmitterDefinitionData']:
                        e['emitterName'] = e['emitterName'].replace('_Steel', '').replace('_steel', '')
                    s['portedFrom'] = key
                    out[ROOT + 'Garen_Base_' + want] = s
                    rmap['Garen_Base_' + want] = ROOT + 'Garen_Base_' + want
                    report.append('%-14s %s  에미터 %d개, 뺀 것 %s' % (want, key, len(s['complexEmitterDefinitionData']), dropped or '-'))
                    done = True
                break
            if done:
                break
        if not done:
            report.append('%-14s 없음' % want)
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
