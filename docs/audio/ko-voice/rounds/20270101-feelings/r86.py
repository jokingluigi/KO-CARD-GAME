import sys; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from feel_job import say
out=[]
J=[('mood-pandora-rage-joy','pandora-rage__SWAP_IN',['[crazy laughing] 하하하! [laughing, excited shouting] 피의 축제를 벌여 주마!','[미친 듯이 웃으며] 하하하하! [신나서 소리치며] 피의 축제를 벌여 주마!']),
('mood-pandora-rage-anger','pandora-rage__introLineTwo',['[angry, screaming] 닥쳐!!','[격분해서 소리치며] 닥쳐!!'])]
for n,(v,k,S) in enumerate(J):
    out.append(f'use\t{v}\tvoices/{v}.gguf'); i=0
    for s in S:
        for _ in range(5): i+=1; out.append(say(f'out/feel/{k}-N{i}.wav',s,98000+n*20+i,v,11))
open('/mnt/user-data/outputs/pc10/rest-086-mood-rage.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out))
