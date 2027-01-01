# 에델바이스 둘째 판: 지시는 맨 앞 한 번만(그쪽이 더 자연스러웠다), 웃음이 많은 호탕함으로
import sys; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice/pc'); from make_job import say
WHO=['호탕하게 잘 웃는 서른두 살 여자 용병, 낮고 시원한 목소리, 신나서 친구한테 말하듯','hearty laughing warrior woman, 32 years old, low warm voice, having a great time','통 크고 화통한 삼십대 초반 언니, 껄껄 웃으면서 농담하듯','boisterous female mercenary in her early thirties, low husky voice, amused and cocky','상여자 현상금 사냥꾼, 서른한 살, 굵고 시원한 목소리로 껄껄대며','big-hearted tough woman in her early thirties, deep chest laugh, playful bragging']
T='하! 너 같은 사냥감을 다른 녀석한테 양보할 순 없지! 어이, 처음 보네? 너 꽤 질긴데? 이런 놈 좋아해! 좋아! 오늘 밥값은 벌었어!'
out=[say(f'out/edel-e2/s{n}-{23000+n*10+t}.wav',f'[{w}] {T}',23000+n*10+t,'none',18) for t in range(4) for n,w in enumerate(WHO,1)]
open('/mnt/user-data/outputs/pc10/rest-105-edel-session2.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out))
