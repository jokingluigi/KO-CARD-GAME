/**
 * 대전 이펙트 묶음 2(2026-12-12): 새로 들어온 게임 사건들을 보고 "어떤 연출을 어디에" 띄울지 정한다.
 * 화면(DOM)은 건드리지 않는 순수 계산이라 테스트할 수 있다. 실제로 그리는 것은 battle-event-fx.ts.
 */
import type { GameEvent } from '@/game/events/types';
import { cardTriggerMarks } from '@/lib/card-trigger-marks';

type Card = {
  instanceId: string; ownerId?: string; zone?: string;
  keywords?: string[]; temporaryKeywordGrants?: Array<{ keyword: string }>;
  grantedText?: { keywords?: string[]; abilities?: Array<{ trigger?: string }> } | null;
  abilities?: Array<{ trigger?: string }>;
  isSilenced?: boolean; isStunned?: boolean; isAbilityDisabled?: boolean;
  countdownRemaining?: number; countdownResolved?: boolean;
  battlefieldKeywords?: string[]; currentCost?: number;
};

export type EventFx =
  | { kind: 'fired'; cardId: string; label: string }
  | { kind: 'hand-gain'; cardId: string; playerId: string; sourceCardId?: string; fromBoardCardId?: string }
  | { kind: 'coin'; playerId: string; amount: number; sourceCardId?: string; fromChampionOf?: string }
  | { kind: 'wanted'; cardId: string; rewardPlayerId: string }
  | { kind: 'discard'; cardId: string; playerId: string }
  | { kind: 'transform'; cardId: string }
  | { kind: 'program'; cardId: string; playerId: string }
  | { kind: 'stun'; cardId: string }
  | { kind: 'silence'; cardId: string }
  | { kind: 'tick'; cardId: string; value: number }
  | { kind: 'countdown-burst'; cardId: string }
  | { kind: 'multi-ko'; count: number; victimId: string }
  | { kind: 'overkill'; cardId?: string; playerId?: string; excess: number }
  | { kind: 'ability-changed'; playerId: string }
  | { kind: 'surrender'; playerId: string }
  | { kind: 'keyword-gain'; cardId: string; keyword: string }
  | { kind: 'keyword-lost'; cardId: string; count: number }
  | { kind: 'cost-change'; cardId: string; cheaper: boolean }
  | { kind: 'deck-insert'; cardId: string; playerId: string; fromCardId?: string }
  | { kind: 'grave'; playerId: string }
  | { kind: 'deck-low'; playerId: string; count: number }
  | { kind: 'board-clear'; victimId: string; count: number }
  /** 4차 5. 기술(효과) 데미지로 쓰러뜨림 → K.O. 도장 + 처치음 (전투 공격은 공격 연출에서 따로 찍는다) */
  | { kind: 'ko'; cardId: string; excess: number; from?: { x: number; y: number } };

const RESOURCE_ONLY = new Set(['TURN_REFRESH', 'TURN_ENDED', 'CARD_COST', 'PLAY_FROM_HAND', 'CARD_EFFECT_COST', 'CHAMPION_ABILITY_COST']);
const LEAVE = new Set(['CARD_RETIRED', 'CARD_DESTROYED']);
/** 카드에서 나온 '효과'로 보는 사건들(전투 타격·카드 내기 자체는 제외). */
const EFFECT_EVENTS = new Set(['DAMAGE_DEALT', 'STAT_CHANGED', 'CARD_DRAWN', 'CARD_ADDED_TO_HAND', 'CARD_GENERATED', 'GOLD_CHANGED', 'ENTER_FIELD', 'CARD_DESTROYED', 'CARD_RETIRED', 'CARD_REMOVED', 'CARD_TRANSFORMED', 'CARD_TEXT_GRANTED']);

function keywordsOf(card: Card | undefined): string[] {
  if (!card) return [];
  return [...(card.keywords ?? []), ...(card.grantedText?.keywords ?? []), ...(card.temporaryKeywordGrants ?? []).map(g => g.keyword)];
}
/** 지금 실제로 켜져 있는 키워드(침묵이면 원래 키워드는 꺼짐) — 엔진의 getActiveCardKeywords와 같은 규칙 */
function activeKeywords(card: Card): Set<string> {
  const granted = [...(card.grantedText?.keywords ?? []), ...(card.battlefieldKeywords ?? []), ...(card.temporaryKeywordGrants ?? []).map(g => g.keyword)];
  return new Set(card.isSilenced ? granted : [...(card.keywords ?? []), ...granted]);
}
/** 필드 위에 '보이는' 키워드만 연출한다(자물쇠·합체처럼 손패용은 빼고) */
const SHOWN_KEYWORDS = new Set(['TAUNT', 'DODGE', 'DEFENSE', 'IMMUNE', 'ARMOR', 'RUSH', 'SURPRISE', 'MULTI_STRIKE', 'LIFESTEAL', 'REGEN', 'CANNOT_ATTACK', 'WANTED', 'PROGRAM']);

