# 살짝 느린 것 고치기: ① 말 사이 빈 곳을 짧게(소리 나는 곳은 안 만짐) ② 모자라면 말 전체를 10% 안에서만
import subprocess,librosa,numpy as np,soundfile as sf
def squeeze(y,sr,keep=.17,over=.24,db=36):
    iv=librosa.effects.split(y,top_db=db,frame_length=1024,hop_length=128); J=[list(iv[0])]
    for a,z in iv[1:]:
        if a-J[-1][1]<.06*sr: J[-1][1]=z
        else: J.append([a,z])
    out=[]; at=0; f=int(.01*sr)
    for (a,b),(c,d) in zip(J[:-1],J[1:]):
        g=(c-b)/sr
        if g>over: w=int((keep+(g-over)*.08)*sr); s=b+int(w*.6); e=c-(w-int(w*.6)); p=y[at:s].copy(); p[-f:]*=np.linspace(1,0,f); out.append(p); at=e
    p=y[at:].copy()
    if at: p[:f]*=np.linspace(0,1,f)
    return np.concatenate(out+[p])
def brisk(src,dst,tempo=1.08,cut=None):
    y,sr=sf.read(src); y=y if y.ndim==1 else y.mean(1)
    if cut: y=np.concatenate([y[int(a*sr):int(b*sr)] for a,b in cut])
    q=librosa.effects.split(y,top_db=42,frame_length=2048,hop_length=256); y=y[max(0,q[0][0]-int(.02*sr)):q[-1][1]+int(.1*sr)]; z=squeeze(y,sr); sf.write('/tmp/bk.wav',z,sr)
    subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/bk.wav','-af',f'rubberband=tempo={tempo}:formant=preserved:pitchq=quality:transients=mixed','-ar','44100',dst],check=True); return round(len(y)/sr,1),round(len(z)/sr,1),round(len(z)/sr/tempo,1)
