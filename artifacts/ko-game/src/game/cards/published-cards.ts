import {cardPlayConditionFromText} from '../../../../../lib/game-engine/src/card-play-condition';
import {validChampionQuestCondition} from '../../../../../lib/game-engine/src/champion-quest-conditions';
import {reviewedDecember18Wording} from './reviewed-admin-content-20261218';
import {reviewedDecember2Abilities} from './reviewed-admin-content-20261202';
import { CARD_TEXT_REVISIONS_20261120 } from './card-text-revisions-20261120';
import { CARD_TEXT_REVISIONS_20261209 } from './card-text-revisions-20261209';
import { CARD_TEXT_REVISIONS_20261217 } from './card-text-revisions-20261217';

// 표시용 글 정리 묶음(최신 먼저). 글이 정리된 문장이면, 효과는 정리 전에 검토된 문장으로 푼다.
const CARD_TEXT_REVISION_SETS: readonly Readonly<Record<string, { from: string; to: string }>>[] = [CARD_TEXT_REVISIONS_20261209, CARD_TEXT_REVISIONS_20261120];
/** 정리된(표시용) 글이면 효과를 풀 원래 검토 글을, 아니면 undefined. 12-09 → 11-20 → 원문 순으로 거슬러 간다. */
export function reviewedWordingFor(cardId: string, text: string): string | undefined {
  let current = text, changed = false;
  for (const set of CARD_TEXT_REVISION_SETS) {
    const revision = set[cardId];
    if (revision && current === revision.to) { current = revision.from; changed = true; }
  }
  return changed ? current : undefined;
}
import {reviewedNovember19Abilities} from './reviewed-admin-content-20261119';
import {reviewedNovember25Abilities} from './reviewed-admin-content-20261125';
import {reviewedNovember18Abilities} from './reviewed-admin-content-20261118';
import {normalizeHelperHealing,helperHealingAbilities} from './helper-healing';
import {reviewedNovember11Abilities} from './reviewed-admin-content-20261111';
import {reviewedOctober30Abilities} from './reviewed-admin-content-20261030';
import {reviewedOctober24Abilities} from './reviewed-admin-content-20261024';
import { reviewedOctober19Abilities } from './reviewed-admin-content-20261019';
import {reviewedOctober21Abilities} from './reviewed-admin-content-20261021';
import { reviewedLatestAdminAbilities } from './reviewed-admin-content-20261015';
import { reviewedCurrentAdminAbilities, reviewedCurrentAdminKeywords } from './reviewed-admin-content-20261014';
import { reviewedContentAbilities } from './reviewed-content-20261012';
import { reviewedAdminContentAbilities } from './reviewed-admin-content-20261013';
import { textCardAbilities } from './text-effect-repair';
import { EPIC_TECHNIQUES } from './epic-techniques';
import { createAwakeningCards } from '../champions/awakening-definitions';
import { lunaSelfSilenceRecord } from './luna';
import { lifeExchangeConfig, LIFE_EXCHANGE_OLD_TEXT, LIFE_EXCHANGE_RULES_TEXT } from './life-exchange';
import { newCardImplementation } from './new-card-effects';
import type { CardAbility, CardEffect } from "../effects/types";
import type { CardDefinition, CardRarity } from "./types";
import { normalizeCardRarityForType } from "./types";
import { ACTIONS, TRIGGERS, isEffectScript, type EffectScript } from "@workspace/effect-registry";
import { repairedLegacyCardAbilities, repairedLegacyCardKeywords } from './legacy-card-effect-repair';

type StructuredCardEffect = Extract<CardEffect, { type: "STRUCTURED" }>;

export type PublishedCardRecord = {
  id: string;
  name: string;
  cardType: "WRESTLER" | "TECHNIQUE";
  rarity?: CardRarity;
  cost: number;
  attack: number;
  health: number;
  text: string;
  lore?: string;
  keywords: CardDefinition["keywords"];
  tags?: string[];
  isToken: boolean;
  isChampionToken: boolean;
  effectId: string | null;
  effectConfig: Record<string, unknown>;
  status: "PUBLISHED" | "DRAFT" | "DISABLED";
  version: number;
  createdAt: string;
  updatedAt: string;
  imageAssetId: string | null;
  imageUrl: string | null;
  imageDisplayMode?: "COVER" | "CONTAIN" | "CUSTOM";
  imageScale?: number;
  imagePositionX?: number;
  imagePositionY?: number;
  entranceAudioAssetId?: string | null;
  entranceAudioUrl?: string | null;
  entranceAudioVolume?: number;
  entranceAudioEnabled?: boolean;
  summonLine?: string | null;
  retireLine?: string | null;
  destroyLine?: string | null;
  attackWeapon?: string | null;
};

