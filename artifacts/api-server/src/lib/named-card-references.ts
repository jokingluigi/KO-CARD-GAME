import {cardReferenceNameKey} from '@workspace/game-engine/rules';
/** Resolve older saved name-only transformation references within allowed match cards. */
export function expandNamedCardReferences<T extends {
  id: string;
  name: string;
  status: string;
  effectConfig: unknown;
  effectId?: string | null;
  text?: string;
}>(cards: readonly T[], requiredIds: Set<string>, options: {
  /** 관리자 메모리 내 테스트에서만 비활성 카드의 명시된 연결 대상을 읽는다. */
  includeDisabledForAdminTest?: boolean;
  /** 정보 팝업 전용. 게임의 카드 목록·생성 규칙은 이 옵션을 사용하지 않는다. */
  forInfoPopup?: boolean;
} = {}): void {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const visit = (value: unknown, names: Set<string>, ids: Set<string>): void => {
    if (Array.isArray(value)) { value.forEach((entry) => visit(entry, names, ids)); return; }
    if (!value || typeof value !== 'object') return;
    const object = value as Record<string, unknown>;
    if (object.definitionRef && typeof object.definitionRef === 'object') {
      const reference = object.definitionRef as Record<string, unknown>;
      if (typeof reference.id === 'string' && reference.id) ids.add(reference.id);
      else if (typeof reference.name === 'string' && reference.name.trim()) names.add(reference.name.trim());
    }
    Object.values(object).forEach((entry) => visit(entry, names, ids));
  };
  const visited = new Set<string>();
  const eligible = cards.filter((card) => options.includeDisabledForAdminTest || card.status !== 'DISABLED');
  for (;;) {
    const pending = [...requiredIds].filter((id) => !visited.has(id));
    if (!pending.length) break;
    for (const id of pending) {
      visited.add(id);
      const source = byId.get(id);
      if (!source || (!options.includeDisabledForAdminTest && source.status === 'DISABLED')) continue;
      const names = new Set<string>();
      const ids = new Set<string>();
      visit(source.effectConfig, names, ids);
      // Text-authored effects also need their exact named dependencies in the
      // match snapshot. A quoted full name must not resolve to a suffix card.
      const text = source.text ?? '';
      if (!source.effectId || options.forInfoPopup) for (const match of text.matchAll(/['‘“"]([^'’“”"\n]+)['’”"]/gu)) {
        if (/^\s*태그/u.test(text.slice(match.index! + match[0].length))) continue;
        const exact = eligible.filter(card => card.name === match[1]);
        const matches = exact.length || !options.forInfoPopup ? exact : eligible.filter(card => cardReferenceNameKey(card.name) === cardReferenceNameKey(match[1]!));
        if (matches.length === 1) requiredIds.add(matches[0]!.id);
      }
      // Newly implemented Helfer has no authored DSL yet. Its named token is
      // still a dependency in owned-draft, AI and online catalogs.
      if (source.name === '헬퍼' && !source.effectId && /냥냥 펀치/u.test(source.text ?? '')) names.add('냥냥 펀치');
      if (source.name === '하녀 판도라' && [...ids].some(id => !byId.has(id))) names.add('늑대인간 판도라');
      for (const referenceId of ids) {
        if (eligible.some((candidate) => candidate.id === referenceId)) requiredIds.add(referenceId);
      }
      for (const name of names) {
        const exact = eligible.filter((card) => card.name === name);
        const matches = exact.length ? exact : eligible.filter((card) => card.name.startsWith(`${name} `));
        if (matches.length === 1) requiredIds.add(matches[0]!.id);
      }
    }
  }
}
