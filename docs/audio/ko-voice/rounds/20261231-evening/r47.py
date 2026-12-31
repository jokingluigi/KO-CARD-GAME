import json,sys,parselmouth,soundfile as sf
from parselmouth.praat import call
B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B+'pc'); from make_job import say
O='/mnt/user-data/outputs/pc9/'; out=['use\tjoking-high-c\tvoices/joking-high-c.gguf']
J=[('retire','나처럼 약해빠진 사람을 괴롭히다니 너무해','엉엉 우는 척 엄살을 부리며','fake crying, milking it, whiny'),('old-summon','모르는 게 약이야!','얄밉게 놀리며','smug teasing, sneaky'),('old-retire','운빨 꼬라지!','분해서 방방 뛰며','sore loser tantrum')]
for n,(k,t,ko,en) in enumerate(J):
    i=0
    for x in (f'[하이톤으로 {ko}, 촐싹대며 빠르게] {t}{"~" if k=="retire" else ""}',f'[high-pitched squawky comic voice, {en}, rapid-fire, slurring words together] {t}'):
        for _ in range(4): i+=1; out.append(say(f'out/joking-full/{k}-a{i}.wav',x,40000+n*20+i,'joking-high-c',8))
open(O+'rest-047-joking.txt','w').write('\n'.join(out+['end'])+'\n'); a=len(out)-1
# 블랙마카롱: 나이 든 목소리. ① 지금 목소리를 낮고 굵게 해서 새 본보기로 ② 처음부터 나이 든 보스로
s=parselmouth.Sound('/tmp/ko/v3raw/macaron.wav') if False else None
import glob,os
src=[p for p in ['/mnt/user-data/outputs/pc/refs/macaron-s5-951.wav']+glob.glob('/mnt/user-data/outputs/**/macaron-s5-951.wav',recursive=True)+glob.glob('/tmp/ko/**/macaron-s5-951.wav',recursive=True) if os.path.exists(p)][0]; print(src)
s=parselmouth.Sound(src); p=s.to_pitch(None,55,350); m=call(p,'Get quantile',0,0,.5,'Hertz'); z=call(s,'Change gender',55,350,.93,m*.86,1.0,1.0); sf.write(O+'macaron-old.wav',z.values[0]/max(abs(z.values[0]))*.8,int(z.sampling_frequency)); print('높이',m,'→',m*.86)
L='고맙다! 사내가 받은 은혜를 잊으면 끝장이야.'; T='허허 이 사람아, 내가 이 바닥에서 밥 먹은 지가 몇 년인데 그래. 앉아, 앉아서 얘기하자고.'
out=['voice\tvoices/macaron-old.gguf\trefs/macaron-old.wav\t내 가족을 건드렸으면, 살아서 돌아갈 생각 따윈 하지 마라.','use\tmacaron-old\tvoices/macaron-old.gguf']
for i in range(1,7): out.append(say(f'out/macaron-old/s0-{i}.wav',('[등을 탁 치며 화통하게, 걸걸하게 흘려서] ' if i<4 else '[gruff old mob boss, hearty, lazy natural growl, slurring words together] ')+L,41000+i,'macaron-old',8))
D=["[쉰 살 넘은 조직 두목, 굵고 걸걸한 저음, 담배에 절어 쉰 목소리]","[fifty-five-year-old mafia boss, very deep gravelly bass, weathered, big chest resonance]","[사십대 후반 사내, 동굴처럼 울리는 저음, 허스키하게 갈라지는 목소리]","[old-school gangster in his fifties, smoky raspy baritone, tired and warm]","[산전수전 다 겪은 중년 사내, 낮고 거친 목소리, 느릿하고 능청스럽게]","[grizzled ex-boxer mob boss, hoarse low growl, whiskey voice]","[예순 가까운 보스, 가래 끓는 듯 거친 저음, 무뚝뚝하게]","[middle-aged Korean man, thick heavy rumbling voice, rough edges]","[풍채 좋은 중년 대부, 울림이 큰 저음, 숨소리 섞인 쉰 목소리]","[veteran capo, late fifties, dry cracked bass voice, dark humor]"]
for k in range(2):
    for i,d in enumerate(D,1): out.append(say(f'out/macaron-old/s{i}-{42000+i*10+k}.wav',f'{d} [화통하게 흘려 말하며] {L}',42000+i*10+k,'none',8)); out.append(say(f'out/macaron-old/t{i}-{43000+i*10+k}.wav',f'{d} {T}',43000+i*10+k,'none',10))
open(O+'rest-048-macaron.txt','w').write('\n'.join(out+['end'])+'\n'); print(a,len(out)-2)
# 다시 녹음 첫 묶음에서 마카롱을 뺀 것(이미 만든 소리는 PC 가 알아서 건너뛴다)
rows=open(O+'rest-050-redo.txt').read().strip().split('\n'); keep=[r for r in rows if 'macaron' not in r and 'maca-' not in r]; open(O+'rest-050b-redo.txt','w').write('\n'.join(keep)+'\n'); print(len(rows),len(keep))
