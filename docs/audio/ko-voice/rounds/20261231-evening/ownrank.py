import sys,os,json,re,numpy as np; B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
import judge as J; from grain import rough
o='/tmp/ko/v7/own'; L=json.load(open(B+'requests/own-cards.json')); Q=json.load(open(o+'/q.json')); M=json.load(open(o+'/marks.json')); young={'rojiyang','pandora','rage','leon','star'}; P={}
mid={}
for l in L: mid.setdefault(l['voice'],[]).extend(M[k]['pitch'] for k in M if k.startswith(l['key']+'-a') and M[k]['pitch'] and not l.get('cry'))
mid={v:np.median(x) if x else 0 for v,x in mid.items()}
for l in L:
    R=[]
    for k,q in Q.items():
        if not re.match(re.escape(l['key'])+r'-a\d+\.wav$',k): continue
        m=M.get(k)
        if not m or 'hnr' not in q: R.append((-9,k,q,m or {})); continue
        v=J.worth(m,l.get('cry',False),None)-rough(q)*.7-max(0,q['gap']-1.2)*.4
        if l['voice'] in young: v-=q.get('old',0)*8
        if not l.get('cry') and m['pitch'] and mid[l['voice']]: v-=max(0,abs(12*np.log2(m['pitch']/mid[l['voice']]))-6)*.35
        R.append((round(float(v),2),k,q,m))
    R.sort(key=lambda r:-r[0]); P[l['key']]=[r[1] for r in R[:2]]; print('##',l['key'],l['line'],'(보통 높이',mid[l['voice']],')')
    for v,k,q,m in R[:4]: print('  ',v,k.rsplit('-',1)[1][:-4],q['sec'],'s',m.get('pitch'),m.get('range'),'틀림',m.get('cer'),'air',q.get('air'),'hnr',q.get('hnr'),'쉼',q['gap'],q.get('age'),'세|',m.get('heard','')[:44])
json.dump(P,open(o+'/picks.json','w'))
