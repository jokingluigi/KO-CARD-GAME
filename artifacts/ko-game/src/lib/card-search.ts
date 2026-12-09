type SearchableCard = { name: string; text?: string | null };

/** 검색어는 목록마다 한 번만 정리하고, 화면에 표시하는 이름·효과 글만 검색한다. */
export function createCardSearch(query: string): (card: SearchableCard) => boolean {
  const term = query.trim().toLocaleLowerCase();
  return (card) => !term || card.name.toLocaleLowerCase().includes(term)
    || (card.text ?? '').toLocaleLowerCase().includes(term);
}
