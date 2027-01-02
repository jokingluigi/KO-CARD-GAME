# 고르신 두 명 전체 대사 마무리
import sys; A=sys.argv[1:]; sys.argv=['x']; exec(open('/tmp/ko/jv2/show19.py').read().split("S=[(")[0]); import brisk as B, numpy as np
FULL='/tmp/ko/full/act/'; os.makedirs(FULL,exist_ok=True); L0=json.load(open('/tmp/ko/feel_lines.json'))
SL=dict(introLineOne='시작 대사 1',introLineTwo='시작 대사 2',ABILITY='고유 능력',SWAP_IN='교대',HELLO='인사',THANKS='감사',WELL_PLAYED='칭찬',SORRY='사과',OOPS='실수',THREATEN='위협',VICTORY='승리',DEFEAT='패배',FINISHER='피니셔 달성',card_summon='헌터 에델바이스 카드 등장',win_a='상대별 승리 1',win_b='상대별 승리 2',win_c='상대별 승리 3',card_retire='헌터 에델바이스 카드 퇴장')
X=dict(win_a='너 생각보다 거물이구나? 그녀석보다 내가 먼저 잡아서 다행이라고.',win_b='저번의 복수다! 으하하하하!',win_c='흠. 이런 녀석한테 다같이 죽어버리다니.....',card_retire='크아아아아악')
C={'cal':('라 칼라베라','act1-cal/s2-31024',.42,(1.6,10.2),(10.2,99)),'ede':('에델바이스','act1-ede/s5-32054',0,(0,6.0),(6.0,99))}
CUT={('cal','introLineTwo','e3'):1.05}   # 긴 웃음은 뒤쪽만 남긴다
def go(k,hand={}):
    n,src,u,a,b=C[k]; P=json.load(open(f'/tmp/ko/full3-{k}.json')); out=[]; line={x['slot']:x['line'] for x in L0[n]}
    for s,T in P.items():
        f=FULL+f'{k}-{s}.mp3'; t=hand.get(s,T[0]); own={'cal':{'introLineOne':a,'ABILITY':b},'ede':{'SWAP_IN':a,'ABILITY':b}}[k].get(s)
        if own and s not in hand:
            y,sr=sf.read(f'/tmp/ko/v7raw/{src}.wav'); y=y if y.ndim==1 else y.mean(1); sf.write('/tmp/own.wav',y[int(own[0]*sr):int(own[1]*sr)],sr); p='/tmp/own.wav'; t='고르신 소리'
        else:
            p=f'/tmp/ko/v7raw/act3-{k}/{s}-{t}.wav'
            if (k,s,t) in CUT: y,sr=sf.read(p); y=y if y.ndim==1 else y.mean(1); sf.write('/tmp/own.wav',y[int(CUT[(k,s,t)]*sr):],sr); p='/tmp/own.wav'
        txt=X.get(s) or line[SL[s]]; r=brisk(p,'/tmp/s21.wav',1.0); rate=len([c for c in txt if '가'<=c<='힣'])/r[1]; tp=1.08 if t=='고르신 소리' else 1.1 if rate<3.6 else 1.08 if rate<5 else 1.03; r=brisk(p,'/tmp/s21.wav',tp)+(tp,round(rate*tp,1)); mix('/tmp/s21.wav',f,u); out.append(dict(slot=SL[s],line=X.get(s) or line[SL[s]],file=f,take=t)); print(k,SL[s],t,r)
    json.dump(out,open(f'/tmp/ko/act-{k}.json','w'),ensure_ascii=False); vid7.build([(n,x['slot'],x['line'],('',f'{i} / {len(out)}'),PIC[n],x['file']) for i,x in enumerate(out,1)],O+f'{n} 전체 대사.mp4',gap=.4)
if __name__=='__main__':
    H={'cal':{},'ede':{}}; [H[a.split(':')[0]].__setitem__(*a.split(':')[1].split('=')) for a in A if ':' in a]
    for k in [a for a in A if ':' not in a]: go(k,H[k])
