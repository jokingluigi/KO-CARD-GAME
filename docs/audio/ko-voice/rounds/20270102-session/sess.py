# 이어서 연기한 녹음 재기: 원본 그대로(다듬지 않음)
import sys,glob,json,os,re,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/tmp/ko/jv2'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice')
import librosa,numpy as np,parselmouth,soundfile as sf
d,job,st=sys.argv[1],sys.argv[2],sys.argv[3]; TX={}; J=d+'/sess.json'; R=json.load(open(J)) if os.path.exists(J) else {}
for r in open(job):
    if r.startswith('say'): j=json.loads(r.split('\t')[2]); TX[os.path.basename(j['id'])]=re.sub(r'\[[^\]]*\]','',j['text']).strip()
F=[f for f in sorted(glob.glob(d+'/*.wav')) if os.path.basename(f) in TX and sf.info(f).duration>2]
if st=='a':
    from mos import mos; from grain import grain; from rhythm import rhythm
    for f in F:
        b=os.path.basename(f); y,sr=sf.read(f); p=parselmouth.Sound(f).to_pitch_ac(pitch_floor=75,pitch_ceiling=650).selected_array['frequency']; p=p[p>0]; s=12*np.log2(p/np.median(p)); q=rhythm(f,TX[b]); R.setdefault(b,{}).update(sec=round(len(y)/sr,1),hz=round(float(np.median(p))),span=round(float(np.percentile(s,95)-np.percentile(s,5)),1),mos=mos(f),rate=q['rate'],pause=q['pause'],**grain(f))
if st=='b':
    from age import age
    for f in F:
        sf.write('/tmp/aa.wav',librosa.load(f,sr=16000)[0][:16000*7],16000); R.setdefault(os.path.basename(f),{}).update(age('/tmp/aa.wav'))
if st=='c':
    from gender import female
    for f in F:
        y=librosa.load(f,sr=16000)[0][:16000*9]; sf.write('/tmp/gg.wav',y,16000); R.setdefault(os.path.basename(f),{})['sex']=female('/tmp/gg.wav')
if st=='d':
    from faster_whisper import WhisperModel
    A=WhisperModel('mobiuslabsgmbh/faster-whisper-large-v3-turbo',device='cpu',compute_type='int8'); N=lambda t: re.sub(r'[^가-힣a-z0-9]','',t.lower())
    def ed(a,b):
        D=list(range(len(b)+1))
        for i,x in enumerate(a,1):
            p,D[0]=D[0],i
            for j,y in enumerate(b,1): p,D[j]=D[j],min(D[j]+1,D[j-1]+1,p+(x!=y))
        return D[-1]/max(1,len(a))
    for f in F:
        b=os.path.basename(f); g=list(A.transcribe(librosa.load(f,sr=16000)[0],language='ko',beam_size=2,word_timestamps=True,condition_on_previous_text=False)[0]); R[b]['heard']=' '.join(x.text.strip() for x in g); R[b]['words']=[(w.word,round(w.start,2),round(w.end,2)) for x in g for w in x.words]; R[b]['cer']=round(ed(N(TX[b]),N(R[b]['heard'])),2)
if st=='show':
    for b,r in sorted(R.items(),key=lambda x:-x[1]['mos']): print(b[:-4],r['mos'],f"{r['age']}세",r['sex'],r['hz'],'폭',r['span'],'hnr',r['hnr'],r['sec'],'초',r['rate'],'쉼',r['pause'],'틀림',r['cer'],r['heard'][:80])
else: json.dump(R,open(J,'w'),ensure_ascii=False)
