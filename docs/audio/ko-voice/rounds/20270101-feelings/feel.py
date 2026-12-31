# 감정 녹음 재기: feel.py q|m|r [이름 …]
import sys,os,json,glob,re,subprocess,soundfile as sf,librosa,warnings,numpy as np; warnings.filterwarnings('ignore'); B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
from feel_job import table; from tighten import gaps,tighten; from rhythm import rhythm
mode,only=sys.argv[1],sys.argv[2:]; raw,out='/tmp/ko/v7raw/feel','/tmp/ko/v7/feel'; os.makedirs(out,exist_ok=True); st=out+'/q.json'; Q=json.load(open(st)) if os.path.exists(st) else {}; T=[l for l in table() if not only or l['slug'] in only]; L={l['key']:l for l in T}
key=lambda k: k.rsplit('-',1)[0]
if mode=='q':
    from grain import grain; from feeling import feeling
    for p in sorted(glob.glob(raw+'/*.wav')):
        k=os.path.basename(p); l=L.get(key(k))
        if k in Q or not l: continue
        y,sr=sf.read(p); g=max([(b-a)*.005 for a,b in gaps(y,sr)[0]] or [0]); z=librosa.effects.trim(tighten(y.astype('f4'),sr),top_db=45)[0]; sf.write(f'{out}/{k}',z,sr); x=dict(raw=round(len(y)/sr,1),sec=round(len(z)/sr,2),gap=round(g,2))
        if len(z)/sr>.35:
            x|=grain(f'{out}/{k}')|rhythm(f'{out}/{k}',l['text']); w=librosa.resample(z,orig_sr=sr,target_sr=16000); sf.write('/tmp/fe.wav',w,16000); x['feel']=feeling('/tmp/fe.wav')
        Q[k]=x
        if len(Q)%20==0: json.dump(Q,open(st,'w'))
    json.dump(Q,open(st,'w')); print('q',len(Q))
elif mode=='m':
    import judge as J; W={f'{out}/{k}':L[key(k)]['text'] for k,q in Q.items() if key(k) in L and 'feel' in q and q['gap']<3.5 and q['sec']<10.5}; J.judge(W,out+'/marks.json',top=850); print('m',len(W))
