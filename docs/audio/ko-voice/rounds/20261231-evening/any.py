# 아무 폴더나 재기: any.py 폴더 texts.json [q|m|r] — texts.json = {파일 이름 앞부분: 대사}
import sys,os,json,glob,re,soundfile as sf,librosa,warnings,numpy as np; warnings.filterwarnings('ignore'); B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
from grain import grain; from tighten import gaps,tighten; from rhythm import rhythm
d,tx,mode=sys.argv[1:4]; raw,out='/tmp/ko/v7raw/'+d,'/tmp/ko/v7/'+d; os.makedirs(out,exist_ok=True); TX=json.load(open(tx)); st=out+'/q.json'; Q=json.load(open(st)) if os.path.exists(st) else {}
def text(k):
    c=[p for p in TX if k.startswith(p)]; return TX[max(c,key=len)] if c else None
if mode=='q':
    import gender, age as AG
    for p in sorted(glob.glob(raw+'/*.wav')):
        k=os.path.basename(p); t=text(k)
        if k in Q or not t: continue
        y,sr=sf.read(p); g=max([(b-a)*.005 for a,b in gaps(y,sr)[0]] or [0]); z=librosa.effects.trim(tighten(y.astype('f4'),sr),top_db=45)[0]; sf.write(f'{out}/{k}',z,sr); x=dict(raw=round(len(y)/sr,1),sec=round(len(z)/sr,2),gap=round(g,2))
        if len(z)/sr>.5: x|=grain(f'{out}/{k}')|rhythm(f'{out}/{k}',t)|AG.age(f'{out}/{k}'); x['fem']=gender.female(f'{out}/{k}')
        Q[k]=x; json.dump(Q,open(st,'w'))
elif mode=='m':
    import judge as J; W={f'{out}/{k}':text(k) for k,q in Q.items() if 'rate' in q and q['gap']<3 and 2.5<q['rate']<11 and text(k)}; J.judge(W,out+'/marks.json',top=850); print('done',len(W))
else:
    M=json.load(open(out+'/marks.json')); G={}
    for k,m in M.items():
        q=Q[k]; s=-abs(q['rate']-6.4)-max(0,q['dip']-11)*.15-q['pauses']*.35-max(0,m['cer']-.25)*8+min(8,m['swing'])*.12+min(18,m['range'])*.06; g=max([p for p in TX if k.startswith(p)],key=len); G.setdefault(g,[]).append((round(float(s),2),k[:-4],f"{q['rate']}자 꺼짐{q['dip']} 쉼{q['pauses']} 틀림{m['cer']} {m['pitch']}Hz 폭{m['range']} {q['age']}세 여{q['fem']} 거침{q['hnr']} {q['sec']}초 | {m['heard'][:46]}"))
    for g,R in G.items(): print('##',g,TX[g]); [print('  ',*r) for r in sorted(R,reverse=True)[:int(sys.argv[4]) if len(sys.argv)>4 else 5]]
