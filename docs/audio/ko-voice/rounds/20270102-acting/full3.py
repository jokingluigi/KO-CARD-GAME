# 고르신 두 명 전체 대사 고르기. full3.py 단계 이름
import sys,glob,json,os,re,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/tmp/ko/jv2'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); import numpy as np
k=sys.argv[1]; d=f'/tmp/ko/v7raw/act3-{k}'; J={}; N=lambda t: re.sub(r'[^가-힣]','',t)
for r in open(f"/mnt/user-data/outputs/pc10/rest-{dict(cal=111,ede=112).get(k,0)}-act3-{k}.txt"):
    if r.startswith('say'): j=json.loads(r.split('\t')[2]); J[os.path.basename(j['id'])]=re.sub(r'\[[^\]]*\]','',j['text']).strip()
R=json.load(open(d+'/act.json')); ref=json.load(open('/tmp/ko/v7raw/act1-'+k+'/act.json'))
from difflib import SequenceMatcher
def miss(w,g): w,g=N(w),N(g); return 1-sum(b.size for b in SequenceMatcher(None,w,g,autojunk=False).get_matching_blocks())/max(1,len(w))
import torch; l0=torch.load; torch.load=lambda *a,**q:l0(*a,**{**q,'weights_only':False}); from resemblyzer import VoiceEncoder,preprocess_wav
e=VoiceEncoder('cpu',verbose=False); me=e.embed_utterance(preprocess_wav(f'/mnt/user-data/outputs/pc10/act-{k}.wav')); out={}
for s in dict.fromkeys(b.rsplit('-',1)[0] for b in J):
    C=[]
    for b in sorted(R):
        if b.rsplit('-',1)[0]!=s: continue
        r=R[b]; m=miss(re.sub('크하하|하하|으하하하하','',J[b]),r['heard']); sim=float(np.dot(me,e.embed_utterance(preprocess_wav(f'{d}/{b}')))); n=len(N(J[b])); v=min(11,r['span'])/11*2+min(11,r['swing'])/10*2+.12*r['effort']-max(0,r['hnr']-9)*.1-m*5-max(0,r['gap']-1)*.8-max(0,.72-sim)*9-(3 if r['sex']<.5 else 0)-max(0,r['sec']-max(2.5,n/3.2))*.35-(2 if r['sec']>9.8 else 0); C.append((round(v,2),b[:-4].rsplit('-',1)[1],round(sim,2),r['hz'],r['swing'],r['effort'],r['sec'],r['gap'],round(m,2),r['heard'][:44]))
    C.sort(reverse=True); out[s]=[c[1] for c in C]; print('##',s,J[s+'-k1.wav']); [print('  ',*c) for c in C[:3]]
json.dump(out,open(f'/tmp/ko/full3-{k}.json','w'))
