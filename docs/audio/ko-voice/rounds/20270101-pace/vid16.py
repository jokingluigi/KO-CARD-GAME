import sys; A=sys.argv[1:]; sys.argv=['x']; exec(open('/tmp/ko/jv2/vid15.py').read().split("def go(")[0].replace("F=json.load(open('/tmp/ko/full15.json'))[:13]","F=[]"))
L=json.load(open('/tmp/ko/feel_lines2.json'))
if 'ab' in A:
    K=[('판도라(폭주)','위협'),('로지양','감사'),('라 칼라베라','승리'),('판도라','위협'),('마왕 벨모르트','감사'),('블랙마카롱','교대'),('에델바이스','칭찬'),('퍼플레인','시작 대사 2'),('나토마토','실수'),('크루세이더즈','리온 카드 등장'),('여울','인사'),('예거','패배'),('피 스타 세븐','패배')]; it=[]
    for i,(n,s) in enumerate(K,1):
        x=next(x for x in L[n] if x['slot']==s); m=x['mood'].split(' (')[0]; assert x['new'],(n,s)
        for t,mp in (('아침에 들려드린 것',x['before']),('지금',x['files'][0])): it.append((n,t,x['line'],(m,f'{i} / {len(K)}'),PIC.get(n),mp))
    vid7.build(it,O+'말투 고치기 전과 후 비교.mp4')
if 'all' in A:
    S=[(n,x) for n,v in L.items() for x in v]; vid7.build([(n,x['slot'],x['line'],(x['mood'].split(' (')[0],f'{i} / {len(S)}'),PIC.get(n),x['files'][0]) for i,(n,x) in enumerate(S,1)],O+'챔피언 13명 감정 다시 - 전체 대사.mp4')
