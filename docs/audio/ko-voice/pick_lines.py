"""대사마다 좋은 것 고르기: 발음·결·나이·쉼, 그 캐릭터의 보통 높이에서 너무 벗어난 것은 깎는다 (폴더 경로는 작업 때 맞춘다)
  python pick_lines.py 이름 고른번호"""
import sys,os,json,numpy as np; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); os.environ['KO_NO_SEX']='1'
import judge as J; from grain import rough
slug,choice=sys.argv[1:3]; o=f'/tmp/ko/v5/{slug}'; W=json.load(open(f'/home/claude/ko-claude-dev/docs/audio/ko-voice/requests/{slug}.json')); Q=json.load(open(o+'/q.json')); M=json.load(open(o+'/marks.json')); mid=np.median([v['pitch'] for v in M.values() if v['pitch']]); P={}
fix={'pandora-rage':[('버려','벌여')]}.get(slug,[])
for l in W['lines']:
    s=l['slot'].replace(':','_'); R=[]
    for k,q in Q.items():
        if q['slot']!=s: continue
        t=k[len(choice)+1:-4].rsplit('-',1)[1]; 
        if l.get('cry'):
            n=len(l['script'].split(']')[-1].strip()); ok=.28<=q['sec']<=(4 if '하하' in l['script'] else 1.7) and 'hnr' in q; v=6-abs(q['sec']-(2.6 if '하하' in l['script'] else .8))-(3*q.get('old',0))-(0 if q.get('young',1)>.5 else 1) if ok else -9; R.append((round(v,2),t,q,{})); continue
        if k not in M: continue
        m=M[k]; far=abs(12*np.log2(m['pitch']/mid)) if m['pitch'] else 9; v=J.worth(m,False,W['want'])-rough(q)*.7-(max(0,abs(q.get('age',30)-W['askedAge'])-8)*.15 if W.get('askedAge') else 0)-max(0,far-6)*.35-max(0,q['gap']-1.2)*.4; R.append((round(float(v),2),t,q,m))
    R.sort(key=lambda r:-r[0]); P[l['slot']]=[r[1] for r in R if r[0]>max(-5,R[0][0]-3)][:3]; print(s[:14],'·',' / '.join(f"{t} {v} {q['sec']}s {q.get('age')}세 {m.get('pitch','')} 틀림{m.get('cer','')} {m.get('heard','')[:26]}" for v,t,q,m in R[:3]))
json.dump(P,open(o+'/picks.json','w'),ensure_ascii=False)
