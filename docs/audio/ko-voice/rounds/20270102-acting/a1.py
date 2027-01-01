# 게임 대사처럼: 본보기 없이, 대사 중간에 동작·숨·웃음을 끼워 과장되게(로지양이 "맘에 들어"를 받은 방식). 두 대사를 한 번에
import sys; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice/pc'); from make_job import say
CAL=['[gravelly outlaw woman, throat full of dust, rattling undead breath] [hacking raspy laugh] 크하하하! 잘 왔어! [slamming a bottle on the bar] 술 한잔할지! [cocking her revolver, growling] 총 한 발 받을지... 골라! [stomping on a coffin, roaring] 일어나아!!',
'[걸걸하게 가래 끓는 목소리의 여자 무법자, 죽었다 살아난 몸] [쇳소리로 캬캬 웃으며] 크하하! 잘 왔어! [술병을 탕 내려놓고] 술 한잔할지, [총을 철컥 겨누며 으르렁] 총 한 발 받을지 골라! [관을 걷어차며 고함] 일어나!!',
'[growling undead bandit queen, hoarse and savage] [rasping cackle] 하하하! 잘 왔어어! [spits on the floor] 술 한잔할지, [snarling through her teeth] 총 한 발 받을지! 골라! [screaming at the dead] 일어나아아!!',
'[목이 다 쉰 여자 산적, 무덤에서 기어 나온 듯 그르렁거리는 저음] [낄낄대다 기침하며] 크흐흐... 잘 왔어. [이를 드러내고] 술 한잔할지 총 한 발 받을지... [버럭] 골라!! [땅을 쿵 밟으며] 일어나!!',
'[fantasy card game villain, over-the-top theatrical acting, woman with a voice like gravel] [wheezing belly laugh] 하하하하! 잘 왔어! [leaning in, rumbling] 술 한잔할지, 총 한 발 받을지, [barks] 골라! [commanding the dead, thunderous] 일어나!!',
'[whisky-soaked gunslinger woman, creaky dead throat, heavy vocal fry] [dry rattling chuckle] 크크크... 잘 왔어. [drawling, menacing] 술 한잔할지이... [sudden bark] 총 한 발 받을지! 골라! [guttural yell] 일어나!!',
'[monstrous zombie cowgirl, deep guttural growl in every word] [inhuman cackle] 크하하하! 잘 왔어! 술 한잔할지! 총 한 발 받을지! [growls] 골라아! [beastly roar] 일어나!!',
'[만화 더빙, 걸걸한 여자 해골 총잡이, 술에 취한 듯 거칠게] [껄껄껄 호탕하게 웃으며] 하하하! 잘 왔어! [코웃음 치며] 술 한잔할지 총 한 발 받을지 골라! [죽은 자들에게 호통치며] 일어나라고!!']
EDE=['[boisterous muscular huntress in her early thirties, loud brash chest voice] [huge belly laugh] 하하하! [slinging her axe over her shoulder, bragging] 너 같은 사냥감을 다른 녀석한테 양보할 순 없지! [charging in, battle roar] 사냥해 주마!!',
'[서른한 살 상여자 용병, 목청 크고 걸걸하게] [배를 잡고 껄껄 웃으며] 하하하! [도끼를 쿵 내려찍고 신나서] 너 같은 사냥감을, 다른 녀석한테 양보할 순 없지! [달려들며 포효] 사냥해 주마아!!',
'[fantasy card game barbarian woman, over-the-top heroic acting, early thirties] [roaring with laughter] 하! 하하! [shoving her partner aside, cocky] 너 같은 사냥감을 다른 녀석한테 양보할 순 없지! [leaping in, war cry] 사냥해 주마!!',
'[만화 더빙 속 호탕한 여전사, 삼십대 초반] [콧김을 뿜으며 크게 웃고] 하하! [동료를 밀치며 으스대듯] 너 같은 사냥감을 다른 녀석한테 양보할 순 없지! [도끼를 휘두르며 기합] 흐아압! 사냥해 주마!!',
'[swaggering female bounty hunter, husky, grinning wildly] [sharp cocky laugh] 하! [licking her lips, excited] 너 같은 사냥감을 다른 녀석한테... [punching her palm] 양보할 순 없지! [exploding forward, shouting] 사냥해 주마!!',
'[힘이 넘치는 여자 장사, 시원시원한 서른두 살] [호탕한 웃음을 터뜨리며] 으하하하! [가슴을 탕 치고] 너 같은 사냥감을 다른 녀석한테 양보할 순 없지! [땅을 박차며 고함] 사냥해 주마!!',
'[rowdy pirate-captain type woman, thirty-one, powerful raspy voice] [hearty guffaw] 하하하하! [pointing the axe, thrilled] 너 같은 사냥감을, 다른 녀석한테 양보할 순 없지!! [battle cry] 사냥해 주마아!!',
'[거침없는 여자 사냥꾼, 걸걸하고 기세등등하게] [이를 드러내고 웃으며] 하! [으르렁대듯 신나서] 너 같은 사냥감을 다른 녀석한테 양보할 순 없지! [짐승처럼 포효하며] 사냥해 주마!!']
out=[]
for t in range(5):
    for s,L,b in (('cal',CAL,31000),('ede',EDE,32000)):
        for n,x in enumerate(L,1): out.append(say(f'out/act1-{s}/s{n}-{b+n*10+t}.wav',x,b+n*10+t,'none',14))
open('/mnt/user-data/outputs/pc10/rest-106-acting.txt','w').write('\n'.join(out+['end'])+'\n'); print(len(out))
