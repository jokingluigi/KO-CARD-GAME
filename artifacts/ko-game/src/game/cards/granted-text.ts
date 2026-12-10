import { configuredDodgeCharges } from './generation';
import { configuredCountdownTurns } from '@workspace/effect-registry';
import { validChampionQuestCondition } from '../../../../../lib/game-engine/src/champion-quest-conditions';
import type { CardAbility, CardKeyword } from '../effects/types';
import type { CardInstance, CardDefinition } from './types';

export interface GrantedCardText {
  contentRule?: import("./new-card-effects").NewCardRule;
  contentRules?:import('./new-card-effects').NewCardRule[];
  armor?: number;
  dodgeCharges?: number;
  countdownTurns?: number;
  playCondition?: CardInstance["playCondition"];
  donorDefinitionId: string;
  rulesText: string;
  keywords: CardKeyword[];
  abilities: CardAbility[];
}

/**
 * The printed fields remain on CardInstance so silence never has to reconstruct
 * them. A grant is a separate layer: while silenced, only the newly granted
 * layer can be active.
 */
export function getActiveCardAbilities(card: CardInstance): CardAbility[] {
  if (card.isSilenced) return card.grantedText?.abilities ?? [];
  return [...card.abilities, ...(card.grantedText?.abilities ?? [])];
}

export function getActiveCardKeywords(card: CardInstance): CardKeyword[] {
  if (card.isSilenced) return [...new Set([...(card.grantedText?.keywords ?? []), ...(card.battlefieldKeywords ?? [])])];
  return [...new Set([...card.keywords, ...(card.grantedText?.keywords ?? []), ...(card.battlefieldKeywords ?? [])])];
}

export function isVanillaCard(card: CardInstance): boolean {
  return card.cardType === 'WRESTLER' &&
    getActiveCardAbilities(card).length === 0 &&
    ((!card.contentRule || Boolean(card.isSilenced || card.isAbilityDisabled)) && !card.grantedText?.contentRule) &&
    getActiveCardKeywords(card).length === 0;
}

export function cloneGrantedCardText(
  definition: Pick<CardDefinition, 'id' | 'rulesText' | 'keywords' | 'abilities' | 'effectConfig' | 'contentRule'>,
): GrantedCardText {
  return {
    dodgeCharges: configuredDodgeCharges(definition.effectConfig),
    ...(definition.keywords.includes('COUNTDOWN') ? {countdownTurns:configuredCountdownTurns(definition.effectConfig)} : {}),
    ...(typeof definition.effectConfig?.armor === 'number' ? { armor: definition.effectConfig.armor } : {}),
    ...(validChampionQuestCondition(definition.effectConfig?.playCondition) ? { playCondition: structuredClone(definition.effectConfig.playCondition) } : {}),
    donorDefinitionId: definition.id,
    ...(definition.contentRule ? {contentRule: definition.contentRule} : {}),
    rulesText: definition.rulesText,
    keywords: [...definition.keywords],
    abilities: structuredClone(definition.abilities),
  };
}

export function grantCardText(
  card: CardInstance,
  definition: Pick<CardDefinition, 'id' | 'rulesText' | 'keywords' | 'abilities' | 'effectConfig' | 'contentRule'>,
  turn?: number,
): CardInstance {
  const grantedText = cloneGrantedCardText(definition);
  const forbidden=getActiveCardAbilities({...card,grantedText}).flatMap(ability=>'forbiddenKeywords' in ability ? ability.forbiddenKeywords??[] : []);
  grantedText.keywords=grantedText.keywords.filter(keyword=>!forbidden.includes(keyword));
  const keywords = getActiveCardKeywords({ ...card, grantedText });
  return {
    ...card,
    grantedText,
    ...(grantedText.keywords.includes('COUNTDOWN') ? {countdownRemaining:grantedText.countdownTurns,countdownResolved:false,countdownLastTickTurn:turn}
      : card.grantedText?.keywords.includes('COUNTDOWN') ? {countdownRemaining:card.keywords.includes('COUNTDOWN') ? card.countdownTurns : undefined,countdownResolved:false,countdownLastTickTurn:turn} : {}),
    dodgeAvailable: grantedText.keywords.includes('DODGE') || (keywords.includes('DODGE') && card.dodgeAvailable),
    dodgeCharges: keywords.includes('DODGE') ? grantedText.keywords.includes('DODGE') ? Math.max(grantedText.dodgeCharges ?? 1, card.dodgeCharges ?? 0) : card.dodgeCharges ?? (card.dodgeAvailable ? 1 : 0) : 0,
  };
}

export function removeGrantedCardText(card: CardInstance): CardInstance {
  return {
    ...card,
    grantedText: undefined,
    dodgeAvailable: false,
    dodgeCharges: 0,
  };
}

/** 두 번 복제한 글을 한 겹에 누적한다. 원래 글과 수치는 덮어쓰지 않는다. */
export function appendGrantedCardText(card:CardInstance,definition:Parameters<typeof grantCardText>[1],turn?:number):CardInstance{
 const granted=grantCardText(card,definition,turn),before=card.grantedText,after=granted.grantedText;
 if(!before||!after)return granted;
 return {...granted,
  ...(before.keywords.includes('COUNTDOWN')&&!after.keywords.includes('COUNTDOWN')?{countdownRemaining:card.countdownRemaining,countdownResolved:card.countdownResolved,countdownLastTickTurn:card.countdownLastTickTurn}:{}),
  grantedText:{...before,...after,dodgeCharges:after.keywords.includes('DODGE')?after.dodgeCharges:before.dodgeCharges,
   contentRules:[...new Set([...(before.contentRules??[]),...(before.contentRule?[before.contentRule]:[]),...(after.contentRule?[after.contentRule]:[])])],
   abilities:[...before.abilities,...after.abilities],keywords:[...new Set([...before.keywords,...after.keywords])],rulesText:before.rulesText+'\n'+after.rulesText}};
}
