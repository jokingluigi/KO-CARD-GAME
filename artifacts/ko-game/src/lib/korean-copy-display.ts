/**
 * 화면 표시 전용 맞춤법·띄어쓰기 교정 (2026-11-30 전체 텍스트 검사 결과).
 * 운영 DB의 카드·챔피언 글은 그대로 두고, 게이머에게 보여 줄 때만 고친다.
 * 효과 해석(published-cards, 엔진의 rulesText 검사)은 항상 원래 글을 쓰므로 효과가 바뀌지 않는다.
 * 모든 규칙은 두 번 적용해도 결과가 같다(이미 고친 글은 다시 바뀌지 않음).
 */
type Rule = readonly [RegExp | string, string];

/** 카드 효과 글·챔피언 능력 글·소개 글·대사에 공통으로 쓰는 규칙 */
const COMMON: readonly Rule[] = [
  ["빼았", "빼앗"],
  [/(?<!째)깍(?!두기)/g, "깎"], // 깍두기는 맞는 말
  [/(?<![가-힣])(한|두|세|네)(장|번|방|발)(?=[을를의에이은도씩만 .,!?)~]|$)/g, "$1 $2"],
  [/(?<![가-힣])(매|한|이번|다음)턴/g, "$1 턴"],
  [/(\d)(데미지)/g, "$1 $2"],
  [/(때) 마다/g, "$1마다"],
  [/(리타이어|감소|파괴|소환|생성|교체|공격|보유|인도|해결|사냥|용서|접근|행방불명|배신|멸족|각오) (시키|시킨|시킬|시킵|할|될|된|하기|당한|당했|되었|했)/g, "$1$2"],
  ["맨위", "맨 위"],
  [/(카드|지방|선수|마스터들)중(?![가-힣])/g, "$1 중"],
  ["+1/+1를", "+1/+1을"],
  ["+2/+2을", "+2/+2를"],
  [/(\d) 씩/g, "$1씩"],
  ["반 만큼", "반만큼"],
  ["골드 당", "골드당"],
  ["그자리", "그 자리"],
  ["그 곳으로", "그곳으로"],
  [/(한|른)채(?=[로 (])/g, "$1 채"],
  [/(올|없앨|들였을)때/g, "$1 때"],
  [/야(합니다|해요|하니)/g, "야 $1"],
  ["1이하", "1 이하"],
  ["선수카드", "선수 카드"],
  ["KO세계관", "KO 세계관"],
];

/** 문장 끝 마침표 (관리자 도우미는 자체 규칙으로 따로 처리) */
const END_PERIOD: Rule = [/([가-힣])다$/g, "$1다."];

/** 카드·챔피언 효과 글에만 쓰는 규칙 */
const RULES_ONLY: readonly Rule[] = [
  ["데미지를 줍니다 이로 리타이어하는데", "데미지를 줍니다. 이로 리타이어하는 데"],
  ["고유 능력 사용할 때마다", "고유 능력을 사용할 때마다"],
  ["DESTROY합니다", "파괴합니다"],
  ["비용이 -1G 씩 감소", "비용이 1G씩 감소"],
  ["체력을 +1을 부여", "체력 +1을 부여"],
  ["그 카드가 '악마' 태그가 있다면", "그 카드에 '악마' 태그가 있다면"],
  ["상대 선수 카드들을 한정으로", "상대 선수 카드에 한해"],
  ["데미지량", "데미지양"],
  // 2026-11-30 대표 결정: 퍼플레인 준비 조건은 10회, 탈출은 '그냥 손으로 복귀'
  ["데미지를 총 12회 받으세요", "데미지를 총 10회 받으세요"],
  ["선택하여 원래 카드 상태로 내 손으로 되돌립니다", "선택하여 내 손으로 되돌립니다"],
  ["무덤", "묘지"],
  ["넣어야될까봐요", "넣어야 될까 봐요"],
  [/\+1\/\+1 부여$/g, "+1/+1을 부여합니다."],
  ["소환됩니다,", "소환됩니다."],
  END_PERIOD,
];

