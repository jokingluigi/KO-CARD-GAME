# 고른 것을 다듬어 듣는 페이지용 대사 목록을 만든다
import sys,os,json,subprocess; sys.path.insert(0,'/tmp/ko/jv2'); from cmp import mp3
sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from feel_job import table
P=json.load(open('/tmp/ko/final.json')); o='/tmp/ko/full/feel'; os.makedirs(o,exist_ok=True); T=table(); R='/home/claude/ko-claude-dev/docs/audio/ko-voice/requests/'
USEOLD={'pandora-rage__introLineTwo'}
N={'introLineOne':'시작 대사 1','introLineTwo':'시작 대사 2','ABILITY':'고유 능력','SWAP_IN':'교대','HELLO':'인사','THANKS':'감사','WELL_PLAYED':'칭찬','SORRY':'사과','OOPS':'실수','THREATEN':'위협','VICTORY':'승리','DEFEAT':'패배','card-summonLine':'카드 등장','card-retireLine':'카드 퇴장','card-maid-summon':'하녀 판도라 등장','card-maid-retire':'하녀 판도라 퇴장','card-wolf-summon':'늑대인간 판도라 등장','card-leon-summon':'리온 카드 등장','card-leon-retire':'리온 카드 퇴장','card-leonx-summon':'리온(각성) 카드 등장'}
NAME=dict(rojiyang='로지양',macaron='블랙마카롱',natomato='나토마토',calavera='라 칼라베라',jaeger='예거',yeoul='여울',purplane='퍼플레인',belmort='마왕 벨모르트',pandora='판도라',crusaders='크루세이더즈',pstar7='피 스타 세븐',edelweiss='에델바이스'); NAME['pandora-rage']='판도라(폭주)'
M=json.load(open('/tmp/ko/mirror.json'))['tables']; CH={c['name']:c for c in M['champions']}; CARD={c['name']:c for c in M['cards']}; REQ={}
for f in os.listdir(R):
    d=json.load(open(R+f)) if f.endswith('.json') else None
    if isinstance(d,dict) and d.get('ownerKind')=='CHAMPION': REQ[(d.get('slug') or f[:-5]).replace('rojiyang-2','rojiyang')]={l['slot']:l['line'] for l in d['lines']}
own={l['key']:l['line'] for l in json.load(open(R+'own-cards.json'))}; CK={'macaron':'maca','natomato':'nato','purplane':'purple','belmort':'belmort','pandora-rage':'rage','rojiyang':'roji','pstar7':'star'}
E=CH['에델바이스']; p=E['presentationLines']; REQ['edelweiss']=dict(introLineOne=E['introLineOne'],introLineTwo=E['introLineTwo'],ABILITY=p['ABILITY'],SWAP_IN=p['SWAP_IN'],**p['BEFORE_QUEST']); HE=CARD['헌터 에델바이스']
def shown(l):
    s=l['slot']
    if l['slug']=='edelweiss' and s.startswith('card-'): return HE[s[5:]]
    if s.startswith('card-'): t=s[5:]; return own.get((CK.get(l['slug'],'')+'-'+t.replace('Line','')) if 'Line' in t else t,l['text'])
    return REQ[l['slug']].get(s,l['text'])
G={}
for l in T:
    k=l['key']; x=P[k]; fs=[]; src=[('/tmp/ko/v7/feel/'+a) for a in x['picks']]
    if k in USEOLD and x['oldpath']: src=[x['oldpath']]+src[:1]
    for n,a in enumerate(src[:2]):
        f=f"{o}/{k}{'-alt1' if n else ''}.mp3"
        if a.endswith('.mp3'): subprocess.run(['cp',a,f],check=True)
        elif l['slug']=='jaeger':
            from publish import mask; mask(a,'/tmp/jm.wav'); mp3('/tmp/jm.wav',f)
        else: mp3(a,f)
        fs.append(f)
    s=l['slot']; G.setdefault(l['slug'],[]).append(dict(slot='피니셔 달성' if s.startswith('FINISHER') else N[s] if not (l['slug']=='edelweiss' and s=='card-summonLine') else '헌터 에델바이스 카드 등장',line=shown(l).replace('리온:',''),mood=' → '.join(p[0] for p in l['parts']),want=l['want'],files=fs,key=k,hit=x['hit']))
json.dump({NAME[s]:v for s,v in G.items()},open('/tmp/ko/feel_lines.json','w'),ensure_ascii=False); print({NAME[s]:len(v) for s,v in G.items()})
