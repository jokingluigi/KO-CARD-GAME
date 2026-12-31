import json,os,subprocess,shutil
L=json.load(open('/tmp/ko/feel_lines.json')); P=json.load(open('/tmp/ko/final.json')); F=[]; weak=[]
MOOD={'calavera__FINISHER_2f47b929-7035-4bb9-abea-0af6a6f9c72d':'결투가 반가워 킬킬 웃으며'}
for name,ls in L.items():
    for l in ls:
        l['mood']=MOOD.get(l['key'],l['mood'])
        if l['hit']<=.5 and l['key'] not in json.load(open('/tmp/ko/okold.json')): weak.append((name,l['slot'])); l['mood']+=' (아직 약함)'
    F.append(dict(name=name,note=f'챔피언 대사와 카드 대사 {len(ls)}개 · 감정을 정해 다시 녹음',fresh='감정 다시',lines=[dict(slot=l['slot'],line=l['line'],mood=l['mood'],files=l['files']) for l in ls]))
O=json.load(open('/tmp/ko/full13.json')); F+=[{**x,'fresh':'','top':0} for x in O if x['name'] in ('해설자','조킹루이지(로마니 마피아)','조킹루이지')]
for x in F[-3:]: x.pop('fresh'); x.pop('top')
json.dump(F,open('/tmp/ko/full15.json','w'),ensure_ascii=False); os.makedirs('/tmp/ko/c15',exist_ok=True); json.dump({},open('/tmp/ko/c15/list.json','w')); json.dump([],open('/tmp/ko/aud15.json','w')); print('약함',weak,[(x['name'],len(x['lines'])) for x in F])
