import sys,os,json,glob,re,gc,subprocess,numpy as np,soundfile as sf,librosa,warnings; warnings.filterwarnings('ignore'); B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
from grain import grain,rough; from tighten import gaps,tighten; import age as AG; import judge as J
raw,out='/tmp/ko/v7raw/observer-full','/tmp/ko/v7/observer-full'; os.makedirs(out,exist_ok=True); S=json.load(open(B+'requests/observer.json')); st=out+'/q.json'; Q=json.load(open(st)) if os.path.exists(st) else {}; safe=lambda s:s.replace(':','_')
if sys.argv[1]=='q':
    for p in sorted(glob.glob(raw+'/*.wav')):
        k=os.path.basename(p)
        if k in Q: continue
        y,sr=sf.read(p); g=max([(b-a)*.005 for a,b in gaps(y,sr)[0]] or [0]); z=librosa.effects.trim(tighten(y.astype('f4'),sr),top_db=45)[0]; sf.write(f'{out}/{k}',z,sr); x=dict(raw=round(len(y)/sr,1),sec=round(len(z)/sr,2),gap=round(g,2))
        if len(z)/sr>.3: x|=grain(f'{out}/{k}')
        if len(z)/sr>.6: x|=AG.age(f'{out}/{k}')
        Q[k]=x; json.dump(Q,open(st,'w'))
elif sys.argv[1]=='m':
    T={f"{out}/{k}":l['said'] for l in S['lines'] for k in Q if k.startswith(safe(l['slot'])+'-a') and .4<Q[k]['sec']<6 and Q[k]['gap']<3}; J.judge(T,out+'/marks.json',top=850); print('done',len(T))
else:
    M=json.load(open(out+'/marks.json')); mid=np.median([m['pitch'] for m in M.values() if m['pitch']]); P={}; print('보통 높이',mid)
    for l in S['lines']:
        R=[]
        for k,m in M.items():
            if not k.startswith(safe(l['slot'])+'-a'): continue
            q=Q[k]; v=J.worth(m,False,S['want'])-rough(q)*.7-max(0,.6-q.get('young',1))*5-q.get('old',0)*8-(max(0,abs(12*np.log2(m['pitch']/mid))-5)*.35 if m['pitch'] else 3)-max(0,q['gap']-1.2)*.4; R.append((round(float(v),2),k,m,q))
        R.sort(key=lambda r:-r[0]); P[l['slot']]=[r[1][:-4] for r in R[:2]]; print('##',l['slot'],l['line'])
        for v,k,m,q in R[:3]: print('  ',v,k[:-4].split('-')[1],m['pitch'],m['range'],'틀림',m['cer'],q['sec'],'초',q.get('age'),'hnr',q.get('hnr'),'|',m['heard'])
    json.dump(P,open(out+'/picks.json','w'))
