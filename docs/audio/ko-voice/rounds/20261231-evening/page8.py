import json,os
R='/home/claude/ko-claude-dev/docs/audio/ko-voice/requests/'; F=[x for x in json.load(open('/tmp/ko/full7.json')) if '플래티넘' not in x['name']]; json.dump(F,open('/tmp/ko/full8.json','w'),ensure_ascii=False)
W={w['slug']:w for w in json.load(open(R+'cards.json'))}; A=[]
ask={'edelweiss':'적어 두신 요청사항(호탕한 용병)보다 방금 말씀하신 "여리게"를 먼저 따랐습니다.','observer':'1·2·3번은 서로 다른 목소리에 기계음을 적당히 섞었고, 4번은 2번 목소리에 기계음을 더 세게 넣은 것입니다.','joking':'보내 주신 파일의 특징(높고 걸걸함, 빠른 말, 뒤집어지는 소리)만 살린 새 목소리입니다.'}
P=dict(edelweiss=['s8-4082','s6-4061','s6-4060'],observer=['s1-1','s2-2','s3-3','s4-4'],joking=['s5-5052','s13-6132','s7-5072','s11-6112'])
for s in ('edelweiss','observer','joking'):
    w=dict(W[s]); w['dir']=w.get('dir_shown',w['dir']); w['android']=False; w['ask']=ask[s]; w['fresh']='다시 만듦'; w['name']={'observer':'해설자'}.get(s,w['name']); p=f'/tmp/ko/pic7/{s}.webp'
    if s=='observer': w['tone']='똑똑하고 너드 같은 안드로이드 여자. 침착하다가 신기한 걸 보면 못 참고 들뜬다'
    if os.path.exists(p): w['pic']=p
    A.append(w)
json.dump(A,open('/tmp/ko/aud8.json','w'),ensure_ascii=False); json.dump(P,open('/tmp/ko/picks8.json','w')); print(' '.join(k+'='+','.join(v) for k,v in P.items()))
