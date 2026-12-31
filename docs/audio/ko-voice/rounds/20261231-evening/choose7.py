import sys,os,json,glob,re,numpy as np,torch,warnings; warnings.filterwarnings('ignore'); B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
import judge as J; from grain import rough
from resemblyzer import VoiceEncoder, preprocess_wav
load=torch.load; torch.load=lambda *a,**k: load(*a,**{**k,'weights_only':False}); enc=VoiceEncoder('cpu',verbose=False); emb=lambda p: enc.embed_utterance(preprocess_wav(p))
old={}
for s in ('rojiyang','macaron','natomato','calavera','jaeger','yeoul','purplane','belmort','pandora','pandora-rage','crusaders','pstar7'):
    fs=[f'/tmp/ko/full/{s}/{x}.mp3' for x in('HELLO','THANKS','introLineOne') if os.path.exists(f'/tmp/ko/full/{s}/{x}.mp3')]; v=np.mean([emb(f) for f in fs],0); old[s]=v/np.linalg.norm(v)
W=json.load(open(B+'requests/cards.json'))+json.load(open(B+'requests/crusaders-friends.json')); P={}
for w in W:
    if sys.argv[1:] and w['slug'] not in sys.argv[1:]: continue
    o=f"/tmp/ko/v7/{w['dir']}"
    if not os.path.exists(o+'/marks.json'): continue
    Q=json.load(open(o+'/q.json')); M=json.load(open(o+'/marks.json')); lo,hi=w.get('age') or ([18,45]); R=[]
    for k,m in M.items():
        q=Q[k]; a=q.get('age',30); s=J.fit(m,dict(w,sex=None))-rough(q)*.6+min(10,m['swing'])/10-max(0,lo-a,a-hi)*.4-q.get('old',0)*(6 if hi<50 else 1)-max(0,q['gap']-1.2)*.4-(6 if m['cer']>(.36 if w['slug'] in('liv',) else .3 if w['slug'] not in('briganda',) else .6) else 0); R.append([float(s),k])
    R.sort(reverse=True); top=R[0][0]; R=[r for r in R if r[0]>max(.5,top-3.6)][:8]; E={k:emb(f'{o}/{k}') for _,k in R}; near={k:max((float(np.dot(E[k],v)),s) for s,v in old.items()) for _,k in R}; ch=[]
    for lim in (.80,.86,.92):
        for s,k in sorted(R,key=lambda r:-(r[0]-max(0,near[r[1]][0]-.78)*12)):
            if len(ch)<3 and k not in ch and all(float(np.dot(E[k],E[c]))<lim for c in ch): ch.append(k)
    P[w['slug']]=[c[:-4] for c in ch]; print(w['slug'],w['name'],[(c[:-4],M[c]['pitch'],round(near[c][0],2),near[c][1]) for c in ch],'서로',[round(float(np.dot(E[a],E[b])),2) for i,a in enumerate(ch) for b in ch[i+1:]],flush=True)
f='/tmp/ko/picks7.json'; A=json.load(open(f)) if os.path.exists(f) else {}; A|=P; json.dump(A,open(f,'w'))
