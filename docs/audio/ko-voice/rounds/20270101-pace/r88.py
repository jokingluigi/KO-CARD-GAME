import sys; sys.path.insert(0,'/tmp/ko/jv2'); from fast import *
K=[k for k in T if k.startswith('pandora-rage__') and k.split('__')[1] in ('THREATEN','HELLO','THANKS','OOPS','VICTORY')]+['calavera__VICTORY','calavera__SORRY','belmort__THANKS']
out=rows(K,(6.3,7.5),2,110000,'F'); open(O+'rest-088-fast-try.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out),sum(r.startswith('voice') for r in out)); [print(v,*r) for v,r in refs.items()]; print(out[2]); print(out[4])
