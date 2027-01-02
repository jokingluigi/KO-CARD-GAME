# 남은 대사 녹음 일감: 이름=번호=본보기 소리@글
import sys; sys.path[:0]=['/home/claude/ko-claude-dev/docs/audio/ko-voice','/tmp/ko/jv2']; from act_job import job; from brisk import brisk
O='/mnt/user-data/outputs/pc10/'
D={'macaron':('act2-maca/r2-33020','내 가족을 건드렸으면! 살아서 돌아갈 생각 따윈 하지 마라! 흥! 버릇을 좀 고쳐 주지!'),'natomato':('act2-nato/r3-34032','두려워하지 마! 내가 여기 있으니까! 라 토마티나!!'),'belmort':('act2-bel/r1-35010','솔직히 말씀드리죠. 전 이제, 이 세계에 기대하는 게 없습니다! 거슬리는군요!'),'pandora-rage':('act2-rage/r3-36030','하하하! 피의 축제를 벌여 주마! 죽여 주마아!!')}
def make(slug,num,src,txt,seed):
    v='act-'+slug; print(slug,brisk(f'/tmp/ko/v7raw/{src}.wav',O+v+'.wav',1.0)); J=job(slug,v,txt,seed); f=f'rest-{num}-act5-{slug}.txt'; open(O+f,'w').write('\n'.join(J)+'\n'); print(f,len(J)-3)
if __name__=='__main__':
    for i,(s,(a,t)) in enumerate(D.items()): make(s,119+i,a,t,61000+i*1000)
