"""KO 효과음 믹싱 도구 (44.1kHz 스테레오). 녹음 층 + 저음 층 + 질감 층을 겹치고 다듬는다."""
import numpy as np, sys, os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from scipy import signal
import an
SR=44100
db=lambda v:10**(v/20)
rng=np.random.default_rng(20261229)
def st(x):
    x=np.asarray(x,float)
    return np.stack([x,x],1) if x.ndim==1 else x
def ms(v): return int(v*SR/1000)
def fade(x,i=0,o=0):
    x=x.copy();n=len(x)
    if i: k=min(n,ms(i));x[:k]*=np.sin(np.linspace(0,np.pi/2,k))[:,None]**2
    if o: k=min(n,ms(o));x[-k:]*=np.cos(np.linspace(0,np.pi/2,k))[:,None]**2
    return x
_cache={}
def S(p,semi=0,start=0,dur=None,onset=True,rev=False,norm=True,out=None):
    """녹음 하나 불러오기: 앞 빈칸 제거 → 자르기 → 높낮이(반음)"""
    if p not in _cache: _cache[p]=an.load(p if p.startswith('/') else '/tmp/snd/'+p)
    x=_cache[p]
    if not len(x): raise ValueError(p)
    if onset:
        m=np.abs(x).max(1);k=np.argmax(m>m.max()*.03);x=x[max(0,k-ms(1.5)):]
    x=x[ms(start):]
    if dur: x=x[:ms(dur)]
    if rev: x=x[::-1]
    if semi:
        r=2**(semi/12);n=int(len(x)/r);t=np.arange(n)*r;i=np.minimum(t.astype(int),len(x)-2);f=(t-i)[:,None]
        if r>1.02: x=signal.sosfiltfilt(signal.butter(6,min(.95,.92/r),output='sos'),x,axis=0)
        x=x[i]*(1-f)+x[i+1]*f
    if norm: x=x/(np.abs(x).max()+1e-9)
    return fade(x,.3,out if out is not None else min(30,len(x)/SR*1000*.25))
def eq(x,hp=None,lp=None,low=None,high=None,peak=(),order=2):
    if hp: x=signal.sosfilt(signal.butter(order,hp,'hp',fs=SR,output='sos'),x,axis=0)
    if lp: x=signal.sosfilt(signal.butter(order,lp,'lp',fs=SR,output='sos'),x,axis=0)
    def biq(kind,f,g,q=.7):
        A=10**(g/40);w=2*np.pi*f/SR;c,s=np.cos(w),np.sin(w);a=s/(2*q)
        if kind=='pk': b=[1+a*A,-2*c,1-a*A];d=[1+a/A,-2*c,1-a/A]
        elif kind=='ls': r=2*np.sqrt(A)*a;b=[A*((A+1)-(A-1)*c+r),2*A*((A-1)-(A+1)*c),A*((A+1)-(A-1)*c-r)];d=[(A+1)+(A-1)*c+r,-2*((A-1)+(A+1)*c),(A+1)+(A-1)*c-r]
        else: r=2*np.sqrt(A)*a;b=[A*((A+1)+(A-1)*c+r),-2*A*((A-1)+(A+1)*c),A*((A+1)+(A-1)*c-r)];d=[(A+1)-(A-1)*c+r,2*((A-1)-(A+1)*c),(A+1)-(A-1)*c-r]
        return np.array(b)/d[0],np.array(d)/d[0]
    if low: x=signal.lfilter(*biq('ls',*low),x,axis=0)
    if high: x=signal.lfilter(*biq('hs',*high),x,axis=0)
    for f,g,q in peak: x=signal.lfilter(*biq('pk',f,g,q),x,axis=0)
    return x
def sat(x,drive=1.5,mix=1.):
    """따뜻한 찌그러짐: 저음의 배음을 만들어 작은 스피커에서도 들리게"""
    u=signal.resample_poly(x,4,1,axis=0);d=np.tanh(u*drive)/np.tanh(drive)
    return x*(1-mix)+signal.resample_poly(d,1,4,axis=0)[:len(x)]*mix
def env(x,a,r):
    m=np.abs(x).max(1);ca,cr=np.exp(-1/(SR*a/1000)),np.exp(-1/(SR*r/1000));y=np.empty(len(m));e=0.
    for i,v in enumerate(m):
        c=ca if v>e else cr;e=c*e+(1-c)*v;y[i]=e
    return y
def punchy(x,amt=6,sustain=0):
    """때리는 첫 순간을 키운다(트랜지언트 셰이퍼)"""
    f,s=env(x,.4,60),env(x,18,60);d=np.clip((f-s)/(f+1e-6),0,1);g=db(amt*d)*db(sustain*(1-d));return x*g[:,None]
