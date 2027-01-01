# 읽는 느낌이 남은 대사 찾기: 완성본으로 말 빠르기·문장 안 끊김·글자 사이 꺼짐·음높이 폭·매끈함을 잰다
import sys,json,re,os,numpy as np,parselmouth,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from rhythm import rhythm; from grain import grain
L=json.load(open('/tmp/ko/feel_lines.json')); OLD=json.load(open('/tmp/ko/old_feel.json')); R=[]
def m(f,t):
    r=rhythm(f,t); g=grain(f); p=parselmouth.Sound(f).to_pitch_ac(pitch_floor=70,pitch_ceiling=700).selected_array['frequency']; p=p[p>0]; s=12*np.log2(p/np.median(p)) if len(p)>5 else np.zeros(2)
    return {**r,**g,'span':round(float(np.percentile(s,95)-np.percentile(s,5)),1)}
for n,ls in L.items():
    for x in ls:
        cut=max(0,len(re.findall(r'[.!?~]+',x['line'].strip()))-1); a=m(x['files'][0],x['line']); a.update(name=n,slot=x['slot'],line=x['line'],key=x['key'],cut=cut,n=len(re.findall('[가-힣]',x['line'])),fin=x['fin']); o=OLD.get(x['key']); a['old']=m(o['path'],x['line']) if o and os.path.exists(o['path']) else None; R.append(a)
json.dump(R,open('/tmp/ko/human.json','w'),ensure_ascii=False)
def S(Z): return {k:round(float(np.median([z[k] for z in Z])),1) for k in ('rate','dip','npvi','span','air','hnr')}
print('지금',S(R),'예전',S([r['old'] for r in R if r['old']])); print('문장 안에서 괜히 끊긴 대사',sum(r['pauses']>r['cut']+1 for r in R),'예전',sum(r['old']['pauses']>r['cut']+1 for r in R if r['old']))
for n in L: print(n,S([r for r in R if r['name']==n]))
F=[]
for r in R:
    w=[]
    if r['n']>=6:
        if r['rate']<4.3: w.append(f"느림{r['rate']}")
        if r['dip']>14.5: w.append(f"또박{r['dip']}")
        if r['span']<7: w.append(f"밋밋{r['span']}")
        if r['pauses']>r['cut']+1: w.append(f"끊김{r['pauses']-r['cut']}")
    if r['hnr']>17: w.append(f"매끈{r['hnr']}")
    if r['air']<-32: w.append(f"숨없음{r['air']}")
    if w: F.append((len(w),r['name'],r['slot'],' '.join(w),r['line'][:30]))
F.sort(reverse=True,key=lambda x:x[0]); print(len(F)); [print(*f[1:],sep=' | ') for f in F]
