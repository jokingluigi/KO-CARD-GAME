import sys,os,json,subprocess; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from feel_job import table; from feeling import feeling
F={'macaron':'macaron','rojiyang':'rojiyang','natomato':'natomato','calavera':'calavera','jaeger':'jaeger','yeoul':'yeoul','purplane':'purplane','belmort':'belmort','pandora':'pandora','pandora-rage':'pandora-rage','crusaders':'crusaders','pstar7':'pstar7'}; C={'macaron':'maca','natomato':'nato','purplane':'purple','belmort':'belmort','pandora-rage':'rage','rojiyang':'roji','pstar7':'star'}; R={}
for l in table():
    if l['slug'] not in F: continue
    s=l['slot']; p=f"/tmp/ko/full/{F[l['slug']]}/{s.replace(':','_')}.mp3"
    if s.startswith('card-'): t=s[5:]; k=(C.get(l['slug'],'')+'-'+t.replace('Line','')) if 'Line' in t else t; p=f'/tmp/ko/full/own/{k}.mp3'
    if not os.path.exists(p): print('없음',l['key'],p); continue
    subprocess.run(['ffmpeg','-v','error','-y','-i',p,'-ar','16000','/tmp/of.wav']); R[l['key']]=dict(feel=feeling('/tmp/of.wav'),path=p)
json.dump(R,open('/tmp/ko/old_feel.json','w'),ensure_ascii=False); T={l['key']:l for l in table()}; hit=[sum(r['feel'][w] for w in T[k]['want']) for k,r in R.items()]; print(len(hit),'예전 대사 가운데 정한 감정이 들린 것',sum(h>.5 for h in hit),'평균',round(sum(hit)/len(hit),2))
