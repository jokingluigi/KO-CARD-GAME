# 다른 캐릭터로도 '이어서 한 번에 연기'가 나은지 보는 시험: 로지양·라 칼라베라 네 줄씩
import sys; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice/pc'); from make_job import say
J={'rojiyang':('rojiyang-s4-940-b','겁 많고 찌질한 스무 살 여자, 울먹이며 횡설수설',[('겁에 질려 떨면서','전 여기 있으면 안 될 거 같은데요?!'),('눈치 보며','안녕하세요? 저 좀 내버려 두실래요?'),('울 듯이 기뻐하며','진짜 진짜 고마워요! 진짜로!'),('당황해서','내가 지금 뭐 하는 거지? 미안해요!')]),
'calavera':('calavera-s7-971-a','능글맞은 묘지기 총잡이, 여유롭게 낄낄대며 말하듯이',[('껄껄 웃으며','하하, 잘 왔어. 술 한잔할지 총 한 발 받을지 골라.'),('낮게 으르듯','죽으면 끝이라고 생각하지 마. 내 동네에선 거기서부터 취직이야.'),('감탄하며','살아 있는 놈 중엔 꽤 쓸 만하군.'),('이를 갈며 웃고','내 무덤에 흙 덮을 생각 마. 금방 다시 나올 테니까.')])}
out=[]
for i,(s,(v,w,L)) in enumerate(J.items()):
    out.append(f'use\t{v}\tvoices/{v}.gguf')
    for t in range(6):
        x=f'[{w}] '+(' '.join(b for _,b in L) if t%3==2 else ' '.join(f'[{a}] {b}' for a,b in L)); out.append(say(f'out/session/{s}-{22000+i*100+t}.wav',x,22000+i*100+t,v,26))
open('/mnt/user-data/outputs/pc10/rest-104-session-try.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out))
