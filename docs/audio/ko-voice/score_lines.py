"""전체 대사 채점 (폴더 경로는 작업 때 맞춘다)
  python score_lines.py 이름 고른번호"""
# 고른 목소리의 전체 대사 채점: 결·나이·쉼을 먼저 재고, 받아쓰기로 발음을 본다
import sys,os,json,glob,re,numpy as np,soundfile as sf,librosa,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); os.environ['KO_NO_SEX']='1'
from grain import grain,rough; from tighten import gaps,tighten; from age import age; import judge as J
slug,choice=sys.argv[1:3]; raw=f'/tmp/ko/v5raw/{slug}'; out=f'/tmp/ko/v5/{slug}'; os.makedirs(out,exist_ok=True); W=json.load(open(f'/home/claude/ko-claude-dev/docs/audio/ko-voice/requests/{slug}.json')); store=out+'/q.json'; Q=json.load(open(store)) if os.path.exists(store) else {}
said=lambda l: re.sub(r'\s+',' ',re.sub(r'\[[^\]]*\]|</?[a-z]+>',' ',l['script'])).strip()
L={l['slot'].replace(':','_'):l for l in W['lines']}; jobs={}
for p in sorted(glob.glob(f'{raw}/{choice}-*.wav')):
    k=os.path.basename(p); slot=re.match(re.escape(choice)+r'-(.+)-[a-z]\d+\.wav$',k)[1]
    if slot not in L: continue
    if k not in Q:
        y,sr=sf.read(p); g=max([(b-a)*.005 for a,b in gaps(y,sr)[0]] or [0]); z=librosa.effects.trim(tighten(y.astype('f4'),sr),top_db=45)[0]; sf.write(f'{out}/{k}',z,sr); x=dict(slot=slot,raw=round(len(y)/sr,1),sec=round(len(z)/sr,2),gap=round(g,2))
        if len(z)/sr>.25: x|=grain(f'{out}/{k}')
        if len(z)/sr>.8: x|=age(f'{out}/{k}')
        Q[k]=x; json.dump(Q,open(store,'w'))
    if not L[slot].get('cry') and Q[k]['sec']>.5 and Q[k]['gap']<3: jobs[f'{out}/{k}']=said(L[slot])
top=min(800,W['want']['pitch'][1]*2.2); J.judge(jobs,f'{out}/marks.json',top=top,laugh=W.get('laugh',False)); print('done',slug,len(Q),len(jobs))
