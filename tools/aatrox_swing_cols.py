#!/usr/bin/env python3
"""275차: 검 자취(tools/e2e_glb/aatrox_swing_sample.js 결과)를 휘두름 자국 메시 열로 바꾼다 - 날 끝 자취 길이로 고르게 17열.
출력 줄을 src/vfx/lol_vfx_meshes.js의 _AATROX_SWING에 붙인다. 사용법: python3 -I tools/aatrox_swing_cols.py <swing.json>"""
import json,math,sys
d=json.load(open(sys.argv[1]))
# 메시 이름: (클립, 시작 초 = 원작 이벤트 프레임, 끝 초 = 검이 땅·끝에 닿을 때)
W={'aatrox_base_ba_trail_01':('Attack3',0.17,0.37),'aatrox_base_q_trail_01':('Q1_Ult',0.40,0.735),'aatrox_base_q_trail_02':('Q2_Ult',0.467,0.77),'aatrox_base_q_trail_03':('Q3_Ult',0.233,0.70)}
N=16; IN=0.25  # 열 수 - 1, 안쪽 가장자리 = 날의 1/4 지점
out={}
lerp=lambda a,b,f:[a[i]+(b[i]-a[i])*f for i in range(3)]
for mesh,(clip,t0,t1) in W.items():
  fr=[f for f in d[clip]['fr'] if t0-1e-6<=f['t']<=t1+1e-6]
  L=[0]
  for a,b in zip(fr,fr[1:]): L.append(L[-1]+math.dist(a['Weapon_Tip'],b['Weapon_Tip'])+0.3*math.dist(a['Weapon'],b['Weapon']))
  cols=[]
  for k in range(N+1):
    s=L[-1]*k/N; i=max(0,min(len(L)-2,next((j for j in range(len(L)-1) if L[j+1]>=s),len(L)-2))); f=(s-L[i])/max(1e-9,L[i+1]-L[i])
    A,B=fr[i],fr[i+1]
    tip=lerp(A['Weapon_Tip'],B['Weapon_Tip'],f); w=lerp(A['Weapon'],B['Weapon'],f); inner=lerp(w,tip,IN)
    t=A['t']+(B['t']-A['t'])*f; u=(t-t0)/(t1-t0)
    cols.append([round(x) for x in tip+inner]+[round(u,3)])
  out[mesh]=cols
for k,v in out.items(): print('  %s: [%s],'%(k[12:], ','.join('[%s]'%','.join(str(x) for x in col[:6]) for col in v)))
