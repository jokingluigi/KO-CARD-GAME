import sys,json,re,hashlib,os,importlib,glob;sys.path.insert(0,'/tmp/snd')
import dsp
from concurrent.futures import ProcessPoolExecutor
D='/home/claude/ko-claude-dev/artifacts/ko-game/public/vendor/ko-mix/'
def used(a):
    m,k=a;U=[];o=dsp.an.load
    M=importlib.import_module(m);dsp._cache.clear();dsp.an.load=lambda p:(U.append(p),o(p))[1]
    try: M.OUT[k]()
    finally: dsp.an.load=o
    return k,sorted({p.replace('/tmp/snd/','') for p in U})
if __name__=='__main__':
    P=json.load(open('packs.json'));PK={u.split('/')[-1]:v|{'u':'https://opengameart.org'+u} for u,v in P.items()};FS=json.load(open('fs.json'))
    import subprocess
    J=[(m,k) for m in ('r_hits','r_weap','r_game') for k in importlib.import_module(m).OUT]
    with ProcessPoolExecutor(2) as ex: R=dict(ex.map(used,J))
    src={};E=[];au=json.load(open('authors.json')) if os.path.exists('authors.json') else {}
    def key(p):
        if p.startswith('raw/'): return 'oga:'+p.split('/')[1]
        if p.startswith('fs/'): return 'freesound:'+p[3:-4]
        return 'vcsl' if p.startswith('vcsl') else 'vsco-2-ce'
    for f in sorted(os.listdir(D)):
        if not f.endswith('.mp3'): continue
        k=f[:-4];assert k in R,k;S=sorted({key(p) for p in R[k]})
        for s in S: src.setdefault(s,0);src[s]+=1
        E.append(dict(file=f,sha256=hashlib.sha256(open(D+f,'rb').read()).hexdigest(),bytes=os.path.getsize(D+f),license='CC0-1.0',sources=S))
    I={}
    for s in sorted(src):
        if s.startswith('oga:'):
            n=s[4:];v=PK[n]
            if n not in au:
                t=subprocess.run(['curl','-s','-L','-m','40',v['u']],capture_output=True).stdout.decode('utf8','ignore');m=re.search(r'/users/[^"]+"[^>]*>([^<]+)<',t);l=sorted(set(re.findall(r'license-name[^>]*>([^<]+)<',t)));au[n]=[m.group(1) if m else '?',l]
            I[s]=dict(title=v['t'],author=au[n][0],license=au[n][1],url=v['u'])
        elif s.startswith('freesound:'): i=s[10:];I[s]=dict(title=FS[i]['title'],author=FS[i]['user'],license=['CC0'],url=f"https://freesound.org/s/{i}/")
        elif s=='vcsl': I[s]=dict(title='Versilian Community Sample Library',author='Versilian Studios',license=['CC0'],url='https://github.com/sgossner/VCSL')
        else: I[s]=dict(title='VSCO 2: Community Edition',author='Versilian Studios',license=['CC0'],url='https://github.com/sgossner/VSCO-2-CE')
    json.dump(au,open('authors.json','w'))
    json.dump(dict(note='KO CARD GAME 효과음 묶음. 아래 CC0 녹음들을 겹치고 다듬어 만들었다. 만드는 코드: docs/audio/ko-mix',sources=I,files=E),open(D+'manifest.json','w'),ensure_ascii=False,indent=1)
    for s,v in I.items(): print(s,'|',v['title'][:40],'|',v['author'],'|',v['license'])
