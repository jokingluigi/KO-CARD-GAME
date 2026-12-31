import json
A=json.load(open('/tmp/ko/aud9.json')); R='/home/claude/ko-claude-dev/docs/audio/ko-voice/requests/'; j={w['slug']:w for w in json.load(open(R+'cards.json'))}['joking']
for w in A:
    if w['slug']=='joking': w.update({k:j[k] for k in('dir','tone','want','scripts')}); w['ask']='이번에는 네 개 모두 남자 목소리입니다.'
json.dump(A,open('/tmp/ko/aud10.json','w'),ensure_ascii=False)