/** 소개 글(로어)·대사·챔피언 등장 대사에만 쓰는 규칙 */
const COPY_ONLY: readonly Rule[] = [
  ["그럴수 밖에", "그럴 수밖에"],
  ["것 이라고", "것이라고"],
  ["될려고", "되려고"],
  ["막을려는", "막으려는"],
  ["파괴할려하지만", "파괴하려 하지만"],
  ["저신은", "자신은"],
  ["자랄했던", "자랑했던"],
  ["멧집", "맷집"],
  [/(군주|안드로이드|보디가드)로써/g, "$1로서"],
  ["받고싶어", "받고 싶어"],
  [/(었던|랐던|일)거 같/g, "$1 것 같"],
  ["안될거 같", "안 될 것 같"],
  [/(란|느낀|싶었던|했다는|없는)건(?![가-힣])/g, "$1 건"],
  [/(밝혀진|모르는|않는|당한|이라는)게(?![가-힣])/g, "$1 게"],
  [/(하는)거 뿐/g, "$1 것뿐"],
  ["모든걸", "모든 걸"],
  ["너가 ", "네가 "],
  ["적혀있다", "적혀 있다"],
  ["생각하고있긴", "생각하고 있긴"],
  ["인기있던", "인기 있던"],
  ["겁많던", "겁 많던"],
  ["못참아", "못 참아"],
  ["못떼고", "못 떼고"],
  ["눈돌아가", "눈 돌아가"],
  ["잘치지만", "잘 치지만"],
  ["술값벌러", "술값 벌러"],
  ["지키기위해", "지키기 위해"],
  [/(걱정|두려워하지|오지)마(?=[!.?]|$)/g, "$1 마"],
  ["하지마라", "하지 마라"],
  ["생각따윈", "생각 따윈"],
  ["갈테니까", "갈 테니까"],
  ["어디갔을까", "어디 갔을까"],
  ["안심해도 되.", "안심해도 돼."],
  [/안돼(?![요])/g, "안 돼"],
  ["이럴수가", "이럴 수가"],
  ["있는 듯 하다", "있는 듯하다"],
  ["선수 였던", "선수였던"],
  ["죽은자", "죽은 자"],
  [/(자신|리더십) 뿐/g, "$1뿐"],
  ["소심라고", "소심하고"],
  ["베르모트", "벨모르트"],
  ["일망타진 시킨다", "일망타진한다"],
  ["구슬 마스터들", "구슬마스터들"],
  ["넣어야될까봐요", "넣어야 될까 봐요"],
];

function apply(text: string, rules: readonly Rule[]): string {
  let out = text;
  for (const [from, to] of rules) out = typeof from === "string" ? out.replaceAll(from, to) : out.replace(from, to);
  return out;
}

const rulesCache = new Map<string, string>();
const copyCache = new Map<string, string>();
const remember = (cache: Map<string, string>, key: string, value: string) => {
  if (cache.size > 2000) cache.clear();
  cache.set(key, value);
  return value;
};

/** 카드 효과 글·챔피언 능력/퀘스트 글 (표시 전용) */
export function correctRulesSpelling(text: string): string {
  if (!text) return text;
  return rulesCache.get(text) ?? remember(rulesCache, text, apply(apply(text, COMMON), RULES_ONLY));
}

/** 카드 소개 글·선수/챔피언 대사 (표시 전용) */
export function correctCopySpelling<T extends string | null | undefined>(text: T): T;
export function correctCopySpelling(text: string | null | undefined) {
  if (!text) return text;
  return copyCache.get(text) ?? remember(copyCache, text, apply(apply(text, COMMON), COPY_ONLY));
}

export type SpellingMatch = { start: number; end: number; to: string };
const expand = (to: string, groups: string[]) => to.replace(/\$(\d)/g, (_, i: string) => groups[Number(i) - 1] ?? "");
/** 관리자 맞춤법 도우미용: 원문 위치와 바꿀 글을 돌려준다(위 규칙과 같은 내용). */
export function spellingMatches(text: string, kind: "rules" | "copy" = "rules"): SpellingMatch[] {
  const out: SpellingMatch[] = [];
  for (const rule of [...COMMON, ...(kind === "rules" ? RULES_ONLY : COPY_ONLY)]) {
    if (rule === END_PERIOD) continue;
    const [from, to] = rule;
    if (typeof from === "string") {
      for (let i = text.indexOf(from); i >= 0; i = text.indexOf(from, i + from.length)) out.push({ start: i, end: i + from.length, to });
    } else {
      const re = new RegExp(from.source, from.flags.includes("g") ? from.flags : from.flags + "g");
      for (const m of text.matchAll(re)) out.push({ start: m.index!, end: m.index! + m[0].length, to: expand(to, m.slice(1) as string[]) });
    }
  }
  return out.filter((m) => text.slice(m.start, m.end) !== m.to);
}
