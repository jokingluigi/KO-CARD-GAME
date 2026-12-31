import sys,os,json; B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
import judge as J; from grain import rough
W=json.load(open(B+'requests/cards.json'))+json.load(open(B+'requests/crusaders-friends.json')); N=int(os.environ.get('N','6'))
for w in W:
    if sys.argv[1:] and w['slug'] not in sys.argv[1:]: continue
    o=f"/tmp/ko/v7/{w['dir']}"; 
    if not os.path.exists(o+'/marks.json'): continue
    Q=json.load(open(o+'/q.json')); M=json.load(open(o+'/marks.json')); lo,hi=w.get('age') or ([18,45]); R=[]
    for k,m in M.items():
        q=Q[k]; a=q.get('age',30); s=J.fit(m,dict(w,sex=None))-rough(q)*.6+min(10,m['swing'])/10-max(0,lo-a,a-hi)*.4-q.get('old',0)*(6 if hi<50 else 1)-max(0,q['gap']-1.2)*.4; R.append((round(float(s),2),k,m,q))
    R.sort(key=lambda r:-r[0]); print('##',w['slug'],w['name'],len(R),'| 원하는 높이',w['want']['pitch'],'나이',lo,hi)
    for s,k,m,q in R[:N]: print('  ',s,k[:-4],m['pitch'],m['range'],'틀림',m['cer'],'air',q['air'],'hnr',q['hnr'],q['sec'],'초',q.get('age'),'세 |',m['heard'][:46])
