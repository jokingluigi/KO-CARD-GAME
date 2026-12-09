import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {cardRecordToDefinition} from '../../../artifacts/ko-game/src/game/cards/published-cards.ts';
import {createInitialGameState} from '../../../artifacts/ko-game/src/game/engine/create-initial-game-state.ts';
import {prepareAdminCardTest} from '../../../artifacts/ko-game/src/game/engine/admin-card-test.ts';
import {executeAction} from '../../../artifacts/ko-game/src/game/actions/engine-actions.ts';
const out='/workspace/outputs/card-effect-review-20261209';
const {cards}=JSON.parse(await readFile(out+'/catalog-after-wording.json','utf8')),definitions=cards.map(cardRecordToDefinition);
const missing=cards.filter(c=>c.updatedAt>='2026-12-09T15:00:00Z'&&c.text.trim()&&!definitions.find(d=>d.id===c.id).abilities.length);
function setup(definition){let state=createInitialGameState(undefined,definitions);state={...state,status:'IN_PROGRESS',turn:3,activePlayerId:'player-1',events:[],openingMulligan:undefined};return prepareAdminCardTest(state,definition);}
const results=[];
for(const card of missing){
 const definition=definitions.find(d=>d.id===card.id),state=setup(definition),source=state.players[0].hand.find(c=>c.definitionId===card.id);
 const action={type:card.cardType==='TECHNIQUE'?'PLAY_TECHNIQUE':'PLAY_WRESTLER',playerId:'player-1',cardInstanceId:source.instanceId,...(card.cardType==='WRESTLER'?{boardSlot:0}:{})};
 const result=executeAction(state,action);assert.equal(result.success,true,card.name);
 assert.equal(definition.abilities.length,0);
 const spent=state.players[0].currentGold-result.state.players[0].currentGold;
 assert.equal(spent,source.currentCost);
 results.push({id:card.id,name:card.name,status:card.status,abilities:0,played:true,goldSpent:spent,targetChoice:!!result.state.targetingState?.active,events:result.state.events.map(e=>e.type)});
}
const definition=definitions.find(d=>d.id==='847bb320-0794-4e67-8902-aa86be5b30e4'),state=setup(definition),source=state.players[0].hand.find(c=>c.definitionId===definition.id),enemy=state.players[1].board[0];
const cast=executeAction(state,{type:'PLAY_WRESTLER',playerId:'player-1',cardInstanceId:source.instanceId,boardSlot:0});assert.equal(cast.success,true);
const observed=cast.state.players[1].board[0];assert.equal(observed.maxHealth,enemy.maxHealth+1);assert.ok(observed.keywords.includes('REGEN'));assert.equal(!!cast.state.targetingState?.active,false);
const wrong={id:definition.id,name:definition.name,status:'DISABLED',targetChoice:false,enemyBefore:{maxHealth:enemy.maxHealth,keywords:enemy.keywords},enemyAfter:{maxHealth:observed.maxHealth,keywords:observed.keywords},cause:'같은 이름을 찾는 과거 카산드라 규칙에 연결됨'};
await writeFile(out+'/reproductions.json',JSON.stringify({missingCount:results.length,missing:results,wrongEffect:wrong,productionWrites:false},null,2));
console.log(JSON.stringify({missingCount:results.length,allMissingPlayedAndCharged:true,wrongEffect:wrong,productionWrites:false}));
