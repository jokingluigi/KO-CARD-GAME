import {applyChristmasEffect} from './christmas-effects';
import {applyLegionEffect} from './legion-effects';
import {applyDecember16Effect} from './december16-effects';
import {hasCardTag,matchesCardTagFilter} from '../cards/tags';
import {hasVacantBoardSlot} from './board-capacity';
import {applyDecember10Effect} from './december10-effects';
import { damageCanPinfall, isPandoraAbilitySource } from './pinfall';
import { MAX_HAND_SIZE } from "../rules/constants";
import type { GameState } from "../types/game-state";
import type { CardInstance, CardDefinition } from "../cards/types";
import type {
  CardEffect,
  CardAbility,
  StructuredTarget,
} from "../effects/types";
import { getActiveCardAbilities, getActiveCardKeywords } from "../cards/granted-text";
import { generateCard, getRandomCardGenerationCandidates } from "../cards/generation";
import { normalizeCardForZone } from "../cards/zone-state";
import { addCardsToHand } from "./hand-addition";
import { createDeterministicRandom } from "../random/random";
import { currentChampionAbility } from "../champions/types";
export type BalanceOperation =
  | "GENERATE_TEMPORARY_FREE_TECHNIQUE" | "ATTACK_LOWEST_HEALTH_ENEMY" | "RESUME_FORCED_ATTACK"
  | "RESOLVE_TECHNIQUE_CAST_REACTION"
  | "CHANCE_EFFECTS" | "CHRISTMAS_GIFT" | "CHRISTMAS_HANDS"
  | "ERASE_OTHER_WRESTLERS" | "GENERATE_REMAINING_GOLD_COST" | "DESTROY_HAND_UPCOST" | "EMERGENCY_SUPPLIES" | "MARK_DUEL"
  | "BUFF_TAG_ATTACK_PAIR"
  | "DRAW_HIGHEST_RARITY"
  | "SHUFFLE_ENEMY_CARD"
  | "PLACE_ENEMY_CARD_ON_TOP"
  | "STAR_KILLER_ARRIVAL"
  | "BUFF_TOP_WRESTLER_ATTACK"
  | "CONDITIONAL_FIELD_BUFF"
  | "COUNT_TAG_BUFF"
  | "ABSORB_REMOVED_STATS"
  | "DISTRIBUTE_RANDOM"
  | "REPEAT_ENTRY"
  | "SUMMON_RANDOM_ADJACENT"
  | "DRAIN_HEALTH_TO_ONE"
  | "SUMMON_FROM_DECK"
  | "BUFF_LAST_SUMMON"
  | "REFILL_RANDOM_HAND"
  | "REFILL_NAMED_HAND"
  | "DISTINCT_TAG_GROWTH"
  | "REVIVE_WITH_PENALTY"
  | "BUFF_FOR_REMOVED_TAG"
  | "GRANT_MESSENGER"
  | "DESTROY_SUMMON_HALF"
  | "RETIRE_HEAL_UPGRADE"
  | "PERSISTENT_CHAMPION_FOLLOWUP"
  | "ELITE_CHAMPION_ABILITY"
  | "DAMAGE_GENERATE_ON_RETIRE"
  | "GENERATE_RANDOM_MATCH"
  | "DAMAGE_REMAINING_ENEMIES"
  | "DISCOVER_CATALOG"
  | "PANDORA_DAMAGE"
  | "GRANT_DODGE_ONCE"
  | "FILL_BOARD"
  // 2026-12-09 비공개·비활성화 카드/챔피언 효과
  | "WANTED_REMOVED_NEIGHBORS"
  | "BOUNTY_HUNT"
  | "MARK_WANTED_DAMAGE"
  | "DAMAGE_ALL_HEAL_PER_RETIRE"
  | "SHUFFLE_TAGGED_INTO_DECK"
  | "P_PREPARE_EXPERIMENTS" | "COPY_FIELD_TEXT" | "TRANSFER_ENEMY_ATTACK" | "EXCHANGE_SELECTED_HAND" | "DRAW_NAMED_FROM_DECK"
  | "P_ABSORB_BATCH" | "P_ABSORB_AFTER_SUMMON" | "P_ABSORB_ONE" | "P_ABSORB_GAIN" | "ABSORB_SELECTED_ALLY";
export type BalanceEffectConfig = {
  operation: BalanceOperation;
  [key: string]: unknown;
};
type Context = NonNullable<GameState["targetingState"]>["triggerContext"];
type Runner = (
  state: GameState,
  source: CardInstance,
  effect: CardEffect,
  ids?: string[],
  context?: Context,
) => GameState;
type Enter = (
  state: GameState,
  playerId: string,
  card: CardInstance,
  slot: 0 | 1 | 2 | 3,
  cause: "SUMMON" | "REVIVE",
) => GameState;
type Trigger = (
  state: GameState,
  card: CardInstance,
  trigger: CardAbility["trigger"],
  context?: Context,
) => GameState;
const self: StructuredTarget = {
  zone: "BOARD",
  owner: "SELF",
  selection: "SELF",
  count: 1,
};
const field = (
  owner: StructuredTarget["owner"] = "SELF",
  selection: StructuredTarget["selection"] = "ALL",
): StructuredTarget => ({
  zone: "BOARD",
  owner,
  cardType: "WRESTLER",
  selection,
  count: selection === "ALL" ? 8 : 1,
});
const fx = (
  action: Extract<CardEffect, { type: "STRUCTURED" }>["action"],
  target?: StructuredTarget,
  values?: Extract<CardEffect, { type: "STRUCTURED" }>["values"],
): Extract<CardEffect, { type: "STRUCTURED" }> => ({
  type: "STRUCTURED",
  action,
  target,
  values:
    values?.definitionRef?.name && ["SUMMON", "GENERATE"].includes(action)
      ? { ...values, resolveByName: true }
      : values,
});
const passive = (state: GameState, playerId: string) =>
  state.players
    .find((p) => p.id === playerId)
    ?.board.filter((c): c is CardInstance =>
      Boolean(c && c.currentHealth > 0 && !c.isAbilityDisabled),
    ) ?? [];
