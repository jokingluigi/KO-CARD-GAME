import assert from 'node:assert/strict';
import test from 'node:test';
import type { ChampionState } from '../game/champions/types';
import { championQuestRewardText } from './champion-quest-reward-text';

test('an archived ability-upgrade reward no longer advertises an upgraded ability', () => {
  const champion = { quest: {
    rewardText: "고유 능력을 강화하고 '챔피언 판도라(폭주)'를 소환합니다.",
    reward: { type: 'UPGRADE_ABILITY', effects: [] },
  } } as ChampionState;
  assert.equal(championQuestRewardText(champion), '준비 조건을 완료했습니다.');
});

test('linked finisher delivery supersedes archived upgrade wording',()=>{
 const champion={quest:{finisher:{cardDefinitionId:'finisher',delivery:'CAST'},rewardText:'고유 능력이 강화됩니다.',reward:{type:'UPGRADE_ABILITY',effects:[]}}} as unknown as ChampionState;
 assert.match(championQuestRewardText(champion),/피니셔.*즉시 발동/);
 assert.doesNotMatch(championQuestRewardText(champion),/강화/);
});

test('other explicit reward descriptions are preserved',()=>{
 const champion={quest:{reward:{type:'GAIN_GOLD',amount:1},rewardText:'다음 턴 골드 1을 얻습니다.'}} as ChampionState;
 assert.equal(championQuestRewardText(champion),champion.quest!.rewardText);
});
