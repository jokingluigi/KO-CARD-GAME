# 또박또박한 정도: 말 빠르기(쉼 뺀 1초당 글자), 글자 사이 꺼짐(dB), 글자 길이 들쭉날쭉함
import sys,re,numpy as np,librosa
from scipy.signal import find_peaks
def rhythm(path,text):
    y=librosa.load(path,sr=16000)[0]; y=librosa.effects.trim(y,top_db=35)[0]; n=len(re.findall('[가-힣]',text))+len(re.findall('[aeiouyAEIOUY]+(?!$)',text))   ; h=80; e=librosa.feature.rms(y=y,frame_length=400,hop_length=h)[0]; d=20*np.log10(e/e.max()+1e-5); loud=d>-32
    # 0.12초 넘게 조용하면 쉼
    run=0; pause=0; k=0
    for v in list(loud)+[True]:
        if not v: run+=1
        else:
            if run*h/16000>.12: pause+=run*h/16000; k+=1
            run=0
    talk=len(y)/16000-pause; s=np.convolve(d,np.hanning(7)/np.hanning(7).sum(),'same'); p,_=find_peaks(s,distance=int(.07*200),prominence=1.5); dips=[]; gaps=[]
    for a,b in zip(p[:-1],p[1:]):
        if (b-a)*.005<.4 and s[a]>-28 and s[b]>-28: dips.append(min(s[a],s[b])-s[a:b].min()); gaps.append((b-a)*.005)
    gaps=np.array(gaps) if gaps else np.array([.2]); npvi=100*np.mean(np.abs(np.diff(gaps))/((gaps[1:]+gaps[:-1])/2)) if len(gaps)>2 else 0
    return dict(rate=round(n/talk,2),dip=round(float(np.mean(dips)) if dips else 0,1),npvi=round(float(npvi)),pauses=k,pause=round(pause,2))
