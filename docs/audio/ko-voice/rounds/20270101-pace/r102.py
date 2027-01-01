import sys,glob; sys.path.insert(0,'/tmp/ko/jv2'); import fast; from fast import *
for f in glob.glob('/tmp/ko/pace-*.json'):
    for t,z in json.load(open(f)).items(): FH[t]=z['feel']
W={}   # 대사: (원하는 감정, 영어 지시)
def w(k,e,c): W[k]=(e,c)
w('pandora-rage__VICTORY','기쁨','laughing out loud, overjoyed'); w('pandora__card-wolf-summon','화','beastly growl, furious roar'); w('calavera__SORRY','기쁨','chuckling, amused'); w('calavera__THANKS','기쁨','laughing, cheerful'); w('calavera__introLineTwo','기쁨','laughing, welcoming a friend')
w('crusaders__VICTORY','기쁨','cheering, overjoyed'); w('belmort__VICTORY','싫음','bored, disgusted, sneering'); w('yeoul__SORRY','슬픔','sad, sorry'); w('yeoul__introLineTwo','기쁨','smug, laughing'); w('macaron__HELLO','기쁨','hearty laugh, welcoming'); w('macaron__WELL_PLAYED','기쁨','impressed, laughing'); w('macaron__DEFEAT','슬픔','sad, in pain')
w('pandora__HELLO','두려움','scared, flustered'); w('pandora__DEFEAT','슬픔','sad, crying'); w('pandora__OOPS','두려움','panicking, scared'); w('rojiyang__introLineTwo','두려움','terrified, crying'); w('natomato__WELL_PLAYED','기쁨','delighted, laughing'); w('pstar7__WELL_PLAYED','기쁨','excited, cheering'); w('pstar7__VICTORY','기쁨','excited, laughing'); w('edelweiss__SWAP_IN','기쁨','excited, laughing')
w('jaeger__SWAP_IN','화','confident, shouting'); w('jaeger__SORRY','슬픔','sad, regretful'); w('jaeger__OOPS','싫음','annoyed, disgusted'); w('jaeger__DEFEAT','화','angry, frustrated')
for a in sys.argv[1:]:
    k,e,c=a.split('|'); w(k,e,c)
by={}
b0=fast.best
def b1(s,w,no=None): return (1,'macaron__THANKS-p2.wav') if (s,w)==('macaron','기쁨') else b0(s,w,no)
fast.best=b1
for k,(e,c) in W.items():
    s='pandora-rage' if 'wolf' in k else T[k]['slug']; r=best(s,e,k); v=ref(s,e,7.2 if s not in('pandora','purplane') else 6.2,None if 'wolf' in k else k)
    if not v: v=next(x for x in (ref(s,z,7.0,k) for z in ('기쁨','화','놀람','슬픔')) if x); print('다른 감정',k,v)
    by.setdefault(v,[]).append(k)
out=[]
for v,ks in by.items():
    nv=v.replace('fast','hast'); os.replace(O+v+'.wav',O+nv+'.wav'); out.append(f'voice\tvoices/{nv}.gguf\trefs/{nv}.wav\t{refs[v][2]}'); out.append(f'use\t{nv}\tvoices/{nv}.gguf')
    for k in ks:
        l=T[k]; c=W[k][1]
        for n in range(8):
            t=[f"[{c}, talking fast] {smooth(l['text'])}",f"[{c}] {l['text']}"][n>=5]; out.append(say(f"out/feel/{k}-H{'AB'[n<5]}{n+1}.wav",t,140000+len(out),nv,11))
open(O+'rest-102-fast-last.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out),len(W)); [print(v.replace('fast','hast'),*r,by.get(v)) for v,r in refs.items()]
