import type { CardEffect } from "../effects/types";
import type { CardInstance } from "../cards/types";
import type { GameState } from "../types/game-state";
import {
  generateCard,
  getRandomCardGenerationCandidates,
} from "../cards/generation";
import { createDeterministicRandom } from "../random/random";
import { addCardsToHand } from "./hand-addition";
import { forceAttack, type AttackTarget } from "./combat";

type Fx = Extract<CardEffect, { type: "STRUCTURED" }>;
type Context = NonNullable<GameState["targetingState"]>["triggerContext"];
/** 군단장 효과도 공통 생성·손패 초과 선택·전투 처리를 사용한다. */
export function applyLegionEffect(
  state: GameState,
  playerId: string,
  source: CardInstance,
  effect: Fx,
  context: Context,
): GameState | null {
  const config = effect.values?.balance;
  if (!config) return null;
  switch (config.operation) {
    case "GENERATE_TEMPORARY_FREE_TECHNIQUE": {
      const pool = [
        ...new Map(
          [...(state.cardPool ?? []), ...(state.minionACardPool ?? [])].map(
            (card) => [card.id, card],
          ),
        ).values(),
      ];
      const candidates = getRandomCardGenerationCandidates(pool, {
        randomScope: "FULL",
        cardType: "TECHNIQUE",
      });
      if (!candidates.length) return state;
      const random = createDeterministicRandom(
        `${state.randomSeed ?? 0}:${source.instanceId}:${state.turn}:${state.events.length}:free-technique`,
      );
      const definition = candidates[Math.floor(random() * candidates.length)];
      const generated = generateCard(definition, {
        instanceId: `${source.instanceId}:temporary-technique:${state.turn}:${state.events.length}`,
        playerId,
        source: { type: "CARD", cardInstanceId: source.instanceId },
        sourceDefinitionId: source.definitionId,
        sourceContext: context?.sourceContext ?? {
          sourcePlayerId: playerId,
          sourceActionType: "CARD_EFFECT",
          sourceEffectId: source.definitionId,
        },
        creationEventIndex: state.events.length,
        reason: "GENERATE",
        statModifiers: { cost: -definition.cost },
      });
      // 손패 초과 선택 전부터 해당 인스턴스의 만료를 기록한다. 출처의 침묵·퇴장과 무관하다.
      const next: GameState = {
        ...state,
        events: [...state.events, generated.event],
        pendingDelayedEffects: [
          ...(state.pendingDelayedEffects ?? []),
          {
            id: `expire:${generated.card.instanceId}`,
            playerId,
            sourceInstanceId: generated.card.instanceId,
            sourceCard: generated.card,
            schedule: "END_OF_CURRENT_TURN",
            dueTurn: state.turn,
            effect: {
              action: "VANISH",
              target: {
                zone: "HAND",
                owner: "ALL",
                selection: "SELF",
                count: 1,
              },
            },
          },
        ],
      };
      return addCardsToHand(next, playerId, [{ card: generated.card }]);
    }
    case "ATTACK_LOWEST_HEALTH_ENEMY": {
      const attacker = state.players
        .find((player) => player.id === playerId)
        ?.board.find((card) => card?.instanceId === source.instanceId);
      const enemy = state.players.find((player) => player.id !== playerId);
      if (!attacker || attacker.currentHealth <= 0 || !enemy) return state;
      const targets = enemy.board.filter((card): card is CardInstance =>
        Boolean(card && card.cardType === "WRESTLER" && card.currentHealth > 0),
      );
      // 동률이면 필드의 왼쪽 카드부터 공격한다. 순서는 저장·재실행에도 같다.
      const target = targets.reduce<CardInstance | undefined>(
        (best, card) =>
          !best || card.currentHealth < best.currentHealth ? card : best,
        undefined,
      );
      return target
        ? forceAttack(state, playerId, source.instanceId, {
            type: "WRESTLER",
            playerId: enemy.id,
            cardInstanceId: target.instanceId,
          })
        : state;
    }
    case "RESUME_FORCED_ATTACK": {
      if (config.gameId !== state.gameId || config.turn !== state.turn)
        return state;
      const target = config.target as AttackTarget | undefined;
      if (
        !target ||
        !["WRESTLER", "PLAYER"].includes(target.type) ||
        typeof target.playerId !== "string"
      )
        return state;
      return forceAttack(state, playerId, source.instanceId, target, true);
    }
    default:
      return null;
  }
}
