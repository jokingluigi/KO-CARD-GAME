import sys,json,os,subprocess; sys.path.insert(0,'/tmp/ko/jv2'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice'); import soundfile as sf,librosa; from cut import calm; from gamemix import mix
exec(open('/tmp/ko/jv2/vid15.py').read().split("F=json.load(")[0].replace("'속마음: '+mood",'mood')); PIC=json.load(open('/tmp/ko/pic15.json')); O='/mnt/user-data/outputs/voice/'; C='/tmp/ko/c18/'; os.makedirs(C,exist_ok=True); SX='/home/claude/ko-claude-dev/artifacts/ko-game/public/vendor/ko-mix/'
def make(d,b,u):
    y,sr=sf.read(f'/tmp/ko/v7raw/{d}/{b}.wav'); y=y if y.ndim==1 else y.mean(1); q=librosa.effects.split(y,top_db=42,frame_length=2048,hop_length=256); y=y[max(0,q[0][0]-int(.02*sr)):q[-1][1]+int(.12*sr)]; z=calm(y,sr,.3); sf.write('/tmp/s18.wav',z,sr); f=C+b+'.mp3'; mix('/tmp/s18.wav',f,u); print(b,round(len(y)/sr,1),'→',round(len(z)/sr,1)); return f
def stage(f,out):   # 게임 효과음과 함께
    subprocess.run(['ffmpeg','-v','error','-y','-i',SX+'champion-slam.mp3','-i',f,'-i',SX+'arena-tail.mp3','-filter_complex','[0]volume=.55[a];[1]adelay=420|420,volume=1[b];[2]adelay=120|120,volume=.35[c];[a][b][c]amix=3:normalize=0:duration=longest,alimiter=limit=.95','-ar','44100','-ac','1','-b:a','192k',out],check=True); return out
S=[('라 칼라베라','act1-cal','하하, 잘 왔어. 술 한잔할지 총 한발 받을지 골라. / 일어나!',.42,[('s2-31024','목이 다 쉰 걸걸한 무법자'),('s5-31054','크게 웃어젖히는 두목'),('s8-31084','취한 듯 거친 총잡이'),('s8-31082','높게 내지르는 미친 총잡이')]),
('에델바이스','act1-ede','하! 너같은 사냥감을 다른 녀석한테 양보 할 순 없지. / 사냥해주마!',0,[('s5-32054','낮고 여유 있게 으스대는'),('s8-32084','씩씩하고 단단한'),('s7-32073','크게 웃으며 신난'),('s1-32010','온 힘으로 내지르는')])]
if __name__=='__main__':
    for n,d,t,u,LL in S:
        it=[]; FF=[make(d,b,u) for b,_ in LL]
        for i,((b,w),mp) in enumerate(zip(LL,FF),1): it.append((n,f'{i}번',t.split(' / ')[0] if b=='s5-31054' else t,(w,f'{i} / {len(LL)}'),PIC[n],mp))
        it.append((n,'1번을 게임처럼',t,('게임 효과음을 같이 깔면 이런 느낌','참고용'),PIC[n],stage(FF[0],C+d+'-stage.mp3'))); vid7.build(it,O+f'{n} 게임 연기 후보.mp4')
