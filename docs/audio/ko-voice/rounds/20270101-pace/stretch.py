import sys,json,subprocess,librosa,soundfile as sf,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from rhythm import rhythm; from grain import grain; from feeling import feeling
R=json.load(open('/tmp/ko/human.json')); L={x['key']:x for v in json.load(open('/tmp/ko/feel_lines.json')).values() for x in v}
S=sorted([r for r in R if r['n']>=8 and r['rate']<4.4 and r['fin']>.8],key=lambda r:r['key'])[::4][:9]
for r in S:
    l=L[r['key']]; a=[]
    for t in (1,1.12,1.22):
        f='/tmp/st.wav'; subprocess.run(['ffmpeg','-v','error','-y','-i',l['files'][0],'-af',f'rubberband=tempo={t}:formant=preserved:pitchq=quality','-ar','44100',f],check=True); y=librosa.load(f,sr=16000)[0]; sf.write('/tmp/st16.wav',y,16000); e=feeling('/tmp/st16.wav'); h=sum(e[w]*(.55 if w=='무덤덤' else 1) for w in l['want']); q=rhythm(f,l['line']); g=grain(f); a.append((t,q['rate'],q['dip'],q['pauses'],g['hnr'],round(float(h),2)))
    print(r['key'][:30],*a)