export function upgradeGoldCost(state: GameState, playerId: string): number {
  return passive(state, playerId).some((c) =>
    getActiveCardAbilities(c).some(
      (a) => "waiveUpgradeCost" in a && a.waiveUpgradeCost,
    ),
  )
    ? 0
    : 1;
}
export function fieldInvulnerable(
  state: GameState,
  card: CardInstance,
): boolean {
  return getActiveCardAbilities(card).some(
    (a) =>
      "invulnerableWhileOtherAllyTag" in a &&
      a.invulnerableWhileOtherAllyTag &&
      state.players.some(
        (p) =>
          p.board.some((c) => c?.instanceId === card.instanceId) &&
          p.board.some(
            (c) =>
              c &&
              c.instanceId !== card.instanceId &&
              c.tags?.includes(a.invulnerableWhileOtherAllyTag!),
          ),
      ),
  );
}
function randomIndex(
  state: GameState,
  source: CardInstance,
  limit: number,
  salt: string,
) {
  return Math.floor(
    createDeterministicRandom(
      `${state.randomSeed ?? 0}:${source.instanceId}:${state.events.length}:${salt}`,
    )() * limit,
  );
}
function catalog(state: GameState) {
  return [
    ...new Map(
      [...(state.cardPool ?? []), ...(state.minionACardPool ?? [])].map((c) => [
        c.id,
        c,
      ]),
    ).values(),
  ].filter((c) => c.status !== "DISABLED");
}
function pool(state: GameState, source: CardInstance, c: BalanceEffectConfig) {
  return catalog(state).filter(
    (d) =>
      (!d.questExclusive || source.isChampionToken) &&
      (!c.tag || d.tags?.includes(String(c.tag))) &&
      (!Array.isArray(c.tagsAny) || matchesCardTagFilter(d,{tagsAny:c.tagsAny.map(String)})) &&
      (!c.cardType || d.cardType === c.cardType) &&
      (!c.rarity || d.rarity === c.rarity) &&
      (!c.excludeChampionRarity || d.rarity !== "CHAMPION") &&
      (!c.excludeChampionTokens || !d.isChampionToken) &&
      (!c.standardOnly || (d.status??'PUBLISHED')==='PUBLISHED'&&!d.isToken&&!d.isChampionToken&&d.rarity!=='TOKEN') &&
      (!Array.isArray(c.rarities) || c.rarities.includes(d.rarity)) &&
      (!c.excludeSource || d.id !== source.definitionId),
  );
}
/** Data-driven extensions reuse the ordinary damage/target/zone/entry interpreter. */
export function applyBalanceEffect(
  state: GameState,
  playerId: string,
  source: CardInstance,
  effect: Extract<CardEffect, { type: "STRUCTURED" }>,
  ids: string[] | undefined,
  context: Context,
  run: Runner,
  enter: Enter,
  trigger: Trigger,
): GameState | null {
  const c = effect.values?.balance;
  if (!c) return null;
  if(c.operation==='RESOLVE_TECHNIQUE_CAST_REACTION') {
    const live=state.players.find(player=>player.id===playerId)?.board.find(card=>card?.instanceId===source.instanceId);
    return live && live.currentHealth>0 ? trigger(state,live,'TECHNIQUE_CAST',{
      baseCost:typeof c.baseCost==='number'?c.baseCost:0,playedFromHand:c.playedFromHand===true,
    }) : state;
  }
  const legion=applyLegionEffect(state,playerId,source,effect,context);if(legion!==null)return legion;
  const christmas=applyChristmasEffect(state,playerId,source,effect,context,run);if(christmas!==null)return christmas;
  const december16=applyDecember16Effect(state,playerId,source,effect,ids,context,run);if(december16!==null)return december16;
  const latest=applyDecember10Effect(state,playerId,source,effect,ids,context,run);if(latest!==null)return latest;
  const owner = state.players.find((p) => p.id === playerId);
  if (!owner) return state;
  const num = (key: string, fallback = 0) =>
    typeof c[key] === "number" ? (c[key] as number) : fallback;
  const apply = (
    s: GameState,
    e: CardEffect,
    chosen?: string[],
    actor = source,
  ) => run(s, actor, e, chosen, context);
  const buff = (s: GameState, attack: number, health = 0) =>
    apply(s, fx("BUFF", self, { attack, health }));
  const found = state.players
    .flatMap((p) =>
      p.board
        .filter((x): x is CardInstance => Boolean(x))
        .map((card) => ({ player: p, card })),
    )
    .find((e) => e.card.instanceId === ids?.[0]);
  const chosen = (
    s: GameState,
    action: Extract<CardEffect, { type: "STRUCTURED" }>["action"],
    values: Extract<CardEffect, { type: "STRUCTURED" }>["values"],
    targetId = ids?.[0],
  ) =>
    targetId
      ? apply(
          s,
          fx(
            action,
            { zone: "BOARD", owner: "ALL", selection: "SAME_TARGET", count: 1 },
            values,
          ),
          [targetId],
        )
      : s;
  switch (c.operation) {
    case "DRAW_HIGHEST_RARITY": {
      const ranks:Record<string,number>={TOKEN:0,NORMAL:1,EPIC:2,LEGENDARY:3};
      const definitions=new Map(catalog(state).map(d=>[d.id,d]));
      let best=-1,rank=-1;
      owner.deck.forEach((card,i)=>{const d=definitions.get(card.definitionId);if(!d||d.rarity==='CHAMPION'||d.isChampionToken)return;const value=ranks[d.rarity??'NORMAL']??-1;if(value>rank){best=i;rank=value;}});
      if(best<0)return state;
      const next={...state,players:state.players.map(p=>p.id!==playerId?p:{...p,deck:[p.deck[best],...p.deck.filter((_,i)=>i!==best)]})};
      return apply(next,fx('DRAW',undefined,{amount:1}));
    }
    case "SHUFFLE_ENEMY_CARD":
    case "PLACE_ENEMY_CARD_ON_TOP": {
      const onTop = c.operation === "PLACE_ENEMY_CARD_ON_TOP";
      const enemy=state.players.find(p=>p.id!==playerId), candidates=catalog(state);
      const exact = candidates.find(d=>d.name===c.name);
      // '스타 킬러'처럼 띄어쓰기만 다른 참조는 한 장으로 확정될 때만 연결한다.
      const normalized = exact ? [] : candidates.filter(d=>d.name.replace(/\s/gu,'')===String(c.name).replace(/\s/gu,''));
      const definition = exact ?? (normalized.length === 1 ? normalized[0] : undefined);
      if(!enemy||!definition)return state;
      const generated=generateCard(definition,{instanceId:`${source.instanceId}:enemy-deck:${state.events.length}`,playerId:enemy.id,source:{type:'CARD',cardInstanceId:source.instanceId},reason:onTop?'PLACE_ON_ENEMY_DECK':'SHUFFLE_INTO_ENEMY_DECK',sourceContext:context?.sourceContext});
      const position=onTop?0:randomIndex(state,source,enemy.deck.length+1,'enemy-deck');
      return {...state,events:[...state.events,generated.event],players:state.players.map(p=>p.id!==enemy.id?p:{...p,deck:[...p.deck.slice(0,position),generated.card,...p.deck.slice(position)]})};
    }
    case "STAR_KILLER_ARRIVAL": {
      if(!owner.hand.some(card=>card.instanceId===source.instanceId))return state;
      let arrival=-1;for(let i=state.events.length-1;i>=0;i--)if(['CARD_DRAWN','CARD_ADDED_TO_HAND'].includes(state.events[i].type)&&state.events[i].cardInstanceId===source.instanceId){arrival=i;break;}
      const key=`star-arrival:${source.instanceId}:${arrival}`;
      if(state.consumedRuleKeys?.includes(key))return state;
      const definition=catalog(state).find(d=>d.id===source.definitionId);
      if(!definition)return state;
      let n:GameState={...state,consumedRuleKeys:[...(state.consumedRuleKeys??[]),key],events:[...state.events,{type:'CARD_REVEALED',playerId,cardInstanceId:source.instanceId,cardDefinitionId:source.definitionId,reason:'STAR_KILLER_ARRIVAL',revealedCard:{definitionId:source.definitionId,name:definition.name,cost:source.currentCost,attack:source.currentAttack,health:source.currentHealth,rulesText:definition.rulesText,imageUrl:definition.imageUrl}}]};
      const wanted=state.players.flatMap(p=>[...p.board,...(c.includeHand?p.hand:[])].filter((card):card is CardInstance=>!!card&&getActiveCardKeywords(card).includes('WANTED')).map(card=>card.instanceId));
      n=apply(n,fx('DESTROY',{zone:'BOARD',...(c.includeHand?{zones:['BOARD','HAND'] as const}:{}),owner:'ALL',selection:'ALL',cardType:'WRESTLER',count:c.includeHand?28:8,filter:{keyword:'WANTED'}}));
      if(n.status==='FINISHED')return n;
      const destroyed=new Set(n.events.slice(state.events.length).filter(e=>e.type==='CARD_DESTROYED'&&wanted.includes(e.cardInstanceId??'')).map(e=>e.cardInstanceId));
      if(!n.players.find(p=>p.id===playerId)?.hand.some(card=>card.instanceId===source.instanceId))return n;
      n=apply(n,fx('BUFF',{zone:'HAND',owner:'SELF',selection:'SELF',count:1},{attack:destroyed.size*(c.attackPerDestroyed===undefined?2:num('attackPerDestroyed')),health:destroyed.size*num('healthPerDestroyed')}));
      let enemy=n.players.find(p=>p.id!==playerId);
      if(!enemy)return n;
      if(enemy.board.every(Boolean)){
        const cheapest=enemy.board.filter((card):card is CardInstance=>!!card).reduce((a,b)=>b.currentCost<a.currentCost?b:a);
        n=chosen(n,'DESTROY',undefined,cheapest.instanceId);
        if(n.status==='FINISHED')return n;
        enemy=n.players.find(p=>p.id===enemy!.id)!;
      }
      const slot=enemy.board.findIndex(card=>card===null),card=n.players.find(p=>p.id===playerId)?.hand.find(c=>c.instanceId===source.instanceId);
      if(slot<0||!card)return n;
      n={...n,players:n.players.map(p=>p.id!==playerId?p:{...p,hand:p.hand.filter(c=>c.instanceId!==source.instanceId)})};
      return enter(n,enemy.id,card,slot as 0|1|2|3,'SUMMON');
    }
    case "BUFF_TAG_ATTACK_PAIR": {
      const attacker=owner.board.find(card=>card?.instanceId===context?.attackerInstanceId);
      if(!attacker||attacker.instanceId===source.instanceId||!attacker.tags?.includes(String(c.tag)))return state;
      return buff(chosen(state,"BUFF",{attack:num("attack")},attacker.instanceId),num("attack"));
    }
    case "BUFF_TOP_WRESTLER_ATTACK": {
      const top = owner.deck.find((d) => d.cardType === "WRESTLER");
      return top
        ? apply(
            state,
            fx(
              "BUFF",
              {
                zone: "DECK",
                owner: "SELF",
                selection: "SAME_TARGET",
                count: 1,
              },
              { attack: source.currentAttack },
            ),
            [top.instanceId],
          )
        : state;
    }
    case "CONDITIONAL_FIELD_BUFF": {
      const others = owner.board.filter((d): d is CardInstance =>
        Boolean(d && d.instanceId !== source.instanceId),
      );
      const special = others.some((d) =>
        (
          state.cardPool?.find((x) => x.id === d.definitionId)?.name ?? ""
        ).includes(String(c.nameIncludes)),
      );
      if (!special && !others.some((d) => d.tags?.includes(String(c.tag))))
        return state;
      let n = buff(
        state,
        special ? num("alternateAttack") : num("attack"),
        num("health"),
      );
      return special && c.keyword
        ? apply(n, fx("ADD_KEYWORD", self, { keyword: c.keyword as any }))
        : n;
    }
    case "COUNT_TAG_BUFF": {
      const cards = (Array.isArray(c.zones) ? c.zones : ["BOARD"])
        .flatMap((z) =>
          z === "HAND"
            ? owner.hand
            : z === "GRAVEYARD"
              ? owner.graveyard
              : owner.board,
        )
        .filter((d) => d && d.tags?.includes(String(c.tag)));
      return buff(
        state,
        cards.length * num("attack"),
        cards.length * num("health"),
      );
    }
    case "BUFF_FOR_REMOVED_TAG":
      return context?.removedTarget?.tags?.includes(String(c.tag))
        ? buff(state, num("attack"), num("health"))
        : state;
    case "ABSORB_REMOVED_STATS": {
      const victim = context?.removedTarget;
      return victim
        ? buff(
            state,
            Math.floor(victim.currentAttack * num("fraction", 0.5)),
            Math.floor(victim.maxHealth * num("fraction", 0.5)),
          )
        : state;
    }
    case "REPEAT_ENTRY":
      if(c.requiredRemovedKeyword&&(!context?.removedTarget||!getActiveCardKeywords(context.removedTarget).includes(c.requiredRemovedKeyword as any)))return state;
      return trigger(state, source, "ENTER_FIELD");
    case "DISTRIBUTE_RANDOM": {
      let n = state;
      for (let i = 0; i < num("amount"); i++) {
        const p = n.players.find((p) =>
          c.owner === "ENEMY" ? p.id !== playerId : p.id === playerId,
        );
        const candidates =
          p?.board.filter((d): d is CardInstance =>
            Boolean(d && d.currentHealth > 0),
          ) ?? [];
        if (!candidates.length) break;
        const card =
          candidates[
            randomIndex(n, source, candidates.length, `distribute:${i}`)
          ];
        n = apply(
          n,
          fx(
            c.stat === "DAMAGE" ? "DAMAGE" : "BUFF",
            {
              zone: "BOARD",
              owner: c.owner === "ENEMY" ? "ENEMY" : "SELF",
              selection: "SAME_TARGET",
              count: 1,
            },
            c.stat === "DAMAGE"
              ? { amount: 1, resolvedAutomaticTarget: true }
              : { attack: 1, resolvedAutomaticTarget: true },
          ),
          [card.instanceId],
        );
      }
      return n;
    }
    case "DRAIN_HEALTH_TO_ONE": {
      if (!found) return state;
      const difference = Math.max(0, found.card.currentHealth - 1);
      return buff(
        chosen(state, "SET_STAT", {
          stat: "HEALTH",
          amount: 1,
          currentHealthOnly: true,
        }),
        difference,
      );
    }
    case "SUMMON_FROM_DECK": {
      const slot = owner.board.findIndex((x) => !x);
      const candidates = owner.deck.filter(
        (d) => d.cardType === "WRESTLER" && d.tags?.includes(String(c.tag)),
      );
      if (
        slot < 0 ||
        !candidates.length ||
        !hasVacantBoardSlot(state, playerId)
      )
        return state;
      const card =
        candidates[
          randomIndex(state, source, candidates.length, "deck-summon")
        ];
      const n = {
        ...state,
        players: state.players.map((p) =>
          p.id !== playerId
            ? p
            : {
                ...p,
                deck: p.deck.filter((d) => d.instanceId !== card.instanceId),
              },
        ),
      };
      const entered = enter(n, playerId, card, slot as 0 | 1 | 2 | 3, "SUMMON");
      const live = entered.players
        .find((p) => p.id === playerId)
        ?.board.find((d) => d?.instanceId === card.instanceId);
      return live ? trigger(entered, live, "ENTER_FIELD") : entered;
    }
    case "BUFF_LAST_SUMMON": {
      const id = lastSourceSummon(state, source);
      return id
        ? chosen(
            state,
            "BUFF",
            { attack: num("attack"), health: num("health") },
            id,
          )
        : state;
    }
    case "REFILL_NAMED_HAND": {
      const count=state.players.find(p=>p.id===playerId)?.hand.length??0;
      const next=apply(state,fx('MOVE_TO_DECK',{zone:'HAND',owner:'SELF',selection:'ALL',count:MAX_HAND_SIZE}));
      const definitionRef=c.definitionId?{id:String(c.definitionId)}:{name:String(c.name)};
      return count>0?apply(next,fx('GENERATE',undefined,{definitionRef,count})):next;
    }
    case "REFILL_RANDOM_HAND": {
      let n = apply(
        state,
        fx(
          "MOVE_TO_DECK",
          { zone: "HAND", owner: "SELF", selection: "ALL", count: 20 },
          { preserveStats: true },
        ),
      );
      for (
        let i = 0;
        i < MAX_HAND_SIZE &&
        (n.players.find((p) => p.id === playerId)?.hand.length ?? 0) <
          MAX_HAND_SIZE;
      ) {
        const candidates = c.randomScope === "FULL" ? getRandomCardGenerationCandidates(n.minionACardPool ?? n.cardPool ?? [], {randomScope:'FULL'}) : pool(n, source, {
          operation: "GENERATE_RANDOM_MATCH",
        });
        if (!candidates.length) break;
        const d =
          candidates[randomIndex(n, source, candidates.length, `refill:${i}`)];
        // 무작위 후보로 검증한 정의를 공통 생성·손패 추가 경로로 전달한다.
        // 이름 지정 소환 경로를 거치면 완전 무작위에 허용된 전용 토큰이 누락된다.
        const generated = generateCard(d, {
          instanceId: `${source.instanceId}:GENERATE:${n.events.length}:0`,
          playerId,
          source: {type:'CARD',cardInstanceId:source.instanceId},
          sourceDefinitionId: source.definitionId,
          sourceContext: context?.sourceContext ?? {sourcePlayerId:playerId,sourceActionType:'CARD_EFFECT',sourceEffectId:source.definitionId},
          creationEventIndex: n.events.length,
          reason: 'GENERATE',
          statModifiers: {cost:-num('costReduction'),attack:-num('attackReduction'),health:-num('healthReduction')},
        });
        if (typeof c.minimumCost === 'number') generated.card.currentCost = Math.max(c.minimumCost,generated.card.currentCost);
        n = addCardsToHand({...n,events:[...n.events,generated.event]},playerId,[{card:normalizeCardForZone(generated.card,'HAND')}]);
        i++;
      }
      return n;
    }
    case "DISTINCT_TAG_GROWTH": {
      const distinct = new Set(
        [...owner.board, ...owner.graveyard]
          .filter((d): d is CardInstance =>
            Boolean(
              d &&
              d.definitionId !== source.definitionId &&
              d.tags?.includes(String(c.tag)),
            ),
          )
          .map((d) => d.definitionId),
      );
      let n = buff(state, distinct.size * 2, distinct.size * 2);
      for (const [at, keyword] of [
        [1, "SURPRISE"],
        [2, "DEFENSE"],
        [3, "ARMOR"],
        [4, "DODGE"],
        [5, "IMMUNE"],
      ] as const)
        if (distinct.size >= at)
          n = apply(
            n,
            fx(
              keyword === "ARMOR" ? "BUFF" : "ADD_KEYWORD",
              self,
              keyword === "ARMOR" ? { armorGain: 1 } : { keyword },
            ),
          );
      return n;
    }
    case "REVIVE_WITH_PENALTY": {
      const slot = owner.board.findIndex((d) => !d),
        card = owner.graveyard.find((d) => d.instanceId === source.instanceId);
      if (
        !card ||
        slot < 0 ||
        !hasVacantBoardSlot(state, playerId) ||
        source.maxHealth + num("health") <= 0
      )
        return state;
      const revived = {
        ...card,
        currentAttack: Math.max(0, source.currentAttack + num("attack")),
        maxHealth: source.maxHealth + num("health"),
        currentHealth: source.maxHealth + num("health"),
      };
      return enter(
        {
          ...state,
          players: state.players.map((p) =>
            p.id !== playerId
              ? p
              : {
                  ...p,
                  graveyard: p.graveyard.filter(
                    (d) => d.instanceId !== card.instanceId,
                  ),
                },
          ),
        },
        playerId,
        revived,
        slot as 0 | 1 | 2 | 3,
        "REVIVE",
      );
    }
    case "GRANT_MESSENGER": {
      if (!found) return state;
      const n = chosen(state, "BUFF", {
        attack: num("attack"),
        health: num("health"),
      });
      const grant: CardDefinition = {
        id: "granted-messenger:" + String(c.kind),
        name: c.kind === "DARK" ? "어둠의 기사" : String(c.kind).startsWith('KNOWLEDGE')?'지식의 기사':'파괴의 기사',
        cardType: "WRESTLER",
        isToken: true,
        isChampionToken: false,
        cost: 0,
        attack: 0,
        health: 1,
        keywords: [],
        rulesText: "",
        abilities:
          c.kind === "DARK"
            ? [
                {
                  trigger: "BEFORE_ATTACK",
                  effects: [
                    fx("MODIFY_STAT", field("ENEMY", "SAME_TARGET"), {
                      drainAttackFraction: 0.5,
                      stat: "ATTACK",
                    }),
                  ],
                },
                {
                  trigger: "BEFORE_DAMAGE",
                  effects: [
                    fx("MODIFY_STAT", field("ENEMY", "LAST_ATTACKER"), {
                      drainAttackFraction: 0.5,
                      stat: "ATTACK",
                    }),
                  ],
                },
              ]
            : c.kind==='KNOWLEDGE_GENERATE'||c.kind==='KNOWLEDGE_GENERATE_ALLY' ? [
                {trigger:'SELF_ATTACK',effects:[fx('GENERATE',{zone:'HAND',owner:'SELF',selection:'RANDOM',randomScope:'STANDARD',count:1},{count:1,destination:'HAND',generatedModifiers:{cost:-1}})]},
                {trigger:'SELF_ENTERED',effects:[],cardGainGrowth:{attack:1,health:1,generatedOnly:true,
                  ...(c.kind==='KNOWLEDGE_GENERATE_ALLY'?{target:{zone:'BOARD',owner:'SELF',cardType:'WRESTLER',selection:'RANDOM',count:1,filter:{excludeSource:true}}}:{}),
                }},
              ] : c.kind==='KNOWLEDGE' ? [
                {trigger:'SELF_ATTACK',effects:[fx('DRAW',undefined,{amount:1})]},
                {trigger:'SELF_ENTERED',effects:[],cardGainGrowth:{attack:1,health:1}},
              ] : [
                {
                  trigger: "ANY_BEFORE_RETIRE",
                  effects: [],
                  retirementReplacementScope: "SOURCE_CAUSED_ENEMY",
                },
                {
                  trigger: "CARD_DESTROYED",
                  effects: [fx("BUFF", self, { attack: 1, health: 1 })],
                },
              ],
      };
      return chosen(n, "GRANT_RANDOM_CARD_TEXT", { definition: grant });
    }
    case "DESTROY_SUMMON_HALF": {
      if (!found) return state;
      const n = chosen(state, "DESTROY", {});
      if (
        !n.events
          .slice(state.events.length)
          .some(
            (e) =>
              e.type === "CARD_DESTROYED" &&
              e.cardInstanceId === found.card.instanceId,
          )
      )
        return n;
      return apply(
        n,
        fx("SUMMON", undefined, {
          definitionRef: { name: String(c.name) },
          generatedModifiers: {
            attack: Math.floor(found.card.currentAttack / 2),
            health: Math.floor(found.card.currentHealth / 2),
          },
          count: 1,
        }),
      );
    }
    case "RETIRE_HEAL_UPGRADE": {
      if (!found) return state;
      let n = chosen(state, c.destroy ? "DESTROY" : "RETIRE", {});
      if (
        n.events
          .slice(state.events.length)
          .some(
            (e) =>
              e.type === (c.destroy ? "CARD_DESTROYED" : "CARD_RETIRED") &&
              e.cardInstanceId === found.card.instanceId,
          )
      )
        n = apply(
          n,
          fx(
            "HEAL",
            { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 },
            { amount: Math.max(0, found.card.currentHealth) },
          ),
        );
      if (owner.champion?.id === "0db142af-750e-4929-a464-5daf1bc75452") {
        const base = currentChampionAbility(owner.champion)!;
        n = {
          ...n,
          players: n.players.map((p) =>
            p.id !== playerId
              ? p
              : {
                  ...p,
                  champion: {
                    ...p.champion!,
                    abilityOverride: {
                      ...base,
                      id: base.id + ":enemy-targets",
                      description:
                        base.description +
                        "\n상대 챔피언: 상대 손패의 무작위 카드 비용 +1 (최대 6). 상대 선수: 공격력 -1.",
                      effects: [
                        fx(
                          "DAMAGE",
                          {
                            zone: "CHARACTER",
                            owner: "ALL",
                            selection: "PLAYER_CHOICE",
                            count: 1,
                          },
                          {
                            amount: 1,
                            purpleRainFollowup: true,
                            purpleRainEnemyTargets: true,
                          },
                        ),
                      ],
                    },
                  },
                },
          ),
        };
      }
      return n;
    }
    case "PERSISTENT_CHAMPION_FOLLOWUP":
      return {
        ...state,
        players: state.players.map((p) =>
          p.id !== playerId || !p.champion
            ? p
            : {
                ...p,
                champion: {
                  ...p.champion,
                  finisherGoldBonus:
                    (p.champion.finisherGoldBonus ?? 0) + num("gold"),
                  abilityAfterEffects: [
                    ...(p.champion.abilityAfterEffects ?? []),
                    ...(c.effect
                      ? [
                          {
                            type: "STRUCTURED",
                            ...(c.effect as object),
                            values: {
                              ...((c.effect as any).values ?? {}),
                              ...((c.effect as any).values?.definitionRef?.name
                                ? { resolveByName: true }
                                : {}),
                            },
                          } as CardEffect,
                        ]
                      : []),
                  ],
                },
              },
        ),
      };
    case "FILL_BOARD": {
      const count = owner.board.filter((d) => !d).length;
      return count
        ? apply(
            state,
            fx("SUMMON", undefined, {
              definitionRef: { name: String(c.name) },
              count,
            }),
          )
        : state;
    }
    case "ELITE_CHAMPION_ABILITY": {
      const base = currentChampionAbility(owner.champion);
      if (!base || !owner.champion) return state;
      const elite = fx("SUMMON", undefined, {
        definitionRef: { name: "엘리트 용병" },
        count: 1,
      });
      const namedSummon = (
        e: import("../champions/types").ChampionEffect,
        name: string,
      ) =>
        e.type === "STRUCTURED" &&
        e.action === "SUMMON" &&
        (e.values?.definitionRef?.name === name ||
          e.values?.definitionRef?.id ===
            catalog(state).find((d) => d.name === name)?.id);
      const summonsMercenary = base.effects.some((e) => namedSummon(e, "용병"));
      const alreadyElite = base.effects.some((e) =>
        namedSummon(e, "엘리트 용병"),
      );
      return {
        ...state,
        players: state.players.map((p) =>
          p.id !== playerId
            ? p
            : {
                ...p,
                champion: {
                  ...p.champion!,
                  abilityOverride: {
                    ...base,
                    id: base.id + ":elite",
                    description: summonsMercenary
                      ? base.description.replaceAll("용병", "엘리트 용병")
                      : alreadyElite
                        ? base.description
                        : base.description + "\n엘리트 용병을 1장 소환합니다.",
                    effects: summonsMercenary
                      ? base.effects.map((e) =>
                          namedSummon(e, "용병") ? elite : e,
                        )
                      : alreadyElite
                        ? base.effects
                        : [...base.effects, elite],
                  },
                },
              },
        ),
      };
    }
    case "DAMAGE_GENERATE_ON_RETIRE": {
      if (!found) return state;
      const n = chosen(state, "DAMAGE", { amount: num("amount") });
      if (
        !n.events
          .slice(state.events.length)
          .some(
            (e) =>
              e.type === "CARD_RETIRED" &&
              e.cardInstanceId === found.card.instanceId,
          )
      )
        return n;
      if (c.summonName)
        return apply(
          n,
          fx("SUMMON", undefined, {
            definitionRef: { name: String(c.summonName) },
            count: 1,
          }),
        );
      return applyBalanceEffect(
        n,
        playerId,
        source,
        fx("BUFF", undefined, {
          balance: { ...c, operation: "GENERATE_RANDOM_MATCH" },
        }) as Extract<CardEffect, { type: "STRUCTURED" }>,
        undefined,
        context,
        run,
        enter,
        trigger,
      )!;
    }
    case "GENERATE_RANDOM_MATCH": {
      if(c.requireNextTurnBonus&&owner.nextTurnGoldBonus<=0)return state;
      const candidates = pool(state, source, c);
      if (!candidates.length) return state;
      const d =
        candidates[
          randomIndex(state, source, candidates.length, "generate-match")
        ];
      return apply(
        state,
        fx("GENERATE", undefined, {
          definitionRef: { id: d.id },
          count: 1,
          generatedModifiers: {
            cost: c.cost === 0 ? -d.cost : -num("costReduction"),
            attack:num('attack')+(c.buffIfAllyTag&&owner.board.some(card=>card&&hasCardTag({tags:[...(card.tags??[]),...(card.grantedTags??[])]},String(c.buffIfAllyTag)))?num('conditionalAttack'):0),health:num('health')+(c.buffIfAllyTag&&owner.board.some(card=>card&&hasCardTag({tags:[...(card.tags??[]),...(card.grantedTags??[])]},String(c.buffIfAllyTag)))?num('conditionalHealth'):0),
          },
          ...(c.keyword?{generatedKeywords:[c.keyword as any]}:{}),
        }),
      );
    }
    case "DAMAGE_REMAINING_ENEMIES": {
      const start = state.events.reduce(
        (last, e, i) =>
          e.type === "CARD_PLAYED" && e.cardInstanceId === source.instanceId
            ? i
            : last,
        -1,
      );
      const hit = state.events
        .slice(start + 1)
        .find(
          (e) =>
            e.type === "DAMAGE_DEALT" &&
            e.source?.type === "CARD" &&
            e.source.cardInstanceId === source.instanceId &&
            e.target?.type === "CARD",
        );
      const previous =
        hit?.target?.type === "CARD" ? [hit.target.cardInstanceId] : [];
      let n = state;
      for (const p of state.players.filter((p) => p.id !== playerId))
        for (const card of p.board)
          if (card && !previous.includes(card.instanceId))
            n = chosen(n, "DAMAGE", { amount: num("amount") }, card.instanceId);
      return apply(
        n,
        fx(
          "DAMAGE",
          { zone: "PLAYER", owner: "ENEMY", selection: "ALL", count: 1 },
          { amount: num("amount") },
        ),
      );
    }
    case "SUMMON_RANDOM_ADJACENT": {
      if (source.boardSlot === null) return state;
      let n = state;
      const slots=c.side==='LEFT' ? [source.boardSlot-1] : c.side==='RIGHT' ? [source.boardSlot+1] : [source.boardSlot-1,source.boardSlot+1];
      for (const slot of slots) {
        if (
          slot < 0 ||
          slot > 3 ||
          n.players.find((p) => p.id === playerId)?.board[slot]
        )
          continue;
        const candidates = pool(n, source, {
          ...c,
          excludeSource: true,
          cardType: "WRESTLER",
        });
        if (!candidates.length) break;
        const d =
          candidates[
            randomIndex(n, source, candidates.length, `adjacent:${slot}`)
          ];
        const generated = generateCard(d, {
          instanceId: `${source.instanceId}:adjacent:${state.events.length}:${slot}`,
          playerId,
          source: { type: "CARD", cardInstanceId: source.instanceId },
          reason: "SUMMON",
          isGenerated: true,
        });
        n = enter(
          { ...n, events: [...n.events, generated.event] },
          playerId,
          generated.card,
          slot as 0 | 1 | 2 | 3,
          "SUMMON",
        );
        n = chosen(
          n,
          "ADD_KEYWORD",
          { keyword: c.keyword as any },
          generated.card.instanceId,
        );
      }
      return n;
    }
    case "DISCOVER_CATALOG": {
      let candidates = pool(state, source, c);
      const chosen: CardDefinition[] = [];
      while (candidates.length && chosen.length < num("count", 3)) {
        const index = randomIndex(
          state,
          source,
          candidates.length,
          "discover:" + chosen.length,
        );
        chosen.push(candidates[index]);
        candidates = candidates.filter((d) => d.id !== candidates[index].id);
      }
      if (!chosen.length) return state;
      const pending = state.targetingState;
      return {
        ...state,
        targetingState: {
          active: true,
          playerId,
          sourceInstanceId: source.instanceId,
          sourceCard: source,
          effects: [],
          effectIndex: 0,
          selectedTargetIds: [],
          lastTargetIds: [],
          validTargetIds: chosen.map((d) => "catalog:" + d.id),
          minTargets: 1,
          maxTargets: 1,
          mandatory: true,
          cancelable: false,
          catalogChoice: { definitionIds: chosen.map((d) => d.id) },
          continuation: pending,
        },
      };
    }
    case "WANTED_REMOVED_NEIGHBORS": {
      // 핀폴로 처치한 카드가 있던 칸의 양옆 상대 선수에게 '수배'.
      const victim = context?.removedTarget;
      const slot = victim?.boardSlot;
      if (!victim || slot === null || slot === undefined) return state;
      const victimOwner = state.players.find((p) => p.graveyard.some((card) => card.instanceId === victim.instanceId)) ?? state.players.find((p) => p.id !== playerId);
      if (!victimOwner) return state;
      let n = state;
      for (const card of victimOwner.board)
        if (card && card.instanceId !== victim.instanceId && card.boardSlot !== null && Math.abs(card.boardSlot - slot) === 1)
          n = chosen(n, "ADD_KEYWORD", { keyword: "WANTED", resolvedAutomaticTarget: true }, card.instanceId);
      return n;
    }
    case "MARK_WANTED_DAMAGE": {
      if (!found) return state;
      // 수배 여부는 부여 전 상태로 판정하고, 추가량을 포함한 단일 피해로 처리한다.
      const already = getActiveCardKeywords(found.card).includes("WANTED");
      return chosen(chosen(state, "ADD_KEYWORD", {keyword:"WANTED"}), "DAMAGE", {
        amount:num("amount",2)+(already?num("bonus",1):0),
      });
    }
    case "BOUNTY_HUNT": {
      // 고른 상대 선수에게 '수배'. 이미 수배였다면 상대 손패 선수 2장을 공개하고 그 카드들에게도 '수배'.
      if (!found) return state;
      const already = getActiveCardKeywords(found.card).includes("WANTED");
      let n = chosen(state, "ADD_KEYWORD", { keyword: "WANTED" });
      if (!already) return n;
      const enemy = n.players.find((p) => p.id !== playerId);
      if (!enemy) return n;
      const wrestlers = enemy.hand.filter((card) => card.cardType === "WRESTLER");
      const picked: CardInstance[] = [];
      const pool = [...wrestlers];
      for (let k = 0; k < num("reveal", 2) && pool.length; k++)
        picked.push(pool.splice(randomIndex(n, source, pool.length, `bounty-${k}`), 1)[0]!);
      if (!picked.length) return n;
      const catalogById = new Map(catalog(n).map((d) => [d.id, d]));
      n = { ...n, events: [...n.events, ...picked.map((card) => {
        const d = catalogById.get(card.definitionId);
        return { type: "CARD_REVEALED" as const, playerId: enemy.id, cardInstanceId: card.instanceId, cardDefinitionId: card.definitionId, reason: "BOUNTY_HUNT",
          revealedCard: { definitionId: card.definitionId, name: d?.name ?? "", cost: card.currentCost, attack: card.currentAttack, health: card.currentHealth, rulesText: d?.rulesText ?? "", imageUrl: d?.imageUrl } };
      })] } as GameState;
      const ids = new Set(picked.map((card) => card.instanceId));
      return { ...n, players: n.players.map((p) => p.id !== enemy.id ? p : { ...p, hand: p.hand.map((card) => ids.has(card.instanceId) ? { ...card, keywords: [...new Set([...card.keywords, "WANTED" as const])] } : card) }) };
    }
    case "DAMAGE_ALL_HEAL_PER_RETIRE": {
      // 상대 선수 전원에게 피해, 이 효과로 리타이어한 수만큼 내 챔피언 회복.
      const enemy = state.players.find((p) => p.id !== playerId);
      const victims = new Set(enemy?.board.filter((card): card is CardInstance => Boolean(card)).map((card) => card.instanceId) ?? []);
      const start = state.events.length;
      let n = apply(state, fx("DAMAGE", field("ENEMY", "ALL"), { amount: num("amount", 1) }));
      const retired = new Set(n.events.slice(start).filter((e) => (e.type === "CARD_RETIRED" || e.type === "CARD_DESTROYED") && victims.has(e.cardInstanceId ?? "")).map((e) => e.cardInstanceId));
      if (retired.size && n.status !== "FINISHED")
        n = apply(n, fx("HEAL", { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 }, { amount: retired.size * num("healPer", 1) }));
      return n;
    }
    case "SHUFFLE_TAGGED_INTO_DECK": {
      // 태그가 붙은 카드 종류를 한 장씩 내 덱의 무작위 위치에 섞어 넣는다.
      const tag = String(c.tag ?? "");
      const kinds = [...new Map(catalog(state).filter((d) => d.tags?.includes(tag)).map((d) => [d.id, d])).values()]
        .sort((a, b) => a.id.localeCompare(b.id));
      let n = state;
      kinds.forEach((definition, k) => {
        const me = n.players.find((p) => p.id === playerId)!;
        const generated = generateCard(definition, { instanceId: `${source.instanceId}:tag-deck:${k}:${n.events.length}`, playerId, source: { type: "CARD", cardInstanceId: source.instanceId }, reason: "SHUFFLE_INTO_DECK", sourceContext: context?.sourceContext });
        const position = randomIndex(n, source, me.deck.length + 1, `tag-deck-${k}`);
        n = { ...n, events: [...n.events, generated.event], players: n.players.map((p) => p.id !== playerId ? p : { ...p, deck: [...p.deck.slice(0, position), generated.card, ...p.deck.slice(position)] }) };
      });
      return n;
    }
    case "PANDORA_DAMAGE": {
      let n = state;
      // Old saved multi-select frames must never damage multiple wrestlers.
      for (const id of (ids ?? []).slice(0, 1)) {
        const victim = n.players
          .flatMap((p) => p.board)
          .find((d) => d?.instanceId === id);
        if (!victim) continue;
        const start = n.events.length;
        n = chosen(n, "DAMAGE", { amount: num("amount", 1) }, id);
        if (
          n.events
            .slice(start)
            .some(
              (e) =>
                e.type === "CARD_RETIRED" &&
                e.cardInstanceId === id &&
                e.exactZero &&
                e.source?.type === "CARD" &&
                e.source.cardInstanceId === source.instanceId &&
                e.sourceContext?.sourcePlayerId === playerId &&
                isPandoraAbilitySource(source, e.sourceContext) &&
                (!context?.sourceContext?.rootSourceEventId ||
                  e.sourceContext.rootSourceEventId === context.sourceContext.rootSourceEventId),
            )
        )
          n = apply(
            n,
            fx(
              "HEAL",
              { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 },
              { amount: 2 },
            ),
          );
      }
      return n;
    }
    case "GRANT_DODGE_ONCE": {
      let n = state;
      const eligible = owner.board.filter((d): d is CardInstance =>
        Boolean(d && !d.championDodgeGranted && ids?.includes(d.instanceId)),
      ).slice(0,1);
      for (const card of eligible) {
        n = chosen(n, "ADD_KEYWORD", { keyword: "DODGE" }, card.instanceId);
        n = {
          ...n,
          players: n.players.map((p) =>
            p.id !== playerId
              ? p
              : {
                  ...p,
                  board: p.board.map((d) =>
                    d?.instanceId === card.instanceId
                      ? { ...d, championDodgeGranted: true }
                      : d,
                  ) as typeof p.board,
                },
          ),
        };
      }
      return n;
    }
  }
  return null;
}
/**
 * 핀폴 판정 (하스스톤 '명예로운 처치' 방식, 2026-11-26):
 * - 쓰러뜨린 그 피해가 체력을 정확히 0으로 만들어야 한다 (남는 피해 = 과잉 처치는 아님)
 * - 피해를 준 쪽 주인의 턴에만 발동
 * - 예전엔 '마지막 체력 변화'로 판정해서, 0이 된 뒤 최대 체력 변화 같은 게 끼면 핀폴이 사라졌다
 */
