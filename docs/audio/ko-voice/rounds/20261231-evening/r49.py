import sys,shutil,parselmouth,soundfile as sf
from parselmouth.praat import call
B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B+'pc'); from make_job import say
O='/mnt/user-data/outputs/pc9/'; T='허허 이 사람아, 내가 이 바닥에서 밥 먹은 지가 몇 년인데 그래. 앉아, 앉아서 얘기하자고.'; L='고맙다! 사내가 받은 은혜를 잊으면 끝장이야.'; out=[]
for v,k,f,p in (('a','t6-43060',.93,.8),('b','t2-43021',.95,.88),('c','t8-43080',.97,1.0),('d','t10-43101',.93,.78)):
    s=parselmouth.Sound(f'/tmp/ko/v7/macaron-old/{k}.wav'); m=call(s.to_pitch(None,60,350),'Get quantile',0,0,.5,'Hertz'); z=call(s,'Change gender',60,350,f,m*p,1.0,1.0); sf.write(O+f'boss-{v}.wav',z.values[0]/max(abs(z.values[0]))*.8,int(z.sampling_frequency)); print(v,k,round(m),round(m*p))
    out+=[f'voice\tvoices/boss-{v}.gguf\trefs/boss-{v}.wav\t{T}',f'use\tboss-{v}\tvoices/boss-{v}.gguf']
for a,v in enumerate('abcd',1):
    i=0
    for x in (f'[걸걸하게 껄껄거리며, 느긋하게 흘려서] {L}',f'[weathered old boss, warm gravelly chuckle, unhurried, slurring words together] {L}'):
        for _ in range(3): i+=1; out.append(say(f'out/macaron-boss/s{a}-{44000+a*10+i}.wav',x,44000+a*10+i,f'boss-{v}',8))
open(O+'rest-049-boss.txt','w').write('\n'.join(out+['end'])+'\n'); shutil.copy(O+'rest-050b-redo.txt',O+'rest-050c-redo.txt'); print(len(out)-8)
