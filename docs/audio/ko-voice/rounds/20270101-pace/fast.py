# 말이 느리고 또박또박한 대사 고치기: 같은 캐릭터가 그 감정으로 말한 소리를 빠르게 당겨 본보기로 쓴다(지시문으로는 빠르기가 안 바뀐다)
import sys,re,json,os,subprocess,numpy as np; sys.path.insert(0,'/tmp/ko/jv2'); sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice')
A=sys.argv; sys.argv=['x']; from feelrank import Q,M,hit; sys.argv=A; from feel_job import table,script,say
O='/mnt/user-data/outputs/pc10/'; F='/tmp/ko/v7/feel/'; T={l['key']:l for l in table()}; EN={'화':'anger','기쁨':'joy','슬픔':'sad','놀람':'wow','두려움':'fear','싫음':'disgust','무덤덤':'calm'}; refs={}; FH=json.load(open('/tmp/ko/finhit.json'))
def best(slug,w,no=None):
    R=[]
    for t in M:
        k=t.rsplit('-',1)[0]
        if k not in T or T[k]['slug']!=slug or t not in Q or '늑대' in T[k]['text'] or 'card-wolf' in k or k==no: continue
        q,m=Q[t],M[t]
        if q['feel'][w]<.7 or not 1.8<q['sec']<7 or m['cer']>.12 or re.search('하{3,}|[A-Za-z]',T[k]['text']): continue
        if t in FH and FH[t][w]<.5: continue
        R.append((q['feel'][w]-max(0,q['dip']-11)*.08-q['pauses']*.12+min(q['rate'],6.5)*.4+min(4,q['sec'])*.06,t))
    return max(R) if R else None
def ref(slug,w,speed,no=None):
    """speed: 본보기를 1초에 몇 글자로 당길지"""
    b=best(slug,w,no)
    if not b: return None
    t=b[1]; v=f'fast{int(speed*10)}-{slug}-{EN[w]}'
    if v in refs: return v
    x=min(1.5,max(1,speed/Q[t]['rate'])); subprocess.run(['ffmpeg','-v','error','-y','-i',F+t,'-af',f'rubberband=tempo={x:.3f}:formant=preserved:pitchq=quality','-ar','44100',O+v+'.wav'],check=True); refs[v]=(t,round(x,2),T[t.rsplit('-',1)[0]]['text']); return v
def smooth(t): return re.sub(r'\s+',' ',re.sub(r'[.,…]+(?=\s*\S)',' ',t)).strip()   # 마침표·쉼표를 빼서 한 숨에
def cue(l,way):
    f=dict(화='angry, yelling',기쁨='happy, excited, laughing',슬픔='sad, tearful',놀람='surprised, startled',두려움='scared, panicking',싫음='annoyed, disgusted',무덤덤='casual')[next((w for w in l['want'] if w!='무덤덤'),l['want'][0])]
    return script(l,'k') if way=='A' else f"[{f}, talking fast, blurting it out] {smooth(l['text'])}"
def rows(keys,speeds,takes,seed,tag,want={}):
    out=[]; by={}
    for k in keys:
        for s in speeds:
            l=T[k]; ws=want.get(k) or [w for w in l['want'] if w!='무덤덤'] or l['want']; v=next((x for x in (ref(l['slug'],w,s,k) for w in ws+['기쁨','화','놀람']) if x),None); by.setdefault(v,[]).append((k,s))
    for v,ks in by.items():
        out.append(f'voice\tvoices/{v}.gguf\trefs/{v}.wav\t{refs[v][2]}'); out.append(f'use\t{v}\tvoices/{v}.gguf')
        for k,s in ks:
            for way in 'AB':
                for n in range(takes): out.append(say(f"out/feel/{k}-{tag}{way}{int(s)}{n+1}.wav",cue(T[k],way),seed+len(out),v,11))
    return out