def comp(x,th=-18,ratio=3,a=4,r=90,make=0):
    e=20*np.log10(env(x,a,r)+1e-9);g=np.where(e>th,(th-e)*(1-1/ratio),0);return x*db(g+make)[:,None]
def limit(x,ceil=-1):
    c=db(ceil);L=ms(2.5);m=np.abs(x).max(1);from_=np.maximum(1,m/c)
    from scipy.ndimage import maximum_filter1d,uniform_filter1d
    g=1/maximum_filter1d(from_,2*L+1);g=uniform_filter1d(g,L);y=x*np.minimum(g,1/np.maximum(from_,1))[:,None] if False else x*g[:,None]
    return np.clip(y,-c,c)
def width(x,w=1.2,mono=180):
    m,s=(x[:,0]+x[:,1])/2,(x[:,0]-x[:,1])/2;s=signal.sosfilt(signal.butter(2,mono,'hp',fs=SR,output='sos'),s)*w
    return np.stack([m+s,m-s],1)
def spread(x,delay=11,amt=.5):
    """모노 녹음을 넓게(짧은 시간차 + 다른 음색). 저음은 가운데 그대로"""
    m=x.mean(1);h=signal.sosfilt(signal.butter(2,350,'hp',fs=SR,output='sos'),m)
    a=np.concatenate([np.zeros(ms(delay)),h])[:len(m)];b=np.concatenate([np.zeros(ms(delay*1.63)),h])[:len(m)]
    s=(a-b)*amt;return np.stack([m+s,m-s],1)
def _ir(sec,damp,pre,early,seed):
    r=np.random.default_rng(seed);n=int(sec*SR);t=np.arange(n)/SR;y=r.normal(size=(n,2))*np.exp(-6.9*t/sec)[:,None]
    # 높은 소리일수록 빨리 사라지는 실제 공간처럼
    lo=signal.sosfilt(signal.butter(1,damp,'lp',fs=SR,output='sos'),y,axis=0);mixv=np.exp(-t*7/sec)[:,None];y=y*mixv*.5+lo*(1-mixv*.5)
    y=signal.sosfilt(signal.butter(2,160,'hp',fs=SR,output='sos'),y,axis=0);k=ms(18);y[:k]*=np.linspace(0,1,k)[:,None]**1.5
    z=np.zeros((n+ms(pre),2));z[ms(pre):]=y/np.sqrt((y**2).sum(0))
    for d,g in early:
        for c in (0,1): z[ms(d*(1+.09*c*r.choice([-1,1]))),c]+=g*r.choice([-1,1])
    return z
IR=dict(room=_ir(.32,3800,3,[(5,.5),(9,.4),(14,.3),(21,.2)],1),arena=_ir(1.35,3200,14,[(11,.35),(19,.32),(31,.28),(47,.22),(68,.16)],2),hall=_ir(2.4,2600,22,[(17,.25),(33,.25),(59,.2),(88,.14)],3),plate=_ir(.9,6500,4,[],4))
def verb(x,kind='arena',wet=.2,tail=None,hp=220):
    ir=IR[kind];w=np.stack([signal.fftconvolve(x[:,c],ir[:,c]) for c in (0,1)],1)
    w=signal.sosfilt(signal.butter(2,hp,'hp',fs=SR,output='sos'),w,axis=0)
    n=len(x)+(ms(tail) if tail else len(ir));y=np.zeros((min(n,len(w)),2));y[:min(len(x),len(y))]=x[:len(y)];y+=w[:len(y)]*wet
    return fade(y,0,min(200,(len(y)-len(x))/SR*1000*.7+5))
def sub(f0=150,f1=45,dur=300,bend=6.,drive=1.6,click=0):
    """가슴에 울리는 '쿵': 빠르게 내려가는 저음 + 배음"""
    n=ms(dur);t=np.arange(n)/SR;f=f1+(f0-f1)*np.exp(-t*bend*1000/dur);p=2*np.pi*np.cumsum(f)/SR
    y=np.sin(p)*np.exp(-t*5.2*1000/dur)*np.minimum(1,t/.0015)
    return sat(st(y),drive)
