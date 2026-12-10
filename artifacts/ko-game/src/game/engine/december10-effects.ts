import { hasCardTag } from "../cards/tags";
import type { GameState } from "../types/game-state";
import type { CardDefinition, CardInstance } from "../cards/types";
import type {
  CardAbility,
  CardEffect,
  StructuredTarget,
} from "../effects/types";
import {
  appendGrantedCardText,
  getActiveCardAbilities,
} from "../cards/granted-text";
import { createDeterministicRandom, shuffle } from "../random/random";
import {
  resolvePendingEffects,
  resolveTriggeredAbilities,
} from "../effects/effect-engine";

type Frame = NonNullable<GameState["targetingState"]>;
type Fx = Extract<CardEffect, { type: "STRUCTURED" }>;
type Runner = (
  state: GameState,
  source: CardInstance,
  effect: CardEffect,
  ids?: string[],
  context?: Frame["triggerContext"],
) => GameState;
const fx = (
  action: Fx["action"],
  target?: StructuredTarget,
  values?: Fx["values"],
): Fx => ({ type: "STRUCTURED", action, target, values });
const op = (operation: string, config: Record<string, unknown> = {}): Fx =>
  fx("BUFF", undefined, { balance: { operation, ...config } } as Fx["values"]);
const self: StructuredTarget = {
  zone: "BOARD",
  owner: "SELF",
  selection: "SELF",
  count: 1,
};
function copyChain(state: GameState): string[] {
  for (let f = state.targetingState; f; f = f.continuation)
    if (f.textCopyChain) return f.textCopyChain;
  return [];
}
/** 중간에 대상 선택·퇴장 반응이 끼어도 나머지 처리를 유지한다. */
function frame(
  state: GameState,
  playerId: string,
  source: CardInstance,
  effects: CardEffect[],
  chain = copyChain(state),
): Frame {
  return {
    active: true,
    playerId,
    sourceInstanceId: source.instanceId,
    sourceCard: source,
    effects,
    effectIndex: 0,
    selectedTargetIds: [],
    lastTargetIds: [],
    validTargetIds: [],
    minTargets: 0,
    maxTargets: 0,
    mandatory: true,
    cancelable: false,
    textCopyChain: chain,
    continuation: state.targetingState,
  };
}
function queue(
  state: GameState,
  playerId: string,
  source: CardInstance,
  effects: CardEffect[],
): GameState {
  return resolvePendingEffects({
    ...state,
    targetingState: frame(state, playerId, source, effects),
  });
}
const experiment = (card: CardInstance) =>
  hasCardTag(
    { tags: [...(card.tags ?? []), ...(card.grantedTags ?? [])] },
    "실험체",
  );
