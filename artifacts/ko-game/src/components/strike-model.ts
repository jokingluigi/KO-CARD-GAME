import { isAttackWeapon, type AttackWeapon, type TagWeapon } from '@workspace/game-engine/attack-weapon';
import { cardReferenceNameKey } from '@workspace/game-engine/rules';

/**
 * 일반 공격의 '무기' (2026-12-29, 화면 표시 전용 — 데미지·규칙과 무관).
 * 누가 때려도 같은 주황 불덩이가 터지던 것을, 카드 그림이 실제로 들고 있는 무기에 맞춰 나눈다.
 * 정하는 순서: 관리자가 카드에서 고른 무기 → 아래 이름 표 → 태그의 기본 무기 → 이름 속 낱말 → 키워드 → 맨몸(주먹·발차기·몸통)
 * 그래서 새 카드는 이 파일을 고치지 않아도 되고, 바꾸고 싶으면 관리자 화면에서 고르면 된다.
 */
export type StrikeKind = AttackWeapon;

/** 공격하는 카드의 움직임: 돌진 / 휘두르기 / 찌르기 / 내려찍기 / 제자리에서 쏘기 / 제자리에서 주문 */
export type StrikeMotion = 'rush' | 'swing' | 'thrust' | 'slam' | 'shoot' | 'cast';

const BY_KIND: Partial<Record<StrikeKind, string>> = {
  blade: '배은망덕한 용병|초보 모험가|초보 검투사|리온|마로쓰 2세',
  great: '베테랑 모험가|처형관|가람 바르케인|도적왕 브리간다|리온(각성)|아르겐튬 발테리우스|헌터 에델바이스',
  scythe: '카르자엘, 파괴의 천사|프로젝트 P|최후의 조킹루이지(로마니 마피아)|마왕 벨모르트',
  dagger: '닌자|도둑|도적|위험한 트레져 헌터|스타킬러',
  moon: '하녀 판도라',
  claw: '발단|아포스틸|떼껄룩|늑대인간 판도라|고양이|데헌|판도라|에델바이스(본모습)',
  clawRed: '판도라(폭주)|프로젝트 P(탈피)|프로젝트 P(폭주)|하늘을 떨구는 자(각성)|헌터 에델바이스(본모습)',
  neon: '떼껄룩(에스페란사)|레인보우 라이더',
  bite: '좀비|데헌(좀비)|벨로나(좀비)|힐빌',
  chain: '고통 수집가|시체 회수관|사냥개 따까리|사냥개 수장 그나벨',
  string: '고통 연주자|루이나',
  spear: '마을 경비병|작고 조그마한 악마|리제트',
  arrow: '숲의 정찰병|신입 바운티 헌터|잽싼 바운티 헌터|능숙한 바운티 헌터|투잡 뛰는 헌터',
  gun: '라 칼라베라|용병|엘리트 용병|예거|보안관 그레이브|소버린',
  cannon: '지휘관 예거|경량 캐논',
  beam: '다이아몬드 군주 루나(캐논)',
  sling: '허풍쟁이 용병',
  fist: '신입 사이드킥|파일럿 사이드킥|그레이트 챤|도쿵|루브|리버덩크|벨로나|벨로나(로마니 마피아)|보드바|블랙 마카롱|세라핌 블로우|스칼렛 파우더|카스토|하스이|하스이(로마니 마피아)|헬퍼',
  smash: '야만 전사|잠많은 야만 전사|만드릴쿤|프랑켄슈타인 만드릴쿤|피 스타 세븐 & 만드릴쿤|작은 하마|황소할배|RM우디르|디 오리진|피 스타 세븐|플래티넘 구슬마스터|플래티넘 구슬마스터(좀비)',
  kick: '만당|밀크 메이드|사일런스|스카드|카미사토르|카산드라 루',
  wind: '여울|오젠|카산드라',
  hammer: '도적단 간부|묘지 도굴꾼|묘지지기|험악한 도적|로마니 마피아 신입|하늘을 떨구는 자',
  forge: '대장장이',
  shield: '메카 사이드킥|풋내기 방패병|토끼 기사',
  sweep: '뒷정리맨|사막 행상인',
  fire: '화염술사|초보 길잡이|레드 렌지|매드 펌킨|휴먼쿠커',
  crimson: '심문관|위리놈|위리녀',
  firework: '폭죽광',
  ice: '얼어있는 도적왕|루돌프 판도라|산타 로지양',
  crystal: '다이아몬드 군주 루나|다이아몬드 군주 루나(반파)|룬스달라이트 군주 루나',
  thunder: '워썬더|퀘스쳔',
  dark: '광신도|팬텀워커|헬뻑|??? ?? ???|퍼플레인|산타 퍼플레인|매드 사이언티스트 퍼플레인',
  feather: '레이븐|네브라, 어둠의 천사',
  plume: '에델바이스',
  blood: '광기의 헌혈 조무사|MPG|뱀파이어 왕자 MPG|흡혈 기관|마왕 벨모르트(강림)',
  poison: '독버섯 채집꾼|미숙한 연금술사|독세아',
  nature: '드루이드|약초꾼',
  soul: '초보 네크로멘서|오메가 좀비',
  holy: '수녀원장|위마리|위마리(각성)',
  ink: '블랙 마카롱(로마니 마피아)|여울의 보디가드|조킹루이지(로마니 마피아)|로지양',
  water: '씨 몬스터',
  card: '아르카나 조커|조킹루이지|디 어쏘리티 조킹루이지',
  coin: '만신창이 트레져 헌터|알뜰한 트레져 헌터|암시장 상인|여관 주인',
  page: '엄청난 현상수배서|길드 접수원|루카|헌터 협회장|리브, 지식의 천사',
  gear: '루나|루나(로마니 마피아)|루나 MK.사일런스|블랙 아웃|아비터|관찰자 리베라|강화 근섬유|경량 코어|연쇄 반응기|예비 동력원|재생 조직',
  orb: '금구슬 마스터|도금 구슬마스터|킹 구슬마스터|흑 구슬마스터|무지개 구슬마스터',
  tomato: '나토마토|나토마토(에스페란사)',
  star: '로제타 마담|알바생 브리간다|불록스|스타라',
  heart: '순진하고 무고한 어린아이|마도카와',
  glass: '루나 MK. 카피캣|로드',
};
const BY_NAME = new Map<string, StrikeKind>();
for (const [kind, names] of Object.entries(BY_KIND) as Array<[StrikeKind, string]>) for (const name of names.split('|')) if (name) BY_NAME.set(name, kind);
/** 띄어쓰기만 고친 이름도 같은 카드로 본다 */
const BY_SPACELESS = new Map([...BY_NAME].map(([name, kind]) => [cardReferenceNameKey(name), kind]));
/** 관리자가 정하지 않은 태그의 처음 값 */
const BY_TAG: Record<string, StrikeKind> = { 솔져: 'gun', 언데드: 'bite', 천사: 'holy', 악마: 'crimson', 기계: 'gear', 파츠: 'gear', 헌터: 'arrow', 마피아: 'ink', 구슬마스터: 'orb', 군주: 'great' };
export const defaultTagWeapon = (tag: string): StrikeKind | null => (Object.hasOwn(BY_TAG, tag) ? BY_TAG[tag]! : null);

