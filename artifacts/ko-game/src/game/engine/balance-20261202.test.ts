import test from 'node:test';
import assert from 'node:assert/strict';
import records from '../qa/fixtures/cards-2026-12-02-public.json' with { type: 'json' };
import champions from '../qa/fixtures/champions-2026-12-02-public.json' with { type: 'json' };
import {championRecordToDefinition,type PublishedChampionRecord} from '../champions/published-champions';
import {cardRecordToDefinition, type PublishedCardRecord} from '../cards/published-cards';
import {generateCardInstance} from '../cards/generation';
import {createInitialGameState} from './create-initial-game-state';
import {applyEffect,resolveTriggeredAbilities,selectEffectTarget} from '../effects/effect-engine';
import {currentChampionAbility} from '../champions/types';
import {silenceDamageReduction,madokawaIncomingBonus} from './new-card-rules';
import {executeAction} from '../actions/engine-actions';
import type {CardDefinition} from '../cards/types';

const definitions=records.map(r=>cardRecordToDefinition(r as PublishedCardRecord));
const definition=(name:string)=>definitions.find(d=>d.name===name)!;
const unit:CardDefinition={id:'balance-filler',name:'검사 선수',cardType:'WRESTLER',cost:1,attack:3,health:20,rulesText:'',isToken:false,isChampionToken:false,keywords:[],abilities:[]};
function setup(name:string){
 const s=createInitialGameState();s.status='IN_PROGRESS';s.activePlayerId='player-1';s.turn=3;s.cardPool=[...definitions,unit];
 for(const p of s.players){p.board=[null,null,null,null];p.hand=[];p.deck=[];p.graveyard=[];p.currentGold=10;}
 const source={...generateCardInstance(definition(name),{instanceId:'source'}),boardSlot:0 as const,enteredThisTurn:false};
 s.players[0].board[0]=source;return {s,source};
}