function currentCard(state: GameState, id: string) {
  return state.players
    .flatMap((p) => [...p.board, ...p.hand])
    .find((card) => card?.instanceId === id);
}
/** 선택·퇴장 반응을 직렬화하는 최신 카드 동작. 카드 이름을 읽어서 규칙을 추측하지 않는다. */
export function applyDecember10Effect(
  state: GameState,
  playerId: string,
  source: CardInstance,
  effect: Fx,
  ids: string[] | undefined,
  context: Frame["triggerContext"],
  run: Runner,
): GameState | null {
  const c = effect.values?.balance;
  if (!c) return null;
  const owner = state.players.find((p) => p.id === playerId);
  if (!owner) return state;
  const apply = (
    s: GameState,
    e: CardEffect,
    chosen?: string[],
    actor = source,
  ) => run(s, actor, e, chosen, context);
  const select = (
    s: GameState,
    action: Fx["action"],
    targetId: string,
    zone: "BOARD" | "HAND",
    values?: Fx["values"],
  ) =>
    apply(
      s,
      fx(
        action,
        { zone, owner: "ALL", selection: "SAME_TARGET", count: 1 },
        { ...values, resolvedAutomaticTarget: true },
      ),
      [targetId],
    );
  switch (c.operation) {
    case "COPY_FIELD_TEXT": {
      const candidates = state.players
        .filter((p) =>
          c.owner === "ENEMY" ? p.id !== playerId : p.id === playerId,
        )
        .flatMap((p) => p.board)
        .filter(
          (card): card is CardInstance =>
            !!card &&
            card.instanceId !== source.instanceId &&
            card.currentHealth > 0,
        );
      if (!candidates.length) return state;
      const cost = (c.direction === "ASC" ? Math.min : Math.max)(
          ...candidates.map((card) => card.currentCost),
        ),
        ties = candidates.filter((card) => card.currentCost === cost);
      const random = createDeterministicRandom(
          `${state.randomSeed}:${source.instanceId}:${state.events.length}:copy`,
        ),
        donor = ties[Math.floor(random() * ties.length)]!;
      const key = source.instanceId + ":" + donor.instanceId,
        chain = copyChain(state);
      if (chain.includes(key)) return state;
      const live = owner.board.find(
        (card) => card?.instanceId === source.instanceId,
      );
      if (!live) return state;
      const definition = state.cardPool?.find(
        (d) => d.id === donor.definitionId,
      );
      if (!definition) return state;
      const abilities = structuredClone(getActiveCardAbilities(donor));
      const rules = donor.isSilenced
        ? (donor.grantedText?.rulesText ?? "")
        : definition.rulesText +
          (donor.grantedText ? "\n" + donor.grantedText.rulesText : "");
      const keywords = donor.isSilenced
        ? (donor.grantedText?.keywords ?? [])
        : [
            ...new Set([
              ...donor.keywords,
              ...(donor.grantedText?.keywords ?? []),
            ]),
          ];
      const text: CardDefinition = {
        ...definition,
        rulesText: rules,
        abilities,
        keywords,
        effectConfig: {
          ...definition.effectConfig,
          armor: donor.armor,
          dodgeCharges: donor.dodgeCharges,
        },
        contentRule:
          donor.grantedText?.contentRule ??
          (!donor.isSilenced ? donor.contentRule : undefined),
      };
      const copied = appendGrantedCardText(live, text, state.turn);
      if (copied.grantedText)
        copied.grantedText = {
          ...copied.grantedText,
          contentRules: [
            ...new Set([
              ...(copied.grantedText.contentRules ?? []),
              ...(donor.grantedText?.contentRules ?? []),
            ]),
          ],
        };
      const next: GameState = {
        ...state,
        players: state.players.map((p) =>
          p.id !== playerId
            ? p
            : {
                ...p,
                board: p.board.map((card) =>
                  card?.instanceId === live.instanceId ? copied : card,
                ) as typeof p.board,
              },
        ),
        events: [
          ...state.events,
          {
            type: "CARD_TEXT_GRANTED",
            playerId,
            cardInstanceId: live.instanceId,
            source: { type: "CARD", cardInstanceId: source.instanceId },
            target: { type: "CARD", cardInstanceId: live.instanceId },
            grantedFromDefinitionId: donor.definitionId,
            reason: "COPY_FIELD_TEXT",
          },
        ],
      };
      // 새로 복제한 등장 효과만 발동한다. 이전에 복제한 등장 효과를 재실행하지 않는다.
      const wrapper = frame(next, playerId, copied, [], [...chain, key]);
      wrapper.sourceInstanceId = "copy-context:" + copied.instanceId;
      const entered: CardAbility[] = abilities.flatMap((a) =>
        a.trigger === "ENTER_FIELD"
          ? [a]
          : a.trigger === "POSITION" &&
              copied.boardSlot !== null &&
              a.boardSlots.includes(copied.boardSlot)
            ? [
                {
                  trigger: "ENTER_FIELD" as const,
                  effects: a.effects,
                  condition: a.condition,
                },
              ]
            : [],
      );
      const result = resolveTriggeredAbilities(
        { ...next, targetingState: wrapper },
        playerId,
        {
          ...copied,
          isSilenced: false,
          abilities: entered,
          grantedText: undefined,
          contentRule: text.contentRule,
        },
        "ENTER_FIELD",
        { boardSlot: copied.boardSlot ?? undefined },
      );
      return result.targetingState === wrapper
        ? resolvePendingEffects(result)
        : result;
    }
    case "TRANSFER_ENEMY_ATTACK": {
      const victim = ids?.[0] ? currentCard(state, ids[0]) : undefined;
      if (!victim) return state;
      const next = select(state, "MODIFY_STAT", victim.instanceId, "BOARD", {
        stat: "ATTACK",
        amount: -Number(c.amount ?? 2),
      });
      const reduced = Math.max(
        0,
        victim.currentAttack -
          (currentCard(next, victim.instanceId)?.currentAttack ??
            victim.currentAttack),
      );
      return reduced
        ? queue(next, playerId, source, [
            fx(
              "BUFF",
              {
                zone: "BOARD",
                owner: "SELF",
                cardType: "WRESTLER",
                selection: "PLAYER_CHOICE",
                count: 1,
              },
              { attack: reduced },
            ),
          ])
        : next;
    }
    case "EXCHANGE_SELECTED_HAND": {
      const selected = owner.hand.filter((card) =>
        ids?.includes(card.instanceId),
      );
      if (!selected.length) return state;
      const moved = apply(
        state,
        fx("MOVE_TO_DECK", {
          zone: "HAND",
          owner: "SELF",
          selection: "SAME_TARGET",
          count: selected.length,
        }),
        selected.map((card) => card.instanceId),
      );
      const shuffled: GameState = {
        ...moved,
        players: moved.players.map((p) =>
          p.id !== playerId
            ? p
            : {
                ...p,
                deck: shuffle(
                  p.deck,
                  createDeterministicRandom(
                    `${state.randomSeed}:${source.instanceId}:${state.events.length}:exchange`,
                  ),
                ),
              },
        ),
      };
      return apply(
        shuffled,
        fx("DRAW", undefined, { amount: selected.length }),
      );
    }
    case "DRAW_NAMED_FROM_DECK": {
      const i = owner.deck.findIndex(
        (card) => card.definitionId === c.definitionId,
      );
      if (i < 0) return state;
      const reordered: GameState = {
        ...state,
        players: state.players.map((p) =>
          p.id !== playerId
            ? p
            : {
                ...p,
                deck: [p.deck[i], ...p.deck.filter((_, index) => i !== index)],
              },
        ),
      };
      return apply(reordered, fx("DRAW", undefined, { amount: 1 }));
    }
    case "P_PREPARE_EXPERIMENTS": {
      // 침묵으로 부여된 태그가 사라져도 처음 지정한 카드에는 +1/+1을 적용한다.
      const targets = state.players
        .flatMap((p) => [...p.hand, ...p.board])
        .filter(
          (card): card is CardInstance =>
            !!card &&
            card.instanceId !== source.instanceId &&
            card.cardType === "WRESTLER" &&
            experiment(card),
        );
      const effects = (["SILENCE", "BUFF"] as const).flatMap((action) =>
        targets.map((card) =>
          fx(
            action,
            {
              zones: ["HAND", "BOARD"],
              owner: "ALL",
              selection: "SAME_TARGET",
              count: 1,
            },
            {
              fixedTargetInstanceId: card.instanceId,
              resolvedAutomaticTarget: true,
              ...(action === "BUFF" ? { attack: 1, health: 1 } : {}),
            },
          ),
        ),
      );
      return queue(state, playerId, source, effects);
    }
    case "P_ABSORB_AFTER_SUMMON": {
      const summoned = [...state.events]
        .reverse()
        .find(
          (event) =>
            event.type === "ENTER_FIELD" &&
            event.source?.type === "CARD" &&
            event.source.cardInstanceId === source.instanceId,
        );
      const recipient = owner.board.find(
        (card) => card?.instanceId === summoned?.cardInstanceId,
      );
      if (!recipient) return state;
      const choices = owner.board.filter(
        (card): card is CardInstance =>
          !!card &&
          card.instanceId !== recipient.instanceId &&
          card.currentHealth > 0 &&
          experiment(card),
      );
      if (!choices.length) return state;
      const random = createDeterministicRandom(
          `${state.randomSeed}:${source.instanceId}:${state.events.length}:absorb-summon`,
        ),
        victim = choices[Math.floor(random() * choices.length)]!;
      return queue(state, playerId, recipient, [
        op("P_ABSORB_ONE", { victimId: victim.instanceId }),
      ]);
    }
    case "P_ABSORB_BATCH": {
      const matches = (card: CardInstance | null): card is CardInstance =>
        !!card &&
        card.instanceId !== source.instanceId &&
        card.currentHealth > 0 &&
        card.cardType === "WRESTLER" &&
        experiment(card);
      let victims = (
        c.mode === "ALLY_EXPERIMENTS"
          ? owner.board
          : [...state.players]
              .sort(
                (a, b) =>
                  Number(b.id === state.activePlayerId) -
                  Number(a.id === state.activePlayerId),
              )
              .flatMap((p) => p.board)
      ).filter(matches);
      if (!victims.length) {
        if (c.mode === "ALLY_EXPERIMENTS") victims = owner.hand.filter(matches);
        else {
          const candidates = owner.hand.filter(
            (card) =>
              card.cardType === "WRESTLER" &&
              card.instanceId !== source.instanceId,
          );
          if (candidates.length)
            victims = [
              candidates[
                Math.floor(
                  createDeterministicRandom(
                    `${state.randomSeed}:${source.instanceId}:${state.events.length}:absorb-hand`,
                  )() * candidates.length,
                )
              ]!,
            ];
        }
      }
      return queue(
        state,
        playerId,
        source,
        victims.map((victim) =>
          op("P_ABSORB_ONE", {
            victimId: victim.instanceId,
            dodge: c.dodge === true,
          }),
        ),
      );
    }
    case "ABSORB_SELECTED_ALLY":
    case "P_ABSORB_ONE": {
      const victim = currentCard(state, String(c.victimId ?? ids?.[0])),
        recipient = owner.board.find(
          (card) => card?.instanceId === source.instanceId,
        );
      if (
        !victim ||
        !recipient ||
        recipient.currentHealth <= 0 ||
        victim.instanceId === recipient.instanceId ||
        (c.operation === "ABSORB_SELECTED_ALLY" &&
          !owner.board.some(card => card?.instanceId === victim.instanceId))
      )
        return state;
      const zone = state.players.some((p) =>
        p.hand.some((card) => card.instanceId === victim.instanceId),
      )
        ? "HAND"
        : "BOARD";
      return queue(state, playerId, recipient, [
        fx(
          "RETIRE",
          { zone, owner: "ALL", selection: "SAME_TARGET", count: 1 },
          {
            resolvedAutomaticTarget: true,
            fixedTargetInstanceId: victim.instanceId,
          },
        ),
        op("P_ABSORB_GAIN", {
          victimId: victim.instanceId,
          after: state.events.length,
          attack: victim.currentAttack,
          health: Math.max(0, victim.currentHealth),
          dodge: c.dodge === true,
        }),
      ]);
    }
    case "P_ABSORB_GAIN": {
      if (
        currentCard(state, String(c.victimId)) ||
        !state.events
          .slice(Number(c.after))
          .some(
            (e) => e.type === "CARD_RETIRED" && e.cardInstanceId === c.victimId,
          )
      )
        return state;
      let next = apply(
        state,
        fx("BUFF", self, {
          attack: Number(c.attack),
          health: Number(c.health),
        }),
      );
      if (c.dodge)
        next = apply(next, fx("ADD_KEYWORD", self, { keyword: "DODGE" }));
      return next;
    }
    default:
      return null;
  }
}
