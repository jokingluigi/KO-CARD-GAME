import sys,json,re,numpy as np,collections; tag=sys.argv[1]; sys.argv=['x']; sys.path.insert(0,'/tmp/ko/jv2'); from feelrank import *
TT={l['key']:l for l in T}; H={r['key']:r for r in json.load(open('/tmp/ko/human.json'))}; W=collections.defaultdict(list)
for key in dict.fromkeys(k.rsplit('-',1)[0] for k in Q if f'-{tag}' in k):
    l=TT[key]; h=H[key]; print('##',key[:34],l['text'],l['want'],'지금',h['rate'],h['dip'],h['pauses'])
    for k in sorted(k for k in Q if k.startswith(key+f'-{tag}')):
        q,m=Q[k],M.get(k); c=k.rsplit('-',1)[1][:-4]
        if 'feel' not in q or not m: print('  ',c,'못 씀',q); continue
        W[c[:3]].append((q['rate'],q['dip'],q['pauses'],hit(q,l),m['cer'])); print('  ',c,q['rate'],q['dip'],q['pauses'],f"{hit(q,l):.2f}",m['cer'],q['sec'],m['heard'][:40])
for w,v in W.items(): print(w,len(v),np.mean(np.array(v),0).round(2))
