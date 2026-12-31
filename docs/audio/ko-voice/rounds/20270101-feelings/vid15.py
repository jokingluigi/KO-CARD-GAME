import sys,json,os; sys.path.insert(0,'/tmp/ko/jv2'); import vid7
from PIL import Image,ImageDraw
f,wrap=vid7.f,vid7.wrap
def slide(name,big,line,foot,pic,out):
    mood,cnt=foot; im=Image.new('RGB',(720,720),'#0d0b08'); d=ImageDraw.Draw(im); d.rectangle((28,28,691,691),outline='#8a6a2c',width=2); cx=524 if pic else 360; w=300 if pic else 600; top=0 if pic else 40
    if pic: a=Image.open(pic).convert('RGB').resize((256,320)); im.paste(a,(64,64)); d.rectangle((63,63,320,384),outline='#6b5527')
    N=wrap(d,name,38,w); [d.text((cx,170+top+i*46-(len(N)-1)*23),t,font=f(38),fill='#d9b25f',anchor='mm') for i,t in enumerate(N)]
    G=wrap(d,big,30,w); [d.text((cx,270+top+i*40-(len(G)-1)*20),t,font=f(30),fill='#b3a78e',anchor='mm') for i,t in enumerate(G)]
    L=wrap(d,line,32,600); y=470-(len(L)-1)*22; [d.text((360,y+i*44),t,font=f(32),fill='#f2ead9',anchor='mm') for i,t in enumerate(L)]
    M=wrap(d,'속마음: '+mood,23,600); y=590-(len(M)-1)*16; [d.text((360,y+i*32),t,font=f(23),fill='#ffcf8a',anchor='mm') for i,t in enumerate(M)]
    d.text((360,665),cnt,font=f(18),fill='#8c816c',anchor='mm'); im.save(out)
vid7.slide=slide
F=json.load(open('/tmp/ko/full15.json'))[:13]; PIC=json.load(open('/tmp/ko/pic15.json')); O='/mnt/user-data/outputs/voice/'
KEY={'로지양':['시작 대사 1','교대','감사'],'블랙마카롱':['시작 대사 1','인사','감사'],'나토마토':['교대','승리','피니셔 달성'],'라 칼라베라':['시작 대사 1','실수','패배'],'예거':['시작 대사 1','위협','고유 능력'],'여울':['시작 대사 1','실수','패배'],'퍼플레인':['시작 대사 2','위협','사과'],'마왕 벨모르트':['시작 대사 2','위협','카드 퇴장'],'판도라':['시작 대사 1','위협','패배'],'판도라(폭주)':['고유 능력','위협','승리'],'크루세이더즈':['인사','패배','피니셔 달성'],'피 스타 세븐':['실수','위협','승리'],'에델바이스':['위협','사과','승리']}
def go(pick,out):
    S=[(x['name'],l) for x in F for l in x['lines'] if pick(x['name'],l['slot'])]
    vid7.build([(n,l['slot'],l['line'],(l['mood'].replace(' (뜻한 감정과 조금 다르게 들릴 수 있음)',''),f'{i} / {len(S)}'),PIC.get(n),l['files'][0]) for i,(n,l) in enumerate(S,1)],out)
if 'test' in sys.argv: slide('판도라(폭주)','고유 능력','하하하하! 하하하하하! 피의 축제를 벌여주마! 하하하하!','미친 듯이 웃으며 → 신나서 소리치며',PIC.get('판도라(폭주)'),'/tmp/ko/sl.png') if 0 else slide('헌터 에델바이스','카드 등장','내 이름은 굳이 안 물어봐도 돼. 현상수배지에 적혀 있으니까. 그렇지 않나?',('미친 듯이 웃으며 → 신나서 소리치며 숨넘어가게 흐느끼며 애원','3 / 39'),list(PIC.values())[0],'/tmp/ko/sl.png'); sys.exit()
if 'short' in sys.argv: go(lambda n,s: s in KEY[n],O+'챔피언 13명 감정 다시 - 대표 대사.mp4')
if 'all' in sys.argv: go(lambda n,s: True,O+'챔피언 13명 감정 다시 - 전체 대사.mp4')
