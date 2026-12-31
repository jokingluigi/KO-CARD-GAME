import sys,shutil; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from feel_job import table,say
O='/mnt/user-data/outputs/pc10/'; T={l['key']:l for l in table()}; F='/tmp/ko/v7/feel/'; out=[]; files=[]
V={'mood-crusaders-sad':'crusaders__card-leon-retire-e1.wav','mood-pstar7-wow':'pstar7__THREATEN-P3.wav','mood-pstar7-sad':'pstar7__OOPS-p2.wav','mood-edelweiss-sad':'edelweiss__THREATEN-k2.wav'}
for v,t in V.items(): shutil.copy(F+t,O+v+'.wav'); files.append(v)
J=[('mood-crusaders-sad','crusaders__DEFEAT',['[sad, crying] 미안해. [crying, voice breaking] 그래도 다시 일어설 수 있어!','[슬프게 울먹이며] 미안해. 그래도 다시 일어설 수 있어!','[sad, sobbing] 미안해. 그래도 다시 일어설 수 있어.']),
('mood-pstar7-wow','pstar7__OOPS',['[surprised, shocked] 잠깐! [surprised, confused] 이건 좀 이상하잖아!','[깜짝 놀라며] 잠깐! 이건 좀 이상하잖아?!','[shocked, startled gasp] 잠깐! 이건 좀 이상하잖아!']),
('mood-pstar7-sad','pstar7__DEFEAT',['[sad, in pain] Ow. [sad, frustrated] 다음엔 이렇게 안 끝날 거야.','[분하고 슬프게] Ow. 다음엔 이렇게 안 끝날 거야.','[sad, crying] Ow. 다음엔 이렇게 안 끝날 거야.']),
('mood-edelweiss-sad','edelweiss__SORRY',['[sad, crying] 미안해. [sad, apologetic] 다음엔 덜 거칠게 할게.','[슬프고 미안해하며] 미안해. 다음엔 덜 거칠게 할게.','[sad, sobbing] 미안해. 다음엔 덜 거칠게 할게.']),
('mood-pandora-rage-anger','pandora__card-wolf-summon',['[angry beastly growl] 크르르! [furious screaming] 더는 못 참아!!','[으르렁대며] 크르르! [격분해서 소리치며] 더는 못 참아!!','[angry, screaming] 크르르! 더는 못 참아!!']),
('mood-pandora-rage-joy','pandora-rage__ABILITY',['[laughing maniacally] 하하하하! [angry, screaming] 죽어!!','[미친 듯이 웃으며] 하하하하! [소리 지르며] 죽어!!','[crazy laughing, shouting] 하하하하! 죽어!!'])]
for n,(v,k,S) in enumerate(J):
    if v in V: out.append(f"voice\tvoices/{v}.gguf\trefs/{v}.wav\t{T[V[v].rsplit('-',1)[0]]['text']}")
    out.append(f'use\t{v}\tvoices/{v}.gguf'); i=0
    for s in S:
        for _ in range(4): i+=1; out.append(say(f'out/feel/{k}-N{i}.wav',s,97000+n*20+i,v,11))
open(O+'rest-085-mood-more.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out),files); print(out[1:3])
