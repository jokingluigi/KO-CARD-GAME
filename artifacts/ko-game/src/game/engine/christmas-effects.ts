import type { CardDefinition, CardInstance } from "../cards/types";
import {
  generateCard,
  getRandomCardGenerationCandidates,
} from "../cards/generation";
import { CHRISTMAS_CARD_IDS } from "../cards/reviewed-admin-content-20261225";
import type { CardEffect, StructuredTarget } from "../effects/types";
import { getValidTargets } from "../effects/effect-engine";
import { beginEffectRoll, weightedIndex } from "../random/effect-roll";
import type { GameState } from "../types/game-state";
import { addCardsToHand } from "./hand-addition";

type Fx = Extract<CardEffect, { type: "STRUCTURED" }>;
type Context = NonNullable<GameState["targetingState"]>["triggerContext"];
type Runner = (
  state: GameState,
  source: CardInstance,
  effect: CardEffect,
  ids?: string[],
  context?: Context,
) => GameState;
const fx = (
  action: Fx["action"],
  target?: StructuredTarget,
  values?: Fx["values"],
): Fx => ({ type: "STRUCTURED", action, target, values });
const board = (owner: "SELF" | "ENEMY"): StructuredTarget => ({
  zone: "BOARD",
  owner,
  cardType: "WRESTLER",
  selection: "RANDOM",
  count: 1,
});
const hand: StructuredTarget = {
  zone: "HAND",
  owner: "SELF",
  selection: "RANDOM",
  count: 1,
};
const champion: StructuredTarget = {
  zone: "PLAYER",
  owner: "SELF",
  selection: "SELF",
  count: 1,
};
export const GIFT_WEIGHTS = [20, 50, 25, 5] as const;
type GiftOption = {
  id: string;
  effect?: Fx;
  draw?: true;
  pool?: CardDefinition[];
};
function catalog(state: GameState): CardDefinition[] {
  return [
    ...new Map(
      [...(state.cardPool ?? []), ...(state.minionACardPool ?? [])].map((d) => [
        d.id,
        d,
      ]),
    ).values(),
  ];
}

/** 대상 없는 후보만 같은 등급 안에서 제외한다. 등급별 확률은 바꾸지 않는다. */
export function giftOptions(
  state: GameState,
  playerId: string,
  source: CardInstance,
): GiftOption[][] {
  const owner = state.players.find((p) => p.id === playerId)!;
  const candidate = (id: string, effect: Fx): GiftOption[] =>
    getValidTargets(state, playerId, source, effect).length
      ? [{ id, effect }]
      : [];
  const definitions = catalog(state);
  const normal = getRandomCardGenerationCandidates(definitions);
  const special = getRandomCardGenerationCandidates(definitions, {
    randomScope: "FULL",
  }).filter((d) => d.rarity === "LEGENDARY" || d.rarity === "CHAMPION");
  return [
    [
      ...candidate("coal-champion", fx("DAMAGE", champion, { amount: 2 })),
      ...candidate("coal-wrestler", fx("DAMAGE", board("SELF"), { amount: 2 })),
      ...candidate("coal-cost", fx("INCREASE_COST", hand, { amount: 1 })),
    ],
    [
      ...candidate("normal-heal", fx("HEAL", champion, { amount: 4 })),
      ...(owner.deck.length
        ? [{ id: "normal-draw", draw: true as const }]
        : []),
      ...candidate(
        "normal-board",
        fx("BUFF", board("SELF"), { attack: 2, health: 2 }),
      ),
      ...candidate(
        "normal-hand",
        fx("BUFF", { ...hand, cardType: "WRESTLER" }, { attack: 2, health: 2 }),
      ),
    ],
    [
      ...(normal.length ? [{ id: "advanced-generate", pool: normal }] : []),
      {
        id: "advanced-gold",
        effect: fx("ADD_NEXT_TURN_GOLD", undefined, { amount: 2 }),
      },
      ...candidate(
        "advanced-damage",
        fx("DAMAGE", board("ENEMY"), { amount: 4 }),
      ),
    ],
    special.length ? [{ id: "special-generate", pool: special }] : [],
  ];
}