export function exactZeroDamage(state: GameState, card: CardInstance): boolean {
  if (card.currentHealth !== 0) return false;
  const last = [...state.events]
    .reverse()
    .find((e) => e.type === "DAMAGE_DEALT" && e.target?.type === "CARD" && e.target.cardInstanceId === card.instanceId && Number(e.amount) > 0);
  const dealer = last?.sourceContext?.sourcePlayerId ?? last?.playerId;
  return Boolean(
    last &&
    last.after === 0 &&
    Number(last.before) > 0 &&
    (!state.activePlayerId || dealer === state.activePlayerId) &&
    damageCanPinfall(state, last),
  );
}
/** Creation in hand/deck is separate from field entry; a generated summon is buffed by entry only. */
export function applyGeneratedTagAuras(
  state: GameState,
  eventStart: number,
  run: Runner,
): GameState {
  let next = state;
  for (let i = eventStart; i < state.events.length; i++) {
    const event = state.events[i];
    if (
      event.type !== "CARD_GENERATED" ||
      !event.playerId ||
      !event.cardInstanceId
    )
      continue;
    if (
      state.events
        .slice(i + 1)
        .some(
          (e) =>
            e.type === "ENTER_FIELD" &&
            e.cardInstanceId === event.cardInstanceId,
        )
    )
      continue;
    const owner = next.players.find((p) => p.id === event.playerId);
    if (!owner) continue;
    for (const source of passive(next, owner.id))
      for (const ability of getActiveCardAbilities(source)) {
        if ("generatedCostReduction" in ability && ability.generatedCostReduction) {
          // 리제트: 이 카드가 필드에 있는 동안 내가 생성한 카드의 비용 감소(최소값 유지)
          const entered = next.events.reduce((last, e, index) => e.type === "ENTER_FIELD" && e.cardInstanceId === source.instanceId ? index : last, -1);
          const costKey = `generated-cost:${i}:${event.cardInstanceId}:${source.instanceId}`;
          if (entered >= 0 && entered < i && !next.consumedNewCardEventKeys?.includes(costKey)) {
            const { amount, minimum } = ability.generatedCostReduction;
            const lower = (card: CardInstance) => card.instanceId !== event.cardInstanceId ? card
              : { ...card, currentCost: Math.max(Math.min(card.currentCost, minimum), card.currentCost - amount) };
            const holder = next.players.find((p) => p.id === owner.id)!;
            if ([...holder.hand, ...holder.deck].some((d) => d.instanceId === event.cardInstanceId))
              next = { ...next, consumedNewCardEventKeys: [...(next.consumedNewCardEventKeys ?? []), costKey],
                players: next.players.map((p) => p.id !== owner.id ? p : { ...p, hand: p.hand.map(lower), deck: p.deck.map(lower) }) };
          }
          continue;
        }
        if (
          !("generatedCardTagBuff" in ability) ||
          !ability.generatedCardTagBuff
        )
          continue;
        const grant = ability.generatedCardTagBuff,
          key = `generated-tag:${i}:${event.cardInstanceId}:${source.instanceId}`;
        if (next.consumedNewCardEventKeys?.includes(key)) continue;
        const card =
          [...owner.hand, ...owner.deck].find(
            (d) => d.instanceId === event.cardInstanceId,
          ) ??
          next.targetingState?.handAddition?.cards.find(
            (c) => c.card.instanceId === event.cardInstanceId,
          )?.card;
        if (!card?.tags?.includes(grant.tag)) continue;
        next = {
          ...next,
          consumedNewCardEventKeys: [
            ...(next.consumedNewCardEventKeys ?? []),
            key,
          ],
        };
        const zone = owner.hand.some((d) => d.instanceId === card.instanceId)
          ? "HAND"
          : owner.deck.some((d) => d.instanceId === card.instanceId)
            ? "DECK"
            : undefined;
        if (zone)
          next = run(
            next,
            source,
            fx(
              "BUFF",
              { zone, owner: "SELF", selection: "SAME_TARGET", count: 1 },
              {
                attack: grant.attack,
                health: grant.health,
                resolvedAutomaticTarget: true,
              },
            ),
            [card.instanceId],
          );
        else if (next.targetingState?.handAddition) {
          const p = next.targetingState;
          next = {
            ...next,
            targetingState: {
              ...p,
              handAddition: {
                ...p.handAddition!,
                cards: p.handAddition!.cards.map((a) =>
                  a.card.instanceId !== card.instanceId
                    ? a
                    : {
                        ...a,
                        card: {
                          ...a.card,
                          currentAttack: a.card.currentAttack + grant.attack,
                          currentHealth: a.card.currentHealth + grant.health,
                          maxHealth: a.card.maxHealth + grant.health,
                        },
                      },
                ),
              },
            },
          };
        }
      }
  }
  return next;
}
/** Internal reviewed operations remain closed; authoring still uses the normal registry validator. */
export function lastSourceSummon(
  state: GameState,
  source: CardInstance,
): string | undefined {
  const start = state.events.reduce(
    (last, e, i) =>
      e.type === "ENTER_FIELD" && e.cardInstanceId === source.instanceId
        ? i
        : last,
    -1,
  );
  const event = state.events
    .slice(start + 1)
    .reverse()
    .find(
      (e) =>
        e.type === "ENTER_FIELD" &&
        e.cardInstanceId !== source.instanceId &&
        e.source?.type === "CARD" &&
        e.source.cardInstanceId === source.instanceId,
    );
  return event?.cardInstanceId &&
    state.players.some((p) =>
      p.board.some((c) => c?.instanceId === event.cardInstanceId),
    )
    ? event.cardInstanceId
    : undefined;
}
export function reviewedUpgradeValues(values: unknown): boolean {
  if (!values || typeof values !== "object") return false;
  const v = values as Record<string, unknown>;
  if (
    !Array.isArray(v.programEffects) ||
    !v.programEffects.length ||
    v.programEffects.length > 20 ||
    (v.programCost !== undefined &&
      (!Number.isInteger(v.programCost) || Number(v.programCost) < 0))
  )
    return false;
  return v.programEffects.every(
    (child) =>
      child?.action === "BUFF" &&
      child.values?.balance &&
      [
        "DISTRIBUTE_RANDOM",
        "BUFF_LAST_SUMMON",
        "DAMAGE_REMAINING_ENEMIES",
      ].includes(child.values.balance.operation),
  );
}
export function balanceUpgradeEligible(
  state: GameState,
  playerId: string,
  source: CardInstance,
  config: BalanceEffectConfig,
): boolean {
  if (config.operation === "DAMAGE_REMAINING_ENEMIES")
    return state.players.some((p) => p.id !== playerId && p.health > 0);
  if (config.operation === "BUFF_LAST_SUMMON")
    return Boolean(lastSourceSummon(state, source));
  if (config.operation === "DISTRIBUTE_RANDOM")
    return state.players.some(
      (p) =>
        (config.owner === "ENEMY" ? p.id !== playerId : p.id === playerId) &&
        p.board.some((c) => c && c.currentHealth > 0),
    );
  return false;
}
