import sys,shutil; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from feel_job import table,say
O='/mnt/user-data/outputs/pc10/'; T={l['key']:l for l in table()}; F='/tmp/ko/v7/feel/'; out=[]
V={'mood-jaeger-anger':'jaeger__introLineOne-K3.wav','mood-belmort-anger':'belmort__THREATEN-p1.wav'}
for v,t in V.items(): shutil.copy(F+t,O+v+'.wav')
J=[('mood-jaeger-anger','jaeger__THREATEN',['[angry, shouting an order] 투항해라! [angry, stern] 경고는 한 번뿐이다!','[화나서 소리치며] 투항하라! 경고는 한 번뿐이다!']),
('mood-belmort-anger','belmort__OOPS',['[angry, annoyed] 예상보다 질기십니다! [disgusted, irritated] 칭찬은 아닙니다.','[짜증 내며] 예상보다 질기십니다! 칭찬은 아닙니다.']),
('mood-crusaders-joy','crusaders__VICTORY',['[happy, excited shouting] 해냈다! [happy, relieved laugh] 다 같이 무사해서 다행이야!','[기뻐서 소리치며] 해냈다! 다 같이 무사해서 다행이야!']),
('mood-calavera-joy','calavera__THANKS',['[happy, laughing] 좋아! [happy, cheerful] 오늘은 네 관짝 값은 아껴 주마!','[기분 좋게 껄껄 웃으며] 좋아! 오늘은 네 관짝 값은 아껴 주마!']),
('mood-purplane-joy','purplane__card-summonLine',['[happy, ecstatic, laughing] 고통이 여러분을 인도할 겁니다!','[황홀하게 웃으며] 고통이, 여러분을 인도할 겁니다!']),
('mood-purplane-joy','purplane__HELLO',['[happy, warm smile] 평안이 함께하기를. [happy, giggling] 비록 잠시뿐일지라도.','[부드럽게 웃으며] 평안이 함께하기를. 비록 잠시뿐일지라도.'])]
for n,(v,k,S) in enumerate(J):
    if v in V: out.append(f"voice\tvoices/{v}.gguf\trefs/{v}.wav\t{T[V[v].rsplit('-',1)[0]]['text']}")
    out.append(f'use\t{v}\tvoices/{v}.gguf'); i=0
    for s in S:
        for _ in range(4): i+=1; out.append(say(f'out/feel/{k}-R{i}.wav',s,99000+n*20+i,v,11))
open(O+'rest-087-mood-last.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out))
