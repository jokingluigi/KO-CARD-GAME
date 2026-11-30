import {reviewedNovember18Champion} from './reviewed-admin-content-20261118';
import {reviewedNovember11Champion} from './balance-content-20261111';
import { validFinisherReward, validFinisherChoices } from './finisher-config';
import {reviewedOctober24Champion} from './balance-patch-20261024';
import { isAutomaticChampionStartConfig } from '../../../../../lib/game-engine/src/champion-game-start';
import { validChampionQuestCondition } from '../../../../../lib/game-engine/src/champion-quest-conditions';
import { validAwakeningQuestConfig, validAwakeningHealthCondition } from './awakening-types';
import { AWAKENING_CARD_IDS } from './awakening-definitions';
import type { ChampionAbility, ChampionDefinition, ChampionEffect, ChampionQuest, ChampionQuestCardType, ChampionPresentationLines } from "./types";
import type { CardEffect } from "../effects/types";
import type { ImageDisplayMode } from "../cards/types";
import { ACTIONS, isEffectScript, type EffectScript } from "@workspace/effect-registry";

type Structured = {
  effects?: Array<{ action?: string; target?: unknown; values?: unknown }>;
  scripts?: EffectScript[];
};
export type PublishedChampionRecord = {
  id: string; name: string; description: string; imageAssetId: string | null; imageUrl: string | null;
  imageDisplayMode?: ImageDisplayMode; imageScale?: number; imagePositionX?: number; imagePositionY?: number;
  questCompletedPortraitEnabled?: boolean;
  questCompletedPortraitAssetId?: string | null; questCompletedPortraitUrl?: string | null;
  maxHealth: number; abilityName: string; abilityCost: number; abilityText: string; abilityEffects: Structured;
  gameStartAbilityName?: string | null; gameStartAbilityText?: string | null; gameStartAbilityEffects?: Structured | null;
  hasQuest: boolean; questName: string | null; questText: string | null;
  questCondition: { finisher?: unknown; finisherChoices?: unknown; awakening?: unknown; condition?: unknown; goldSpent?: boolean; selfEffectDamage?: boolean; strictEventCount?: boolean; event?: string; cardType?: ChampionQuestCardType; sourceActionType?: string; progress?: number; required?: number } | null; questProgressRequired: number | null;
  questRewardText: string | null; questRewardEffects: Structured | null;
  upgradedAbilityName: string | null; upgradedAbilityCost: number | null;
  upgradedAbilityText: string | null; upgradedAbilityEffects: Structured | null;
  championTokenDefinitionId: string | null; status: "DRAFT" | "PUBLISHED" | "DISABLED"; version: number;
  questCompleteAudioAssetId?: string | null;
  questCompleteAudioUrl?: string | null;
  questCompleteAudioVolume?: number;
  questCompleteAudioEnabled?: boolean;
  introLineOne?: string | null;
  introLineTwo?: string | null;
  presentationLines?: ChampionPresentationLines;
};

function effects(config: Structured | null, tokenId?: string | null): ChampionEffect[] {
  const result: ChampionEffect[] = [];
  for (const script of Array.isArray(config?.scripts) ? config.scripts : []) {
    if (isEffectScript(script)) result.push({ type: "SCRIPT", script });
  }
  for (const effect of Array.isArray(config?.effects) ? config.effects : []) {
    if (!effect || typeof effect !== "object" || Array.isArray(effect)) continue;
    if (effect.action === "DIRECT_DEPLOY_CHAMPION_TOKEN" && tokenId) {
      result.push({ type: "DIRECT_DEPLOY_CHAMPION_TOKEN", cardDefinitionId: tokenId });
      continue;
    }
    if (!effect.action) continue;
    result.push({
      type: "STRUCTURED",
      action: effect.action,
      target: effect.target,
      values: effect.values,
    } as Extract<CardEffect, { type: "STRUCTURED" }>);
  }
  return result;
}

