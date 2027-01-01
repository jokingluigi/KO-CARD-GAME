import { battlefieldTechnique } from "./battlefield-effects";
import {
  resolveRegisteredRuleListeners,
  resolveTriggeredAbilities,
  appendEffectContinuation,
} from "../effects/effect-engine";
import type { GameState } from "../types/game-state";
import type { CardInstance } from "../cards/types";
import { getActiveCardAbilities } from "../cards/granted-text";
/** Common spell listeners and authored effects after the card has been committed. */
export function resolveCommittedTechnique(
  state: GameState,
  playerId: string,
  card: CardInstance,
  playedFromHand: boolean,
): GameState {
  const parent = state.targetingState;
  state = { ...state, targetingState: undefined };
  state = battlefieldTechnique(state, playerId, card);
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return state;
  const body = card.abilities
    .filter((a) => a.trigger === "ACTIVE" || a.trigger === "ENTER_FIELD")
    .flatMap((a) => a.effects);
  // Technique-cast abilities are resolved before the technique's own effects.
  const listenerResolved = resolveRegisteredRuleListeners(
    state,
    "TECHNIQUE_PLAYED",
    playerId,
    card.instanceId,
    "TECHNIQUE",
  );
  let spellListeners = listenerResolved;
  // 각 출처의 반응 전체를 순서대로 큐에 넣는다. 앞 반응의 선택이 끝나기 전에
  // 뒤 반응을 자식으로 밀어 넣으면 필드 순서가 뒤집히므로 후속 처리로 연결한다.
  for (const source of player.board) {
    if (
      !source ||
      !getActiveCardAbilities(source).some(
        (ability) => ability.trigger === "TECHNIQUE_CAST",
      )
    )
      continue;
    spellListeners = appendEffectContinuation(spellListeners, {
      active: true,
      playerId,
      sourceInstanceId: source.instanceId,
      sourceCard: source,
      effects: [
        {
          type: "STRUCTURED",
          action: "BUFF",
          values: {
            balance: {
              operation: "RESOLVE_TECHNIQUE_CAST_REACTION",
              baseCost: card.baseCost ?? card.currentCost,
              playedFromHand,
            },
          },
        },
      ],
      effectIndex: 0,
      selectedTargetIds: [],
      lastTargetIds: [],
      validTargetIds: [],
      minTargets: 0,
      maxTargets: 0,
      mandatory: true,
      cancelable: false,
    });
  }
  const bodyCard = {
    ...card,
    abilities: [
      ...card.abilities.filter(
        (a) => a.trigger !== "ACTIVE" && a.trigger !== "ENTER_FIELD",
      ),
      { trigger: "ACTIVE" as const, effects: body },
    ],
  };
  // 강제 공격의 콤보 선택이 끝나기 전에 원래 주문을 먼저 실행하지 않는다.
  const resolved = body.length
    ? spellListeners.targetingState?.active
      ? appendEffectContinuation(spellListeners, {
          active: true,
          playerId,
          sourceInstanceId: card.instanceId,
          sourceCard: bodyCard,
          effects: body,
          effectIndex: 0,
          selectedTargetIds: [],
          lastTargetIds: [],
          validTargetIds: [],
          minTargets: 0,
          maxTargets: 0,
          mandatory: true,
          cancelable: false,
        })
      : resolveTriggeredAbilities(spellListeners, playerId, bodyCard, "ACTIVE")
    : spellListeners;
  return parent && resolved.status === "IN_PROGRESS"
    ? resolved.targetingState?.active
      ? appendEffectContinuation(resolved, parent)
      : { ...resolved, targetingState: parent }
    : resolved;
}
