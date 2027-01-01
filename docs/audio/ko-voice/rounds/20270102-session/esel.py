import sys,json,librosa,soundfile as sf,numpy as np,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from feeling import feeling
R=json.load(open('/tmp/ko/v7raw/edel-e1/sess.json'))
import sys as S_; DD=S_.argv[1]; R=json.load(open(DD+'/sess.json'))
for b in S_.argv[2:]:
    y=librosa.load(f'{DD}/{b}.wav',sr=16000)[0]; iv=librosa.effects.split(y,top_db=32,frame_length=1600,hop_length=400); seg=[]
    for a,z in iv:
        if seg and a-seg[-1][1]<16000*.45: seg[-1][1]=z
        else: seg.append([a,z])
    o=[]
    for a,z in seg:
        if z-a<5000: o.append(f'{(z-a)/16000:.1f}초'); continue
        sf.write('/tmp/es.wav',y[a:z],16000); f=feeling('/tmp/es.wav'); o.append(f"{(z-a)/16000:.1f}초 "+' '.join(f'{k}{v:.1f}' for k,v in f.items() if v>.25))
    print(b,R[b+'.wav']['mos'],R[b+'.wav']['age'],R[b+'.wav']['hz'],' | '.join(o))
