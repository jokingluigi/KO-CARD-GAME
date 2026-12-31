import json,re,sys
B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B+'pc'); from make_job import say
R=B+'requests/'; O='/mnt/user-data/outputs/pc9/'
# 캐릭터마다 말하는 버릇(규칙 4): 한국어 지시 / 영어 지시
C={'rojiyang':('rojiyang-2','rojiyang-s4-940-b','말이 꼬이며 허둥지둥 빠르게','panicky young woman, words tumbling and tripping over each other, fast'),
'macaron':('macaron','macaron-s5-951-a','입 벌리기 귀찮은 듯 걸걸하게 흘려서','gruff mob boss, lazy natural growl, slurring words together'),
'natomato':('natomato','natomato-s1-911-a','편하고 시원하게 한숨에 이어서','warm confident hero, easy conversational flow, one breath'),
'calavera':('calavera','calavera-s7-971-a','늘어지게 끌다가 휙 빨라지는 능글맞은 말투로','dry undead cowgirl, lazy drawl that suddenly quickens, slurred'),
'jaeger':('jaeger','jaeger-s4-941-a','무전하듯 빠르고 낮게 뭉개서','cold soldier, low quick clipped speech, swallowed consonants'),
'yeoul':('yeoul','yeoul-s6-961-a','친한 사람한테 말하듯 빠르게 흘려서','cocky rich girl, fast casual everyday speech, slurring words together'),
'purplane':('purplane','purplane-s9-990-a','취한 듯 부드럽게 이어지는 말투로','hypnotic cult preacher, flowing legato, breathy, words melting together'),
'belmort':('belmort','belmort-s5-950-a','나른하게 이어서 귀족처럼 흘리며','languid aristocrat demon king, words gliding together, effortless'),
'pandora':('pandora','pandora-s5-950-a','입안에서 우물거리듯 빠르게','shy girl mumbling fast under her breath, slurred'),
'pandora-rage':('pandora-rage','pandora-rage-s4-940-a','숨도 안 쉬고 쏟아내듯','manic girl, breathless, words spat out in one burst'),
'crusaders':('crusaders','crusaders-s7-971-a','신나서 숨차게 떠들듯 빠르게','excited boy hero, breathless fast chatter'),
'pstar7':('pstar7','pstar7-s11-3112-a','리듬 타듯 가볍게 흘려서','smooth pop star man, light gliding playful speech'),
'observer':('observer','observer-s5-950-a','혼잣말하듯 빠르게 중얼중얼','nerdy girl muttering quickly to herself')}
E={'introLineOne':'making an entrance, strong presence','introLineTwo':'sizing up the opponent','ABILITY':'shouting with real physical effort','SWAP_IN':'jumping into the fight','HELLO':'offhand greeting','THANKS':'genuinely touched, voice softening','WELL_PLAYED':'honestly impressed','SORRY':'awkward apology','OOPS':'caught off guard, blurting it out','THREATEN':'real menace','VICTORY':'just won, letting it out','DEFEAT':'beaten, out of breath, bitter','FINISHER':'awakening, explosive raw emotion','card-summonLine':'bursting into battle','card-retireLine':'falling, in pain'}
SKIP={'pstar7':{'introLineOne','introLineTwo','SWAP_IN','THREATEN','DEFEAT','VICTORY','ABILITY'}}
def plain(s): return re.sub(r'\s+',' ',re.sub(r'\[[^\]]*\]',' ',s)).strip()
def soft(t):   # 말 사이 쉼표를 빼서 끊어 읽지 않게. 더듬는 말(저, 전)은 그대로
    return re.sub(r'(?<=[가-힣]{2}),\s',' ',t)
out=[]; want={}; n=0
def add(key,voice,cues,text,k,e,emo):
    global n; n+=1; t=soft(text); ks=', '.join([c for c in cues if re.search('[가-힣]',c)][:2]); X=[f"[{(ks+', ') if ks else ''}{k}] {t}",f"[{e}] [{emo}] {t}"]; want[key]=dict(text=plain(text),voice=voice); i=0
    for x in X:
        for _ in range(3): i+=1; out.append((voice,say(f'out/redo/{key}-n{i}.wav',x,30000+n*10+i,voice,10)))
cry=lambda t: len(re.sub('[하흐허핳흫후으아어끄악앙따우오크킥큭흑윽!~., ]','',t))<2
for slug,(f,v,k,e) in C.items():
    d=json.load(open(R+f+'.json'))
    for l in d['lines']:
        s=l['script'] if 'script' in l else l['scripts'][0]; t=plain(s)
        if l.get('cry') or cry(t) or l['slot'] in SKIP.get(slug,()): continue
        t=t.replace('가까이, 가까이 오지 마','가, 가까이 오지 마'); add(f"{slug}__{l['slot'].replace(':','_')}",v,re.findall(r'\[([^\]]*)\]',s),t,k,e,E.get(l['slot'].split(':')[0],'spontaneous reaction'))
M=dict(star='pstar7',rage='pandora-rage',leon='crusaders'); 
for l in json.load(open(R+'own-cards.json')):
    if l['ownerKind']!='CARD' or l['voice'] in('plat','platz') or l.get('cry') or cry(plain(l['scripts'][0])): continue
    slug=M.get(l['voice'],l['voice']); f,v,k,e=C[slug]; s=l['scripts'][0]; add(f"card__{l['key']}",v,re.findall(r'\[([^\]]*)\]',s),plain(s),k,e,E['card-'+l['slot']])
json.dump(want,open('/tmp/ko/redo.json','w'),ensure_ascii=False,indent=1)
order=list(dict.fromkeys(v for v,_ in out)); size=0
for a,grp in enumerate([order[i:i+3] for i in range(0,len(order),3)]):
    rows=[x for v,x in out if v in grp]; open(f'{O}rest-05{a}-redo.txt','w').write('\n'.join([f'use\t{v}\tvoices/{v}.gguf' for v in grp]+rows+['end'])+'\n'); print(a,grp,len(rows))
print(len(want),len(out)); [print(json.loads(out[i][1].split('\t')[2])['text']) for i in range(0,len(out),47)]
