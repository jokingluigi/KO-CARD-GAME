import { createDeterministicRandom, type RandomSource } from "./random";
import type { GameState } from "../types/game-state";
import type { CardInstance } from "../cards/types";

/** 실패·무효 결과도 판정 번호를 소비한다. 재접속·서버 재검증은 같은 상태에서 같은 결과를 얻는다. */
export function beginEffectRoll(
  state: GameState,
  source: CardInstance,
  label: string,
): { state: GameState; random: RandomSource } {
  const sequence = state.randomEffectSequence ?? 0;
  return {
    state: { ...state, randomEffectSequence: sequence + 1 },
    random: createDeterministicRandom(
      `${state.randomSeed ?? 0}:${source.instanceId}:${sequence}:${state.events.length}:${label}`,
    ),
  };
}

export function weightedIndex(
  weights: readonly number[],
  random: RandomSource,
): number {
  if (!weights.length || weights.some((w) => !Number.isFinite(w) || w < 0))
    return -1;
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return -1;
  let value = random() * total;
  for (let index = 0; index < weights.length; index++) {
    value -= weights[index];
    if (value < 0) return index;
  }
  for (let index = weights.length - 1; index >= 0; index--)
    if (weights[index] > 0) return index;
  return -1;
}
