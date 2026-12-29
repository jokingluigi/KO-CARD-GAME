import {cosmeticImage,parseBattleSprite,skinKey,type CosmeticLoadout,type MatchCosmetics} from '@workspace/cosmetics';
import type { GameState } from '@/game';
import type { ChampionState } from '../game/champions/types';
import { canPresentBattleQuest } from './quest-presentation-policy';

/** 연결한 피니셔로 변신한 경우만 완료한 퀘스트의 음악 출처를 이어 받는다. */
function completedMusicChampion(state: GameState, index: number) {
  const event = state.events[index];
  const owner = questOwner(state, event.playerId, event.championId);
  if (!owner?.champion) return undefined;
  if (!event.championId || owner.champion.id === event.championId) return owner.champion;
  const swaps = state.events.slice(index + 1).filter(e => e.type === 'CHAMPION_CHANGED' && e.playerId === owner.id);
  if (swaps.length !== 1 || swaps[0].championId !== owner.champion.id) return undefined;
  const original = state.championPool?.find(c => c.id === event.championId);
  const sourceId = swaps[0].source?.type === 'CARD' ? swaps[0].source.cardInstanceId : undefined;
  if (!original || !sourceId) return undefined;
  const source = state.players.flatMap(p => [...(Array.isArray(p.hand) ? p.hand : []), ...(Array.isArray(p.deck) ? p.deck : []), ...p.board.filter(c => c !== null), ...p.graveyard, ...p.removedFromGame]).find(c => c.instanceId === sourceId);
  const definitionId = source?.definitionId ?? state.events.find(e => e.cardInstanceId === sourceId && e.cardDefinitionId)?.cardDefinitionId;
  const choice = original.quest?.finisherChoices?.find(c => c.cardDefinitionId === definitionId);
  if (!definitionId || (!choice && original.quest?.finisher?.cardDefinitionId !== definitionId)) return undefined;
  // 화면 음악 조회용 객체다. 실제 챔피언의 퀘스트 진행·능력·상태는 바꾸지 않는다.
  return {...original, health: owner.health, maxHealth: owner.maxHealth, questProgress: original.quest?.requiredProgress ?? 0, questCompleted: true, selectedFinisherId: choice?.id};
}

/** Events identify a player, whereas the champion definition ID can be shared. */
export function questOwner(state: GameState, playerId?: string, championId?: string) {
  return playerId
    ? state.players.find(player => player.id === playerId)
    : state.players.find(player => player.champion?.id === championId && player.champion?.questCompleted);
}

export function questMusic(state: GameState | null | undefined,cosmetics?:MatchCosmetics) {
  if (!canPresentBattleQuest(state) || !state) return null;
  const eligible = (champion: ChampionState | undefined | null, playerId?: string) => {
    if(champion?.questCompleted&&champion.selectedFinisherId){
      const player=state.players.find(p=>playerId ? p.id===playerId : p.champion===champion),skin=player?cosmetics?.[player.id]?.skins?.[skinKey('CHAMPION_SKIN',champion.id)]:undefined;
      const selected=parseBattleSprite(skin?.imageAssets.__battle)?.finishers?.[champion.selectedFinisherId]?.music??parseBattleSprite(champion.presentationLines?.BATTLE_SPRITE)?.finishers?.[champion.selectedFinisherId]?.music;
      if(selected)return {assetUrl:selected.assetUrl,volume:selected.volume};
    }
    return champion?.questCompleted && champion.questCompleteAudioEnabled && champion.questCompleteAudioUrl
      ? { assetUrl: champion.questCompleteAudioUrl, volume: champion.questCompleteAudioVolume ?? 100 }
      : null;
  };
  // Reconnects retain events; prefer the latest completed player with enabled music.
  for (let i = state.events.length - 1; i >= 0; i--) {
    const event = state.events[i];
    if (event.type !== 'CHAMPION_QUEST_COMPLETED') continue;
    const music = eligible(completedMusicChampion(state, i), event.playerId);
    if (music) return music;
  }
  // Older snapshots may not include completion events.
  return eligible(state.players.find(p => p.champion?.id === state.latestQuestCompletedChampionId && p.champion?.questCompleted)?.champion)
    ?? state.players.map(p => eligible(p.champion)).find(Boolean) ?? null;
}

/**
 * Special battle music: the most recent of a champion's entrance theme (swapped in mid-match)
 * and finisher-ready music. Falls back to finisher-ready music alone.
 */
export function specialBattleMusic(state: GameState | null | undefined,cosmetics?:MatchCosmetics) {
  const quest = questMusic(state,cosmetics);
  if (!canPresentBattleQuest(state) || !state) return quest;
  let entranceAt = -1, entrance: {assetUrl:string;volume:number}|null = null;
  for (let i = state.events.length - 1; i >= 0; i--) {
    const event = state.events[i];
    if (event.type !== 'CHAMPION_CHANGED') continue;
    const champion = state.players.find(p => p.id === event.playerId)?.champion;
    // Only the champion still standing there; an older swap that was replaced again no longer counts.
    const music = champion && champion.id === event.championId ? champion.presentationLines?.ENTRANCE_MUSIC : undefined;
    if (music?.assetUrl) { entranceAt = i; entrance = {assetUrl:music.assetUrl,volume:music.volume}; }
    break;
  }
  if (!entrance) return quest;
  if (!quest) return entrance;
  let questAt = -1;
  for (let i = state.events.length - 1; i >= 0; i--) if (state.events[i].type === 'CHAMPION_QUEST_COMPLETED') { questAt = i; break; }
  return questAt > entranceAt ? quest : entrance;
}

/** 2026-12-09: 피니셔 준비(퀘스트 완료) 후에도 챔피언 그림을 바꾸지 않는다. 항상 기본 초상화. */
export function questPortrait(champion: ChampionState | undefined | null) {
  return champion?.imageUrl;
}

export function questPortraitForSkin(champion:ChampionState|null|undefined,loadout?:CosmeticLoadout){
 if(!champion)return null;
 const item=loadout?.skins?.[skinKey('CHAMPION_SKIN',champion.id)];
 void item;
 return cosmeticImage(loadout,'CHAMPION_SKIN',champion.id,'portrait',questPortrait(champion));
}