function amount(config: Record<string, unknown>): number {
  const value = config.amount;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function abilitiesFor(
  effectId: string | null,
  config: Record<string, unknown>,
): CardAbility[] {
  if (effectId === "SCRIPT_V1" && Array.isArray(config.scripts)) {
    return config.scripts
      .filter((script): script is EffectScript => isEffectScript(script))
      .map((script) => ({
        trigger: script.trigger as Exclude<CardAbility["trigger"], "POSITION" | "LEAVE_FIELD">,
        effects: [{ type: "SCRIPT" as const, script }],
      } as CardAbility));
  }
  if (effectId === "STRUCTURED_EFFECTS_V1" && Array.isArray(config.effects)) {
    // Paid and ordinary groups must retain their own conditions and authoring order.
    if (config.effects.length > 1 && config.effects.some((effect: any) => effect?.action === 'PROGRAM')) return config.effects.flatMap(effect => abilitiesFor(effectId, { ...config, effects: [effect] }));
    const byTrigger = new Map<string, CardEffect[]>();
    for (const raw of config.effects) {
      if (!raw || typeof raw !== "object") continue;
      const effect = raw as Record<string, unknown>;
      const trigger = effect.trigger;
      const action = effect.action;
      const target = effect.target;
       if (!TRIGGERS.includes(trigger as typeof TRIGGERS[number]) ||
            !ACTIONS.includes(action as typeof ACTIONS[number]) ||
           (target !== undefined && (!target || typeof target !== "object"))) continue;
      const list = byTrigger.get(trigger as string) ?? [];
       list.push({ type: "STRUCTURED", action: action as StructuredCardEffect["action"], target: target as StructuredCardEffect["target"], values: effect.values as StructuredCardEffect["values"] });
      byTrigger.set(trigger as string, list);
    }
     return [...byTrigger.entries()].map(([trigger, effects]) => {
       const rawConditions = (config.effects as Array<Record<string, unknown>>)
         .filter((item) => item.trigger === trigger)
         .flatMap((item) => Array.isArray(item.conditions) ? item.conditions : []);
        const condition = rawConditions.some((item) => (item as Record<string, unknown>).type === "SOURCE_IS_ONLY_WRESTLER")
          ? { type: "BOARD_COUNT" as const, compare: "EQ" as const, amount: 1 }
          : rawConditions.some((item) => (item as Record<string, unknown>).type === "SOURCE_IN_HAND")
            ? { type: "SOURCE_IN_HAND" as const }
          : rawConditions.some((item) => (item as Record<string, unknown>).type === "FIRST_ATTACK_GAIN")
            ? { type: "FIRST_ATTACK_GAIN" as const }
            : undefined;
       return trigger === "LEAVE_FIELD"
         ? { trigger: "LEAVE_FIELD" as const, reasons: ["RETIRE" as const], effects, ...(condition ? { condition } : {}) }
         : { trigger: trigger as Exclude<CardAbility["trigger"], "LEAVE_FIELD" | "POSITION">, effects, ...(condition ? { condition } : {}) } as CardAbility;
     });
  }
  if (effectId === "ACTIVE_GAIN_GOLD") {
    return [{ trigger: "ACTIVE", effects: [{ type: "GAIN_GOLD", amount: amount(config) }] }];
  }
  if (effectId === "ENTER_FIELD_GAIN_GOLD") {
    return [{ trigger: "ENTER_FIELD", effects: [{ type: "GAIN_GOLD", amount: amount(config) }] }];
  }
  if (effectId === "ENTER_FIELD_DAMAGE_OPPONENT_CHAMPION") {
    return [{
      trigger: "ENTER_FIELD",
      effects: [{ type: "DAMAGE_OPPONENT_CHAMPION", amount: amount(config) }],
    }];
  }
  if (effectId === "LEAVE_FIELD_GAIN_GOLD") {
    return [{
      trigger: "LEAVE_FIELD",
      reasons: ["RETIRE"],
      effects: [{ type: "GAIN_GOLD", amount: amount(config) }],
    }];
  }
  if (effectId === "ACTIVE_MODIFY_SELF_ATTACK") {
    return [{ trigger: "ACTIVE", effects: [{ type: "MODIFY_SELF_ATTACK", amount: amount(config) }] }];
  }
  return [];
}

async function fetchPublishedCardRecords(signal?:AbortSignal): Promise<PublishedCardRecord[]> {
  const apiBase = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
  const response = await fetch(`${apiBase}/cards`,{signal});
  if (!response.ok) return [];

  const body = (await response.json()) as { cards?: PublishedCardRecord[] };
  // The API already limits draft definitions to their owner or an ADMIN.
  return (body.cards ?? []).filter((card) => card.status === "PUBLISHED" || card.status === "DRAFT");
}

let publicTagCatalogPromise: Promise<CardDefinition[]> | null = null;
let publicTagCatalogFetchedAt = 0;
const PUBLIC_TAG_CATALOG_TTL_MS = 5 * 60 * 1000;

/**
 * Loads the public catalog for tag browsing. Unlike match setup's fail-closed
 * loader, this rejects on API errors so the UI can distinguish an unavailable
 * catalog from a tag with no matching cards.
 */
export function fetchPublicCardTagCatalog(): Promise<CardDefinition[]> {
  if (
    publicTagCatalogPromise &&
    (publicTagCatalogFetchedAt === 0 ||
      Date.now() - publicTagCatalogFetchedAt < PUBLIC_TAG_CATALOG_TTL_MS)
  ) {
    return publicTagCatalogPromise;
  }
  publicTagCatalogFetchedAt = 0;
  const apiBase = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
  publicTagCatalogPromise = fetch(`${apiBase}/cards`)
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`공개 카드 목록을 불러오지 못했습니다. (${response.status})`);
      }
      const body = await response.json() as { cards?: unknown };
      if (!Array.isArray(body.cards)) {
        throw new Error("공개 카드 목록 응답 형식이 올바르지 않습니다.");
      }
      return (body.cards as PublishedCardRecord[])
        .filter((card) => card?.status === "PUBLISHED" || card?.status === "DRAFT")
        .map(cardRecordToDefinition);
    })
    .then((cards) => {
      publicTagCatalogFetchedAt = Date.now();
      return cards;
    })
    .catch((error: unknown) => {
      publicTagCatalogPromise = null;
      publicTagCatalogFetchedAt = 0;
      throw error;
    });
  return publicTagCatalogPromise;
}

