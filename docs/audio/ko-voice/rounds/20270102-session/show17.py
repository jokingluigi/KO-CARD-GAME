import sys,json,os; sys.path.insert(0,'/tmp/ko/jv2'); from cut import cuts,save,calm; exec(open('/tmp/ko/jv2/vid15.py').read().split("F=json.load(")[0].replace("'속마음: '+mood",'mood')); PIC=json.load(open('/tmp/ko/pic15.json')); O='/mnt/user-data/outputs/voice/'; os.makedirs('/tmp/ko/c17',exist_ok=True)
E4=['하! 너같은 사냥감을 다른 녀석한테 양보 할 순 없지.','어이, 처음 보네.','너 꽤 질긴데? 이런 놈 좋아해.','좋아, 오늘 밥값은 벌었어.']
def take(d,b,L):
    R=json.load(open(f'/tmp/ko/v7raw/{d}/sess.json')); o=[]
    for i,(y,sr) in enumerate(cuts(f'/tmp/ko/v7raw/{d}/{b}.wav',R[b+'.wav'],L)): z=calm(y,sr); p=f'/tmp/ko/c17/{b}-{i}.mp3'; save(z,sr,p); o.append((p,round(len(y)/sr,2),round(len(z)/sr,2)))
    print(b,[(a,c) for _,a,c in o]); return o
W=[('edel-e2','s3-23033','여유롭고 통 큰 언니'),('edel-e2','s6-23062','잘 웃고 능청스러운'),('edel-e1','s5-21052','기세 세고 걸걸한'),('edel-e1','s10-21102','조금 더 밝고 시원한')]; it=[]
for n,(d,b,t) in enumerate(W,1):
    o=take(d,b,E4)
    for i in (0,2,3): it.append(('에델바이스',f'{n}번',E4[i],(t,f'{n} / {len(W)} 번째 후보'),PIC['에델바이스'],o[i][0]))
vid7.build(it,O+'에델바이스 새 후보 4개.mp4',gap=.45)
C=['하하, 잘 왔어. 술 한잔할지 총 한발 받을지 골라.','죽으면 끝이라고 생각하지 마. 내 동네에선 거기서부터 취직이야.','살아 있는 놈 중엔 꽤 쓸 만하군.','내 무덤에 흙 덮을 생각 마. 금방 다시 나올 테니까.']; o=take('session','calavera-22102',C)
L=json.load(open('/tmp/ko/feel_lines.json'))['라 칼라베라']; it=[]
for i,s in ((0,'시작 대사 1'),(1,'위협'),(3,'패배')):
    x=next(x for x in L if x['slot']==s)
    for t,p in (('지금 것',x['files'][0]),('새 방법',o[i][0])): it.append(('라 칼라베라',t,x['line'],('한 번에 이어서 연기시키고 소리를 만지지 않음' if t=='새 방법' else '한 줄씩 따로 만들고 다듬음','시험'),PIC['라 칼라베라'],p))
vid7.build(it,O+'새 방법 시험 - 라 칼라베라.mp4')
