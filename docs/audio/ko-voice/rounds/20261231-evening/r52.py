import json,re,sys
src=open('/tmp/ko/jv2/redo.py').read().split('\nout=[]; want={}')[0]; exec(src); O='/mnt/user-data/outputs/pc9/'
out=['use\tboss-b\tvoices/boss-b.gguf']; want={}; n=0; k,e='걸걸하게 느긋이 흘려서','weathered old mob boss, gravelly, unhurried natural speech, slurring words together'
def add(key,cues,text,emo):
    global n; n+=1; t=soft(text); ks=', '.join([c for c in cues if re.search('[가-힣]',c)][:2]); want[key]=dict(text=plain(text),voice='boss-b'); i=0
    for x in (f"[{(ks+', ') if ks else ''}{k}] {t}",f"[{e}] [{emo}] {t}"):
        for _ in range(3): i+=1; out.append(say(f'out/boss-full/{key}-n{i}.wav',x,45000+n*10+i,'boss-b',10))
for l in json.load(open(R+'macaron.json'))['lines']: add('macaron__'+l['slot'].replace(':','_'),re.findall(r'\[([^\]]*)\]',l['script']),plain(l['script']),E.get(l['slot'].split(':')[0],'spontaneous reaction'))
for l in json.load(open(R+'own-cards.json')):
    if l['voice']=='macaron': s=l['scripts'][0]; add('card__'+l['key'],re.findall(r'\[([^\]]*)\]',s),plain(s),E['card-'+l['slot']])
json.dump({a+'-n':v['text'] for a,v in want.items()},open('/tmp/ko/tx-bossfull.json','w'),ensure_ascii=False); open(O+'rest-0515-macaron.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(want),len(out)-1); print(json.loads(out[4].split('\t')[2])['text']); print(json.loads(out[-1].split('\t')[2])['text'])
