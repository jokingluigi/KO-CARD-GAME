import sys,os,json,glob,re,gc,numpy as np,soundfile as sf,librosa,warnings; warnings.filterwarnings('ignore'); B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
from grain import grain; from tighten import gaps,tighten; import age as AG; import judge as J
raw,out='/tmp/ko/v7raw/own','/tmp/ko/v7/own'; os.makedirs(out,exist_ok=True); L=json.load(open(B+'requests/own-cards.json')); st=out+'/q.json'; Q=json.load(open(st)) if os.path.exists(st) else {}
for p in sorted(glob.glob(raw+'/*.wav')):
    k=os.path.basename(p)
    if k in Q: continue
    y,sr=sf.read(p); g=max([(b-a)*.005 for a,b in gaps(y,sr)[0]] or [0]); z=librosa.effects.trim(tighten(y.astype('f4'),sr),top_db=45)[0]; sf.write(f'{out}/{k}',z,sr); x=dict(raw=round(len(y)/sr,1),sec=round(len(z)/sr,2),gap=round(g,2))
    if len(z)/sr>.3: x|=grain(f'{out}/{k}')
    if len(z)/sr>.6: x|=AG.age(f'{out}/{k}')
    Q[k]=x; json.dump(Q,open(st,'w'))
AG.box.clear(); gc.collect(); said=lambda s: re.sub(r'\s+',' ',re.sub(r'\[[^\]]*\]',' ',s)).strip(); T={}
for l in L:
    for k in Q:
        if re.match(re.escape(l['key'])+r'-a\d+\.wav$',k): T[f'{out}/{k}']=said(l['scripts'][0])
T={p:t for p,t in T.items() if Q[os.path.basename(p)]['sec']>.3 and Q[os.path.basename(p)]['gap']<3.5}
J.judge(T,out+'/marks.json',top=900); print('done',len(T))
