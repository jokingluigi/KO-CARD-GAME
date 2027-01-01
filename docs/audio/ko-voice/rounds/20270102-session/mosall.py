import sys,json,os,numpy as np; sys.path.insert(0,'/tmp/ko/jv2'); from mos import mos
L=json.load(open('/tmp/ko/feel_lines.json')); O=json.load(open('/tmp/ko/old_feel.json')); P=json.load(open('/tmp/ko/final.json')); R={}
for n,v in L.items():
    for x in v:
        k=x['key']; o=O.get(k); raw='/tmp/ko/v7raw/feel/'+P[k]['picks'][0] if P[k]['picks'] else None; R[k]=dict(name=n,now=mos(x['files'][0]),old=mos(o['path']) if o and os.path.exists(o['path']) else None,raw=mos(raw) if raw and os.path.exists(raw) else None,take=P[k]['picks'][0][-6:-4] if P[k]['picks'] else '')
json.dump(R,open('/tmp/ko/mosall.json','w'),ensure_ascii=False); md=lambda v: round(float(np.median(v)),2) if v else None
for n in L: X=[r for r in R.values() if r['name']==n]; print(n,'예전',md([r['old'] for r in X if r['old']]),'아침 완성본',md([r['now'] for r in X]),'아침 원본',md([r['raw'] for r in X if r['raw']]))
import collections; D=collections.defaultdict(list)
for r in R.values():
    if r['raw']: D[r['take'][0]].append(r['raw'])
print({k:(len(v),md(v)) for k,v in D.items()})
