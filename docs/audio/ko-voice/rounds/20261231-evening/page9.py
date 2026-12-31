import json,os,sys,subprocess,shutil,numpy as np,soundfile as sf
B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; R=B+'requests/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
from make_voice import polish; from publish import trimmed; from robot import robot
S=json.load(open(R+'observer.json')); P=json.load(open('/tmp/ko/v7/observer-full/picks.json')); o='/tmp/ko/full/observer'; os.makedirs(o,exist_ok=True); KIND=dict(observe='기본 관찰',intrigued='흥미·변신',skeptical='방어·회피',startled='큰 타격',relieved='위기 생존',impressed='피니셔'); ls=[]
P['impressed:0']=['/tmp/ko/v7/observer-r4/s5-950']+P['impressed:0'][:1]   # 고르신 바로 그 소리를 A 로
for l in S['lines']:
    fs=[]
    for n,k in enumerate(P[l['slot']]):
        p=(k if k[0]=='/' else '/tmp/ko/v7/observer-full/'+k)+'.wav'; robot(p,'/tmp/ob1.wav',S['robot']); y,sr=trimmed('/tmp/ob1.wav'); sf.write('/tmp/ob2.wav',y/np.abs(y).max()*.8,sr); polish('/tmp/ob2.wav','/tmp/ob3.wav'); f=f"{o}/{l['slot'].replace(':','_')}{'-alt1' if n else ''}.mp3"
        subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/ob3.wav','-af','loudnorm=I=-16:TP=-1.5','-ar','44100','-ac','1','-b:a','128k',f],check=True); fs.append(f)
    l['picked']=[k.split('/')[-1] for k in P[l['slot']]]; a,b=l['slot'].split(':'); ls.append(dict(slot=f'{KIND[a]} {int(b)+1}',line=l['line'],files=fs))
json.dump(S,open(R+'observer.json','w'),ensure_ascii=False,indent=1)
F=[x for x in json.load(open('/tmp/ko/full8.json')) if x['name']!='해설자']; F.append(dict(name='해설자',note='고르신 2번 목소리로 만든 대사 12개 전부 · 기계음 포함',fresh='새로 만듦',top=1,lines=ls)); json.dump(F,open('/tmp/ko/full9.json','w'),ensure_ascii=False)
W={w['slug']:w for w in json.load(open(R+'cards.json'))}; A=[]
d='/tmp/ko/v7/joking-r4'; os.makedirs(d,exist_ok=True); M3=json.load(open('/tmp/ko/v7/joking-r3/marks.json')); M2=json.load(open('/tmp/ko/v7/joking-r2/marks.json')); N={}
for n,(src,m) in enumerate((('/tmp/ko/thin/A.wav',M2['s5-5052.wav']),('/tmp/ko/v7/joking-r3/s5-8051.wav',M3['s5-8051.wav']),('/tmp/ko/thin/E.wav',M3['s5-8050.wav']),('/tmp/ko/v7/joking-r3/s4-8042.wav',M3['s4-8042.wav'])),1): shutil.copy(src,f'{d}/s{n}-{n}.wav'); N[f's{n}-{n}.wav']=m
json.dump(N,open(d+'/marks.json','w'),ensure_ascii=False)
for s,ask,dr in (('edelweiss','첫 번째보다 맑고, 두 번째보다 힘차고 호탕하게 다시 녹음했습니다.',None),('joking','굵은 소리를 빼고 가늘고 얍삽하게 다시 만들었습니다.','joking-r4')):
    w=dict(W[s]); w['ask']=ask; w['fresh']='다시 만듦'; w['android']=False; w['pic']=f'/tmp/ko/pic7/{s}.webp'; w['dir']=dr or w['dir']; A.append(w)
json.dump(A,open('/tmp/ko/aud9.json','w'),ensure_ascii=False); print(len(F),len(ls))
