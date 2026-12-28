/**
 * 일반 공격의 '무기' (2026-12-29, 화면 표시 전용 — 데미지·규칙과 무관).
 * 누가 때려도 같은 주황 불덩이가 터지던 것을, 카드 그림이 실제로 들고 있는 무기에 맞춰 나눈다.
 * 카드 이름으로 정하고, 표에 없는 새 카드는 태그 → 기본(주먹) 순서로 고른다.
 */
export type StrikeKind =
  | 'blade' | 'great' | 'scythe' | 'dagger' | 'moon' | 'claw' | 'clawRed' | 'neon' | 'bite' | 'chain' | 'string'
  | 'spear' | 'arrow' | 'gun' | 'cannon' | 'beam' | 'sling'
  | 'fist' | 'smash' | 'kick' | 'wind' | 'hammer' | 'forge' | 'shield' | 'sweep'
  | 'fire' | 'crimson' | 'firework' | 'ice' | 'crystal' | 'thunder' | 'dark' | 'feather' | 'plume' | 'blood' | 'poison' | 'nature' | 'soul' | 'holy' | 'ink' | 'water'
  | 'card' | 'coin' | 'page' | 'gear' | 'orb' | 'tomato' | 'star' | 'heart' | 'glass';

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
  page: '길드 접수원|루카|헌터 협회장|리브, 지식의 천사',
  gear: '루나|루나(로마니 마피아)|루나 MK.사일런스|블랙 아웃|아비터|관찰자 리베라|강화 근섬유|경량 코어|연쇄 반응기|예비 동력원|재생 조직',
  orb: '금구슬 마스터|도금 구슬마스터|킹 구슬마스터|흑 구슬마스터|무지개 구슬마스터',
  tomato: '나토마토|나토마토(에스페란사)',
  star: '로제타 마담|알바생 브리간다|불록스|스타라',
  heart: '순진하고 무고한 어린아이|마도카와',
  glass: '루나 MK. 카피캣|로드',
};
const BY_NAME = new Map<string, StrikeKind>();
for (const [kind, names] of Object.entries(BY_KIND) as Array<[StrikeKind, string]>) for (const name of names.split('|')) if (name) BY_NAME.set(name, kind);
const BY_TAG: Array<[string, StrikeKind]> = [['솔져', 'gun'], ['언데드', 'bite'], ['천사', 'holy'], ['악마', 'crimson'], ['기계', 'gear'], ['파츠', 'gear'], ['헌터', 'arrow'], ['마피아', 'ink'], ['구슬마스터', 'orb'], ['군주', 'great']];

export function strikeKindOf(card: { name?: string | null; tags?: readonly string[] | null } | null | undefined): StrikeKind {
  const name = card?.name?.trim() ?? '';
  const known = BY_NAME.get(name);
  if (known) return known;
  // 새 모습 카드('이름(무엇)')는 원래 카드의 무기를 물려받는다
  const base = BY_NAME.get(name.replace(/\s*\([^)]*\)\s*$/, ''));
  if (base) return base;
  for (const [tag, kind] of BY_TAG) if (card?.tags?.includes(tag)) return kind;
  return 'fist';
}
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
