# 말투까지 보고 다시 고른 것을 모아 듣는 페이지·영상 재료를 만든다
import json,os,glob,re,shutil,sys; sys.path.insert(0,'/tmp/ko/jv2'); BY=json.load(open('/tmp/ko/hand2.json')) if os.path.exists('/tmp/ko/hand2.json') else {}
P=json.load(open('/tmp/ko/final.json')); L=json.load(open('/tmp/ko/feel_lines.json')); H={r['key']:r for r in json.load(open('/tmp/ko/human.json'))}; new='/tmp/ko/full/pace'; os.makedirs(new,exist_ok=True); Z={}; ch={}
for f in glob.glob('/tmp/ko/pace-*.json'): Z|=json.load(open(f))
for f in glob.glob('/tmp/ko/pick2-*.json'): ch|=json.load(open(f))
ch|={k:[f'{k}-{x}.wav' for x in v] for k,v in BY.items()}; n=0; R=[]
for name,ls in L.items():
    for x in ls:
        k=x['key']; x['before']=x['files'][0]; x['files']=x['files'][:1]; x['new']=0; h=H[k]; m=dict(rate=h['rate'],dip=h['dip'],pauses=h['pauses'])
        if ch.get(k):
            t=ch[k][0]; f=f'{new}/{k}.mp3'; shutil.copy('/tmp/ko/v7/fin2/'+t[:-4]+'.mp3',f); x['files']=[f]; x['new']=1; x['take']=t; z=Z[t]; m={a:z[a] for a in ('rate','dip','pauses')}; x['fin']=round(sum(z['feel'][w]*(.55 if w=='무덤덤' else 1) for w in x['want']),2); n+=1
        x['m']=m; x['was']=dict(rate=h['rate'],dip=h['dip'],pauses=h['pauses']); R.append((name,x))
json.dump(L,open('/tmp/ko/feel_lines2.json','w'),ensure_ascii=False); import numpy as np
A=[x for _,x in R]; N=[x for x in A if x['new']]; md=lambda X,a,b: round(float(np.median([x[a][b] for x in X])),1)
print('바뀐 대사',n,'빠르기(바뀐 것)',md(N,'was','rate'),'→',md(N,'m','rate'),'전체',md(A,'was','rate'),'→',md(A,'m','rate'),'꺼짐',md(N,'was','dip'),'→',md(N,'m','dip'),'쉼 평균',round(np.mean([x['was']['pauses'] for x in N]),1),'→',round(np.mean([x['m']['pauses'] for x in N]),1),'감정',sum(x['fin']>.5 for x in A),'/',len(A))
for name in L: X=L[name]; print(name,md(X,'was','rate'),'→',md(X,'m','rate'),sum(x['fin']>.5 for x in X),len(X))
print('아직 느림/약함',[(n,x['slot'],x['m']['rate'],x['fin']) for n,x in R if x['fin']<=.5 or x['m']['rate']<4.3 and len(re.findall('[가-힣]',x['line']))>6])