test('latest printed base stats remain unchanged across the published catalog',()=>{
 for(const r of records){const d=cardRecordToDefinition(r as PublishedCardRecord);assert.equal(d.cost,r.cost,r.name);if(r.cardType==='WRESTLER'){assert.equal(d.attack,r.attack,r.name);assert.equal(d.health,r.health,r.name);}}
});
test('completed legacy quests retain the base ability and explicit card replacements still win',()=>{
 const {s}=setup('사일런스');const c=s.players[0].champion!;
 const legacy={...c,questCompleted:true,upgradedAbility:{...c.ability,id:'old-upgrade',cost:0}};
 assert.equal(currentChampionAbility(legacy)?.id,c.ability.id);
 const override={...c.ability,id:'card-replacement'};
 assert.equal(currentChampionAbility({...legacy,abilityOverride:override})?.id,override.id);
});
test('all eleven published champions keep their linked finishers and have no upgraded ability',()=>{
 assert.equal(champions.length,11);
 for(const r of champions){const d=championRecordToDefinition(r as unknown as PublishedChampionRecord);assert.equal(d.upgradedAbility,null,r.name);assert.ok(d.quest?.finisher || d.quest?.finisherChoices?.length,r.name);}
});
test('a later explicit effect edit supersedes the reviewed snapshot without changing its description',()=>{
 const r=records.find(r=>r.name==='아포스틸')!;
 const changed=cardRecordToDefinition({...r,effectId:'STRUCTURED_EFFECTS_V1',effectConfig:{effects:[{trigger:'ENTER_FIELD',action:'DRAW',values:{amount:2}}]}} as PublishedCardRecord);
 assert.equal((changed.abilities[0].effects[0] as any).action,'DRAW');assert.equal((changed.abilities[0].effects[0] as any).values.amount,2);
});
test('Natomato Esperanza buffs heroes on attack, without needing a retirement',()=>{
 const {s,source}=setup('나토마토(에스페란사)');
 const villain={...unit,id:'villain-def',tags:['빌런']},hero={...unit,id:'hero-def',tags:['히어로']};s.cardPool!.push(villain,hero);
 s.players[1].board[0]={...generateCardInstance(villain,{instanceId:'villain'}),boardSlot:0};
 s.players[0].board[1]={...generateCardInstance(hero,{instanceId:'hero'}),boardSlot:1};
 const n=resolveTriggeredAbilities(s,'player-1',source,'BEFORE_ATTACK',{chosenTargetInstanceIds:['villain']});
 assert.equal(n.players[0].board[1]!.currentAttack,4);assert.equal(n.players[0].board[1]!.maxHealth,21);
 const miss=resolveTriggeredAbilities(s,'player-1',source,'BEFORE_ATTACK',{chosenTargetInstanceIds:[]});assert.equal(miss.players[0].board[1]!.currentAttack,3);
});
test('The Origin gains graveyard attack only, without extra health',()=>{
 const {s,source}=setup('디 오리진');s.players[0].graveyard=Array.from({length:4},(_,i)=>generateCardInstance(unit,{instanceId:`dead-${i}`}));
 const n=resolveTriggeredAbilities(s,'player-1',source,'ENTER_FIELD');assert.equal(n.players[0].board[0]!.currentAttack,source.currentAttack+2);assert.equal(n.players[0].board[0]!.maxHealth,source.maxHealth);
});
test('Last Supper destroys instead of retiring and heals by current health',()=>{
 const {s,source}=setup('라스트 서퍼');s.players[0].health=1;
 s.players[1].board[0]={...generateCardInstance(unit,{instanceId:'victim'}),currentHealth:4,boardSlot:0};
 const e=source.abilities.find(a=>a.trigger==='ENTER_FIELD')!.effects[0];
 const n=applyEffect(s,'player-1',source,e,['victim']);assert.equal(n.players[1].board[0],null);assert.equal(n.players[1].graveyard.length,0);assert.equal(n.players[0].health,5);
});
test('Lord consumes an actual cheaper deck instance, including a deck token',()=>{
 const {s,source}=setup('로드');const paid={...generateCardInstance(unit,{instanceId:'return'}),currentCost:5,boardSlot:1 as const};s.players[0].board[1]=paid;
 const cheap={...generateCardInstance(unit,{instanceId:'physical-deck-card'}),isToken:true};s.players[0].deck=[cheap];
 const e=source.abilities.find(a=>a.trigger==='ENTER_FIELD')!.effects[0];const n=applyEffect(s,'player-1',source,e,['return']);
 assert.equal(n.players[0].board[1]?.instanceId,cheap.instanceId);assert.ok(!n.players[0].deck.some(c=>c.instanceId===cheap.instanceId));assert.ok(n.players[0].deck.some(c=>c.instanceId==='return'));
});
test('Mecha Sidekick receives a two-turn countdown and removes only cannot-attack',()=>{
 const {s,source}=setup('메카 사이드킥');assert.equal(source.countdownTurns,2);assert.ok(source.keywords.includes('COUNTDOWN'));
 const n=resolveTriggeredAbilities(s,'player-1',source,'COUNTDOWN');assert.ok(!n.players[0].board[0]!.keywords.includes('CANNOT_ATTACK'));
});
test('Zombie Bellona summons at most once in the same turn',()=>{
 const {s,source}=setup('벨로나(좀비)');let n=resolveTriggeredAbilities(s,'player-1',source,'SELF_DAMAGED');
 const count=n.players[0].board.filter(Boolean).length;assert.equal(count,2);
 n=resolveTriggeredAbilities(n,'player-1',n.players[0].board[0]!,'SELF_DAMAGED');assert.equal(n.players[0].board.filter(Boolean).length,count);
});
test('Silence reduces silenced-source damage by one, and silence disables that passive',()=>{
 const {source}=setup('사일런스');const attacker={...generateCardInstance(unit,{instanceId:'attacker'}),isSilenced:true};
 assert.equal(silenceDamageReduction(source,attacker),1);assert.equal(silenceDamageReduction({...source,isSilenced:true},attacker),0);
});
test('Scarlet keeps the five-point entry buff but distributes four upgrade damage',()=>{
 const a=definition('스칼렛 파우더').abilities.find(a=>a.trigger==='ENTER_FIELD')!.effects as any[];
 assert.equal(a[0].values.balance.amount,5);assert.equal(a[1].values.programEffects[0].values.balance.amount,4);
});
test('Arcana Joker deals four entry damage with no retaliation victims on board, then discounts itself on return',()=>{
 const {s,source}=setup('아르카나 조커');const before=s.players[1].health;
 const n=resolveTriggeredAbilities(s,'player-1',source,'ENTER_FIELD');assert.equal(n.players[1].health,before-4);
 const returned=applyEffect(n,'player-1',source,{type:'STRUCTURED',action:'MOVE_TO_HAND',target:{zone:'BOARD',owner:'SELF',selection:'SELF',count:1}});
 assert.equal(returned.players[0].hand.find(c=>c.instanceId==='source')?.currentCost,Math.max(0,source.baseCost!-1));
});
test('Apostil buffs only tagged wrestlers in hand by +1/+1',()=>{
 const {s,source}=setup('아포스틸');const exp={...unit,id:'experiment-def',tags:['실험체']};s.cardPool!.push(exp);const experiment=generateCardInstance(exp,{instanceId:'hand'});s.players[0].hand=[experiment];s.players[0].deck=[{...experiment,instanceId:'deck'}];
 const n=resolveTriggeredAbilities(s,'player-1',source,'ENTER_FIELD');assert.equal(n.players[0].hand[0].currentAttack,4);assert.equal(n.players[0].hand[0].maxHealth,21);assert.equal(n.players[0].deck[0].currentAttack,3);
});
test('Joking Luigi no longer has conditional invulnerability or a taunt ban',()=>{
 const a=definition('조킹루이지').abilities;
 assert.ok(!a.some(x=>'invulnerableWhileOtherAllyTag' in x && x.invulnerableWhileOtherAllyTag));assert.ok(!a.some(x=>'forbiddenKeywords' in x && x.forbiddenKeywords?.includes('TAUNT')));
});
test('Purple Rain silences zero attack without granting stun',()=>{
 const {s,source}=setup('퍼플레인');s.players[1].board[0]={...generateCardInstance({...unit,attack:2},{instanceId:'victim'}),boardSlot:0};
 const n=resolveTriggeredAbilities(s,'player-1',source,'ENTER_FIELD');assert.equal(n.players[1].board[0]!.isSilenced,true);assert.equal(n.players[1].board[0]!.isStunned,false);
});
test('Madokawa incoming aura includes the champion and excludes itself',()=>{
 const {s,source}=setup('마도카와');assert.equal(madokawaIncomingBonus(s,'player-1'),1);assert.equal(madokawaIncomingBonus(s,'player-1',source),0);
});
test('Madokawa adds incoming champion damage in enemy and self effect paths',()=>{
 const {s,source}=setup('마도카와');const attacker=generateCardInstance(unit,{instanceId:'attacker'});const hp=s.players[0].health;
 const enemy=applyEffect(s,'player-2',attacker,{type:'STRUCTURED',action:'DAMAGE',target:{zone:'PLAYER',owner:'ENEMY',selection:'SELF',count:1},values:{amount:2}});
 assert.equal(enemy.players[0].health,hp-3);
 const self=applyEffect(s,'player-1',attacker,{type:'STRUCTURED',action:'DAMAGE',target:{zone:'PLAYER',owner:'SELF',selection:'SELF',count:1},values:{amount:2}});
 // Allied wrestler damage gains +1 outgoing as well as +1 incoming.
 assert.equal(self.players[0].health,hp-4);
});
// 대표님 확정: 퍼플레인의 침묵은 등장 효과이며 지속 판정이 아니다.
test('Purple Rain does not silence an enemy whose attack falls to zero after entry',()=>{
 const {s,source}=setup('퍼플레인');s.players[1].board[0]={...generateCardInstance(unit,{instanceId:'later'}),boardSlot:0};
 const n=applyEffect(s,'player-1',source,{type:'STRUCTURED',action:'BUFF',target:{zone:'BOARD',owner:'ENEMY',selection:'ALL',count:4},values:{attack:-3}});
 assert.equal(n.players[1].board[0]!.currentAttack,0);assert.notEqual(n.players[1].board[0]!.isSilenced,true);assert.equal(n.players[1].board[0]!.isStunned,false);
});
test('Lord leaves the slot empty when only the returned instance qualifies after a cost reset',()=>{
 const {s,source}=setup('로드');s.players[0].board[1]={...generateCardInstance(unit,{instanceId:'return'}),currentCost:5,boardSlot:1};
 const n=applyEffect(s,'player-1',source,source.abilities.find(a=>a.trigger==='ENTER_FIELD')!.effects[0],['return']);
 assert.equal(n.players[0].board[1],null);assert.ok(n.players[0].deck.some(c=>c.instanceId==='return'));
});
test('Belmort descent triggers one champion damage for a destroyed wrestler',()=>{
 const {s,source}=setup('마왕 벨모르트(강림)');s.players[1].board[0]={...generateCardInstance(unit,{instanceId:'victim'}),boardSlot:0};const hp=s.players[1].health;
 const n=applyEffect(s,'player-1',source,{type:'STRUCTURED',action:'DESTROY',target:{zone:'BOARD',owner:'ENEMY',selection:'ALL',count:4}});
 assert.equal(n.players[1].health,hp-1);
});
test('Joking Luigi adjacent summon runs the summoned wrestler entry effect',()=>{
 const {s,source}=setup('조킹루이지');const child:CardDefinition={...unit,id:'entry-child',tags:['디 어쏘리티'],abilities:[{trigger:'ENTER_FIELD',effects:[{type:'STRUCTURED',action:'DRAW',values:{amount:1}}]}]};
 s.cardPool=[definition('조킹루이지'),child,unit];s.players[0].deck=[generateCardInstance(unit,{instanceId:'drawn'})];
 const n=resolveTriggeredAbilities(s,'player-1',source,'ENTER_FIELD');
 assert.equal(n.players[0].board[1]?.definitionId,child.id);assert.ok(n.players[0].hand.some(c=>c.instanceId==='drawn'));assert.ok(n.players[0].board[1]?.keywords.includes('SURPRISE'));
});
test('Joking Luigi finishes the first summoned entry choice before summoning the second side',()=>{
 const {s,source}=setup('조킹루이지');s.players[0].board[0]=null;s.players[0].board[1]={...source,boardSlot:1};
 const child:CardDefinition={...unit,id:'choosing-child',tags:['디 어쏘리티'],abilities:[{trigger:'ENTER_FIELD',effects:[{type:'STRUCTURED',action:'BUFF',target:{zone:'BOARD',owner:'SELF',selection:'PLAYER_CHOICE',count:1},values:{attack:1}}]}]};
 s.cardPool=[definition('조킹루이지'),child,unit];
 let n=resolveTriggeredAbilities(s,'player-1',s.players[0].board[1]!,'ENTER_FIELD');
 assert.equal(n.players[0].board[0]?.definitionId,child.id);assert.equal(n.players[0].board[2],null);assert.ok(n.targetingState?.active);
 n=selectEffectTarget(n,'source');assert.equal(n.players[0].board[2]?.definitionId,child.id);assert.ok(n.targetingState?.active);
 n=selectEffectTarget(n,'source');assert.ok(!n.targetingState?.active);
});
test('Return offers only non-champion graveyard wrestlers and returns the selection to hand',()=>{
 const {s}=setup('복귀');s.players[0].board=[null,null,null,null];s.players[0].hand=[generateCardInstance(definition('복귀'),{instanceId:'spell'})];
 const champion={...unit,id:'champion-def',rarity:'CHAMPION' as const};s.cardPool!.push(champion);s.players[0].graveyard=[generateCardInstance(champion,{instanceId:'champ'}),generateCardInstance(unit,{instanceId:'dead'})];
 let r=executeAction(s,{type:'PLAY_TECHNIQUE',playerId:'player-1',cardInstanceId:'spell'});assert.ok(r.success);assert.ok(!r.state.targetingState?.validTargetIds.includes('champ'));
 if(r.state.targetingState?.active)r=executeAction(r.state,{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:'dead'});
 assert.ok(r.state.players[0].hand.some(c=>c.instanceId==='dead'));assert.ok(!r.state.players[0].deck.some(c=>c.instanceId==='dead'));
});
