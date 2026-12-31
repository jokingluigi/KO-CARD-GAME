import sys,json,librosa,soundfile as sf; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from feeling import feeling
L=json.load(open('/tmp/ko/feel_lines.json')); n=ok=0; bad=[]
for name,ls in L.items():
    for l in ls:
        y=librosa.load(l['files'][0],sr=16000)[0]; sf.write('/tmp/fx.wav',y,16000); f=feeling('/tmp/fx.wav'); h=sum(f[w]*(.55 if w=='무덤덤' else 1) for w in l['want']); n+=1; ok+=h>.5
        l['fin']=round(float(h),2)
        if h<=.5: bad.append((name,l['slot'],l['want'],{a:round(float(b),2) for a,b in f.items() if b>.15}))
json.dump({'bad':[l for l in []]},open('/dev/null','w')); print(ok,'/',n); [print(b) for b in bad]
json.dump(L,open('/tmp/ko/feel_lines.json','w'),ensure_ascii=False)
