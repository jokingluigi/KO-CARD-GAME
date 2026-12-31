import librosa,glob,os,json
from faster_whisper import WhisperModel
a=WhisperModel('mobiuslabsgmbh/faster-whisper-large-v3-turbo',device='cpu',compute_type='int8'); O={}
for p in sorted(glob.glob('/tmp/ko/v7/own/en-victory-a*.wav'))+['/tmp/ko/full-old/pstar7/VICTORY.wav']:
    y=librosa.load(p,sr=16000)[0]; w=[x for s in a.transcribe(y,language='ko',temperature=0,word_timestamps=True,condition_on_previous_text=False)[0] for x in s.words]
    st=next((x.start for x in w if '스무' in x.word),None); en=next((x.end for x in w if '크리' in x.word),None)
    if st is None: print(p,'?'); continue
    c=y[max(0,int((st-.08)*16000)):int((en-.12)*16000)]; s=list(a.transcribe(c,language='en',temperature=0,condition_on_previous_text=False)[0]); print(os.path.basename(p),round(st,2),round(en,2),[(x.text,round(x.avg_logprob,2)) for x in s],flush=True)
for p in ['/tmp/ko/full-old/pstar7/SWAP_IN.wav','/tmp/ko/full/pstar7/SWAP_IN.mp3','/tmp/ko/full/pstar7/SWAP_IN-alt1.mp3']+[f'/tmp/ko/full/pstar7/{x}.mp3' for x in('introLineOne','introLineOne-alt1','introLineTwo','introLineTwo-alt1')]:
    y=librosa.load(p,sr=16000)[0]; s=list(a.transcribe(y,language='en',temperature=0,condition_on_previous_text=False)[0]); print(p.split('/')[-3:],[(x.text,round(x.avg_logprob,2)) for x in s],flush=True)
