/**
 * 3차-15. 컬렉션 'NEW' 표시(2026-12-13): 처음 얻은 카드에 반짝이는 NEW를 붙이고, 한 번 열어 보면 없앤다.
 * 처음 이 기능을 만나는 사람은 지금 가진 카드를 모두 '본 것'으로 기록한다(전부 NEW로 뒤덮이지 않게).
 * 기기(브라우저)마다 따로 기억한다.
 */
const KEY = 'ko-seen-cards-v1';

export function computeNewCards(owned: readonly string[], seen: readonly string[] | null): { fresh: Set<string>; seen: string[] } {
  if (seen === null) return { fresh: new Set(), seen: [...new Set(owned)] };
  const known = new Set(seen);
  return { fresh: new Set(owned.filter(id => !known.has(id))), seen: [...known] };
}

export function readSeenCards(): string[] | null {
  try { const raw = localStorage.getItem(KEY); if (!raw) return null; const list = JSON.parse(raw); return Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string') : null; } catch { return null; }
}
export function writeSeenCards(ids: readonly string[]) {
  try { localStorage.setItem(KEY, JSON.stringify([...new Set(ids)].slice(-4000))); } catch { /* 기억 못 해도 화면은 정상 */ }
}
