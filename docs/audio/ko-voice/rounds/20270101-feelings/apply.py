import json,sys; sys.argv=['x']; sys.path.insert(0,'/tmp/ko/jv2'); from feelrank import *
P=json.load(open('/tmp/ko/final.json')); TT={l['key']:l for l in T}
for k,v in json.load(open('/tmp/ko/robust.json')).items(): P[k]['picks']=[f'{k}-{x}.wav' for x in v]; P[k]['hit']=round(hit(Q[P[k]['picks'][0]],TT[k]),2); print(k[:36],v,M[P[k]['picks'][0]]['heard'][:44])
json.dump(P,open('/tmp/ko/final.json','w'),ensure_ascii=False,indent=1)