def noise(dur,f0,f1=None,q=1.2,shape='hit',seed=None,peak=.5):
    """바람·먼지·숨: 대역이 움직이는 잡음"""
    r=np.random.default_rng(seed) if seed is not None else rng;n=ms(dur);f1=f1 or f0;B=256;x=r.normal(size=(n+B,2));y=np.zeros((n,2));zi=None
    for i in range(0,n,B):
        f=f0*(f1/f0)**(i/n);b,a=signal.iirpeak(min(f,18000),q,fs=SR) if q>=.3 else signal.butter(1,min(f,18000),fs=SR)
        if zi is None: zi=np.zeros((2,2))
        o,zi=signal.lfilter(b,a,x[i:i+B],axis=0,zi=zi);y[i:i+B]=o[:min(B,n-i)]
    t=np.linspace(0,1,n)
    e=np.exp(-t*7) if shape=='hit' else np.where(t<peak,(t/peak)**2.2,((1-t)/(1-peak))**1.6) if shape in('whoosh','swell') else t**3 if shape=='rise' else np.ones(n)
    y*=e[:,None];return y/(np.abs(y).max()+1e-9)
def tone(f,dur,decay=6,partials=((1,1),),att=2,seed=0,detune=0):
    n=ms(dur);t=np.arange(n)/SR;y=np.zeros((n,2));r=np.random.default_rng(seed)
    for k,g in partials:
        for c in (0,1): y[:,c]+=g*np.sin(2*np.pi*f*k*(1+detune*(c-.5)*2)*t+r.uniform(0,6))*np.exp(-t*decay*(1+.35*(k-1)))
    return y*np.minimum(1,t/(att/1000))[:,None]/sum(g for _,g in partials)
def mix(*L,tail=0):
    """[(소리, 시작 ms, dB, 좌우)]"""
    L=[(st(l[0]),*l[1:]) for l in L];n=max(len(l[0])+ms(l[1]) for l in L)+ms(tail);y=np.zeros((n,2))
    for l in L:
        x,at,g=l[0],l[1],l[2];p=l[3] if len(l)>3 else 0;a=ms(at)
        gl,gr=np.cos((p+1)*np.pi/4)*2**.5,np.sin((p+1)*np.pi/4)*2**.5;y[a:a+len(x)]+=x*db(g)*np.array([gl,gr])
    return y
def trim(x,floor=-52,max_ms=None,out=40):
    m=np.abs(x).max(1);k=np.nonzero(m>m.max()*db(floor))[0];y=x[max(0,k[0]-ms(1)):k[-1]+1]
    if max_ms: y=y[:ms(max_ms)]
    return fade(y,.3,out)
def phone(x):
    """폰 스피커에서 들리는 크기(300Hz 아래가 거의 안 남)"""
    return an.info(x)['phone']
def harmonics(x,amt=.5,cut=170):
    """저음(폰이 못 내는 소리)에서 배음을 만들어 200~900Hz로 옮긴다 → 폰에서도 '쿵'으로 느껴진다"""
    lo=signal.sosfiltfilt(signal.butter(3,cut,'lp',fs=SR,output='sos'),x,axis=0);p=np.abs(lo).max()+1e-9
    h=np.tanh(lo/p*4.5)+.35*np.abs(lo/p);h=signal.sosfilt(signal.butter(3,[210,1100],'bp',fs=SR,output='sos'),h,axis=0)
    return x+h*p*amt
def balance(x,gap=3.5):
    """전체 크기와 폰에서 들리는 크기의 차이를 gap dB 안으로"""
    for i in range(9):
        i_=an.info(x)
        if i_['loud']-i_['phone']<=gap: break
        x=harmonics(eq(x,low=(125,-1.8)),.32)
    return x
def master(x,target=-12,ceil=-1.,glue=True,max_ms=None,out=60,floor=-50,gap=3.5):
    """마무리: 저음 정리 → 폰 균형 → 살짝 압축 → 폰에서 들리는 크기를 목표에 맞춤 → 최고점 제한"""
    x=eq(st(x),hp=34);x=x/(np.abs(x).max()+1e-9)
    x=balance(x,gap);x=x/(np.abs(x).max()+1e-9)
    if glue: x=comp(x,-15,2.4,7,100)
    x=trim(x,floor,max_ms,out);g=0;y=x
    for _ in range(8):
        z=x*db(g);k=.72;m=np.abs(z);z=np.where(m>k,np.sign(z)*(k+(1.25-k)*np.tanh((m-k)/(1.25-k))),z)  # 부드럽게 눌러 단단하게
        y=limit(z,ceil);d=target-phone(y)
        if abs(d)<.3: break
        g=min(g+np.clip(d,-12,4),18)
    return y
def save(x,path,q=2):
    import subprocess
    os.makedirs(os.path.dirname(path),exist_ok=True)
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ac','2','-ar',str(SR),'-i','-','-c:a','libmp3lame','-q:a',str(q),'-joint_stereo','1',path],input=np.asarray(x,np.float32).tobytes(),check=True)
