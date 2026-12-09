/**
 * 폰 손패용 "효과 꼬리표".
 * 폰 손패 카드는 너무 작아서 효과 글을 그대로 보여 주면 읽을 수 없다(그래서 원래는 빈 칸이었다).
 * 대신 글에서 "언제 발동하는지(등장·턴 종료…)"와 키워드 이름만 뽑아 짧은 꼬리표로 보여 준다.
 * 자세한 글은 손패를 눌러 크게 펼치거나 카드를 꾹 누르면 그대로 보인다.
 */
const KEYWORD_NAMES = [
  "도발", "러쉬", "기습", "회피", "방어", "흡혈", "면역", "연타", "아머", "수배",
  "공격불가", "프로그램", "치유", "재생", "카운트다운", "무적",
];
const SAME: Record<string, string> = { "출현": "등장", "턴종료": "턴 종료", "턴시작": "턴 시작", "게임시작": "게임 시작" };
const cache = new Map<string, string[]>();

export function rulesTags(text: string, max = 3): string[] {
  const key = `${max}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const tags: string[] = [];
  const add = (tag: string) => { const t = SAME[tag] ?? tag; if (t && !tags.includes(t)) tags.push(t); };
  const body = text.replace(/\r/g, "");
  // 줄 맨 앞(또는 문장 끝 다음)의 "OO:" 머리말 — 등장, 턴 종료, 업그레이드, 콤보, 퇴장 …
  for (const match of body.matchAll(/(?:^|[\n.!)]\s*)([가-힣][가-힣 ]{0,5}?)\s*:/g)) add(match[1]!.trim().replace(/\s+/g, " "));
  // 키워드만 적힌 줄(예: "러쉬", "도발 회피")이나 줄 맨 앞 키워드
  for (const line of body.split("\n")) {
    for (const word of line.trim().split(/[\s,·]+/)) {
      const name = word.replace(/\(\d+\)$/, "");
      if (KEYWORD_NAMES.includes(name)) add(name); else break;
    }
  }
  if (/\((?:L|R)\)/.test(body)) add("포지션");
  // 발동 시점·포지션을 키워드보다 먼저 (키워드는 필드에 나가면 카드 위에 따로 보인다)
  const order = (t: string) => (KEYWORD_NAMES.includes(t) ? 1 : 0);
  const result = tags.map((t, i) => [t, i] as const).sort((a, b) => order(a[0]) - order(b[0]) || a[1] - b[1]).map(([t]) => t).slice(0, max);
  if (cache.size > 600) cache.clear();
  cache.set(key, result);
  return result;
}

/** 폰 손패의 좁은 칸에 들어가는 만큼만(대략 한글 6자) 이어 붙인다. */
export function handTagLine(text: string): string {
  let line = "";
  for (const tag of rulesTags(text)) {
    const next = line ? `${line}·${tag}` : tag;
    if (line && next.length > 6) break;
    line = next;
  }
  return line;
}
