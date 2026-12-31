import json,os,sys
R='/home/claude/ko-claude-dev/docs/audio/ko-voice/requests/'; F=json.load(open('/tmp/ko/full6.json')); L=json.load(open(R+'own-cards.json'))
for x in F:
    x.pop('fresh',None)
    if x['name']=='피 스타 세븐':
        x['fresh']='영어 다시'; x['note']='영어 6곳을 진짜 영어로 다시 녹음 · 시작 대사 1·2, 교대, 위협, 승리, 패배'
        for l in x['lines']:
            if l['slot'] in('시작 대사 1','시작 대사 2','교대','위협','승리','패배'): l['slot']+=' (영어 다시)'
    if x['name']=='판도라(폭주)' or x['name']=='판도라':
        for l in x['lines']:
            if l['slot']=='고유 능력': l['slot']+=' (다시 녹음)'
for x in F:
    for l in x['lines']:   # 새로 바뀐 파일에 맞춰 B 를 다시 찾는다
        f=l['files'][0].replace('-alt1',''); l['files']=[p for p in (f,f[:-4]+'-alt1.mp3') if os.path.exists(p)]
    if x['name']=='피 스타 세븐': x['lines'].sort(key=lambda l:'다시' not in l['slot'])
by={}
for l in L:
    if l['ownerKind']!='CARD': continue
    f=f"/tmp/ko/full/own/{l['key']}"; by.setdefault(l['name'],[]).append(dict(slot={'summonLine':'카드 등장','retireLine':'카드 퇴장'}[l['slot']],line=l['line'],files=[f+'.mp3',f+'-alt1.mp3']))
for n,ls in by.items(): F.append(dict(name=n+' 카드' if n in('피 스타 세븐','로지양','마왕 벨모르트','퍼플레인','판도라(폭주)','리온') else n,note='신음 소리만 있는 카드' if '플래티넘' in n else '고르신 목소리로 만든 카드 대사',fresh='새로 만듦',lines=ls))
json.dump(F,open('/tmp/ko/full7.json','w'),ensure_ascii=False); print([(x['name'],x.get('fresh'),len(x['lines']),sum(len(l['files']) for l in x['lines'])) for x in F])
W={w['slug']:w for w in json.load(open(R+'cards.json'))+json.load(open(R+'crusaders-friends.json'))}; A=[]
order=['edelweiss','lunacode','wimari','hatteolja','observer','starkiller','joking','lunaking','catbiker','garam','helper','sovereign','udyr','question','briganda','rider','nebra','liv','bodyguard','hollow']
ask={'bodyguard':'그림만으로 남녀를 알 수 없어 1·2번은 남자, 3·4번은 여자 목소리로 했습니다.','liv':'소년인지 소녀인지 헷갈려서 앳된 목소리로 했습니다. 아니면 말씀해 주세요.','lunacode':'컴퓨터 명령어 대사라 영어로 읽습니다. 여자 기계 목소리로 했습니다.','wimari':'고르시면 위마리(각성) 카드도 이 목소리로 만듭니다.','hatteolja':'고르시면 하늘을 떨구는 자(각성) 카드도 이 목소리로 만듭니다.','edelweiss':'고르시면 헌터 에델바이스 카드도 이 목소리로 만듭니다.'}
name={'lunacode':'루나 (챔피언)','lunaking':'룬스달라이트 군주 루나','observer':'해설자'}
for s in order:
    w=dict(W[s]); w['ask']=ask.get(s,''); w['name']=name.get(s,w['name']); w['line']=w['line'].replace('위마리:','').replace('하떨자:',''); p=f'/tmp/ko/pic7/{s}.webp'
    if os.path.exists(p): w['pic']=p
    A.append(w)
json.dump(A,open('/tmp/ko/aud7.json','w'),ensure_ascii=False); print(len(A),[a['line'] for a in A])
