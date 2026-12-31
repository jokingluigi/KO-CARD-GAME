import json,sys
B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B+'pc'); from make_job import say
L=json.load(open('/tmp/ko/loose.json')); V={l[0]:l[1] for l in L}; O='/mnt/user-data/outputs/pc9/'
S={'yeoul':('[코웃음을 치고] 내 사람 건드리는건 [목소리를 깔며] 별루 안 조아하거든','[scoffs, then low and dangerous]'),'macaron':('[껄껄 웃고] 고맙다! 사내가 받은 은혤 잊으면 [툭 뱉으며] 끝장이야','[hearty chuckle, warm gruff mafia boss]'),'rojiyang':('[숨을 훅 들이쉬고] 안녕하세여? [울먹이며 숨 섞어] 저 쫌 내비두실래여?','[nervous shaky breath, wants to run away]'),'pandora':('[작게 한숨 쉬고] 미안 담엔 쫌 더 얌전히 이쓸게 [힘없이 헛웃음] 아마두','[guilty sigh, awkward little laugh]'),'observer':('[헉 하고 숨을 들이켜고] 방금껀 쫌 놀랐는데!','[sharp gasp, delighted]'),'pstar7':('[멈칫하고] 잠깐 이건 [피식 웃으며] 쫌 이상하자나','[freezes mid-step, amused disbelief]')}
out=[f'use\t{v}\tvoices/{v}.gguf' for v in V.values()]
for n,(s,(k5,en)) in enumerate(S.items()):
    plain=k5.split('] ',1)[1]; X=[k5,f'{en} [living the moment, not reading, uneven natural rhythm] {plain}']
    for i,x in enumerate(X,5):
        for k in range(4): out.append(say(f'out/loose/{s}-{i}-{k}.wav',x,20000+n*100+i*10+k,V[s],8))
open(O+'rest-046-loose.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out)-6)