/** 관리자 태그 화면에서 정한 기본 무기(서버에서 받은 값) */
let tagWeapons: Record<string, TagWeapon> = {};
export function setTagWeapons(value: unknown) {
  tagWeapons = Object.fromEntries(Object.entries((value ?? {}) as Record<string, TagWeapon>).filter(([, v]) => isAttackWeapon(v?.weapon)));
}

/** 이름 속 낱말 → 무기. 위에서부터 먼저 걸리는 것을 쓴다(긴·분명한 말이 위). 뜻이 겹치기 쉬운 한 글자(불·독·용·검)는 쓰지 않는다. */
const BY_WORD: Array<[StrikeKind, string]> = [
  // 다른 말 속에 숨어 엉뚱하게 걸리는 것 먼저
  ['fist', '사이드킥'], ['blood', '조무사'], ['coin', '바리스타|택배|배달|버스|택시|운전기사'], ['nature', '의병'],
  ['dagger', '암살|닌자|쿠노이치|도적|도둑|소매치기|단검|자객|스파이|첩보|시프|어쌔신|로그'],
  ['scythe', '사신|저승|낫|수확자|데스'],
  ['cannon', '대포|포병|캐논|포격|전차|탱크'],
  ['beam', '레이저|광선|우주|외계|에일리언'],
  ['gun', '총잡이|총사|저격|스나이퍼|건맨|거너|보안관|용병|군인|병장|상병|이병|중사|상사|소대|특공|해병|경찰|형사|카우보이'],
  ['arrow', '궁수|사냥꾼|정찰|레인저|헌터|아처|석궁|양궁|엘프'],
  ['spear', '창병|창기사|창술|경비|파수|근위|랜서|투창|어부'],
  ['shield', '방패|수호|가드|방벽|철벽|문지기|골키퍼'],
  ['great', '대검|처형|기사단장|장군|성기사|팔라딘|버서커|광전사'],
  ['blade', '검사|검객|검투|검술|검성|무사|사무라이|기사|칼잡이|소드|모험가|펜싱|요리사|셰프|주방'],
  ['hammer', '망치|해머|광부|인부|건설|목수|철거|몽둥이|야구|타자|도굴|묘지|산적|깡패|건달|조폭'],
  ['forge', '대장장이|대장간|용접|철공'],
  ['chain', '사슬|체인|간수|교도|죄수|노예'],
  ['string', '연주|악사|기타|바이올|첼로|하프|음악|가수|인형술|마리오네트|거미'],
  ['blood', '흡혈|뱀파이어|드라큘라|헌혈|간호|의사|외과'],
  ['bite', '좀비|상어|악어|식인|구울|뱀|파충|이빨'],
  ['claw', '고양이|호랑이|늑대|표범|사자|야수|짐승|발톱|여우|너구리|매의|독수리|라이칸|울프|타이거|캣'],
  ['firework', '폭죽|폭탄|폭파|다이너|불꽃놀이|축제'],
  ['fire', '화염|불꽃|방화|용암|화산|화룡|드래곤|파이어|플레임|소방|마그마|불사조|피닉스'],
  ['ice', '얼음|빙하|서리|눈사람|설인|설녀|북극|펭귄|프로스트|아이스|스키|산타|루돌프|겨울'],
  ['crystal', '수정|크리스탈|다이아|보석|루비|사파이어'],
  ['thunder', '번개|천둥|전기|썬더|벼락|라이트닝|볼트'],
  ['holy', '천사|성직|수녀|신부|사제|교황|성녀|무당|빛의|신관'],
  ['crimson', '악마|마왕|심문|지옥|데빌'],
  ['dark', '어둠|그림자|저주|마녀|흑마|광신|암흑|다크|섀도|퍼플'],
  ['soul', '유령|영혼|귀신|망령|네크로|강령|원혼|고스트'],
  ['poison', '독버섯|독침|맹독|독극|버섯|연금술|약사|해골|바이러스|역병|전갈'],
  ['nature', '숲의|나무|약초|정원|농부|농사|꽃|드루이드|식물|선인장|요정'],
  ['water', '바다|해적|선원|선장|인어|파도|수영|심해|잠수|물의|문어|오징어'],
  ['wind', '바람|태풍|돌풍|폭풍|윈드|스톰|무술|도사|사범|쿵푸'],
  ['kick', '태권|무에타이|발차기|축구|킥|발레|댄서|무용|메이드|토끼|캥거루|말괄량'],
  ['sweep', '청소|빗자루|환경미화|하인|집사|뒷정리'],
  ['gear', '로봇|기계|사이보그|엔지니어|정비|발명|안드로이드|드론|메카|공장'],
  ['page', '학자|교수|사서|선생|작가|기자|접수|변호사|판사|서기|도서|지식|비서|회장'],
  ['card', '조커|도박|딜러|타짜|마술|트럼프|광대|피에로|서커스'],
  ['coin', '상인|부자|은행|황금|재벌|사장|주인|경리|회계|보물|트레져|점원|편의점'],
  ['orb', '구슬|점술|예언|주술사|마법사|마도사|위저드'],
  ['star', '아이돌|슈퍼스타|연예|배우|모델|마담|치어'],
  ['heart', '사랑|하트|큐피드|어린|아이|소녀|꼬마|신부님|연인'],
  ['glass', '거울|유리|환영|카피'],
  ['ink', '화가|먹물|잉크|마피아|보스|야쿠자|서예'],
  ['tomato', '토마토|채소|야채|과일'],
  ['smash', '거인|자이언트|고릴라|코끼리|하마|황소|골렘|트롤|오크|야만|뚱|돼지|스모|몬스|괴수|베어|곰돌|곰'],
  ['fist', '복서|권투|격투|챔피언|레슬러|파이터|헬퍼|관장|코치'],
  // 아주 흔한 말은 맨 뒤
  ['great', '영웅|황제|왕'],
];
const WORDS = BY_WORD.map(([kind, words]) => [kind, words.split('|').filter(Boolean).sort((a, b) => b.length - a.length)] as const);
const BY_KEYWORD: Array<[string, StrikeKind, string]> = [['LIFESTEAL', 'blood', '흡혈'], ['SURPRISE', 'dagger', '기습'], ['MULTI_STRIKE', 'claw', '연타'], ['DEFENSE', 'shield', '방어'], ['TAUNT', 'shield', '도발'], ['RUSH', 'kick', '러쉬']];

