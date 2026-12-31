import json,sys,shutil,parselmouth,soundfile as sf
from parselmouth.praat import call
B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B+'pc'); from make_job import say
O='/mnt/user-data/outputs/pc9/'; out=[]
def lift(src,dst,fr,pr):
    s=parselmouth.Sound(src); p=s.to_pitch(None,75,600); m=call(p,'Get quantile',0,0,.5,'Hertz'); z=call(s,'Change gender',75,600,fr,m*pr,1.1,1.0); sf.write(dst,z.values[0]/max(abs(z.values[0]))*.8,int(z.sampling_frequency))
T='어허, 이 사람이! 내가 누군 줄 알고 그래? 이래 봬도 왕년에는 날리던 몸이라고!'; D='/tmp/ko/v7/oldman/'
lift(D+'s9-14090.wav',O+'high-a.wav',1.05,1.35); lift(D+'s6-14060.wav',O+'high-b.wav',1.05,1.3); lift(D+'s4-14040.wav',O+'high-c.wav',1.05,1.15); shutil.copy('/tmp/ko/v7/joking-r2/s5-5052.wav',O+'high-d.wav')
R={'a':T,'b':T,'c':T,'d':'잠깐만! 우리 동료들이 올 때까지 말로 해결할 수는 없을까?'}
for v,t in R.items(): out+=[f'voice\tvoices/joking-high-{v}.gguf\trefs/high-{v}.wav\t{t}',f'use\tjoking-high-{v}\tvoices/joking-high-{v}.gguf']
S=["[하이톤으로 촐싹대며 속사포처럼 빠르게] 잠깐만! 우리 동료들이 올때까지 말루 해결할 순 없으까?","[high-pitched squawky comic voice, rapid-fire, words tumbling into each other] 잠깐만! 우리 동료들이 올 때까지 말로 해결할 순 없을까?","[깜짝 놀라 새된 소리로] 잠깐만! [후다닥 알랑거리며] 우리 동료들이 올때까지 말루 해결할 순 없으까아?","[panicky high yelp, then fast whiny wheedling, slurring] 잠깐만! 우리 동료들이 올 때까지 말로 해결할 순 없을까?"]
for a,v in enumerate(R,1):
    for k in range(3):
        for i,t in enumerate(S,1): sd=18000+a*100+i*10+k; out.append(say(f'out/joking-r8/s{a}{i}-{sd}.wav',t,sd,f'joking-high-{v}',8))
json.dump(S,open('/tmp/ko/r44s.json','w'),ensure_ascii=False); open(O+'rest-044-joking.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out)-8)
# 또박또박하지 않게: 네 가지 말투 시험 (1 한국어 지시 2 소리 나는 대로 적기 3 영어 지시 4 둘 다)
L=[('yeoul','yeoul-s6-961-a','THREATEN','내 사람 건드리는 건 별로 안 좋아하거든.','내 사람 건드리는건 별루 안 조아하거든','웃음기를 싹 빼고','suddenly not joking'),
('macaron','macaron-s5-951-a','THANKS','고맙다! 사내가 받은 은혜를 잊으면 끝장이야.','고맙다! 사내가 받은 은혤 잊으면 끝장이야','등을 탁 치며 화통하게','gruff, slapping his back'),
('rojiyang','rojiyang-s4-940-b','HELLO','안녕하세요? 저 좀 내버려 두실래요?','안녕하세여? 저 쫌 내비두실래여?','눈도 못 마주치고 우물우물','mumbling, avoiding eyes'),
('pandora','pandora-s5-950-a','SORRY','미안 다음엔 좀 더 얌전히 있을게. 아마도.','미안 담엔 쫌 더 얌전히 이쓸게 아마두','고개를 숙이고 우물쭈물','shy, trailing off'),
('observer','observer-s5-950-a','startled:1','방금 건 좀 놀랐는데!','방금껀 쫌 놀랐는데!','들떠서','thrilled'),
('pstar7','pstar7-s11-3112-a','OOPS','잠깐 이건 좀 이상하잖아.','잠깐 이건 쫌 이상하자나','어리둥절하게','puzzled')]
out=[f'use\t{v}\tvoices/{v}.gguf' for _,v,*_ in L]
for n,(s,v,slot,t,c,ko,en) in enumerate(L):
    X=[f'[{ko}, 친구한테 말하듯 빠르게 흘려서] {t}',f'[{ko}] {c}',f'[{en}, fast casual everyday speech, slurring words together] {t}',f'[{en}, fast casual everyday speech, slurring words together] {c}']
    for i,x in enumerate(X,1):
        for k in range(3): out.append(say(f"out/loose/{s}-{i}-{k}.wav",x,19000+n*100+i*10+k,v,8))
json.dump(L,open('/tmp/ko/loose.json','w'),ensure_ascii=False); open(O+'rest-045-loose.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out)-6)
