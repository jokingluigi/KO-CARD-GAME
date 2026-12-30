"""말 사이가 너무 긴 것을 줄인다. 숨소리·웃음은 남기고 가장 조용한 부분만 덜어 낸다.
2026-12-30 대표님: "대사도 읽을때 잠깐 끊어서 얘기할때 너무 길게 끊어서 말해"
"""
import sys, numpy as np, soundfile as sf
HOP=.005
def gaps(y, sr, quiet=30, least=.1):
    """말 사이의 빈 곳(시작 초, 끝 초). 가장 큰 소리보다 quiet dB 아래로 내려간 채 이어지는 곳"""
    n=int(HOP*sr); k=len(y)//n; e=20*np.log10(np.sqrt((y[:k*n].reshape(k,n)**2).mean(1))+1e-7); e=np.convolve(e,np.ones(5)/5,'same'); top=np.percentile(e,97); low=e<top-quiet
    out=[]; i=0
    while i<k:
        if low[i]:
            j=i
            while j<k and low[j]: j+=1
            if i>0 and j<k and (j-i)*HOP>=least: out.append((i,j))
            i=j
        else: i+=1
    return out,e
def goal(g): return g if g<=.18 else min(.36,.18+(g-.18)*.25)
def tighten(y, sr):
    """두 번 줄인다. 쉰 목소리는 쉬는 동안에도 숨소리가 남아 '조용한 곳'으로 안 잡히므로, 두 번째는 기준을 낮춰 0.6초 넘게 긴 것만 본다."""
    return cut_gaps(cut_gaps(y, sr), sr, quiet=26, least=.6)
def cut_gaps(y, sr, quiet=30, least=.1):
    y=y if y.ndim==1 else y.mean(1); found,e=gaps(y,sr,quiet,least); n=int(HOP*sr); keep=[]; at=0; f=int(.012*sr); parts=[]
    for i,j in found:
        g=(j-i)*HOP; cut=int(round((g-goal(g))/HOP))
        if cut<4: continue
        w=[e[s:s+cut].sum() for s in range(i,j-cut+1)]; s=i+int(np.argmin(w)); parts.append((at,s*n)); at=(s+cut)*n
    parts.append((at,len(y))); out=y[parts[0][0]:parts[0][1]].copy()
    for a,b in parts[1:]:
        nxt=y[a:b].copy(); r=np.linspace(0,1,f); m=min(f,len(out),len(nxt)); 
        out[-m:]=out[-m:]*(1-r[:m])+nxt[:m]*r[:m]; out=np.concatenate([out,nxt[m:]])
    return out
if __name__=='__main__':
    for p in sys.argv[1:]:
        y,sr=sf.read(p); z=tighten(y,sr); g=[round((b-a)*HOP,2) for a,b in gaps(y if y.ndim==1 else y.mean(1),sr)[0]]; h=[round((b-a)*HOP,2) for a,b in gaps(z,sr)[0]]; print(p.split('/')[-2:],round(len(y)/sr,2),'→',round(len(z)/sr,2),g,h)