function ability(id: string, name: string, cost: number, description: string, config: Structured | null,
  tokenId?: string | null): ChampionAbility {
  const ontoField = /(?:필드에|필드로)[^.!?]{0,35}(?:생성|소환|전개)/.test(description);
  const generatedDiscount = id.startsWith('champion-minion-a-') ? Number(description.match(/비용(?:을|이)?\s*(\d+)\s*감소/u)?.[1] ?? 0) : 0;
  return { id, name, cost, description, effects: effects(config, tokenId).map((effect) =>
    generatedDiscount && effect.type === 'STRUCTURED' && effect.action === 'GENERATE'
      ? { ...effect, values: { ...effect.values, generatedModifiers: { ...effect.values?.generatedModifiers, cost: -generatedDiscount } } }
      :
    ontoField && effect.type === 'STRUCTURED' && effect.action === 'GENERATE'
      ? { ...effect, action: 'SUMMON' as const }
      : effect) };
}

export function championRecordToDefinition(record: PublishedChampionRecord): ChampionDefinition {
  record=reviewedNovember11Champion(record);
  const configuredFinisher=record.hasQuest&&validFinisherReward(record.questCondition?.finisher)?record.questCondition.finisher:undefined;
  const configuredChoices = record.hasQuest && validFinisherChoices(record.questCondition?.finisherChoices) ? record.questCondition.finisherChoices : undefined;
  record = reviewedNovember18Champion(reviewedOctober24Champion(record));
  // Exact administrator revision, explicitly implemented rather than parsed at runtime.
  if (record.id === 'f7b087d8-3148-43d5-a634-a81d15c81721' &&
      ['상대 선수 카드에게 1 데미지를 줍니다. 이 데미지로 상대 선수 카드가 리타이어 할 시 리타이어가 아니라 파괴시킵니다.','선수 카드에게 1 데미지를 줍니다. 이 데미지로 선수 카드가 리타이어 할 시 리타이어가 아니라 파괴시킵니다.'].includes(record.abilityText) &&
      record.upgradedAbilityText === '상대 선수 카드에게 2 데미지를 줍니다. 이 데미지로 상대 선수 카드가 리타이어 할 시 리타이어가 아니라 파괴시킵니다.' &&
      record.questText === '선수 카드를 10번 파괴시킵니다.' &&
      !record.abilityEffects?.effects?.length && !record.abilityEffects?.scripts?.length &&
      !record.upgradedAbilityEffects?.effects?.length && !record.upgradedAbilityEffects?.scripts?.length) {
    const damage=(amount:number,owner='ENEMY')=>({effects:[{action:'DAMAGE',target:{zone:'BOARD',owner,cardType:'WRESTLER',selection:'PLAYER_CHOICE',count:1},values:{amount,destroyOnLethal:true}}]});
    record={...record,abilityEffects:damage(1,record.abilityText.startsWith('상대')?'ENEMY':'ALL'),upgradedAbilityEffects:damage(2),
      questCondition:record.questCondition ?? {event:'CARD_DESTROYED',cardType:'WRESTLER',progress:1,required:10,strictEventCount:true}};
  }

  const fusionRequirement=record.questText?.match(/['‘]?합체['’]?\s*를?\s*총\s*(\d+)\s*번/u);
  if(record.hasQuest && fusionRequirement)record={...record,questCondition:{event:'FUSION',progress:1,required:Number(fusionRequirement[1]),strictEventCount:true},questProgressRequired:Number(fusionRequirement[1])};
  if(!record.abilityEffects?.effects?.length&&!record.abilityEffects?.scripts?.length){
    const tokenTag=(record.abilityText??'').match(/['‘]([^'’]+)['’]\s*태그.*토큰.*무작위.*(?:손패|손)/u);
    if(/무작위.*공격력.*1.*증가/u.test(record.abilityText??'') && /챔피언.*체력.*2.*회복/u.test(record.abilityText??''))record={...record,abilityEffects:{effects:[{action:'BUFF',target:{zone:'BOARD',owner:'SELF',cardType:'WRESTLER',selection:'RANDOM',randomScope:'FULL',count:1},values:{attack:1,health:0}},{action:'HEAL',target:{zone:'PLAYER',owner:'SELF',selection:'SELF',count:1},values:{amount:2}}]}};
    if(tokenTag)record={...record,abilityEffects:{effects:[{action:'GENERATE',target:{zone:'HAND',owner:'SELF',selection:'RANDOM',randomScope:'FULL',count:1,filter:{isToken:true,tagsAny:[tokenTag[1]]}},values:{count:1,destination:'HAND'}}]}};
  }
  if(!record.questRewardEffects?.effects?.length&&!record.questRewardEffects?.scripts?.length){
    const summon=/(?:필드|전장).*소환/u.test(record.questRewardText??'') ? record.questRewardText?.match(/['‘]([^'’]+)['’]/u) : null;
    if(summon)record={...record,questRewardEffects:{effects:[{action:'SUMMON',values:{definitionRef:{name:summon[1]},count:1,resolveByName:true}}]}};
  }
  const abilityRetireQuest = /(?:자신의|본인의)\s*고유\s*능력으로[^.!?]{0,55}(?:선수|카드)[^.!?]{0,25}리타이어/.test(record.questText ?? '');
  const maxHealth = Number.isInteger(record.maxHealth) && record.maxHealth >= 1
    ? record.maxHealth
    : 20;
  const rewardActions = Array.isArray(record.questRewardEffects?.effects) ? record.questRewardEffects.effects.filter(item => item && typeof item === "object" && !Array.isArray(item)) : [];
  const tokenId = record.championTokenDefinitionId;
  const directTokenReward = typeof tokenId === "string" &&
    (rewardActions.some((item) => item.action === "DIRECT_DEPLOY_CHAMPION_TOKEN") ||
      (record.name.replace(/\s+/gu, "").includes("판도라") &&
        /(?:소환|전개)/u.test(record.questRewardText ?? "") &&
        rewardActions.every((item) => item.action === "UPGRADE_CHAMPION_ABILITY")));
  const structuredRewardEffects = effects(record.questRewardEffects, tokenId)
    .filter((item): item is Extract<ChampionEffect, { type: "STRUCTURED" | "SCRIPT" }> =>
      item.type === "SCRIPT" || (item.type === "STRUCTURED" && (ACTIONS as readonly string[]).includes(item.action)));
  const awakeningConfig = record.questCondition?.awakening;
  const awakeningExecutable = awakeningConfig === undefined || (validAwakeningQuestConfig(awakeningConfig) &&
    validAwakeningHealthCondition(record.questCondition?.condition) && record.questCondition?.event === "STATE_CONDITION" && record.questProgressRequired === 1 &&
    (["TANK", "HEALER", "DEALER"] as const).every(stage => awakeningConfig.stageCardIds[stage] === AWAKENING_CARD_IDS[stage]));
  const quest: ChampionQuest | null = awakeningExecutable && record.hasQuest && record.questCondition?.event &&
    record.questName && record.questProgressRequired
    ? {
        id: `${record.id}-quest`, name: record.questName, description: record.questText ?? "",
        // 피니셔가 연결된 챔피언은 고유 능력이 강화되지 않는다(엔진 규칙). 예전 '강화' 보상 글은 피니셔 안내로 바꿔 보여 준다.
        rewardText: configuredFinisher && /고유\s*능력.*강화/u.test(record.questRewardText ?? '')
          ? (configuredFinisher.delivery === 'CAST' ? '연결한 피니셔를 즉시 발동합니다.' : '연결한 피니셔를 손패에 추가합니다.')
          : record.questRewardText?.trim() || undefined,
        ...(!configuredChoices&&configuredFinisher?{finisher:configuredFinisher}:{}),
        ...(validAwakeningQuestConfig(record.questCondition.awakening) ? { awakening: record.questCondition.awakening } : {}),
        ...(validChampionQuestCondition(record.questCondition.condition) ? { condition: record.questCondition.condition } : {}),
        ...(record.id === 'f7b087d8-3148-43d5-a634-a81d15c81721' && record.questText === '선수 카드를 10번 파괴시킵니다.' ? {causedByOwner:true} : {}),
        trackedEvent: abilityRetireQuest ? 'CARD_RETIRED' : record.questCondition.event as ChampionQuest["trackedEvent"],
         ...(abilityRetireQuest ? { cardType: 'WRESTLER' as const } : record.questCondition.cardType ? { cardType: record.questCondition.cardType } : {}),
         ...(abilityRetireQuest ? { sourceActionType: 'USE_CHAMPION_ABILITY' } : record.questCondition.sourceActionType ? { sourceActionType: record.questCondition.sourceActionType } : {}),
         ...(record.questCondition.progress ? { progressPerEvent: record.questCondition.progress } : {}),
        ...(record.questCondition.goldSpent ? { goldSpent: true } : {}),
        ...(record.questCondition.strictEventCount ? { strictEventCount: true } : {}),
        ...(record.questCondition.selfEffectDamage ? { selfEffectDamage: true } : {}),
        requiredProgress: record.questProgressRequired,
         reward: !configuredChoices&&configuredFinisher ? {type:"FINISHER",...configuredFinisher} : directTokenReward
           ? { type: "DIRECT_DEPLOY_CHAMPION_TOKEN", cardDefinitionId: tokenId }
           : rewardActions.some((item) => item.action === "UPGRADE_CHAMPION_ABILITY")
             ? {
                 type: "UPGRADE_ABILITY",
                 effects: structuredRewardEffects,
               }
             : structuredRewardEffects.length
               ? { type: "STRUCTURED", effects: structuredRewardEffects }
               : { type: "GAIN_GOLD", amount: 0 },
      }
    : null;
  const definition: ChampionDefinition = {
    id: record.id, name: record.name, description: record.description,
    imageAssetId: record.imageAssetId, imageUrl: record.imageUrl, maxHealth,
    imageDisplayMode: record.imageDisplayMode, imageScale: record.imageScale,
    imagePositionX: record.imagePositionX, imagePositionY: record.imagePositionY,
    questCompletedPortraitEnabled: record.questCompletedPortraitEnabled,
    questCompletedPortraitAssetId: record.questCompletedPortraitAssetId,
    questCompletedPortraitUrl: record.questCompletedPortraitUrl,
    introLineOne: record.introLineOne ?? null,
    introLineTwo: record.introLineTwo ?? null,
    presentationLines: record.presentationLines ?? {},
    abilityCost: record.abilityCost,
    ability: ability(`${record.id}-ability`, record.abilityName, record.abilityCost, record.abilityText,
      record.abilityEffects, record.championTokenDefinitionId),
    gameStartAbility: record.gameStartAbilityName?.trim() || record.gameStartAbilityText?.trim() || record.gameStartAbilityEffects
      ? ability(record.id + '-game-start', record.gameStartAbilityName?.trim() || '게임 시작 능력', 0,
          record.gameStartAbilityText ?? '', isAutomaticChampionStartConfig(record.gameStartAbilityEffects) ? record.gameStartAbilityEffects ?? null : null, record.championTokenDefinitionId) : null,
    quest,
    upgradedAbility: record.upgradedAbilityName
      ? ability(`${record.id}-ability-upgraded`, record.upgradedAbilityName,
          record.upgradedAbilityCost ?? record.abilityCost,
          record.upgradedAbilityText ?? "", record.upgradedAbilityEffects,
          record.championTokenDefinitionId)
      : null,
    championTokenDefinitionId: record.championTokenDefinitionId,
    questCompleteAudioAssetId: record.questCompleteAudioAssetId,
    questCompleteAudioUrl: record.questCompleteAudioUrl,
    questCompleteAudioVolume: record.questCompleteAudioVolume,
    questCompleteAudioEnabled: record.questCompleteAudioEnabled,
    status: record.status, version: record.version,
  };
  if (!definition.quest?.awakening && !record.questCondition?.selfEffectDamage && /^(?:챔피언)?퍼플레인$/u.test(record.name.replace(/\s+/gu, ''))) {
    const makeAbility = (amount: number, upgraded: boolean): ChampionAbility => ({
      id: `${record.id}-ability${upgraded ? '-upgraded' : ''}`,
      name: (upgraded ? record.upgradedAbilityName : record.abilityName) || '퍼플레인',
      cost: upgraded ? record.upgradedAbilityCost ?? record.abilityCost : record.abilityCost,
      description: `내 챔피언 또는 아군 선수 1장에게 ${amount} 피해를 줍니다. 챔피언이면 카드 1장을 뽑고 그 카드의 비용을 ${amount} 감소시킵니다. 선수이면 공격력 +${amount}을 부여합니다.`,
      effects: [{ type: 'STRUCTURED', action: 'DAMAGE',
        target: { zone: 'CHARACTER', owner: 'SELF', selection: 'PLAYER_CHOICE', count: 1 },
        values: { amount, purpleRainFollowup: true } }],
    });
    definition.ability = makeAbility(1, false);
    definition.upgradedAbility = makeAbility(2, true);
    definition.quest = { id: `${record.id}-quest`, name: record.questName || '자해 8회',
      description: '이번 게임에서 내 카드 또는 챔피언 효과로 내 챔피언 또는 아군 선수가 피해를 총 8회 받으세요. 상대 효과와 전투 피해는 제외합니다.',
      rewardText: '고유 능력이 강화됩니다.', trackedEvent: 'DAMAGE_DEALT', selfEffectDamage: true,
      requiredProgress: 8, reward: { type: 'UPGRADE_ABILITY' } };
  }
  if (!validChampionQuestCondition(record.questCondition?.condition) && !definition.quest?.awakening && (record.questCondition?.event !== 'CARD_RETIRED' || !record.questCondition?.strictEventCount) && /^(?:챔피언)?라칼라베라$/u.test(record.name.replace(/\s+/gu, ''))) {
    const summon = (amount: number, upgraded: boolean): ChampionAbility => ({
      id: `${record.id}-ability${upgraded ? '-upgraded' : ''}`,
      name: (upgraded ? record.upgradedAbilityName : record.abilityName) || '좀비 소환',
      cost: upgraded ? record.upgradedAbilityCost ?? record.abilityCost : record.abilityCost,
      description: `1코스트 ${amount}/${amount} 좀비를 소환합니다.`,
      effects: [{ type: 'STRUCTURED', action: 'SUMMON', values: {
        definitionRef: { name: '좀비' }, count: 1,
        generatedModifiers: { attack: amount - 1, health: amount - 1 },
      } }],
    });
    definition.ability = summon(1, false);
    definition.upgradedAbility = summon(2, true);
    definition.quest = { id: `${record.id}-quest`, name: record.questName || '아군 리타이어 10회',
      description: '이번 게임에서 아군 선수가 총 10회 리타이어하세요. DESTROY는 포함하지 않습니다.',
      rewardText: '고유 능력이 강화됩니다.', trackedEvent: 'CARD_RETIRED', cardType: 'WRESTLER',
      strictEventCount: true, requiredProgress: 10, reward: { type: 'UPGRADE_ABILITY' } };
  }
  // Apply administrator reward overrides after legacy champion compatibility patches.
  if (!configuredChoices && configuredFinisher && definition.quest) {
    definition.quest={...definition.quest,finisher:configuredFinisher,reward:{type:"FINISHER",...configuredFinisher}};
  }
  if (configuredChoices) {
    definition.quest = {...(definition.quest ?? {id:`${record.id}-quest`,name:'피니셔 준비',description:'선택지 중 하나의 조건을 달성하세요.',trackedEvent:'CARD_PLAYED',requiredProgress:1,reward:{type:'GAIN_GOLD',amount:0}}),finisherChoices:configuredChoices};
  }
  return definition;
}

export async function fetchPublishedChampions(options?:{signal?:AbortSignal}): Promise<ChampionDefinition[]> {
  const apiBase = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
  const response = await fetch(`${apiBase}/champions`,{signal:options?.signal});
  if (!response.ok) return [];
  const body = await response.json() as { champions?: PublishedChampionRecord[] };
  // Preserve authorized draft champions returned by the account-scoped API.
  return (body.champions ?? []).filter((item) => item.status === "PUBLISHED" || item.status === "DRAFT")
    .map(championRecordToDefinition);
}

/** Admin-only AI test pool: PUBLISHED plus DRAFT, never DISABLED. */
export async function fetchAiTestChampions(options?:{signal?:AbortSignal}): Promise<ChampionDefinition[]> {
  const apiBase = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
  const response = await fetch(`${apiBase}/admin/champions`, { credentials: "include",signal:options?.signal });
  if (!response.ok) throw new Error("AI 테스트 Champion 풀을 불러오지 못했습니다.");
  const body = (await response.json()) as { champions?: PublishedChampionRecord[] };
  return (body.champions ?? [])
    .filter((champion) => champion.status !== "DISABLED")
    .map(championRecordToDefinition);
}