export type StrikeCard = { name?: string | null; tags?: readonly string[] | null; attackWeapon?: string | null; keywords?: readonly string[] | null; attack?: number | null };
/** 어떤 무기로, 왜 그렇게 정했는지(관리자 화면에서 보여 준다) */
export type StrikeChoice = { kind: StrikeKind; from: 'chosen' | 'name' | 'tag' | 'word' | 'keyword' | 'body'; hint?: string };

/** 이름 속 낱말로 짐작 */
export function guessByWord(name: string): { kind: StrikeKind; word: string } | null {
  for (const [kind, words] of WORDS) for (const word of words) if (name.includes(word)) return { kind, word };
  return null;
}
export function strikeChoice(card: StrikeCard | null | undefined): StrikeChoice {
  if (isAttackWeapon(card?.attackWeapon)) return { kind: card.attackWeapon, from: 'chosen' };
  const name = card?.name?.trim() ?? '';
  // 새 모습 카드('이름(무엇)')는 원래 카드의 무기를 물려받는다
  const known = BY_SPACELESS.get(cardReferenceNameKey(name)) ?? BY_SPACELESS.get(cardReferenceNameKey(name.replace(/\s*\([^)]*\)\s*$/, '')));
  if (known) return { kind: known, from: 'name' };
  const tags = (card?.tags ?? []).map((tag) => tag.trim());
  // 태그가 여러 개면: 우선순위가 높은 것 → 관리자가 정한 것 → 처음 값 → 카드에 붙은 순서
  const ranked = tags.flatMap((tag, i) => {
    const mine = Object.hasOwn(tagWeapons, tag) ? tagWeapons[tag] : undefined, kind = mine?.weapon ?? defaultTagWeapon(tag);
    return kind ? [{ tag, kind, rank: (mine?.priority ?? 0) * 100 + (mine ? 50 : 0) - i }] : [];
  }).sort((a, b) => b.rank - a.rank);
  if (ranked[0]) return { kind: ranked[0].kind, from: 'tag', hint: ranked[0].tag };
  const word = guessByWord(name);
  if (word) return { kind: word.kind, from: 'word', hint: word.word };
  for (const [keyword, kind, label] of BY_KEYWORD) if (card?.keywords?.includes(keyword)) return { kind, from: 'keyword', hint: label };
  // 아무 단서도 없으면 레슬러답게 맨몸으로. 힘센 카드는 몸통, 나머지는 이름마다 주먹·발차기를 고정으로 나눈다
  if ((card?.attack ?? 0) >= 5) return { kind: 'smash', from: 'body' };
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return { kind: name && hash % 3 === 0 ? 'kick' : 'fist', from: 'body' };
}
export const strikeKindOf = (card: StrikeCard | null | undefined): StrikeKind => strikeChoice(card).kind;
export const namedStrikes = () => [...BY_NAME.keys()];

