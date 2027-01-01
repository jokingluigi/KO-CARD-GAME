import json,os
L=json.load(open('/tmp/ko/feel_lines2.json')); F=[]
for name,ls in L.items():
    n=sum(x['new'] for x in ls); F.append(dict(name=name,note=f'대사 {len(ls)}개 · 그중 {n}개는 더 빠르고 편하게 다시 녹음',fresh='말투 다시' if n else '감정 다시',lines=[dict(slot=x['slot']+(' · 말투 다시' if x['new'] else ''),line=x['line'],mood=x['mood'].split(' (')[0]+(' (한 번 더 녹음할 예정)' if x['fin']<=.5 else ''),files=x['files'][:1]) for x in ls]))
F+=json.load(open('/tmp/ko/full15.json'))[13:]; json.dump(F,open('/tmp/ko/full16.json','w'),ensure_ascii=False); print(len(F))
