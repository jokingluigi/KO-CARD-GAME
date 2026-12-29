import sys,importlib,time;sys.path.insert(0,'/tmp/snd')
from dsp import *;import an
from concurrent.futures import ProcessPoolExecutor
D='/tmp/snd/out/'
def one(a):
    m,k=a;M=importlib.import_module(m)
    try: x=M.OUT[k]();save(x,D+k+'.mp3');return k,an.row(k,an.info(an.load(D+k+'.mp3')))+f" {os.path.getsize(D+k+'.mp3')/1024:.0f}KB"
    except Exception as e:
        import traceback;return k,'오류 '+k+' '+repr(e)[:150]+traceback.format_exc()[-300:]
if __name__=='__main__':
    m=sys.argv[1];M=importlib.import_module(m);K=[k for k in M.OUT if len(sys.argv)<3 or any(k.startswith(p) for p in sys.argv[2:])]
    with ProcessPoolExecutor(2) as ex:
        for k,r in ex.map(one,[(m,k) for k in K]): print(r,flush=True)