export async function fetchPublishedWrestlerCards(): Promise<CardDefinition[]> {
  return (await fetchPublishedCardRecords())
    .filter((card) => card.cardType === "WRESTLER" && !card.isToken && !card.isChampionToken)
    .map(cardRecordToDefinition);
}

export async function fetchPublishedChampionTokenCards(): Promise<CardDefinition[]> {
  return (await fetchPublishedCardRecords())
    .filter((card) => card.isChampionToken)
    .map(cardRecordToDefinition);
}

/** All published definitions are kept in the match snapshot so explicit
 * structured references can resolve by stable ID, including cards outside a deck. */
export async function fetchPublishedCardDefinitions(options?:{signal?:AbortSignal}): Promise<CardDefinition[]> {
  return (await fetchPublishedCardRecords(options?.signal)).map(cardRecordToDefinition);
}

/** Admin-only AI test pool: PUBLISHED plus DRAFT, never DISABLED. */
export async function fetchAiTestCardDefinitions(options?:{signal?:AbortSignal}): Promise<CardDefinition[]> {
  const apiBase = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
  const response = await fetch(`${apiBase}/admin/cards`, { credentials: "include",signal:options?.signal });
  if (!response.ok) throw new Error("AI 테스트 카드 풀을 불러오지 못했습니다.");
  const body = (await response.json()) as { cards?: PublishedCardRecord[] };
  return (body.cards ?? [])
    .filter((card) => card.status !== "DISABLED")
    .map(cardRecordToDefinition);
}

