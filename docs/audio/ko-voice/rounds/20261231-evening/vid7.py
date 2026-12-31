# 들어 보는 영상 하나: 장면마다 그림 한 장(정지 화면) + 소리. 소리는 통째로 한 번에 넣어 폰에서 끊기지 않게
import json,os,sys,subprocess,numpy as np,librosa,soundfile as sf
from PIL import Image,ImageDraw,ImageFont
B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'; from publish import FONT
f=lambda s: ImageFont.truetype(FONT,s); T='/tmp/ko/v7vid'; os.makedirs(T,exist_ok=True)
def wrap(d,t,size,w):
    L=['']
    for x in t.split(' '):
        if d.textlength((L[-1]+' '+x).strip(),font=f(size))>w: L.append(x)
        else: L[-1]=(L[-1]+' '+x).strip()
    return L
def slide(name,big,line,foot,pic,out):
    im=Image.new('RGB',(720,720),'#0d0b08'); d=ImageDraw.Draw(im); d.rectangle((28,28,691,691),outline='#8a6a2c',width=2); x=372 if pic else 360; w=300 if pic else 600
    if pic: a=Image.open(pic).convert('RGB').resize((288,360)); im.paste(a,(56,72)); d.rectangle((55,71,344,432),outline='#6b5527'); 
    cx=(372+676)//2 if pic else 360
    N=wrap(d,name,34,w); [d.text((cx,130+i*44-(len(N)-1)*22),t,font=f(34),fill='#d9b25f',anchor='mm') for i,t in enumerate(N)]
    G=wrap(d,big,96 if len(big)<4 else 40,w); [d.text((cx,275+i*52-(len(G)-1)*26),t,font=f(96 if len(big)<4 else 40),fill='#f2ead9',anchor='mm') for i,t in enumerate(G)]
    S=30; Lx=wrap(d,line,S,590); [d.text((360,530+(i-(len(Lx)-1)/2)*42),t,font=f(S),fill='#cfc4ad',anchor='mm') for i,t in enumerate(Lx)]
    d.text((360,655),foot,font=f(20),fill='#8c816c',anchor='mm'); im.save(out)
def build(items,out,gap=.75):
    V=[];A=[];sr=44100
    for i,(name,big,line,foot,pic,mp3) in enumerate(items):
        p=f'{T}/{i:03}.png'; slide(name,big,line,foot,pic,p); y=librosa.load(mp3,sr=sr)[0]; n=int(round((len(y)/sr+.35+gap)*30)); L=n*sr//30; z=np.zeros(L,'f4'); z[int(.35*sr):int(.35*sr)+len(y)]=y[:L-int(.35*sr)]; A.append(z); v=f'{T}/{i:03}.mp4'; V.append(v)
        subprocess.run(['ffmpeg','-v','error','-y','-framerate','30','-i',p,'-vf',f'format=yuv420p,loop=-1:1,trim=end_frame={n}','-c:v','libx264','-profile:v','main','-level','3.1','-crf','20','-preset','veryfast','-pix_fmt','yuv420p',v],check=True)
    a=np.concatenate(A); sf.write(T+'/a.wav',np.stack([a,a],1),sr); open(T+'/l.txt','w').write(''.join(f"file '{v}'\n" for v in V))
    subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',T+'/l.txt','-i',T+'/a.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',out],check=True)
    print(out,round(len(a)/sr),'초',os.path.getsize(out)//1024,'KB',len(items))
if __name__=='__main__':
    O='/mnt/user-data/outputs/voice/'; A=json.load(open('/tmp/ko/aud7.json')); C=json.load(open('/tmp/ko/c7/list.json')); it=[]
    A=[w for w in A if w['slug'] in C]
    for k,w in enumerate(A,1):
        for n,m in enumerate(C[w['slug']],1): it.append((w['name'],f'{n}번',w['line'],f'{k} / {len(A)} 번째 캐릭터',w.get('pic'),'/tmp/ko/c7/'+m))
    build(it,O+'새 캐릭터 목소리 후보.mp4')
    F=json.load(open('/tmp/ko/full7.json')); it=[]
    for x in F:
        if not x.get('fresh'): continue
        for l in x['lines']:
            if x['name']=='피 스타 세븐' and '다시' not in l['slot']: continue
            it.append((x['name'],l['slot'],l['line'],'',None,l['files'][0]))
    it=[(a,b,c,f'{i} / {len(it)}',e,g) for i,(a,b,c,_,e,g) in enumerate(it,1)]; build(it,O+'새로 만든 대사.mp4')
