# 사람 귀 점수 흉내(UTMOS, 1~5): 얼마나 사람 말처럼 자연스럽게 들리는지. 참고로만 쓴다
import sys,warnings,numpy as np,librosa,torch; warnings.filterwarnings('ignore')
import torch.jit._serialization as S; from huggingface_hub import hf_hub_download
box={}
def mos(p):
    if not box: box['m']=S.load('/tmp/ko/mos/utmos-cpu.jit',map_location='cpu')
    y=librosa.load(p,sr=16000)[0]; y=librosa.effects.trim(y,top_db=40)[0]
    with torch.no_grad():
        r=box['m'](torch.from_numpy((y/max(1e-6,np.abs(y).max())*.9*32767).astype('int16'))[None])
    return round(float(np.ravel(r.numpy() if hasattr(r,'numpy') else r)[0]),2)
if __name__=='__main__':
    for p in sys.argv[1:]: print(mos(p),'/'.join(p.split('/')[-2:]))
