# 다듬은 뒤에도 감정이 남는 녹음을 고른다: 완성본에서 감정이 흐려진 대사만 후보를 모두 완성본으로 만들어 다시 잰다
import sys,os,json,re,librosa,soundfile as sf; sys.argv=['x']; sys.path.insert(0,'/tmp/ko/jv2'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice')
from feelrank import *; from cmp import mp3; from feeling import feeling; from publish import mask
src=open('final.py').read(); ns={}; exec('import re\n'+src[src.index('def norm'):src.index('from gender')],ns); wrong=ns['wrong']
P=json.load(open('/tmp/ko/final.json')); L=json.load(open('/tmp/ko/feel_lines.json')); TT={l['key']:l for l in T}; sx=json.load(open('/tmp/ko/sex.json')); o='/tmp/ko/v7/feel/'; d='/tmp/ko/v7/fin/'; os.makedirs(d,exist_ok=True); FJ='/tmp/ko/finhit.json'; FH=json.load(open(FJ)) if os.path.exists(FJ) else {}
def fin(k):
    if k not in FH:
        l=TT[k.rsplit('-',1)[0]]; f=d+k[:-4]+'.mp3'; a=o+k
        if l['slug']=='jaeger': mask(a,'/tmp/jm2.wav'); a='/tmp/jm2.wav'
        mp3(a,f); y=librosa.load(f,sr=16000)[0]; sf.write('/tmp/fy.wav',y,16000); FH[k]={a:float(b) for a,b in feeling('/tmp/fy.wav').items()}
    return hit(dict(feel=FH[k]),TT[k.rsplit('-',1)[0]])
ch={}
for name,ls in L.items():
    for x in ls:
        k=x['key']; l=TT[k]
        if k=='pandora-rage__introLineTwo': continue
        A=P[k]['picks'][0]; a=fin(A)
        if a>.5: continue
        en=bool(re.search('[A-Za-z]',l['text'])); C=[t for t in M if t.rsplit('-',1)[0]==k and t in Q and (en or wrong(l['text'],M[t]['heard'])<=.13) and M[t]['cer']<.7]
        C=sorted(set(C),key=lambda t:-score(Q[t],M[t],l))[:9]; R=sorted(((round(float(score(Q[t],M[t],l)+4*min(fin(t),1)+2*min(hit(Q[t],l),fin(t))),2),round(fin(t),2),round(hit(Q[t],l),2),t) for t in C),reverse=True)
        print(name,x['slot'],'지금',A.rsplit('-',1)[1][:-4],round(a,2),'→',[(r[3].rsplit('-',1)[1][:-4],r[1],r[2]) for r in R[:3]])
        if R and R[0][1]>max(.5,a): ch[k]=[R[0][3].rsplit('-',1)[1][:-4]]+[r[3].rsplit('-',1)[1][:-4] for r in R[1:] if r[1]>.4][:1]
        json.dump(FH,open(FJ,'w'))
json.dump(ch,open('/tmp/ko/robust.json','w'),ensure_ascii=False); print(len(ch),'개 바꿈')
