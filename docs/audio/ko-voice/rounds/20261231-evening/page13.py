import sys,os,json,shutil,subprocess; sys.path.insert(0,'/tmp/ko/jv2'); from cmp import mp3
from PIL import Image,ImageOps
T=json.load(open('/tmp/ko/mirror.json'))['tables']; o='/tmp/ko/full/joking'; os.makedirs(o,exist_ok=True)
P={'summon':['/tmp/ko/v7/joking-r8/s31-18310'],'retire':['/tmp/ko/v7/joking-full/retire-a8'],'old-summon':['/tmp/ko/v7/joking-full/old-summon-a7','/tmp/ko/v7/joking-full/old-summon-a3'],'old-retire':['/tmp/ko/v7/joking-full/old-retire-a5','/tmp/ko/v7/joking-full/old-retire-a7']}; F={}
for k,ps in P.items():
    F[k]=[]
    for n,p in enumerate(ps): f=f"{o}/{k}{'-alt1' if n else ''}.mp3"; mp3(p+'.wav',f); F[k].append(f)
L=[x for x in json.load(open('/tmp/ko/full12.json')) if '조킹' not in x['name']]
L.append(dict(name='조킹루이지(로마니 마피아)',note='고르신 2번 목소리로 만든 카드 대사',fresh='새로 만듦',top=2,lines=[dict(slot='카드 등장 (고르신 소리)',line='잠깐만! 우리 동료들이 올때까지 말로 해결 할 순 없을까?',files=F['summon']),dict(slot='카드 퇴장',line='나처럼 약해빠진 사람을 괴롭히다니 너무해~',files=F['retire'])]))
L.append(dict(name='조킹루이지',note='같은 목소리로 만든 카드 대사',fresh='새로 만듦',top=2,lines=[dict(slot='카드 등장',line='모르는게 약이야!',files=F['old-summon']),dict(slot='카드 퇴장',line='운빨 꼬라지!',files=F['old-retire'])]))
json.dump(L,open('/tmp/ko/full13.json','w'),ensure_ascii=False)
c=[c for c in T['cards'] if c['id']=='358ac04a-d921-4e77-b5ad-a2c516408e82'][0]; f='/tmp/ko/pic7/macaron.src'
subprocess.run(['curl','-s','-o',f,'https://ko-card-game-vr69.onrender.com'+c['imageUrl']]); im=Image.open(f).convert('RGBA'); bg=Image.new('RGBA',im.size,'#000'); im=Image.alpha_composite(bg,im).convert('RGB'); W,H=im.size; ImageOps.fit(im.crop((int(W*.15),0,int(W*.85),int(H*.6))),(228,285),centering=(.5,.05)).save('/tmp/ko/pic7/macaron.webp',quality=80)
d='/tmp/ko/v7/macaron-pick'; os.makedirs(d,exist_ok=True); M=json.load(open('/tmp/ko/v7/macaron-boss/marks.json')); N={}
for n,k in enumerate(('s2-44021','s4-44046','s1-44013','s3-44033'),1): shutil.copy(f'/tmp/ko/v7/macaron-boss/{k}.wav',f'{d}/s{n}-{n}.wav'); N[f's{n}-{n}.wav']=M[k+'.wav']
json.dump(N,open(d+'/marks.json','w'),ensure_ascii=False)
A=[w for w in json.load(open('/tmp/ko/aud12.json')) if w['slug']=='edelweiss']; A.insert(0,dict(slug='macaron',name='블랙마카롱',dir='macaron-pick',line='고맙다! 사내가 받은 은혜를 잊으면 끝장이야.',tone='산전수전 다 겪은 두목. 굵고 걸걸한 저음으로 느긋하게 흘려 말한다',ask='나이 든 목소리로 새로 만들었습니다.',fresh='다시 만듦',pic='/tmp/ko/pic7/macaron.webp',want=dict(pitch=[70,150],range=[5,20]),laugh=False)); json.dump(A,open('/tmp/ko/aud13.json','w'),ensure_ascii=False)
