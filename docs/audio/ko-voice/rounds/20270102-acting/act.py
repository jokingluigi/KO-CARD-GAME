# 연기 녹음 재기: 얌전할수록 점수가 높아지는 UTMOS 는 쓰지 않는다. act.py 폴더 단계
import sys,glob,json,os,re,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); import librosa,numpy as np,parselmouth,soundfile as sf
d,st,line=sys.argv[1],sys.argv[2],sys.argv[3] if len(sys.argv)>3 else ''; J=d+'/act.json'; R=json.load(open(J)) if os.path.exists(J) else {}; F=sorted(glob.glob(d+'/*.wav')); N=lambda t: re.sub(r'[^가-힣]','',t)
if st=='a':
    from grain import grain
    for f in F:
        y,sr=librosa.load(f,sr=22050); y=librosa.effects.trim(y,top_db=42)[0]
        if len(y)<sr: continue
        p=parselmouth.Sound(f).to_pitch_ac(pitch_floor=65,pitch_ceiling=700).selected_array['frequency']; p=p[p>0]
        if len(p)<20: continue
        s=12*np.log2(p/np.median(p)); e=20*np.log10(librosa.feature.rms(y=y,frame_length=1024,hop_length=220)[0]+1e-6); e=e[e>e.max()-38]; S=np.abs(librosa.stft(y))**2; fr=librosa.fft_frequencies(sr=sr); loud=S.sum(0)>np.percentile(S.sum(0),60); B=lambda a,b: S[(fr>=a)&(fr<b)][:,loud].sum()
        iv=librosa.effects.split(y,top_db=34,frame_length=1024,hop_length=220); gap=max([0]+[(b[0]-a[1])/sr for a,b in zip(iv,iv[1:])]); R[os.path.basename(f)]=dict(sec=round(len(y)/sr,1),hz=round(float(np.median(p))),span=round(float(np.percentile(s,95)-np.percentile(s,5)),1),swing=round(float(e.std()),1),effort=round(float(10*np.log10(B(1000,5000)/B(80,1000))),1),gap=round(gap,2),**grain(f))
if st=='b':
    from age import age
    for f in F:
        if os.path.basename(f) in R: sf.write('/tmp/aa.wav',librosa.load(f,sr=16000)[0][:16000*7],16000); R[os.path.basename(f)].update(age('/tmp/aa.wav'))
if st=='c':
    from gender import female
    for f in F:
        if os.path.basename(f) in R: sf.write('/tmp/gg.wav',librosa.load(f,sr=16000)[0][:16000*9],16000); R[os.path.basename(f)]['sex']=female('/tmp/gg.wav')
if st=='d':
    from faster_whisper import WhisperModel
    A=WhisperModel('mobiuslabsgmbh/faster-whisper-large-v3-turbo',device='cpu',compute_type='int8')
    def miss(want,got):   # 꼭 들려야 할 말 가운데 빠진 비율(웃음·고함이 더 들어간 것은 괜찮다)
        from difflib import SequenceMatcher
        return round(1-sum(b.size for b in SequenceMatcher(None,N(want),N(got),autojunk=False).get_matching_blocks())/max(1,len(N(want))),2)
    for f in F:
        b=os.path.basename(f)
        if b not in R: continue
        g=list(A.transcribe(librosa.load(f,sr=16000)[0],language='ko',beam_size=2,word_timestamps=True,condition_on_previous_text=False)[0]); R[b]['heard']=' '.join(x.text.strip() for x in g); R[b]['words']=[(w.word,round(w.start,2),round(w.end,2)) for x in g for w in x.words]; R[b]['miss']=miss(line,R[b]['heard'])
if st=='show':
    k=lambda r:-(min(11,r['span'])/11*2+min(10,r['swing'])/10*2+.12*r['effort']-max(0,r['hnr']-9)*.12-max(0,r['miss']-.08)*8-max(0,r['gap']-1)*1.5)
    for b,r in sorted(R.items(),key=lambda x:k(x[1])): print(b[:-4],round(-k(r),2),f"{r['age']}세 여{r['sex']} {r['hz']}Hz 폭{r['span']} 세기{r['swing']} 힘{r['effort']} hnr{r['hnr']} {r['sec']}초 빈{r['gap']} 빠짐{r['miss']}",r['heard'][:70])
else: json.dump(R,open(J,'w'),ensure_ascii=False)
