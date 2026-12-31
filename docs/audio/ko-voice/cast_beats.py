"""한국어로만, 한 대사 안에서 감정이 두세 번 바뀌는 대본(requests/beats.json) 후보 고르기: 결(grain)·나이(age)로 먼저 거르고 받아쓰기로 채점한다. 폴더 경로는 작업 때 맞춘다."""
import sys,os,json,glob,numpy as np,parselmouth,soundfile as sf,librosa,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); os.environ['KO_NO_SEX']='1'
from grain import grain,rough; from tighten import gaps,tighten; from age import age; import judge as J
raw,out='/tmp/ko/v4raw','/tmp/ko/v4'; A=json.load(open('/home/claude/ko-claude-dev/docs/audio/ko-voice/requests/beats.json')); store=out+'/q.json'; os.makedirs(out,exist_ok=True); Q=json.load(open(store)) if os.path.exists(store) else {}
S={'crusaders':(1.5,4.8),'pstar7':(1.8,5.5),'pandora':(2.4,7),'pandora-rage':(2.6,7.5)}
for w in A:
    d=w['dir']; os.makedirs(f'{out}/{d}',exist_ok=True); good=[]
    for p in sorted(glob.glob(f'{raw}/{d}/s*.wav')):
        k=d+'/'+p.split('/')[-1]
        if k not in Q:
            y,sr=sf.read(p); g=max([(b-a)*.005 for a,b in gaps(y,sr)[0]] or [0]); z=librosa.effects.trim(tighten(y.astype('f4'),sr),top_db=45)[0]; sf.write(f'{out}/{k}',z,sr); x=dict(raw=round(len(y)/sr,1),sec=round(len(z)/sr,1),gap=round(g,2))
            if len(z)/sr>.9: x|=grain(f'{out}/{k}')|age(f'{out}/{k}')
            Q[k]=x; json.dump(Q,open(store,'w'))
        x=Q[k]; lo,hi=S[w['slug']]
        if 'hnr' in x and lo<=x['sec']<=hi and x['gap']<2.6 and x['old']<.1 and x['young']>=(.3 if w['slug']=='pstar7' else .55): good.append(k)
    if not good: print('##',w['name'],'없음'); continue
    M=J.judge({f'{out}/{k}':w['line'] for k in good},f'{out}/{d}/marks.json',top=min(800,w['want']['pitch'][1]*2.2),laugh=w.get('laugh',False)); R=[]
    for k in good:
        v=dict(M[f'{out}/{k}']); v['cer']=round(max(0,v['cer']-(.23 if w['slug']=='pstar7' else 0)-(.22 if w['slug']=='pandora-rage' and '버려' in v['heard'] else 0)),2); q=Q[k]; R.append((round(J.fit(v,dict(w,sex=None))-rough(q)*.6+min(10,v['swing'])/10,2),k,v,q))
    R.sort(key=lambda r:-r[0]); print('##',w['name'],len(R),'/',len(glob.glob(f'{raw}/{d}/s*.wav')))
    for s,k,v,q in R[:12]: print(s,k.split('/')[1][:-4],'높이',v['pitch'],'폭',v['range'],'세기변화',v['swing'],'틀림',v['cer'],'air',q['air'],'hnr',q['hnr'],'빠르기',v['rate'],'길이',v['seconds'],'나이',q['age'],q['young'],'|',v['heard'][:44],flush=True)
