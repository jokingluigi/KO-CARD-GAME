import sys,os,json,numpy as np; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); from feel_job import table
o='/tmp/ko/v7/feel'; Q=json.load(open(o+'/q.json')); M=json.load(open(o+'/marks.json')); T=[l for l in table() if l['slug'] in sys.argv[2:] or len(sys.argv)<3]; N=int(sys.argv[1]) if len(sys.argv)>1 else 3; W={}
def hit(q,l): f=q['feel']; return sum(f[w]*(.55 if w=='무덤덤' else 1) for w in l['want'])
def score(q,m,l):
    f=q['feel']; flat=0 if '무덤덤' in l['want'] else f['무덤덤']
    return 3*hit(q,l)-1.5*flat+min(9,m['swing'])*.12+min(20,m['range'])*.05-max(0,4.6-q['rate'])*.5-max(0,q['rate']-8.5)*.5-max(0,q['dip']-14)*.08-max(0,q['pauses']-len(l['parts'])+1)*.3-max(0,m['cer']-.25)*9-max(0,q['gap']-1.3)*.4
if __name__=='__main__':
    for l in T:
        R=sorted(((round(float(score(Q[k],M[k],l)),2),k) for k in M if k.rsplit('-',1)[0]==l['key'] and k in Q),reverse=True)
        for s,k in R: W.setdefault(k.rsplit('-',1)[1][0],[]).append((hit(Q[k],l),s,Q[k]['rate'],M[k]['cer']))
        print('##',l['key'],l['text'],l['want'])
        for s,k in R[:N]: q,m=Q[k],M[k]; print('  ',s,k.rsplit('-',1)[1][:-4],f"맞음{hit(q,l):.2f}",' '.join(f'{a}{b}' for a,b in q['feel'].items() if b>.08),q['rate'],'자 쉼',q['pauses'],'틀림',m['cer'],q['sec'],'초|',m['heard'][:50])
    for w,v in W.items(): v=np.array(v); print('방식',w,len(v),'감정 맞음 평균',v[:,0].mean().round(2),'점수',v[:,1].mean().round(2),'빠르기',np.median(v[:,2]).round(2),'틀림',np.median(v[:,3]).round(2))
