# 카드 캐릭터 후보 채점: 결·나이·쉼 → 받아쓰기 → 고르기
import sys,os,json,glob,re,gc,numpy as np,soundfile as sf,librosa,warnings; warnings.filterwarnings('ignore'); B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
from grain import grain,rough; from tighten import gaps,tighten; import age as AG; import judge as J
raw,out='/tmp/ko/v7raw','/tmp/ko/v7'; W=json.load(open(B+'requests/cards.json'))+json.load(open(B+'requests/crusaders-friends.json')); only=sys.argv[1:]
for w in W:
    if only and w['slug'] not in only: continue
    d=w['dir']; ps=sorted(glob.glob(f'{raw}/{d}/s*.wav')); 
    if not ps: continue
    os.makedirs(f'{out}/{d}',exist_ok=True); st=f'{out}/{d}/q.json'; Q=json.load(open(st)) if os.path.exists(st) else {}
    for p in ps:
        k=os.path.basename(p)
        if k in Q: continue
        y,sr=sf.read(p); g=max([(b-a)*.005 for a,b in gaps(y,sr)[0]] or [0]); z=librosa.effects.trim(tighten(y.astype('f4'),sr),top_db=45)[0]; sf.write(f'{out}/{d}/{k}',z,sr); x=dict(raw=round(len(y)/sr,1),sec=round(len(z)/sr,2),gap=round(g,2))
        if len(z)/sr>.3: x|=grain(f'{out}/{d}/{k}')
        if len(z)/sr>.6: x|=AG.age(f'{out}/{d}/{k}')
        Q[k]=x; json.dump(Q,open(st,'w'))
if '--quick' in sys.argv: sys.exit()
AG.box.clear(); gc.collect()
for w in W:
    if only and w['slug'] not in only: continue
    d=w['dir']; st=f'{out}/{d}/q.json'
    if not os.path.exists(st): continue
    Q=json.load(open(st)); n=len(re.findall('[가-힣]',w['said'])) or 22; good={f'{out}/{d}/{k}':w['said'] for k,x in Q.items() if 'hnr' in x and max(.5,n/11)<=x['sec']<=n/2.6+2.5 and x['gap']<2.8}
    if good: J.judge(good,f'{out}/{d}/marks.json',top=min(800,w['want']['pitch'][1]*2.2),laugh=w.get('laugh',False)); print(w['name'],len(Q),len(good),flush=True)
print('fin')
