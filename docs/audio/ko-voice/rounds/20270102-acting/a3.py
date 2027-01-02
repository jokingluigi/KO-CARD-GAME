# 고르신 두 명(둘 다 1번) 대사 전부. 본보기 = 고르신 그 소리(빈틈만 줄인 원본). 대사마다 한국어·영어 연기 대본 둘 × 3번
import sys,re; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice/pc'); sys.path.insert(0,'/tmp/ko/jv2'); from make_job import say; from brisk import brisk
O='/mnt/user-data/outputs/pc10/'
for d,b,v in (('act1-cal','s2-31024','act-cal'),('act1-ede','s5-32054','act-ede')): print(brisk(f'/tmp/ko/v7raw/{d}/{b}.wav',O+v+'.wav',1.0))
CAL=dict(introLineOne=('[쇳소리로 크게 웃으며] 크하하! 잘 왔어! [술병을 탕 내려놓고] 술 한잔할지! [총을 철컥 겨누며 으르렁] 총 한 발 받을지 골라!','[hacking raspy laugh] 하하! 잘 왔어! [slamming a bottle down] 술 한잔할지, [cocking her revolver, growling] 총 한 발 받을지 골라!'),
introLineTwo=('[두 팔 벌려 껄껄대며] 어서 와, 친구! [관뚜껑을 쾅 치며 짓궂게] 관짝은 미리 골라 뒀나?','[rasping cackle] 어서 와, 친구! [slapping a coffin lid, sneering] 관짝은 미리 골라 뒀나?'),
ABILITY=('[관을 걷어차며 죽은 자들에게 고함] 일어나아!!','[stomping the grave, thunderous roar] 일어나!!'),
SWAP_IN=('[침을 퉤 뱉고 걸걸하게] 뭐! [어깨를 으쓱하며 킬킬] 비용은 나중에 받겠어!','[spitting, gruff] 뭐! [raspy chuckle, swaggering] 비용은 나중에 받겠어!'),
HELLO=('[모자를 툭 치며 으스대듯] 내 이름은 굳이 안 물어봐도 돼! [이를 드러내고 웃으며] 현상수배지에 적혀 있으니까!','[tipping her hat, bragging, gravelly] 내 이름은 굳이 안 물어봐도 돼! [wicked grin, chuckling] 현상수배지에 적혀 있으니까!'),
THANKS=('[무릎을 탁 치며 걸걸하게 웃고] 좋아! [선심 쓰듯 낄낄대며] 오늘은 네 관짝 값은 아껴 주마!','[slapping her knee, wheezing laugh] 좋아! [mock generous] 오늘은 네 관짝 값은 아껴 주마!'),
WELL_PLAYED=('[휘파람을 불고 감탄하며 걸걸하게] 살아 있는 놈 중엔, 꽤 쓸 만하군!','[impressed whistle, gravelly] 살아 있는 놈 중엔, 꽤 쓸 만하군! [raspy chuckle]'),
SORRY=('[연기 나는 총을 후 불며] 이런! 손이 좀 빨랐군! [뻔뻔하게 킬킬대며] 미안하게 됐어!','[blowing smoke off the gun] 이런! 손이 좀 빨랐군! [shameless snicker] 미안하게 됐어!'),
OOPS=('[혀를 차며 짜증스럽게] 이거 참! [이를 갈며 으르렁] 예상보다 질긴 놈이군!','[clicking her tongue, irritated] 이거 참! [growling through her teeth] 예상보다 질긴 놈이군!'),
THREATEN=('[총구를 이마에 들이대며 으르렁] 죽으면 끝이라고 생각하지 마! [음산하게 킬킬] 내 동네에선 거기서부터 취직이야!','[pressing the barrel to a forehead, snarling] 죽으면 끝이라고 생각하지 마! [ghoulish cackle] 내 동네에선 거기서부터 취직이야!'),
VICTORY=('[시체를 발로 툭툭 차며 버럭] 자, 일어나! [껄껄 웃으며] 죽었다고 일이 끝난 줄 알았나!','[kicking the corpse, barking] 자, 일어나! [roaring laugh] 죽었다고 일이 끝난 줄 알았나!'),
DEFEAT=('[피를 토하며 분하게 으르렁] 내 무덤에 흙 덮을 생각 마! [무너지며 이를 갈고] 금방 다시 나올 테니까!','[coughing blood, furious] 내 무덤에 흙 덮을 생각 마! [collapsing, snarling] 금방 다시 나올 테니까!'),
FINISHER=('[서쪽 하늘을 보며 음산하게 웃다가] 슬슬! [총을 뽑아 들고 외치며] 석양이 지는군!!','[sinister low laugh] 슬슬! [drawing her guns, roaring] 석양이 지는군!!'))
EDE=dict(introLineOne=('[도끼를 어깨에 척 걸치고 씩 웃으며] 도망칠 거면! [발을 쿵 구르며 으르렁] 지금부터 뛰어!','[slinging her axe, cocky grin] 도망칠 거면, [stomping, growling] 지금부터 뛰어!'),
introLineTwo=('[코를 킁킁대다 신나서] 좋아! 냄새 맡았다! [호탕하게 웃으며] 가자!','[sniffing the air, thrilled] 좋아! 냄새 맡았다! [hearty shout] 가자!!'),
ABILITY=('[도끼를 치켜들고 달려들며 포효] 사냥해 주마아!!','[charging in, savage war cry] 사냥해 주마!!'),
SWAP_IN=('[크게 웃고 동료를 밀치며] 하! [으스대듯] 너 같은 사냥감을 다른 녀석한테 양보할 순 없지!','[sharp cocky laugh] 하! [licking her lips, excited] 너 같은 사냥감을, 다른 녀석한테 양보할 순 없지!'),
HELLO=('[턱을 치켜들고 걸걸하게] 어이! [씩 웃으며] 처음 보네!','[loud and brash] 어이! [grinning] 처음 보네!'),
THANKS=('[등짝을 퍽 치며 껄껄] 좋네! [엄지를 세우고] 이 빚은 나중에 갚아 줄게!','[slapping their back, hearty laugh] 좋네! [cocky] 이 빚은 나중에 갚아 줄게!'),
WELL_PLAYED=('[눈을 빛내며 감탄] 너, 꽤 질긴데? [주먹을 꺾으며 신나서] 이런 놈 좋아해!','[impressed, eyes lighting up] 너, 꽤 질긴데? [cracking her knuckles, delighted] 이런 놈 좋아해!'),
SORRY=('[머리를 긁적이며 멋쩍게 웃고] 미안해! [시원하게] 다음엔 덜 거칠게 할게!','[sheepish loud chuckle] 미안해! [hearty] 다음엔 덜 거칠게 할게!'),
OOPS=('[눈이 커지며] 이런! [콧방귀를 뀌고 능글맞게] 생각보다 머리 좀 쓰는데?','[taken aback] 이런! [snorting, amused] 생각보다 머리 좀 쓰는데?'),
THREATEN=('[도끼날을 쓱 훑으며] 살아서 잡는 게 좋긴 한데! [이를 드러내고 낮게 으르렁] 꼭 그래야 하는 건 아니지!','[running a thumb along the axe blade] 살아서 잡는 게 좋긴 한데, [low menacing growl] 꼭 그래야 하는 건 아니지!'),
VICTORY=('[사냥감을 어깨에 둘러메고 호탕하게 웃으며] 하하! 좋아! 오늘 밥값은 벌었어!','[roaring with laughter] 좋아! [satisfied, loud] 오늘 밥값은 벌었어!'),
DEFEAT=('[무릎을 꿇으며 분해서 이를 갈고] 다음엔! [버럭] 안 놓친다!','[falling to one knee, teeth clenched] 다음엔! [furious shout] 안 놓친다!'),
card_summon=('[앞을 가로막는 것을 베어 버리며 고함] 방해하지 마!!','[swinging the axe, furious roar] 방해하지 마!!'),
win_a=('[쓰러진 상대를 내려다보며 놀라] 너, 생각보다 거물이구나? [껄껄 웃으며] 그 녀석보다 내가 먼저 잡아서 다행이라고!','[surprised, impressed] 너, 생각보다 거물이구나? [hearty laugh] 그 녀석보다 내가 먼저 잡아서 다행이라고!'),
win_b=('[주먹을 치켜들고 통쾌하게] 저번의 복수다! [배를 잡고 폭소] 으하하하하!','[fist in the air, triumphant] 저번의 복수다! [huge belly laugh] 으하하하하!'),
win_c=('[혀를 차며 실망스럽게] 흠! [어이없다는 듯] 이런 녀석한테 다 같이 죽어 버리다니!','[clicking her tongue, disappointed] 흠! [disgusted scoff] 이런 녀석한테 다 같이 죽어 버리다니!'),
card_retire=('[치명상을 입고 처절하게 비명] 크아아아아악!!','[mortally wounded, agonized scream] 크아아아악!!'))
P={'cal':'목이 쉬고 걸걸한 언데드 여자 무법자','ede':'호탕하고 걸걸한 삼십대 초반 상여자'}; PE={'cal':'gravelly undead outlaw woman','ede':'boisterous muscular huntress'}
TXT={'cal':'크하하! 잘 왔어! 술 한잔할지, 총 한 발 받을지 골라! 일어나!!','ede':'하! 너 같은 사냥감을 다른 녀석한테... 양보할 순 없지! 사냥해 주마!!'}
for i,(k,D) in enumerate((('cal',CAL),('ede',EDE))):
    v='act-'+k; out=[f'voice\tvoices/{v}.gguf\trefs/{v}.wav\t{TXT[k]}',f'use\t{v}\tvoices/{v}.gguf']; b=41000+i*2000
    for t in range(3):
        for n,(s,(ko,en)) in enumerate(D.items()):
            out.append(say(f'out/act3-{k}/{s}-k{t+1}.wav',f'[{P[k]}] {ko}',b+n*10+t,v,10)); out.append(say(f'out/act3-{k}/{s}-e{t+1}.wav',f'[{PE[k]}] {en}',b+500+n*10+t,v,10))
    open(O+f'rest-{111+i}-act3-{k}.txt','w').write('\n'.join(out+['end'])+'\n'); print(k,len(D),len(out))