/** Anywhere means live zones only: hand, deck and field. */
function normalizeAnywhereTargets<T>(value: T): T {
  if (Array.isArray(value)) return value.map(normalizeAnywhereTargets) as T;
  if (!value || typeof value !== 'object') return value;
  const result = Object.fromEntries(Object.entries(value).map(([key, child]) =>
    [key, key === 'zones' && Array.isArray(child)
      ? child.filter(zone => zone !== 'GRAVEYARD') : normalizeAnywhereTargets(child)]));
  // Saved ALL-card selectors sometimes omitted DECK. Keep SELF/choice,
  // character targets and generation destinations unchanged.
  const zones = Array.isArray(result.zones) ? result.zones : result.zone ? [result.zone] : [];
  if (result.selection === 'ALL' && zones.length && zones.every(zone => ['HAND', 'DECK', 'BOARD'].includes(String(zone)))) {
    result.zones = ['HAND', 'DECK', 'BOARD'];
    delete result.zone;
  }
  return result as T;
}

export type CardResolution = {
  definition: CardDefinition;
  executionText: string;
  path: Array<'live-text' | 'normalized-wording' | 'reviewed-wording' | 'reviewed-rule' | 'saved-text'>;
};
type ResolutionTrace = Omit<CardResolution, 'definition'>;

/** 실제 게임과 점검 도구가 같은 경로를 사용한다. 일반 게임에서는 추적 배열을 만들지 않는다. */
export function resolveCardRecord(card: PublishedCardRecord): CardResolution {
  const trace: ResolutionTrace = { executionText: card.text, path: ['live-text'] };
  return { definition: resolveDefinition(card, trace), ...trace };
}
export function cardRecordToDefinition(card: PublishedCardRecord): CardDefinition {
  return resolveDefinition(card);
}
function resolveDefinition(card: PublishedCardRecord, trace?: ResolutionTrace): CardDefinition {
  const fromText = (record: PublishedCardRecord) => {
    if (trace) trace.executionText = record.text;
    return cardRecordToDefinitionFromText(record);
  };
  // 아군 전용으로 확정한 범위와 게임 내 설명을 함께 바꾼다. 운영 원본의 새 효과는 보존한다.
  const latestWording = reviewedDecember18Wording(card);
  if (latestWording !== undefined && latestWording !== card.text) {
    trace?.path.push('normalized-wording');
    return resolveDefinition({ ...card, text: latestWording }, trace);
  }
  // 2026-12-17 글 통일: DB 글이 정리된 글이면, 정리 전 글로 '예전과 똑같은 길'(관리자 효과 글·검토 구현 등)을
  // 그대로 거쳐 효과를 만들고, 화면 글만 새 글로 바꾼다 → 효과는 한 글자도 안 바뀐다.
  const tidied = CARD_TEXT_REVISIONS_20261217[card.id];
  if (tidied && (card.text === tidied.to || tidied.also?.includes(card.text)) && tidied.from !== card.text) {
    trace?.path.push('reviewed-wording');
    const definition = resolveDefinition({ ...card, text: tidied.from }, trace);
    return { ...definition, rulesText: card.text, ...('text' in definition ? { text: card.text } : {}) } as CardDefinition;
  }
  // An explicitly reviewed rule change supersedes an old implementation-text
  // snapshot. Unreviewed cosmetic rewordings retain the existing fallback below.
  if (reviewedDecember2Abilities(card)) { trace?.path.push('reviewed-rule'); return fromText(card); }
  const reviewed = reviewedWordingFor(card.id, card.text);
  if (reviewed !== undefined) {
    // Reworded for readability only: resolve effects from the reviewed wording, show the new one.
    trace?.path.push('reviewed-wording');
    const definition = fromText({ ...card, text: reviewed });
    return { ...definition, rulesText: card.text, ...('text' in definition ? { text: card.text } : {}) } as CardDefinition;
  }
  // An administrator reworded the card but kept its effects: they resolve from the wording saved in
  // effectConfig.effectText, while players see the new text.
  const effectText = (card.effectConfig as Record<string, unknown> | null | undefined)?.effectText;
  if (typeof effectText === 'string' && effectText.trim() && effectText !== card.text) {
    // 효과 기준 글이 2026-11-20 표시용 개정 글이면, 그 개정이 원래 가리키던 검토된 글로 효과를 푼다.
    const source = reviewedWordingFor(card.id, effectText) ?? effectText;
    trace?.path.push('saved-text');
    const definition = fromText({ ...card, text: source });
    return { ...definition, rulesText: card.text, ...('text' in definition ? { text: card.text } : {}) } as CardDefinition;
  }
  return fromText(card);
}

