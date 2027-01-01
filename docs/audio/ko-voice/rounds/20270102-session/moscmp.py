import glob,random,numpy as np,json,os,sys; sys.path.insert(0,'/tmp/ko/jv2'); from mos import mos; random.seed(3)
def S(n,fs,k=24): fs=random.sample(fs,min(k,len(fs))); v=[mos(f) for f in fs]; print(n,len(v),'가운데',np.median(v).round(2),'위25%',np.percentile(v,75).round(2),'아래25%',np.percentile(v,25).round(2),flush=True)
r='/tmp/ko/v7raw/'; P=json.load(open('/tmp/ko/final.json')); K=json.load(open('/home/claude/ko-claude-dev/docs/audio/ko-voice/rounds/20270101-pace/picks.json'))
S('본보기 없는 후보 원본(에델 r2·r3)',glob.glob(r+'edelweiss-r[23]/*.wav')); S('다른 캐릭터 후보 원본',glob.glob(r+'*-r1/*.wav'),30)
S('짧은 본보기 흉내 원본(K·E·P)',[f for f in glob.glob(r+'feel/*.wav') if f[-6].lower() in 'kep' and f[-7]=='-'],36)
S('흉내의 흉내(M)',[f for f in glob.glob(r+'feel/*.wav') if f[-6]=='M'],30); S('빠른 본보기(G)',[f for f in glob.glob(r+'feel/*.wav') if '-GB' in f or '-GA' in f],36)
k=[x for x in K if P[x]['picks']]; random.shuffle(k); k=k[:30]
S('아침 것 원본',[r+'feel/'+P[x]['picks'][0] for x in k if os.path.exists(r+'feel/'+P[x]['picks'][0])],30); S('아침 것 완성본(다듬은 뒤)',['/tmp/ko/full/feel/'+x+'.mp3' for x in k],30); S('밤 것 완성본(되돌린 것)',['/tmp/ko/full/pace/'+x+'.mp3' for x in k],30)
for n in ('rojiyang','natomato','calavera','yeoul'):
    d=f'/tmp/ko/full/{n}'; S('예전 완성본 '+n,glob.glob(d+'/*.mp3'),12)
S('사람 녹음(ref)',glob.glob('/tmp/ko/ref-*.wav'),13)