export function applyChristmasEffect(
  state: GameState,
  playerId: string,
  source: CardInstance,
  effect: Fx,
  context: Context,
  run: Runner,
): GameState | null {
  const config = effect.values?.balance;
  if (
    !config ||
    !["CHANCE_EFFECTS", "CHRISTMAS_GIFT", "CHRISTMAS_HANDS"].includes(
      config.operation,
    )
  )
    return null;
  const apply = (s: GameState, e: CardEffect, ids?: string[]) =>
    run(s, source, e, ids, context);
  const create = (
    s: GameState,
    recipient: string,
    definition: CardDefinition,
    count = 1,
    reduction = 0,
  ) => {
    const generated = Array.from({ length: count }, (_, i) =>
      generateCard(definition, {
        instanceId: `${source.instanceId}:gift:${s.events.length}:${i}`,
        playerId: recipient,
        isGenerated: true,
        source: { type: "CARD", cardInstanceId: source.instanceId },
        sourceDefinitionId: source.definitionId,
        creationEventIndex: s.events.length,
        reason: "GENERATE",
        sourceContext: context?.sourceContext ?? {
          sourcePlayerId: playerId,
          sourceActionType: "CARD_EFFECT",
        },
        statModifiers: { cost: -reduction },
      }),
    );
    return addCardsToHand(
      { ...s, events: [...s.events, ...generated.map((g) => g.event)] },
      recipient,
      generated.map((g) => ({ card: g.card })),
    );
  };
  if (config.operation === "CHANCE_EFFECTS") {
    const percent = Number(config.percent);
    if (
      !Number.isFinite(percent) ||
      percent < 0 ||
      percent > 100 ||
      !Array.isArray(config.effects)
    )
      return state;
    const roll = beginEffectRoll(state, source, "chance");
    return roll.random() * 100 < percent
      ? (config.effects as CardEffect[]).reduce(
          (s, e) => apply(s, e),
          roll.state,
        )
      : roll.state;
  }
  if (config.operation === "CHRISTMAS_HANDS") {
    if (config.coal) {
      const other = state.players.find((p) => p.id !== playerId),
        coal = catalog(state).find((d) => d.id === CHRISTMAS_CARD_IDS.coal);
      return other && coal ? create(state, other.id, coal) : state;
    }
    const gift = catalog(state).find((d) => d.id === CHRISTMAS_CARD_IDS.gift);
    if (!gift) return state;
    if (config.ownOnly) return create(state, playerId, gift, 3, gift.cost);
    // 글에 섞기 지시가 없으므로 기존 손패→덱 반환 규칙을 그대로 사용한다.
    let next = apply(
      state,
      fx("MOVE_TO_DECK", {
        zone: "HAND",
        owner: "ALL",
        selection: "ALL",
        count: 20,
      }),
    );
    for (const player of state.players) next = create(next, player.id, gift, 5);
    return next;
  }
  const roll = beginEffectRoll(state, source, "gift");
  const category = weightedIndex(GIFT_WEIGHTS, roll.random);
  const options = giftOptions(roll.state, playerId, source)[category] ?? [];
  // 유효 후보가 하나도 없을 때 다른 등급으로 넘어가 확률을 왜곡하지 않는다.
  if (!options.length) return roll.state;
  const option = options[Math.floor(roll.random() * options.length)];
  if (option.pool) {
    const definition =
      option.pool[Math.floor(roll.random() * option.pool.length)];
    return create(roll.state, playerId, definition, 1, 2);
  }
  if (option.draw) {
    const start = roll.state.events.length;
    const drawn = apply(roll.state, fx("DRAW", undefined, { amount: 1 }));
    const id = drawn.events
      .slice(start)
      .find(
        (e) => e.type === "CARD_DRAWN" && e.playerId === playerId,
      )?.cardInstanceId;
    return id
      ? apply(
          drawn,
          fx(
            "REDUCE_COST",
            { zone: "HAND", owner: "SELF", selection: "SAME_TARGET", count: 1 },
            { amount: 1 },
          ),
          [id],
        )
      : drawn;
  }
  return option.effect ? apply(roll.state, option.effect) : roll.state;
}