export function cardRecordToDefinitionFromText(card: PublishedCardRecord): CardDefinition {
  const playRequirement=cardPlayConditionFromText(card.text);
  if(playRequirement){
    card={...card,keywords:[...new Set([...card.keywords,'CONDITION' as const])],effectConfig:{...card.effectConfig,playCondition:validChampionQuestCondition(card.effectConfig?.playCondition)?card.effectConfig.playCondition:playRequirement?.condition??null}};
  }
  const balanceAbilities=reviewedDecember2Abilities(card) ?? reviewedNovember25Abilities(card) ?? reviewedNovember19Abilities(card) ?? reviewedNovember18Abilities(card) ?? reviewedNovember11Abilities(card);
  if(card.id==='06356c51-b4ab-4b36-af7d-7c5e2f1b416b' && reviewedDecember2Abilities(card))card={...card,keywords:[...new Set([...card.keywords,'COUNTDOWN' as const])],effectConfig:{...card.effectConfig,countdownTurns:2}};
  if(balanceAbilities?.some(a=>'invulnerableWhileOtherAllyTag' in a && a.invulnerableWhileOtherAllyTag))card={...card,keywords:card.keywords.filter(k=>k!=='IMMUNE')};
  const awakening = createAwakeningCards().find(definition => definition.id === card.id);
  if (awakening) {
    // Administrator-chosen names must not select another card's legacy rules.
    return { ...awakening, ...card, cardType: 'WRESTLER', rarity: 'CHAMPION',
      isToken: true, isChampionToken: true, questExclusive: true, awakeningStage: awakening.awakeningStage,
      rulesText: card.text,
      lore: card.lore ?? "", keywords: [...card.keywords], abilities: balanceAbilities ?? reviewedLatestAdminAbilities(card) ?? reviewedContentAbilities(card) ?? textCardAbilities(card) ?? abilitiesFor(card.effectId, card.effectConfig), effectId: card.effectId,
      awakeningLegacyPassives: !balanceAbilities && card.text === awakening.rulesText,
      effectConfig: { ...awakening.effectConfig, ...card.effectConfig } };
  }
  card = normalizeHelperHealing(lunaSelfSilenceRecord(card));
  if (card.id === 'epic-spell-life-exchange' && card.text === LIFE_EXCHANGE_OLD_TEXT) {
    card = { ...card, text: LIFE_EXCHANGE_RULES_TEXT };
  }
  // Compatibility is limited to the reviewed +3 wording; never overwrite a new administrator revision.
  if (card.id === 'epic-spell-feast' && card.text === EPIC_TECHNIQUES.find(entry => entry.id === card.id)!.text) {
    const feast = EPIC_TECHNIQUES.find(entry => entry.id === card.id)!;
    card = { ...card, text: feast.text, effectId: feast.effectId, effectConfig: feast.effectConfig };
  }
  if (card.name === '아르카나 조커' && /무작위\s*카드/u.test(card.text) && Array.isArray(card.effectConfig.effects)) {
    card = { ...card, effectConfig: { ...card.effectConfig, effects: (card.effectConfig.effects as Array<Record<string, unknown>>).map(effect => {
      if (effect.action !== 'GENERATE' || !effect.target || typeof effect.target !== 'object') return effect;
      const { cardType: _obsoleteWrestlerOnly, ...target } = effect.target as Record<string, unknown>;
      return { ...effect, target };
    }) } };
  }
  const latestReviewed = helperHealingAbilities(card) ?? reviewedOctober30Abilities(card);
  const reviewedCurrent = reviewedOctober19Abilities(card) ?? reviewedLatestAdminAbilities(card) ?? reviewedCurrentAdminAbilities(card);
  const reviewedAdmin = reviewedAdminContentAbilities(card);
  const implementation = balanceAbilities || latestReviewed || reviewedCurrent || reviewedAdmin ? null : newCardImplementation(card);
  if (card.id === 'dc43dc88-38d7-499b-ad89-6b83f773fe62' && Array.isArray(card.effectConfig.effects)) {
    card = { ...card, effectConfig: { ...card.effectConfig, effects: (card.effectConfig.effects as Array<Record<string, unknown>>).map(effect =>
      effect.action === 'DESTROY' && effect.trigger === 'ENTER_FIELD' && effect.target && typeof effect.target === 'object'
        ? { ...effect, target: { ...effect.target, randomScope: 'FULL' } } : effect) } };
  }
  if (card.isToken && card.name.trim() === '좀비') card = { ...card, cost: 1, attack: 1, health: 1, keywords: [], effectId: 'STRUCTURED_EFFECTS_V1', effectConfig: { effects: [] } };
  const zombieAbsorption = /필드에\s*있는\s*['‘]?좀비['’]?\s*중[^.!?]*가장\s*수치의\s*합/.test(card.text) &&
    /좀비['’]?가\s*없다면[^.!?]*2\s*\/\s*2/.test(card.text);
  // Older published snapshots stored only an entrance-time attack gain for a
  // card that says it absorbs every wrestler it personally removes. Upgrade
  // the stale configuration by its rule wording, independent of card identity.
  const causalRemoval = /(?:이\s*카드|자신)[^.!?]{0,80}?(?:리타이어|퇴장|파괴)[^.!?]{0,50}?(?:선수|대상)[^.!?]{0,50}?공격력[^.!?]{0,50}?(?:이\s*카드의|자신의)\s*공격력[^.!?]{0,30}?(?:더|추가|증가)/.test(card.text);
  const configuredEffects = Array.isArray(card.effectConfig.effects) ? card.effectConfig.effects as Array<Record<string, unknown>> : [];
  const needsRemovalListener = causalRemoval && card.effectId === 'STRUCTURED_EFFECTS_V1' &&
    !configuredEffects.some((effect) => effect.action === 'REGISTER_LISTENER' && (effect.values as { listener?: { trigger?: string } } | undefined)?.listener?.trigger === 'SOURCE_CAUSED_TARGET_REMOVAL');
  const listener = { trigger: 'ENTER_FIELD', action: 'REGISTER_LISTENER', values: {
    listener: { trigger: 'SOURCE_CAUSED_TARGET_REMOVAL', cardType: 'WRESTLER', effect: {
      action: 'ADD_AGGREGATED_ATTACK', target: { zone: 'BOARD', owner: 'SELF', selection: 'SELF', count: 1 },
      values: { aggregateStats: { source: 'LAST_CAUSED_TARGET_REMOVALS', attack: 'CURRENT_ATTACK_SUM' } },
    } },
  } };
  const runtimeConfig = needsRemovalListener ? { ...card.effectConfig, effects: [
    listener,
    ...configuredEffects.filter((effect) => !(effect.action === 'ADD_AGGREGATED_ATTACK' &&
      (effect.values as { aggregateStats?: { source?: string } } | undefined)?.aggregateStats?.source === 'LAST_DESTROYED_TARGETS')),
  ] } : /덱[^.!?]{0,35}(?:맨\s*위[^.!?]{0,20})?파괴/.test(card.text) && configuredEffects.some((effect) => effect.action === 'MILL')
    ? { ...card.effectConfig, effects: configuredEffects.map((effect) => effect.action === 'MILL'
      ? { ...effect, values: { ...(effect.values as Record<string, unknown> | undefined), destroyInstead: true } }
      : effect) }
    : card.effectConfig;
  const exchangeRuntimeConfig = card.id === 'epic-spell-life-exchange' ? lifeExchangeConfig(runtimeConfig) : runtimeConfig;
  const originGroupSize = card.name === '디 오리진' ? 2 : 0;
  const originEffect = { trigger: 'ENTER_FIELD', action: 'BUFF',
    target: { zone: 'BOARD', owner: 'SELF', selection: 'SELF', count: 1 },
    values: { attackReference: 'GRAVEYARD_WRESTLER_COUNT', healthReference: 'GRAVEYARD_WRESTLER_COUNT', referenceDivisor: originGroupSize } };
  const finalRuntimeConfig = originGroupSize > 0 && card.effectId === 'STRUCTURED_EFFECTS_V1'
    ? { ...runtimeConfig, effects: [
        ...((Array.isArray(runtimeConfig.effects) ? runtimeConfig.effects : []) as Array<Record<string, unknown>>)
          .filter((effect) => !(effect.trigger === 'ENTER_FIELD' && effect.action === 'BUFF' &&
            ['amountReference', 'attackReference', 'healthReference'].some((key) =>
              (effect.values as Record<string, unknown> | undefined)?.[key] === 'GRAVEYARD_WRESTLER_COUNT'))),
        originEffect,
      ] }
    : exchangeRuntimeConfig;
  const programAbilities = card.effectId === 'STRUCTURED_EFFECTS_V1' && Array.isArray(card.effectConfig.effects) && card.effectConfig.effects.some((effect: any) => effect?.action === 'PROGRAM') ? abilitiesFor(card.effectId, finalRuntimeConfig) : null;
  return {
      id: card.id,
      name: card.name,
      cardType: card.cardType,
       rarity: normalizeCardRarityForType(card.cardType, card.rarity, card),
      cost: card.cost,
      attack: card.attack,
      health: card.health,
      rulesText: card.text,
      lore: card.lore ?? "",
      imageAssetId: card.imageAssetId,
      imageUrl: card.imageUrl,
       imageDisplayMode: card.imageDisplayMode,
       imageScale: card.imageScale,
       imagePositionX: card.imagePositionX,
       imagePositionY: card.imagePositionY,
       entranceAudioAssetId: card.entranceAudioAssetId,
       entranceAudioUrl: card.entranceAudioUrl,
       entranceAudioVolume: card.entranceAudioVolume,
       entranceAudioEnabled: card.entranceAudioEnabled,
       summonLine: card.summonLine ?? null,
       retireLine: card.retireLine ?? null, destroyLine: card.destroyLine ?? null,
      ...(card.attackWeapon ? { attackWeapon: card.attackWeapon } : {}),
      isToken: card.isToken || card.rarity === 'TOKEN',
      isChampionToken: card.isChampionToken,
      ...(card.effectConfig.questExclusive === true ? { questExclusive: true } : {}),
      ...(['TANK', 'HEALER', 'DEALER'].includes(String(card.effectConfig.awakeningStage)) ? { awakeningStage: card.effectConfig.awakeningStage as 'TANK' | 'HEALER' | 'DEALER' } : {}),
      keywords: [...new Set([...(reviewedCurrentAdminKeywords(card) ?? repairedLegacyCardKeywords(card)), ...(programAbilities || balanceAbilities?.some(a=>a.effects.some(e=>e.type==='STRUCTURED'&&e.action==='PROGRAM')) ? ['PROGRAM' as const] : [])])],
       tags: Array.isArray(card.tags) ? [...card.tags] : [],
      ...(implementation ? {contentRule: implementation.rule} : balanceAbilities && card.id==='55e36a1b-9b1d-4ab1-ba42-f097ba4449b5' ? {contentRule:'사일런스' as const} : {}),
      abilities: (balanceAbilities ?? programAbilities ?? latestReviewed ?? reviewedOctober24Abilities(card) ?? reviewedOctober21Abilities(card) ?? reviewedCurrent ?? reviewedAdmin ?? reviewedContentAbilities(card) ?? textCardAbilities(card) ?? implementation?.abilities ?? repairedLegacyCardAbilities(card) ?? (zombieAbsorption
        ? [{ trigger: 'ENTER_FIELD' as const, effects: [{ type: 'STRUCTURED' as const,
            action: 'COPY_BEST_STATS' as const,
            target: { zone: 'BOARD' as const, owner: 'SELF' as const, cardType: 'WRESTLER' as const,
              selection: 'ALL' as const, count: 4, filter: { definitionRef: { name: '좀비' }, excludeSource: true } },
            values: { definitionRef: { name: '좀비' }, attack: 2, health: 2 },
          }] }]
        : abilitiesFor(card.effectId, finalRuntimeConfig))).map((ability) =>
        // Older saved configs omitted the source-zone condition even when the
        // published rules explicitly say the card works from the hand.
        /(?:손패|손)에\s*(?:있을|있는)\s*때/.test(card.text) &&
        ability.trigger !== 'ENTER_FIELD' && ability.trigger !== 'ACTIVE' &&
        !('condition' in ability && ability.condition)
          ? { ...ability, condition: { type: 'SOURCE_IN_HAND' as const } }
          : ability).map((ability) => /어디에\s*있든/u.test(card.text) ? normalizeAnywhereTargets(ability) : ability),
      status: card.status,
      version: card.version,
      effectId: card.effectId,
      effectConfig: card.effectConfig,
      createdAt: card.createdAt,
      updatedAt: card.updatedAt,
  };
}

export async function fetchMinionACardDefinitions(options?:{signal?:AbortSignal}): Promise<CardDefinition[]> {
  const response = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/api/minion-a/cards`, { credentials: 'include',signal:options?.signal });
  if (!response.ok) throw new Error('완전 무작위 효과의 전체 카드 목록을 불러오지 못했습니다.');
  const body = await response.json();
  if (!Array.isArray(body.definitions)) throw new Error('전체 카드 목록 형식이 올바르지 않습니다.');
  return body.definitions;
}
