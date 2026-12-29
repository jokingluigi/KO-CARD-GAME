import { correctCopySpelling } from '../lib/korean-copy-display';
import type { GameEvent } from '../game/events/types';
import type { CardDefinition, CardInstance } from '../game/cards/types';
/** 등장할 때와 쓰러질 때(리타이어·파괴 모두 같은 대사) 하는 말 */
export function wrestlerEventLine(event: GameEvent, definitions: readonly CardDefinition[], before: Map<string, CardInstance>, after: Map<string, CardInstance>) {
  if (!event.cardInstanceId || !['ENTER_FIELD', 'CARD_RETIRED', 'CARD_DESTROYED'].includes(event.type)) return null;
  const instance = event.type === 'ENTER_FIELD' ? after.get(event.cardInstanceId) ?? before.get(event.cardInstanceId) : before.get(event.cardInstanceId) ?? after.get(event.cardInstanceId);
  const definition = definitions.find(d => d.id === (event.cardDefinitionId ?? instance?.definitionId));
  if (!definition || (definition.cardType ?? 'WRESTLER') !== 'WRESTLER' || (event.type !== 'ENTER_FIELD' && event.boardSlot === undefined)) return null;
  const text = (event.type === 'ENTER_FIELD' ? definition.summonLine : definition.retireLine)?.trim();
  return text ? { text: correctCopySpelling(text), speaker: definition.name } : null;
}
