# 대사마다 A(가장 좋은 것)·B(다른 연기)를 정한다. 감정이 들리고, 말이 자연스럽고, 같은 사람 목소리인 것
import sys,os,json,numpy as np,torch,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/tmp/ko/jv2'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); os.environ['KO_NO_SEX']='1'
from feelrank import hit,score,Q,M; from feel_job import table; from resemblyzer import VoiceEncoder,preprocess_wav
l0=torch.load; torch.load=lambda *a,**k:l0(*a,**{**k,'weights_only':False}); enc=VoiceEncoder('cpu',verbose=False); o='/tmp/ko/v7/feel/'; OLD=json.load(open('/tmp/ko/old_feel.json')); T=table(); P={}; emb={}
import re
def norm(t): t=re.sub(r'[^가-힣A-Za-z]','',t); return re.sub(r'^(하|흐|호|후|아하|으하|크){1,}(?=[가-힣])|하{3,}|흐{2,}','',t).lower()
def wrong(a,b):
    a,b=norm(a),norm(b); D=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        p,D[0]=D[0],i
        for j,y in enumerate(b,1): p,D[j]=D[j],min(D[j]+1,D[j-1]+1,p+(x!=y))
    return D[-1]/max(1,len(a))
from gender import female
MAN={'natomato','jaeger','belmort','macaron','pstar7','purplane'}; SX='/tmp/ko/sex.json'; sx=json.load(open(SX)) if os.path.exists(SX) else {}
def fem(k):
    if k not in sx: sx[k]=female(o+k); json.dump(sx,open(SX,'w'))
    return sx[k]
def E(k):
    if k not in emb: emb[k]=enc.embed_utterance(preprocess_wav(o+k))
    return emb[k]
for slug in dict.fromkeys(l['slug'] for l in T):
    L=[l for l in T if l['slug']==slug]; C={}
    for l in L: C[l['key']]=sorted(((float(score(Q[k],M[k],l)),k) for k in M if k.rsplit('-',1)[0]==l['key'] and k in Q and Q[k]['sec']>.35),reverse=True)[:6]
    mid=np.mean([E(R[0][1]) for R in C.values() if R],0); mid/=np.linalg.norm(mid)
    for l in L:
        R=[]
        for s,k in C[l['key']]: sim=float(np.dot(E(k),mid)); R.append((s-(0 if 'wolf' in k else max(0,.74-sim)*8)-min(.45,wrong(l['text'],M[k]['heard']))*(0 if re.search('[A-Za-z]',l['text']) else 5)-(max(0,fem(k)-.35)*4 if l['slug'] in MAN and Q[k]['sec']>1 else 0),k,round(sim,2),round(hit(Q[k],l),2)))
        R.sort(reverse=True); old=OLD.get(l['key']); oh=sum(old['feel'][w]*(.55 if w=='무덤덤' else 1) for w in l['want']) if old else 0
        pick=[r[1] for r in R[:1]]+[r[1] for r in R[1:] if r[3]>.4 and r[0]>R[0][0]-1.8][:1]; h=R[0][3] if R else 0
        P[l['key']]=dict(picks=pick,hit=h,old=round(oh,2),oldpath=old['path'] if old else None,text=l['text'],want=l['want'],heard=M[R[0][1]]['heard'] if R else '',fem=sx.get(R[0][1]) if R else None,sim=R[0][2] if R else 0,score=round(R[0][0],2) if R else -9)
BY={'pstar7__SWAP_IN':['k1','e2'],'pstar7__VICTORY':['e2','p1'],'pandora-rage__ABILITY':['N9','N8'],'pandora-rage__SWAP_IN':['N8','N3'],'pandora__card-wolf-summon':['N10','N5'],'edelweiss__THREATEN':['P4','K3'],'calavera__FINISHER_2f47b929-7035-4bb9-abea-0af6a6f9c72d':['M8','e1'],'purplane__card-summonLine':['R7','M6'],'jaeger__THREATEN':['R2','R8'],'belmort__OOPS':['R4','R1'],'crusaders__VICTORY':['R8','R2'],'calavera__THANKS':['R8','R5'],'purplane__HELLO':['M7','k2']}   # 글로 받아 적은 것을 보고 직접 고친 것
LT={l['key']:l for l in T}
for k,v in BY.items(): P[k]['picks']=[f'{k}-{x}.wav' for x in v]; P[k]['hit']=round(hit(Q[P[k]['picks'][0]],LT[k]),2); P[k]['heard']=M[P[k]['picks'][0]]['heard']
json.dump(P,open('/tmp/ko/final.json','w'),ensure_ascii=False,indent=1)
good=[p for p in P.values() if p['hit']>.5]; ol=[p for p in P.values() if p['oldpath']]; print('전체',len(P),'감정이 들림',len(good),'| 예전',sum(p['old']>.5 for p in ol),'/',len(ol))
for k,p in P.items():
    if p['hit']<=.5 or p['score']<2.2 or p['sim']<.72: print(k,p['hit'],'예전',p['old'],'점수',p['score'],'닮음',p['sim'],p['picks'][:1],p['want'],p['text'][:26])
