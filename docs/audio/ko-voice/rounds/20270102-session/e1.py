# 에델바이스: 호탕한 상여자, 30대 초반. 한 줄씩 흉내 내지 않고, 본보기 없이 여러 대사를 이어서 한 번에 연기시킨다
import sys; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice/pc'); from make_job import say
WHO=['서른한 살 여자 용병, 호탕하고 시원시원한 상여자, 배에서 나오는 탄탄한 목소리',
'woman in her early thirties, bold hearty tough tomboy, strong chest voice, loud easy laugh',
'털털하고 화통한 삼십대 초반 큰언니, 친구한테 말하듯 거침없이',
'confident female bounty hunter, 32 years old, rich low-mid voice, swaggering and laughing',
'기세 좋은 여자 산적 두목, 삼십대 초반, 걸걸하고 화통하게',
'brash charismatic female brawler, warm husky alto, joking with a buddy at a bar',
'술집에서 떠들듯 목청 크고 털털한 삼십대 여자',
'rowdy warrior woman in her early thirties, full-bodied voice, big belly laugh',
'거침없는 여자 사냥꾼, 낮고 단단한 목소리로 호탕하게',
'fearless big-sister adventurer, thirty, powerful open voice, hearty and warm',
'만화 더빙 속 호탕한 여전사, 삼십대 초반, 능청스럽고 시원하게',
'Korean animation dub, hearty warrior woman in her early thirties, full of swagger']
K=['하! 너 같은 사냥감을 다른 녀석한테 양보할 순 없지!','어이, 처음 보네?','너 꽤 질긴데? 이런 놈 좋아해!','좋아! 오늘 밥값은 벌었어!']
CK=['크게 웃어젖히며','씩 웃으며 툭 던지듯','감탄하며 신나서','껄껄 웃으며']; CE=['big hearty laugh','grinning, casual','impressed, excited','laughing out loud']
out=[]
for n,w in enumerate(WHO,1):
    ko='가'<=w[0]<='힣' or w[0] in '서털기술거만'; C=CK if ko else CE
    for t in range(3):
        x=f'[{w}] '+(' '.join(K) if t==2 else ' '.join(f'[{c}] {k}' for c,k in zip(C,K))); out.append(say(f'out/edel-e1/s{n}-{21000+n*10+t}.wav',x,21000+n*10+t,'none',22))
open('/mnt/user-data/outputs/pc10/rest-103-edel-session.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out)); print(out[0]); print(out[5])
