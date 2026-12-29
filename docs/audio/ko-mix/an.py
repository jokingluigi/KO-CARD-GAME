import sys,subprocess,numpy as np,os
from scipy import signal
SR=44100
def load(p,ch=2):
    r=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac',str(ch),'-ar',str(SR),'-'],capture_output=True)
    return np.frombuffer(r.stdout,np.float32).reshape(-1,ch).astype(np.float64)
def info(x):
    m=x.mean(1);pk=np.abs(x).max()+1e-9
    if len(m)<256: return None
    env=np.abs(m);on=np.argmax(env>pk*.05);pki=np.argmax(env)
    # 길이: 최고점에서 -40dB까지
    e=np.convolve(m**2,np.ones(441)/441,'same');last=np.nonzero(e>e.max()*1e-4)[0][-1]
    f=np.abs(np.fft.rfft(m,max(len(m),SR)))**2;fr=np.fft.rfftfreq(max(len(m),SR),1/SR);T=f.sum()+1e-12
    b=lambda a,c:100*f[(fr>=a)&(fr<c)].sum()/T
    # 폰 스피커: 300Hz 아래가 거의 안 난다
    hp=signal.sosfilt(signal.butter(4,300,'hp',fs=SR,output='sos'),m);w=int(.05*SR)
    st=lambda y:10*np.log10(np.convolve(y**2,np.ones(w)/w,'valid').max()+1e-12) if len(y)>w else 10*np.log10((y**2).mean()+1e-12)
    corr=np.corrcoef(x[:,0],x[:,1])[0,1] if x.shape[1]>1 else 1
    return dict(dur=(last-on)/SR,lead=on/SR*1000,att=(pki-on)/SR*1000,pk=20*np.log10(pk),loud=st(m),phone=st(hp),sub=b(20,80),low=b(80,300),mid=b(300,2000),hi=b(2000,8000),air=b(8000,20000),wide=1-corr)
def row(n,i): return f"{n:34s} {i['dur']:5.2f}s 앞빈칸{i['lead']:4.0f}ms 어택{i['att']:5.0f}ms 최고{i['pk']:6.1f} 체감{i['loud']:6.1f} 폰{i['phone']:6.1f} | 초저{i['sub']:3.0f} 저{i['low']:3.0f} 중{i['mid']:3.0f} 고{i['hi']:3.0f} 초고{i['air']:3.0f} 넓이{i['wide']:.2f}"
if __name__=='__main__':
    for p in sys.argv[1:]:
        i=info(load(p));
        if i: print(row(os.path.basename(p),i))
