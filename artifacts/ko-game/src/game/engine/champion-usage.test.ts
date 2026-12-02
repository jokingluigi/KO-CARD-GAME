import test from 'node:test';
import assert from 'node:assert/strict';
import {CHAMPION_USAGE_TYPES,canStartWithChampion,championUsageType,isStandardChampion,validChampionUsageType} from '../../../../../lib/game-engine/src/champion-usage';
import {selectableChampions,rareDraftChampions,DEFAULT_DRAFT_CONFIG} from '../../../../../lib/game-engine/src/draft/domain';
import {createInitialGameState} from './create-initial-game-state';
import {beginChampionChange,selectChampionChange,changeChampion} from './champion-change';
import {TEST_CHAMPIONS} from '../champions/test-champions';
import {generateCardInstance} from '../cards/generation';
import type {ChampionDefinition} from '../champions/types';
import type {CardDefinition} from '../cards/types';
const champions:ChampionDefinition[]=[
 {...structuredClone(TEST_CHAMPIONS[0]),id:'current',status:'PUBLISHED'},
 ...CHAMPION_USAGE_TYPES.flatMap(usageType=>(['PUBLISHED','DRAFT'] as const).map(status=>({...structuredClone(TEST_CHAMPIONS[0]),id:`${usageType}-${status}`,usageType,status}))),
 {...structuredClone(TEST_CHAMPIONS[0]),id:'disabled',usageType:'NPC_ONLY',status:'DISABLED'},
];
const source:CardDefinition={id:'swap-source',name:'교체',cost:0,attack:1,health:1,rulesText:'',keywords:[],abilities:[],isToken:false,isChampionToken:false};
function setup(){const s=createInitialGameState(['current','STANDARD-PUBLISHED'],[source],champions,undefined,{randomSeed:123});s.status='IN_PROGRESS';s.turn=2;s.activePlayerId='player-1';return s;}
test('legacy records default to standard; input categories are strictly validated',()=>{
 assert.equal(championUsageType({}),'STANDARD');assert.ok(isStandardChampion({}));assert.ok(validChampionUsageType('QUEST_ONLY'));
 for(const bad of ['',null,42,['STANDARD'],'INVALID'])assert.equal(validChampionUsageType(bad),false);
});
test('only NPC may start with NPC_ONLY; QUEST_ONLY is always obtained through effects',()=>{
 assert.equal(canStartWithChampion({usageType:'STANDARD'}),true);
 assert.equal(canStartWithChampion({usageType:'QUEST_ONLY'}),false);
 assert.equal(canStartWithChampion({usageType:'QUEST_ONLY'},'NPC'),false);
 assert.equal(canStartWithChampion({usageType:'NPC_ONLY'}),false);
 assert.equal(canStartWithChampion({usageType:'NPC_ONLY'},'NPC'),true);
});
test('standard random excludes quest/NPC/draft/current while FULL includes all eligible categories',()=>{
 const s=setup(),card=generateCardInstance(source,{instanceId:'source'});
 const standard=beginChampionChange(s,'player-1',card,{championChoiceCount:20});assert.deepEqual(standard.targetingState!.championChoice!.definitionIds,['STANDARD-PUBLISHED']);
 const full=beginChampionChange(s,'player-1',card,{championChoiceCount:20,championRandomScope:'FULL'});
 assert.deepEqual(new Set(full.targetingState!.championChoice!.definitionIds),new Set(champions.filter(c=>!['current','disabled'].includes(c.id)).map(c=>c.id)));
 for(const id of ['QUEST_ONLY-DRAFT','NPC_ONLY-PUBLISHED']){
  const selected=selectChampionChange(JSON.parse(JSON.stringify(full)),`champion:${id}`);assert.equal(selected.players[0].champion!.id,id);
  assert.equal(changeChampion(s,'player-1',id,'quest-reward').players[0].champion!.id,id);
 }
});
test('normal and rare draft selection cannot offer special champions',()=>{
 const snapshot={champions,cards:[],config:structuredClone(DEFAULT_DRAFT_CONFIG)} as any;
 assert.deepEqual(new Set(selectableChampions(snapshot).map(c=>c.id)),new Set(['current','STANDARD-PUBLISHED']));
 assert.deepEqual(rareDraftChampions(snapshot).map(c=>c.id),['STANDARD-DRAFT']);
});
