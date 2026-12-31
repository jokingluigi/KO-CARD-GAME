import sys,os,json,glob,re,gc,soundfile as sf,librosa,warnings,numpy as np; warnings.filterwarnings('ignore'); B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); sys.path.insert(0,'/tmp/ko/jv2'); os.environ['KO_NO_SEX']='1'
from grain import grain; from tighten import gaps,tighten; from rhythm import rhythm; import judge as J
d,mode=sys.argv[1:3]; raw,out='/tmp/ko/v7raw/'+d,'/tmp/ko/v7/'+d; os.makedirs(out,exist_ok=True); L=json.load(open('/tmp/ko/loose.json')); TX={l[0]:l[3] for l in L}; text=lambda k: TX[k.split('-')[0]] if d=='loose' else '잠깐만! 우리 동료들이 올 때까지 말로 해결할 순 없을까?'
if mode=='q':
    import gender; Q={}
    for p in sorted(glob.glob(raw+'/*.wav')):
        k=os.path.basename(p); y,sr=sf.read(p); g=max([(b-a)*.005 for a,b in gaps(y,sr)[0]] or [0]); z=librosa.effects.trim(tighten(y.astype('f4'),sr),top_db=45)[0]; sf.write(f'{out}/{k}',z,sr); x=dict(raw=round(len(y)/sr,1),sec=round(len(z)/sr,2),gap=round(g,2))
        if len(z)/sr>.6: x|=grain(f'{out}/{k}')|rhythm(f'{out}/{k}',text(k)); x['fem']=gender.female(f'{out}/{k}')
        Q[k]=x
    json.dump(Q,open(out+'/q.json','w'))
elif mode=='m':
    Q=json.load(open(out+'/q.json')); J.judge({f'{out}/{k}':text(k) for k,q in Q.items() if q['sec']>.6 and q['gap']<3 and q.get('rate',0)<11},out+'/marks.json',top=850); print('done')
else:
    Q=json.load(open(out+'/q.json')); M=json.load(open(out+'/marks.json')); G={}
    for k,m in M.items():
        q=Q[k]; s=-abs(q['rate']-6.6)*1.0-max(0,q['dip']-11)*.15-q['pauses']*.35-max(0,m['cer']-.25)*8+min(8,m['swing'])*.12+min(18,m['range'])*.06; G.setdefault(re.split(r'-\d',k)[0] if d=='loose' else k[1],[]).append((round(float(s),2),k[:-4],q['rate'],q['dip'],q['pauses'],m['cer'],m['pitch'],m['range'],q['fem'],q.get('hnr'),q['sec'],m['heard'][:48]))
    for g,R in G.items():
        print('##',g); [print('  ',*r) for r in sorted(R,reverse=True)[:7]]
    if d=='loose':
        for i in '123456': print('방식',i,'빠르기',np.median([Q[k]['rate'] for k in M if k.split('-')[1]==i]),'꺼짐',np.median([Q[k]['dip'] for k in M if k.split('-')[1]==i]),'쉼',np.mean([Q[k]['pauses'] for k in M if k.split('-')[1]==i]).round(2),'틀림',np.median([M[k]['cer'] for k in M if k.split('-')[1]==i]),sum(k.split('-')[1]==i for k in M))
