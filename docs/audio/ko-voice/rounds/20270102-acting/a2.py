# 둘째 묶음 네 명. 고르신 목소리를 본보기로 준 것(r)과 본보기 없이 연기만 시킨 것(n)을 같이 만들어 힘이 더 실린 쪽을 쓴다
import sys; sys.path.insert(0,'/home/claude/ko-claude-dev/docs/audio/ko-voice/pc'); from make_job import say
W={'maca':('boss-b',['[old mafia boss, deep gravelly voice, furious] [slamming the table] 내 가족을 건드렸으면! [snarling] 살아서 돌아갈 생각 따윈 하지 마라! [cracking his knuckles, growling] 버릇을 좀 고쳐 주지!',
'[걸걸한 마흔여덟 살 마피아 두목] [책상을 쾅 내리치며] 내 가족을 건드렸으면! [이를 갈며] 살아서 돌아갈 생각 따윈 하지 마라! [소매를 걷어붙이며 으르렁] 버릇을 좀 고쳐 주지!',
'[fantasy card game mob boss, over-the-top theatrical acting, deep gravel voice man] [throwing his cigar, barking] 내 가족을 건드렸으면, 살아서 돌아갈 생각 따윈 하지 마라! [dark chuckle] 버릇을 좀 고쳐 주지!',
'[만화 더빙 속 험악한 조폭 두목, 굵은 남자 목소리] [버럭 소리치며] 내 가족을 건드렸으면 살아서 돌아갈 생각 따윈 하지 마라! [주먹을 꺾으며 비웃듯] 버릇을 좀 고쳐 주지!']),
'nato':('natomato-s1-911-a',['[heroic superhero man, booming confident voice] [landing with a thud] 두려워하지 마! [thumping his chest] 내가 여기 있으니까! [charging his finishing move, screaming] 라 토마티나아!!',
'[열혈 남자 히어로, 우렁찬 목소리] [망토를 휘날리며 뛰어들어] 두려워하지 마! [가슴을 탕 치며] 내가 여기 있으니까! [온 힘을 다해 필살기를 외치며] 라 토마티나!!',
'[fantasy card game hero, over-the-top theatrical acting, powerful young man] [bursting through the wall] 두려워하지 마! 내가 여기 있으니까! [battle roar] 라 토마티나!!',
'[만화 더빙 속 정의의 용사, 힘찬 남자 목소리] [아이를 막아서며] 두려워하지 마! [당당하게 웃으며] 내가 여기 있으니까! [기합을 넣고 폭발하듯] 하아압! 라 토마티나!!']),
'bel':('belmort-s5-950-a',['[ancient demon king, rumbling bass voice, aristocratic contempt] [bitter scoff] 솔직히 말씀드리죠. [voice rising like thunder] 전 이제, 이 세계에 기대하는 게 없습니다! [crushing a skull in his fist, hissing] 거슬리는군요!',
'[지친 마왕, 땅을 울리는 낮은 남자 목소리] [코웃음 치며] 솔직히 말씀드리죠. [경멸이 끓어오르며] 전 이제 이 세계에 기대하는 게 없습니다! [손아귀로 짓이기며 으르렁] 거슬리는군요!',
'[fantasy card game demon lord, over-the-top theatrical villain acting, deep resonant man] [cold mocking laugh] 솔직히 말씀드리죠. 전 이제 이 세계에 기대하는 게 없습니다! [roaring with disgust] 거슬리는군요!',
'[만화 더빙 속 마왕, 굵고 위압적인 남자 목소리] [왕좌에서 일어서며] 솔직히 말씀드리죠. [서서히 분노하며] 전 이제, 이 세계에 기대하는 게 없습니다. [내리찍듯 호통] 거슬리는군요!']),
'rage':('pandora-rage-s4-940-a',['[berserk insane girl, voice shredding, bloodthirsty] [maniacal laughter] 하하하하하! [ecstatic screaming] 피의 축제를 벌여 주마! [lunging at the throat, shrieking] 죽여 주마!!',
'[폭주한 미친 소녀, 목이 찢어질 듯] [미친 듯이 깔깔 웃으며] 하하하하! [황홀하게 소리치며] 피의 축제를 벌여 주마! [달려들며 절규] 죽여 주마!!',
'[fantasy card game berserker girl, over-the-top theatrical acting] [unhinged cackle] 하하하! 피의 축제를 벌여 주마! [feral roar] 죽여 주마아!!',
'[만화 더빙 속 광기 어린 여자아이, 거칠게 쉰 목소리] [킬킬대다 폭소를 터뜨리며] 크하하하! 피의 축제를 벌여 주마! [짐승처럼 포효하며] 죽여 주마!!'])}
for i,(k,(v,L)) in enumerate(W.items()):
    out=[]; b=33000+i*1000
    for t in range(3):
        if t==0: out.append(f'use\t{v}\tvoices/{v}.gguf')
        for n,x in enumerate(L,1):
            out.append(say(f'out/act2-{k}/r{n}-{b+n*10+t}.wav',x,b+n*10+t,v,12))
            if t<2: out.append(say(f'out/act2-{k}/n{n}-{b+500+n*10+t}.wav',x,b+500+n*10+t,'none',12))
    open(f'/mnt/user-data/outputs/pc10/rest-{107+i}-act2-{k}.txt','w').write('\n'.join(out+['end'])+'\n'); print(k,len(out))
