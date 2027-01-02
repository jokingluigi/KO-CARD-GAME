import sys,json,os,subprocess; sys.path.insert(0,'/tmp/ko/jv2'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); import soundfile as sf,librosa; from cut import calm; from gamemix import mix
exec(open('/tmp/ko/jv2/vid15.py').read().split("F=json.load(")[0].replace("'속마음: '+mood",'mood')); PIC=json.load(open('/tmp/ko/pic15.json')); O='/mnt/user-data/outputs/voice/'; C='/tmp/ko/c18/'; os.makedirs(C,exist_ok=True); SX='/home/claude/ko-claude-dev/artifacts/ko-game/public/vendor/ko-mix/'
from brisk import brisk
DB={'s5-31054':27,'s7-32073':27}
def make(d,b,u):
    import brisk as B; g=B.squeeze; B.squeeze=lambda y,sr: g(y,sr,db=DB.get(b,36)); print(b,brisk(f'/tmp/ko/v7raw/{d}/{b}.wav','/tmp/s18.wav',1.08)); B.squeeze=g; f=C+b+'.mp3'; mix('/tmp/s18.wav',f,u); return f
def stage(f,out):   # 게임 효과음과 함께
    subprocess.run(['ffmpeg','-v','error','-y','-i',SX+'champion-slam.mp3','-i',f,'-i',SX+'arena-tail.mp3','-filter_complex','[0]volume=.55[a];[1]adelay=420|420,volume=1[b];[2]adelay=120|120,volume=.35[c];[a][b][c]amix=3:normalize=0:duration=longest,alimiter=limit=.95','-ar','44100','-ac','1','-b:a','192k',out],check=True); return out
S=[('블랙마카롱','act2-maca','내 가족을 건드렸으면, 살아서 돌아갈 생각따윈 하지마라. / 버릇을 좀 고쳐주지.',0,[('r2-33020','고르셨던 목소리 · 이를 갈며'),('r3-33032','고르셨던 목소리 · 비웃으며'),('n3-33530','새 목소리 · 낮게 으르렁'),('n3-33531','새 목소리 · 크게 호통')]),
('나토마토','act2-nato','두려워하지마! 내가 여기 있으니까! / 라 토마티나!',0,[('r2-34021','고르셨던 목소리 · 당차게'),('r3-34032','고르셨던 목소리 · 힘차게 외치는'),('n4-34540','새 목소리 · 열혈 용사'),('n1-34510','새 목소리 · 우렁찬 히어로')]),
('마왕 벨모르트','act2-bel','솔직히 말씀드리죠. 전 이제 이 세계에 기대하는 게 없습니다. / 거슬리는군요.',.12,[('r1-35010','고르셨던 목소리 · 경멸하며'),('r3-35032','고르셨던 목소리 · 차갑게 비웃는'),('n4-35541','새 목소리 · 땅을 울리는 저음'),('n3-35531','새 목소리 · 내지르는 악당')]),
('판도라(폭주)','act2-rage','하하하하하하하하하 피의 축제를 벌여주마! / 죽여주마!',0,[('r3-36030','고르셨던 목소리 · 미쳐 날뛰는'),('r3-36031','고르셨던 목소리 · 깔깔대며'),('n2-36520','새 목소리 · 찢어지게 절규'),('n4-36540','새 목소리 · 킬킬대다 폭발')])]
if __name__=='__main__':
    it=[]
    for n,d,t,u,LL in S:
        for i,(b,w) in enumerate(LL,1): it.append((n,f'{i}번',t,(w,f'{i} / {len(LL)}'),PIC[n],make(d,b,u)))
    vid7.build(it,O+'게임 연기 후보 네 명.mp4',gap=.5)
