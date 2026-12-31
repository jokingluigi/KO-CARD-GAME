import sys,os,json,subprocess,shutil,numpy as np,soundfile as sf
B='/home/claude/ko-claude-dev/docs/audio/ko-voice/'; sys.path.insert(0,B); os.environ['KO_NO_SEX']='1'
from make_voice import polish; from publish import trimmed; from robot import robot
def mp3(p,f,rb=0):
    if rb: robot(p,'/tmp/r1.wav',rb); p='/tmp/r1.wav'
    y,sr=trimmed(p); sf.write('/tmp/r2.wav',y/np.abs(y).max()*.8,sr); polish('/tmp/r2.wav','/tmp/r3.wav'); subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/r3.wav','-af','loudnorm=I=-16:TP=-1.5','-ar','44100','-ac','1','-b:a','128k',f],check=True)
if __name__=='__main__':
    o='/tmp/ko/full/cmp'; os.makedirs(o,exist_ok=True); L=[('여울','위협','내 사람 건드리는 건 별로 안 좋아하거든.','yeoul/THREATEN','yeoul-3-2',0),('블랙마카롱','감사','고맙다! 사내가 받은 은혜를 잊으면 끝장이야.','macaron/THANKS','macaron-1-0',0),('로지양','인사','안녕하세요...? 저 좀 내버려 두실래요....?','rojiyang/HELLO','rojiyang-1-0',0),('판도라','사과','미안… 다음엔 좀 더 얌전히 있을게. 아마도.','pandora/SORRY','pandora-3-1',0),('해설자','큰 타격','방금 건 좀 놀랐는데!','observer/startled_1','observer-3-0',.45),('피 스타 세븐','실수','잠깐, 이건 좀 이상하잖아.','pstar7/OOPS','pstar7-1-1',0)]; ls=[]
    for n,s,t,a,b,r in L: f=f"{o}/{b}.mp3"; mp3(f'/tmp/ko/v7/loose/{b}.wav',f,r); ls.append(dict(slot=f'{n} · {s}',line=t,files=[f'/tmp/ko/full/{a}.mp3',f]))
    F=[x for x in json.load(open('/tmp/ko/full9.json')) if x['name']!='말투 비교']; F.append(dict(name='말투 비교',note='같은 목소리로 말투만 고친 것 · 여섯 캐릭터',cmp=1,lines=ls)); json.dump(F,open('/tmp/ko/full12.json','w'),ensure_ascii=False)
    d='/tmp/ko/v7/joking-r9'; os.makedirs(d,exist_ok=True); M=json.load(open('/tmp/ko/v7/joking-r8/marks.json')); N={}
    for n,k in enumerate(('s11-18111','s31-18310','s44-18441'),1): shutil.copy(f'/tmp/ko/v7/joking-r8/{k}.wav',f'{d}/s{n}-{n}.wav'); N[f's{n}-{n}.wav']=M[k+'.wav']
    json.dump(N,open(d+'/marks.json','w'),ensure_ascii=False); A=json.load(open('/tmp/ko/aud11.json'))
    for w in A:
        if w['slug']=='joking': w['dir']='joking-r9'; w['tone']='하이톤 개그 악당. 촐싹대며 속사포처럼 쏟아 내고 알랑거린다'; w['ask']='하이톤으로 올리고, 끊지 않고 빠르게 말하게 했습니다. 세 개 모두 남자입니다.'
        if w['slug']=='edelweiss': w['fresh']=''; w['ask']='번호를 골라 주시면 새 말투로 전체 대사를 만듭니다.'
    A.sort(key=lambda w:w['slug']!='joking'); json.dump(A,open('/tmp/ko/aud12.json','w'),ensure_ascii=False)
