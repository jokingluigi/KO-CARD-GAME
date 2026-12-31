import sys,os,json,subprocess,shutil,numpy as np,soundfile as sf; R='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,R); os.environ['KO_NO_SEX']='1'
from make_voice import polish; from publish import trimmed
P={'belmort-summon':'2:a24 a5','belmort-retire':'a2 a1','star-summon':'a6 a4','star-retire':'a1 a2','roji-summon':'a2 a6','roji-retire':'a2 a3','santa-summon':'a1 2:a25','santa-retire':'a1 a4','purple-summon':'a6 a5','purple-retire':'a3 a1','nato-summon':'a5 a3','nato-retire':'2:a21 a6','maca-summon':'a3 a1','maca-retire':'a2 a1','rage-summon':'a3 a6','rage-retire':'a5 a2','maid-summon':'a1 a4','maid-retire':'a1 a4','wolf-summon':'2:a25 a2','wolf-retire':'2:a26 a2','leon-summon':'a4 a1','leon-retire':'a2 a1','leonx-summon':'a2 a4','en-swap':'a5 a9','en-victory':'a6 a3','en-intro1':'a2 2:a22','en-intro2':'a6 a4','en-threat':'2:a25 2:a23','en-defeat':'a7 a8','re-rage':'a1 2:a23','re-pan':'a4 a3','plat-summon':'2:a4 2:a6','plat-retire':'2:a2 2:a1','platz-summon':'2:a7 2:a3','platz-retire':'2:a7 2:a5'}
L=json.load(open(R+'requests/own-cards.json')); o='/tmp/ko/full/own'; os.makedirs(o,exist_ok=True); to={'en-':'pstar7','re-rage':'pandora-rage','re-pan':'pandora'}
if not os.path.exists('/tmp/ko/full-old'): shutil.copytree('/tmp/ko/full','/tmp/ko/full-old')
for l in L:
    for n,t in enumerate(P[l['key']].split()):
        d='own2' if t[:2]=='2:' else 'own'; y,sr=trimmed(f"/tmp/ko/v7/{d}/{l['key']}-{t.split(':')[-1]}.wav"); sf.write('/tmp/po.wav',y/np.abs(y).max()*.8,sr); polish('/tmp/po.wav','/tmp/pp.wav'); f=f"{o}/{l['key']}{'-alt1' if n else ''}.mp3"
        subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/pp.wav','-af','loudnorm=I=-16:TP=-1.5','-ar','44100','-ac','1','-b:a','128k',f],check=True)
        for k,g in to.items():
            if l['key'].startswith(k): shutil.copy(f,f"/tmp/ko/full/{g}/{l['slot'].replace(':','_')}{'-alt1' if n else ''}.mp3")
    l['picked']=P[l['key']].split()
json.dump(L,open(R+'requests/own-cards.json','w'),ensure_ascii=False,indent=1); print(len(os.listdir(o)))
