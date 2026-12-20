/** 브라우저 탭·방문 기록에 보이는 페이지 제목. 모든 화면이 'KO CARD GAME'으로만 보여 탭을 구분하기 어려웠다(2026-12-12). */
const BRAND = 'KO CARD GAME';
const TITLES: ReadonlyArray<readonly [string, string]> = [
  ['/admin/draft/match', '드래프트 대전'],
  ['/admin', '관리자'],
  ['/online/match', '온라인 대전'],
  ['/online/quick', '빠른 대전'],
  ['/online/friendly', '친선전'],
  ['/online', '대전'],
  ['/battlefield', '전장 모드'],
  ['/draft/match', '드래프트 대전'],
  ['/draft', '드래프트 아레나'],
  ['/ai-match', 'AI 대전'],
  ['/boss', '보스전'],
  ['/practice', '전투 실습'],
  ['/tutorial', '전투 실습'],
  ['/decks', '내 덱'],
  ['/collection', '컬렉션'],
  ['/packs', '내 팩'],
  ['/shop', '상점'],
  ['/daily-quests', '퀘스트'],
  ['/attendance', '출석 보드'],
  ['/settings', '설정'],
  ['/guide', '게임 가이드'],
  ['/player-notebook', '내 기록'],
  ['/cosmetics', '꾸미기'],
  ['/account-recovery', '비밀번호 재설정'],
];

export function pageTitleFor(path: string): string {
  const clean = (path.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';
  if (clean === '/') return BRAND;
  const hit = TITLES.find(([prefix]) => clean === prefix || clean.startsWith(prefix + '/'));
  return hit ? `${hit[1]} · ${BRAND}` : `페이지를 찾을 수 없어요 · ${BRAND}`;
}
