import { cardReferenceNameKey } from '@workspace/game-engine/rules';

const spaceless = new WeakMap<object, Map<string, string>>();
/**
 * 카드 이름으로 적어 둔 표(고유 연출·피니셔·무기)에서 찾는다.
 * 관리자가 띄어쓰기만 고쳐도(스타킬러 → 스타 킬러) 연출이 사라지지 않게, 똑같은 이름이 없으면 공백을 빼고 찾는다.
 */
export function findByCardName<T>(table: Readonly<Record<string, T>>, name: string | null | undefined): T | undefined {
  if (!name) return undefined;
  if (Object.hasOwn(table, name)) return table[name];
  let keys = spaceless.get(table);
  if (!keys) spaceless.set(table, keys = new Map(Object.keys(table).map((key) => [cardReferenceNameKey(key), key])));
  const key = keys.get(cardReferenceNameKey(name));
  return key === undefined ? undefined : table[key];
}