const MOTION: Partial<Record<StrikeKind, StrikeMotion>> = {
  blade: 'swing', great: 'swing', scythe: 'swing', dagger: 'swing', moon: 'swing', claw: 'swing', clawRed: 'swing', neon: 'swing', chain: 'swing', sweep: 'swing', feather: 'swing', plume: 'swing', kick: 'swing',
  spear: 'thrust', wind: 'thrust', blood: 'thrust', gear: 'thrust',
  smash: 'slam', hammer: 'slam', forge: 'slam', crystal: 'slam', tomato: 'slam',
  arrow: 'shoot', gun: 'shoot', cannon: 'shoot', beam: 'shoot', sling: 'shoot', card: 'shoot', coin: 'shoot', orb: 'shoot', page: 'shoot', star: 'shoot',
  fire: 'cast', crimson: 'cast', firework: 'cast', ice: 'cast', thunder: 'cast', dark: 'cast', poison: 'cast', nature: 'cast', soul: 'cast', holy: 'cast', ink: 'cast', water: 'cast', heart: 'cast', glass: 'cast', string: 'cast',
};
export const strikeMotionOf = (kind: StrikeKind): StrikeMotion => MOTION[kind] ?? 'rush';
/** 날아가는 것이 맞기까지 걸리는 시간(ms). 0이면 몸으로 부딪친다 */
export const strikeFlight = (kind: StrikeKind) => { const m = strikeMotionOf(kind); return kind === 'thunder' || kind === 'string' || kind === 'holy' ? 0 : kind === 'gun' || kind === 'beam' ? 70 : m === 'shoot' ? 120 : m === 'cast' ? 170 : 0; };

