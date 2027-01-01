import sys; sys.path.insert(0,'/tmp/ko/jv2'); import fast; from fast import *
P=json.load(open('/tmp/ko/final.json')); H={r['key']:r for r in json.load(open('/tmp/ko/human.json'))}; J={}
SPD=dict(pandora=6.0,purplane=6.2); SKIP={'pandora-rage__THREATEN','pandora-rage__OOPS'}
for k,p in P.items():
    if k in SKIP or not p['picks']: continue
    q=Q.get(p['picks'][0]); l=T[k]; n=len(re.findall('[가-힣]',l['text'])); h=H[k]; cut=len(re.findall(r'[.!?,…]+(?=\s*\S)',l['text']))
    if n<5: continue
    r=h['rate'] if not re.search('[A-Za-z]',l['text']) else 5
    d=min(h['dip'],q['dip']) if q else h['dip']
    if r<4.7 or d>15.5 or h['pauses']>cut+1: J.setdefault(l['slug'],[]).append((k,r,d,h['pauses']))
fast.FH=FH; names=['pandora-rage','pandora','calavera','purplane','pstar7','crusaders','belmort','yeoul','macaron','edelweiss','rojiyang','natomato','jaeger']; tot=0; files=[]
def rows2(keys,speed,seed):
    out=[]; by={}
    for k in keys:
        l=T[k]; ws=[w for w in l['want'] if w!='무덤덤'] or l['want']; v=next((x for x in (ref(l['slug'],w,speed,k) for w in ws+['기쁨','화','놀람','슬픔']) if x),None); by.setdefault(v,[]).append(k)
    for v,ks in by.items():
        out.append(f'voice\tvoices/{v}.gguf\trefs/{v}.wav\t{refs[v][2]}'); out.append(f'use\t{v}\tvoices/{v}.gguf')
        for k in ks:
            for way,c in (('A',3),('B',5)):
                for n in range(c): out.append(say(f"out/feel/{k}-G{way}{n+1}.wav",cue(T[k],way),seed+len(out),v,11))
    return out
for i,s in enumerate(names):
    if s not in J: print('없음',s); continue
    out=rows2([x[0] for x in J[s]],SPD.get(s,7.0),120000+i*1000); open(O+f'rest-{89+i:03d}-fast-{s}.txt','w').write('\n'.join(out+['end'])+'\n'); c=sum(r.startswith('say') for r in out); tot+=c; print(s,len(J[s]),c,[(x[0].split('__')[1][:10],*x[1:]) for x in J[s]])
print(tot); [print(v,*r) for v,r in refs.items()]
