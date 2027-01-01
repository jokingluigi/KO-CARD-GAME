# 이어서 연기한 녹음을 대사마다 자른다. 소리는 만지지 않고 크기만 맞춘다
import json,re,subprocess,librosa,numpy as np,soundfile as sf
N=lambda t: re.sub(r'[^가-힣A-Za-z0-9]','',t)
def cuts(wav,sess,lines):
    y,sr=sf.read(wav); y=y if y.ndim==1 else y.mean(1); W=sess['words']; iv=librosa.effects.split(y,top_db=36,frame_length=2048,hop_length=256); need=[len(N(l)) for l in lines]; tot=sum(len(N(w[0])) for w in W); k=0; acc=0; B=[]; goal=np.cumsum(need)*tot/sum(need); first=W[0][1]
    for w in W:
        acc+=len(N(w[0]))
        if k<len(goal)-1 and acc>=goal[k]-1.5: B.append(w[2]); k+=1
    edges=[0]
    for b in B:   # 끝난 낱말 뒤의 가장 가까운 조용한 자리
        c=[(iv[i][1]/sr+iv[i+1][0]/sr)/2 for i in range(len(iv)-1) if iv[i+1][0]-iv[i][1]>sr*.12]; edges.append(min(c,key=lambda t:abs(t-b-.1)) if c else b)
    edges.append(len(y)/sr); out=[]
    for a,z in zip(edges,edges[1:]):
        p=y[int(a*sr):int(z*sr)]; q=librosa.effects.split(p,top_db=40,frame_length=2048,hop_length=256); out.append((p[max(0,q[0][0]-int(.03*sr)):q[-1][1]+int(.1*sr)],sr))
    return out
def save(y,sr,f): sf.write('/tmp/ct.wav',y,sr); subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/ct.wav','-af','loudnorm=I=-16:TP=-1.5:LRA=14','-ar','44100','-ac','1','-b:a','192k',f],check=True)
def calm(y,sr,keep=.35):
    """한 대사 안에서 0.45초 넘게 비는 곳만 완전히 조용한 부분을 덜어 짧게 한다(소리 나는 곳은 안 만짐)"""
    iv=librosa.effects.split(y,top_db=38,frame_length=1024,hop_length=128); out=[]; at=0; f=int(.008*sr)
    for (a,b),(c,d) in zip(iv[:-1],iv[1:]):
        g=(c-b)/sr
        if g>.45: w=int((keep+(g-keep)*.12)*sr); s=b+w*2//3; e=c-w//3; p=y[at:s].copy(); p[-f:]*=np.linspace(1,0,f); out.append(p); at=e
    p=y[at:].copy(); 
    if at: p[:f]*=np.linspace(0,1,f)
    out.append(p); return np.concatenate(out)
