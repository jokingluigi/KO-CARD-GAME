# 감정과 말투(빠르기·끊김·또박또박함)를 함께 보고 다시 고른다. 완성본으로 잰다. pace.py 이름…
import sys,os,json,re,librosa,soundfile as sf,parselmouth,numpy as np,torch; who=sys.argv[1:]; sys.argv=['x']; sys.path.insert(0,'/tmp/ko/jv2'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); os.environ['KO_NO_SEX']='1'
from feelrank import *; from cmp import mp3; from feeling import feeling; from publish import mask; from rhythm import rhythm; from gender import female
from resemblyzer import VoiceEncoder,preprocess_wav
l0=torch.load; torch.load=lambda *a,**k:l0(*a,**{**k,'weights_only':False}); enc=VoiceEncoder('cpu',verbose=False)
src=open('/tmp/ko/jv2/final.py').read(); ns={}; exec('import re\n'+src[src.index('def norm'):src.index('from gender')],ns); wrong=ns['wrong']
P=json.load(open('/tmp/ko/final.json')); TT={l['key']:l for l in T}; o='/tmp/ko/v7/feel/'; d='/tmp/ko/v7/fin2/'; os.makedirs(d,exist_ok=True); MAN={'natomato','jaeger','belmort','macaron','pstar7','purplane'}
def target(s): return 5.0 if s in ('pandora','purplane') else 5.7
def cuts(t): return len(re.findall(r'[.!?,…]+(?=\s*\S)',t))
def fine(k):
    """완성본 만들고 재기"""
    l=TT[k.rsplit('-',1)[0]]; a=o+k; f=d+k[:-4]+'.mp3'; q=Q[k]; t=1
    if q['rate']<5.2 and not re.search('하{3,}|크르',l['text']) and q['sec']>1.2: t=round(min(1.12,5.4/q['rate']),3)   # 조금 느린 것만 12% 안에서 당긴다
    if t>1.02: os.system(f"ffmpeg -v error -y -i '{a}' -af rubberband=tempo={t}:formant=preserved:pitchq=quality -ar 44100 /tmp/pc.wav"); a='/tmp/pc.wav'
    if l['slug']=='jaeger': mask(a,'/tmp/pj.wav'); a='/tmp/pj.wav'
    mp3(a,f); y=librosa.load(f,sr=16000)[0]; sf.write('/tmp/pf.wav',y,16000); r=rhythm(f,l['text'])
    return dict(r,tempo=t,feel={a:float(b) for a,b in feeling('/tmp/pf.wav').items()})
for s in who:
    FP=f'/tmp/ko/pace-{s}.json'; Z=json.load(open(FP)) if os.path.exists(FP) else {}; L=[l for l in T if l['slug']==s]; emb={}
    def E(k):
        if k not in emb: emb[k]=enc.embed_utterance(preprocess_wav(o+k))
        return emb[k]
    mid=np.mean([E(P[l['key']]['picks'][0]) for l in L if 'wolf' not in l['key'] and P[l['key']]['picks']],0); mid/=np.linalg.norm(mid); ch={}
    for l in L:
        k=l['key']; C=[t for t in M if t.rsplit('-',1)[0]==k and t in Q and 'feel' in Q[t]]
        if not any(re.search(r'-[GFH][AB]\d',t) for t in C): continue
        en=bool(re.search('[A-Za-z]',l['text'])); tg=target(s); c=cuts(l['text'])
        def val(h,r,t): return 3.2*h-1.1*max(0,tg-r['rate'])-.9*max(0,r['rate']-8.3)-.1*max(0,r['dip']-(16 if s=='jaeger' else 12))-.45*max(0,r['pauses']-(c+1)//2)+.03*min(18,M[t]['range'])
        def pre(t):
            bad=(max(0,M[t]['cer']-.3)*6 if en else wrong(l['text'],M[t]['heard'])*6); sim=float(np.dot(E(t),mid)); return val(hit(Q[t],l),Q[t],t)-bad-(0 if 'wolf' in k else max(0,.74-sim)*8)-max(0,Q[t]['gap']-1.5)*.3
        C=[t for t in C if en or wrong(l['text'],M[t]['heard'])<=.16]; now=P[k]['picks'][0]; C=sorted(C,key=pre,reverse=True)[:7]; C+=[now] if now in M and now not in C else []; R=[]
        for t in C:
            if t not in Z: Z[t]=fine(t); json.dump(Z,open(FP,'w'))
            z=Z[t]; h=hit(dict(feel=z['feel']),l); x=val(min(h,hit(Q[t],l)*.5+h*.5),z,t)-(pre(t)*0)-(0 if en else wrong(l['text'],M[t]['heard'])*6)-(max(0,female(o+t)-.35)*5 if s in MAN and Q[t]['sec']>1 else 0)-(0 if 'wolf' in k else max(0,.74-float(np.dot(E(t),mid)))*8)
            R.append((round(x,2),t,round(h,2),z['rate'],z['dip'],z['pauses'],z['tempo'],M[t]['heard'][:34]))
        R.sort(reverse=True); print('##',k[:36],l['text'],'지금',now.rsplit('-',1)[1][:-4]); [print('  ',r[0],r[1].rsplit('-',1)[1][:-4],*r[2:]) for r in R[:3]]; ch[k]=[r[1] for r in R[:1]]+[r[1] for r in R[1:] if r[0]>R[0][0]-1.6 and r[2]>.4][:1]
    json.dump(ch,open(f'/tmp/ko/pick2-{s}.json','w'),ensure_ascii=False)
