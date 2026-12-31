# 정한 감정이 안 나온 대사: 같은 캐릭터가 그 감정으로 잘 말한 소리를 새 본보기로 삼아 다시 시킨다
import sys,json,shutil; sys.path.insert(0,'/tmp/ko/jv2'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from feelrank import Q,M; from feel_job import table,script,say
O='/mnt/user-data/outputs/pc10/'; T={l['key']:l for l in table()}; A={}
for f in ('feelings-2.txt','feelings-3.txt','feelings-4.txt'):
    for l in table('/home/claude/ko-claude-dev/docs/audio/ko-voice/requests/'+f): A[l['key']]=l
P=json.load(open('/tmp/ko/final.json')); skip={'pstar7__SWAP_IN','pstar7__VICTORY','pandora-rage__SWAP_IN','pandora-rage__introLineTwo','calavera__ABILITY','natomato__SORRY'}; out=[]; refs={}; W=[k for k,p in P.items() if (p['hit']<=.5 or k=='pandora-rage__ABILITY') and k not in skip]; files=[]
for n,k in enumerate(W):
    l=T[k]; best=None
    for w in [x for x in l['want'] if x!='무덤덤']:
        R=sorted(((Q[t]['feel'][w]-M[t]['cer']*2+min(4,Q[t]['sec'])*.05,t) for t in M if t.startswith(l['slug']+'__') and T.get(t.rsplit('-',1)[0],{}).get('slug')==l['slug'] and t.rsplit('-',1)[0]!=k and Q[t]['feel'][w]>.8 and 1.5<Q[t]['sec']<6 and M[t]['cer']<.1),reverse=True)
        if R and (not best or R[0][0]>best[0]): best=(R[0][0],R[0][1],w)
    if not best: print('본보기 없음',k); continue
    t=best[1]; v=f"mood-{l['slug']}-{best[2]}".replace('화','anger').replace('기쁨','joy').replace('슬픔','sad').replace('놀람','wow').replace('두려움','fear').replace('싫음','disgust')
    if v not in refs: refs[v]=t; shutil.copy('/tmp/ko/v7/feel/'+t,O+v+'.wav'); files.append(v); out+=[f"voice\tvoices/{v}.gguf\trefs/{v}.wav\t{T[t.rsplit('-',1)[0]]['text']}",f'use\t{v}\tvoices/{v}.gguf']
    i=0
    for src in ([l,A[k]] if k in A else [l]):
        for way in 'ke':
            for _ in range(2 if k in A else 4): i+=1; out.append(say(f"out/feel/{k}-M{i}.wav",script(src,way),90000+n*20+i,v,11))
    print(k,'→',v,t)
open(O+'rest-084-mood-all.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(W),len(out),files)