export function planEventFx(events: readonly GameEvent[], before: ReadonlyMap<string, Card>, after: ReadonlyMap<string, Card>, viewerId?: string): EventFx[] {
  const fx: EventFx[] = [];
  const played = new Set(events.filter(e => e.type === 'CARD_PLAYED' || e.type === 'ENTER_FIELD').map(e => e.cardInstanceId).filter(Boolean) as string[]);
  const leftThisBatch = new Set(events.filter(e => LEAVE.has(e.type)).map(e => e.cardInstanceId).filter(Boolean) as string[]);
  const fired = new Set<string>();
  const generatedSource = new Map<string, string>();
  const victims = new Map<string, number>();
  const effectKills = new Map<string, number>();
  const combatHit = new Set<string>();

  for (const event of events) {
    const id = event.cardInstanceId;
    // 4. 필드 선수의 능력이 발동한 순간(출처 카드 한 번만)
    if (EFFECT_EVENTS.has(event.type) && event.source?.type === 'CARD' && !event.sourceContext?.combatRole) {
      const sourceId = event.source.cardInstanceId;
      const card = before.get(sourceId) ?? after.get(sourceId);
      const onBoard = (before.get(sourceId)?.zone ?? after.get(sourceId)?.zone) === 'BOARD' || leftThisBatch.has(sourceId);
      const marks = card ? cardTriggerMarks({ ...card, isSilenced: false, isAbilityDisabled: false }) : [];
      const enteringItself = played.has(sourceId) && event.type !== 'CARD_RETIRED';
      if (onBoard && marks.length && !enteringItself && !fired.has(sourceId) && sourceId !== id) {
        fired.add(sourceId);
        const label = leftThisBatch.has(sourceId) && marks.includes('retire') ? '퇴장 발동'
          : marks.includes('turn') && ['END_TURN', 'TURN_START', 'TURN_END'].includes(event.sourceContext?.sourceActionType ?? '') ? '턴 발동' : '발동';
        fx.push({ kind: 'fired', cardId: sourceId, label });
      }
    }
    switch (event.type) {
      case 'CARD_GENERATED':
        if (id && event.source?.type === 'CARD') generatedSource.set(id, event.source.cardInstanceId);
        break;
      case 'CARD_ADDED_TO_HAND':
        if (id && event.playerId) {
          const wasOnBoard = before.get(id)?.zone === 'BOARD';
          fx.push({ kind: 'hand-gain', cardId: id, playerId: event.playerId, sourceCardId: generatedSource.get(id), fromBoardCardId: wasOnBoard ? id : undefined });
        }
        break;
      case 'GOLD_CHANGED':
        if (event.playerId && (event.amount ?? 0) > 0 && !RESOURCE_ONLY.has(event.reason ?? '')) {
          fx.push({ kind: 'coin', playerId: event.playerId, amount: event.amount!, sourceCardId: event.source?.type === 'CARD' ? event.source.cardInstanceId : undefined,
            fromChampionOf: event.source?.type === 'CHAMPION' || event.reason === 'CHAMPION_QUEST_REWARD' || event.reason === 'CHAMPION_ABILITY' ? event.playerId : undefined });
        }
        break;
      case 'CARD_DISCARDED':
        if (id && event.playerId) fx.push({ kind: 'discard', cardId: id, playerId: event.playerId });
        break;
      case 'CARD_TRANSFORMED':
        if (id) fx.push({ kind: 'transform', cardId: id });
        break;
      case 'PROGRAM_ACTIVATED':
        if (id && event.playerId) fx.push({ kind: 'program', cardId: id, playerId: event.playerId });
        break;
      case 'CHAMPION_ABILITY_CHANGED':
        if (event.playerId) fx.push({ kind: 'ability-changed', playerId: event.playerId });
        break;
      case 'SURRENDER':
        if (event.playerId) fx.push({ kind: 'surrender', playerId: event.playerId });
        break;
      case 'DAMAGE_DEALT':
        // 효과 데미지를 맞은 카드를 기억했다가, 같은 묶음에서 쓰러지면 K.O. (전투로 맞은 카드는 공격 연출이 따로 찍는다)
        if (event.target?.type === 'CARD' && event.target.cardInstanceId && (event.amount ?? 0) > 0) {
          if (event.reason === 'COMBAT') combatHit.add(event.target.cardInstanceId);
          else effectKills.set(event.target.cardInstanceId, Math.max(effectKills.get(event.target.cardInstanceId) ?? 0, event.excessDamage ?? 0));
        }
        if ((event.excessDamage ?? 0) >= 3) fx.push({ kind: 'overkill', excess: event.excessDamage!,
          cardId: event.target?.type === 'CARD' ? event.target.cardInstanceId : undefined,
          playerId: event.target?.type === 'PLAYER' ? event.target.playerId : undefined });
        break;
      case 'CARD_RETIRED': case 'CARD_DESTROYED': {
        if (!id) break;
        const card = before.get(id);
        const owner = event.playerId ?? card?.ownerId;
        if (owner) victims.set(owner, (victims.get(owner) ?? 0) + 1);
        if (effectKills.has(id) && !combatHit.has(id)) { fx.push({ kind: 'ko', cardId: id, excess: effectKills.get(id)! }); effectKills.delete(id); }
        if (keywordsOf(card).includes('WANTED') && !card?.isSilenced && owner) {
          const killer = event.sourceContext?.sourcePlayerId;
          if (killer && killer !== owner) fx.push({ kind: 'wanted', cardId: id, rewardPlayerId: killer });
        }
        break;
      }
    }
  }
  // 15·6. 상태가 바뀐 순간(전과 후 비교): 기절·침묵이 새로 걸림, 카운트다운이 줄어듦/터짐
  for (const [id, now] of after) {
    const old = before.get(id);
    if (!old || now.zone !== 'BOARD') continue;
    if (!old.isStunned && now.isStunned) fx.push({ kind: 'stun', cardId: id });
    if (!old.isSilenced && now.isSilenced) fx.push({ kind: 'silence', cardId: id });
    if (typeof old.countdownRemaining === 'number' && typeof now.countdownRemaining === 'number' && now.countdownRemaining < old.countdownRemaining && now.countdownRemaining > 0)
      fx.push({ kind: 'tick', cardId: id, value: now.countdownRemaining });
    if (!old.countdownResolved && now.countdownResolved) fx.push({ kind: 'countdown-burst', cardId: id });
  }
  // 3차: 키워드 생김/지워짐, 손패 비용 변화, 덱에 섞여 들어감, 묘지, 덱 부족
  const graveGain = new Set<string>();
  const deckCount = (map: ReadonlyMap<string, Card>, owner: string) => { let n = 0; for (const c of map.values()) if (c.zone === 'DECK' && c.ownerId === owner) n++; return n; };
  for (const [id, now] of after) {
    const old = before.get(id);
    if (now.zone === 'BOARD' && old?.zone === 'BOARD') {
      const was = activeKeywords(old), is = activeKeywords(now);
      const gained = [...is].filter(k => !was.has(k) && SHOWN_KEYWORDS.has(k));
      if (gained.length) fx.push({ kind: 'keyword-gain', cardId: id, keyword: gained[0]! });
      const lost = [...was].filter(k => !is.has(k) && SHOWN_KEYWORDS.has(k) && k !== 'WANTED');
      if (lost.length) fx.push({ kind: 'keyword-lost', cardId: id, count: lost.length });
    }
    if (viewerId && now.zone === 'HAND' && old?.zone === 'HAND' && now.ownerId === viewerId && typeof now.currentCost === 'number' && typeof old.currentCost === 'number' && now.currentCost !== old.currentCost)
      fx.push({ kind: 'cost-change', cardId: id, cheaper: now.currentCost < old.currentCost });
    if (now.zone === 'DECK' && old && old.zone !== 'DECK' && now.ownerId) fx.push({ kind: 'deck-insert', cardId: id, playerId: now.ownerId, fromCardId: old.zone === 'BOARD' ? id : undefined });
    else if (now.zone === 'DECK' && !old && now.ownerId && before.size > 0) {
      const gen = events.find(e => e.type === 'CARD_GENERATED' && e.cardInstanceId === id);
      fx.push({ kind: 'deck-insert', cardId: id, playerId: now.ownerId, fromCardId: gen?.source?.type === 'CARD' ? gen.source.cardInstanceId : undefined });
    }
    if (now.zone === 'GRAVE' && old && old.zone !== 'GRAVE' && now.ownerId) graveGain.add(now.ownerId);
  }
  for (const owner of graveGain) fx.push({ kind: 'grave', playerId: owner });
  if (viewerId && before.size > 0) {
    const was = deckCount(before, viewerId), is = deckCount(after, viewerId);
    if (was > 3 && is <= 3 && is > 0) fx.push({ kind: 'deck-low', playerId: viewerId, count: is });
  }
  // 17. 한 번에 둘 이상 쓰러뜨림(상대 필드를 다 비웠으면 '싹쓸이!')
  for (const [victimId, count] of victims) {
    if (count < 2) continue;
    let left = 0; for (const c of after.values()) if (c.zone === 'BOARD' && c.ownerId === victimId) left++;
    fx.push(left === 0 ? { kind: 'board-clear', victimId, count } : { kind: 'multi-ko', count, victimId });
  }
  return fx;
}

export function multiKoLabel(count: number): string {
  return count >= 4 ? `${count}연속 KO!` : count === 3 ? '트리플 KO!' : '더블 KO!';
}