type Timeline = { duration: number; impact: number; release: number };
/**
 * 무기별 공격 카드 움직임. 맞는 시각(impact)과 전체 길이는 예전과 똑같고, 그 사이 자세만 다르다.
 * dx,dy 는 원래 부딪히는 자리까지의 거리.
 */
export function strikeFrames(motion: StrikeMotion, dx: number, dy: number, t: Timeline, attack = 3): Keyframe[] {
  const d = t.duration, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const w = Math.min(1.5, .65 + Math.max(0, attack) * .07);
  const side = dx > len * .2 ? 1 : dx < -len * .2 ? -1 : dy < 0 ? 1 : -1;
  const pose = (x: number, y: number, s: number, r = 0) => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(3)}) rotate(${r.toFixed(1)}deg)`;
  const lift = Math.max(t.impact * .45, t.impact - 115), after = (k: number) => Math.min(1, (t.release + (d - t.release) * k) / d);
  const head: Keyframe[] = [{ offset: 0, opacity: 0, transform: pose(0, 0, 1) }, { offset: .04, opacity: 1, transform: pose(0, 0, 1.03), easing: 'cubic-bezier(.15,.85,.3,1)' }];
  const home: Keyframe = { offset: 1, opacity: 1, transform: pose(0, 0, 1) };
  const back = Math.min(30, len * .08 * w);
  if (motion === 'shoot' || motion === 'cast') {
    // 제자리에서 살짝 나와 겨누고(차오르고), 쏘는 순간 뒤로 튕긴다. 카드가 상대에게 닿지 않는다
    const reach = motion === 'shoot' ? Math.min(34, len * .16) : Math.min(24, len * .1), kick = (motion === 'shoot' ? 20 : 8) * w;
    const fire = Math.max(t.impact * .5, t.impact - (motion === 'shoot' ? 120 : 170));
    return [...head,
      { offset: fire / d, transform: pose(ux * reach, uy * reach - (motion === 'cast' ? 10 : 0), motion === 'cast' ? 1.12 : 1.07, motion === 'cast' ? 0 : -side * 2), easing: 'cubic-bezier(.1,.9,.3,1)' },
      { offset: Math.min(.98, (fire + 55) / d), transform: pose(ux * (reach - kick), uy * (reach - kick), motion === 'cast' ? 1.16 : 1.05, motion === 'cast' ? 0 : side * 5 * w), easing: 'ease-out' },
      { offset: Math.max(Math.min(.985, (fire + 60) / d), t.release / d), transform: pose(ux * reach * .3, uy * reach * .3, 1.05, side * 1.5), easing: 'ease-in-out' },
      home];
  }
  const out: Keyframe[] = [...head];
  if (motion === 'swing') {
    const r0 = -side * (15 + 5 * w), r1 = side * (11 + 4 * w);
    out.push({ offset: lift / d, transform: pose(-ux * back - side * 10, -uy * back - 8, 1.12 + .03 * w, r0), easing: 'cubic-bezier(.75,0,1,.6)' });
    out.push({ offset: t.impact / d, transform: pose(dx, dy, 1.08, r1 * .55), easing: 'linear' });
    out.push({ offset: t.release / d, transform: pose(dx + side * 3, dy, 1.08, r1 * .7), easing: 'cubic-bezier(.16,1,.3,1)' });
    out.push({ offset: after(.22), transform: pose(dx * .86 + side * 14, dy * .86, 1.05, r1), easing: 'cubic-bezier(.3,.1,.25,1)' });
  } else if (motion === 'thrust') {
    out.push({ offset: lift / d, transform: pose(-ux * back * 1.7, -uy * back * 1.7, 1.09, -side * 2), easing: 'cubic-bezier(.85,0,1,.5)' });
    out.push({ offset: t.impact / d, transform: pose(dx + ux * 8, dy + uy * 8, 1.05, 0), easing: 'linear' });
    out.push({ offset: t.release / d, transform: pose(dx + ux * 12, dy + uy * 12, 1.05, 0), easing: 'cubic-bezier(.16,1,.3,1)' });
    out.push({ offset: after(.16), transform: pose(dx * .7, dy * .7, 1.03, 0), easing: 'cubic-bezier(.2,.6,.25,1)' });
  } else if (motion === 'slam') {
    // 높이 떠올라 화면 쪽으로 커졌다가 위에서 내려찍는다
    out.push({ offset: lift * .92 / d, transform: pose(dx * .18, dy * .18 - 26 * w, 1.24 + .05 * w, -side * 7), easing: 'cubic-bezier(.8,0,1,.55)' });
    out.push({ offset: t.impact / d, transform: pose(dx, dy, 1.02, side * 2), easing: 'linear' });
    out.push({ offset: t.release / d, transform: pose(dx, dy, 1.02, side * 2), easing: 'cubic-bezier(.16,1,.3,1)' });
    out.push({ offset: after(.2), transform: pose(dx * .88, dy * .88 - 8, 1.07, -side * 2), easing: 'cubic-bezier(.12,.65,.25,1)' });
  } else {
    const tilt = Math.max(-8, Math.min(8, dx / 70 || (dy < 0 ? -2 : 2))) * Math.min(1.2, w);
    out.push({ offset: lift / d, transform: pose(-ux * back, -uy * back - 8, 1.1 + .03 * w, -tilt), easing: 'cubic-bezier(.75,0,1,.6)' });
    out.push({ offset: t.impact / d, transform: pose(dx, dy, 1.06, tilt * .3), easing: 'linear' });
    out.push({ offset: t.release / d, transform: pose(dx, dy, 1.06, tilt * .3), easing: 'cubic-bezier(.16,1,.3,1)' });
    out.push({ offset: after(.18), transform: pose(dx * .84, dy * .84, 1.035, -tilt * .22), easing: 'cubic-bezier(.12,.65,.25,1)' });
  }
  out.push({ offset: after(.8), transform: pose(-dx * .015, -dy * .015, 1.005), easing: 'ease-out' }, home);
  return out;
}

/** 방금 이 카드를 때린 무기(리타이어 연출이 읽는다): 칼에 맞았으면 두 동강, 불에 맞았으면 타서 사라진다 */
const lastStrike = new Map<string, { kind: StrikeKind; dx: number; dy: number; damage: number; at: number }>();
export function noteStrike(targetId: string | undefined, kind: StrikeKind, dx: number, dy: number, damage: number, now = Date.now()) {
  if (!targetId) return;
  lastStrike.set(targetId, { kind, dx, dy, damage, at: now });
  if (lastStrike.size > 24) lastStrike.delete(lastStrike.keys().next().value!);
}
export function strikeOn(targetId: string | undefined, now = Date.now()) {
  const hit = targetId ? lastStrike.get(targetId) : undefined;
  return hit && now - hit.at < 4000 ? hit : null;
}
export type BreakStyle = 'cut' | 'burn' | 'knock' | 'shatter' | 'dissolve';
export function breakStyleOf(kind: StrikeKind): { style: BreakStyle; tone: 'ember' | 'violet' | 'crimson' | 'green' | 'ice' | 'gold' | 'ink' } {
  switch (kind) {
    case 'blade': case 'great': case 'dagger': case 'moon': case 'plume': case 'string': case 'page': case 'card': return { style: 'cut', tone: 'gold' };
    case 'scythe': case 'claw': case 'clawRed': case 'chain': return { style: 'cut', tone: 'crimson' };
    case 'neon': case 'feather': return { style: 'cut', tone: 'violet' };
    case 'fire': case 'forge': case 'firework': case 'cannon': case 'thunder': return { style: 'burn', tone: 'ember' };
    case 'crimson': case 'blood': return { style: 'burn', tone: 'crimson' };
    case 'dark': return { style: 'burn', tone: 'violet' };
    case 'poison': case 'soul': case 'nature': case 'bite': return { style: 'burn', tone: 'green' };
    case 'holy': return { style: 'burn', tone: 'gold' };
    case 'ink': return { style: 'burn', tone: 'ink' };
    case 'ice': case 'crystal': case 'beam': case 'glass': case 'water': return { style: 'shatter', tone: 'ice' };
    default: return { style: 'knock', tone: 'ember' };
  }
}
