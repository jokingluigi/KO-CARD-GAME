import assert from "node:assert/strict";
import test from "node:test";
import type { GameState } from "@workspace/game-engine";
import { sanitizeGameStateForViewer } from "./sanitizer";

const publicDefinition = {
  id: "published-card", name: "Published Card", cardType: "WRESTLER", cost: 2, attack: 3, health: 4,
  rulesText: "Public rules", isToken: false, isChampionToken: false, keywords: [], abilities: [],
};

test("preserves public catalog while hiding random seed and opponent zones", () => {
  const state = {
    cardPool: [publicDefinition], randomSeed: 123,
    players: [
      { id: "PLAYER_ONE", hand: [{ instanceId: "own-hand-card", definitionId: "own-secret-definition" }], deck: [{ instanceId: "own-deck-card", definitionId: "own-deck-definition" }] },
      { id: "PLAYER_TWO", hand: [{ instanceId: "opponent-hand-card", definitionId: "opponent-secret-definition" }], deck: [{ instanceId: "opponent-deck-card-1", definitionId: "opponent-deck-definition-1" }, { instanceId: "opponent-deck-card-2", definitionId: "opponent-deck-definition-2" }] },
    ],
    events: [],
  } as unknown as GameState;
  const projected = sanitizeGameStateForViewer(state, "PLAYER_ONE") as { cardPool: unknown[]; randomSeed?: unknown; players: Array<{ id: string; hand: unknown; deck: unknown }> };
  assert.deepEqual(projected.cardPool, [publicDefinition]);
  assert.equal(projected.randomSeed, undefined);
  assert.deepEqual(projected.players[0]?.hand, state.players[0]?.hand);
  assert.deepEqual(projected.players[0]?.deck, state.players[0]?.deck);
  assert.deepEqual(projected.players[1]?.hand, { hidden: true, count: 1 });
  assert.deepEqual(projected.players[1]?.deck, { hidden: true, count: 2 });
});

test("keeps public definition tags but hides tagged opponent instances and pending source records", () => {
  const taggedDefinition = { ...publicDefinition, id: "tagged-public-card", tags: ["실험체"] };
  const hiddenHandCard = {
    instanceId: "hidden-hand-card",
    definitionId: "secret-hand-definition",
    tags: ["hidden-instance-tag"],
  };
  const hiddenDeckCard = {
    instanceId: "hidden-deck-card",
    definitionId: "secret-deck-definition",
    tags: ["hidden-instance-tag"],
  };
  const state = {
    cardPool: [taggedDefinition],
    randomSeed: 123,
    players: [
      { id: "PLAYER_ONE", hand: [], deck: [] },
      { id: "PLAYER_TWO", hand: [hiddenHandCard], deck: [hiddenDeckCard] },
    ],
    events: [],
    pendingCardEffects: [
      { sourceInstanceId: hiddenHandCard.instanceId },
      { sourceInstanceId: "public-source-card" },
    ],
    pendingDelayedEffects: [
      { sourceInstanceId: hiddenHandCard.instanceId, sourceCard: hiddenHandCard },
      { sourceInstanceId: "public-source-card", sourceCard: { instanceId: "public-source-card" } },
    ],
    pendingRuleListeners: [
      { sourceInstanceId: hiddenDeckCard.instanceId },
      { sourceInstanceId: "public-source-card" },
    ],
  } as unknown as GameState;

  const projected = sanitizeGameStateForViewer(state, "PLAYER_ONE") as {
    cardPool: Array<{ tags?: string[] }>;
    players: Array<{ hand: unknown; deck: unknown }>;
    pendingCardEffects: Array<{ sourceInstanceId: string }>;
    pendingDelayedEffects: Array<{ sourceInstanceId: string; sourceCard?: { instanceId: string } }>;
    pendingRuleListeners: Array<{ sourceInstanceId: string }>;
  };

  assert.deepEqual(projected.cardPool, [taggedDefinition]);
  assert.deepEqual(projected.cardPool[0]?.tags, ["실험체"]);
  assert.deepEqual(projected.players[1]?.hand, { hidden: true, count: 1 });
  assert.deepEqual(projected.players[1]?.deck, { hidden: true, count: 1 });
  assert.deepEqual(projected.pendingCardEffects.map((pending) => pending.sourceInstanceId), ["public-source-card"]);
  assert.deepEqual(projected.pendingDelayedEffects.map((pending) => pending.sourceInstanceId), ["public-source-card"]);
  assert.deepEqual(projected.pendingRuleListeners.map((listener) => listener.sourceInstanceId), ["public-source-card"]);
  const serialized = JSON.stringify(projected);
  assert.equal(serialized.includes("hidden-hand-card"), false);
  assert.equal(serialized.includes("hidden-deck-card"), false);
  assert.equal(serialized.includes("secret-hand-definition"), false);
  assert.equal(serialized.includes("secret-deck-definition"), false);
  assert.equal(serialized.includes("hidden-instance-tag"), false);
});

test("historical opponent draw and generation events stay redacted", () => {
  const state = {
    cardPool: [], randomSeed: 123, players: [{ id: "PLAYER_ONE", hand: [], deck: [] }, { id: "PLAYER_TWO", hand: [], deck: [] }],
    events: [
      { type: "CARD_DRAWN", playerId: "PLAYER_TWO", cardInstanceId: "secret-draw", source: { type: "SYSTEM" }, target: { type: "CARD", cardInstanceId: "secret-draw" }, sourceSnapshot: { cardInstanceId: "secret-draw" }, targetSnapshot: { cardInstanceId: "secret-draw" } },
      { type: "CARD_GENERATED", playerId: "PLAYER_TWO", cardInstanceId: "secret-generated", source: { type: "CARD", cardInstanceId: "source-card" }, target: { type: "CARD", cardInstanceId: "secret-generated" }, sourceSnapshot: { cardInstanceId: "source-card" }, targetSnapshot: { cardInstanceId: "secret-generated" } },
    ],
  } as unknown as GameState;
  const projected = sanitizeGameStateForViewer(state, "PLAYER_ONE") as { events: Array<Record<string, unknown>> };
  for (const event of projected.events) {
    assert.equal(event.cardInstanceId, undefined);
    assert.equal(event.target, undefined);
    assert.equal(event.source, undefined);
    assert.equal(event.sourceSnapshot, undefined);
    assert.equal(event.targetSnapshot, undefined);
  }
});

test("effects that modify a hidden opponent hand card do not expose its identity", () => {
  const state = {
    cardPool: [],
    players: [
      { id: "PLAYER_ONE", hand: [], deck: [] },
      { id: "PLAYER_TWO", hand: [{ instanceId: "hidden-hand-card", definitionId: "secret" }], deck: [] },
    ],
    events: [{
      type: "STAT_CHANGED",
      playerId: "PLAYER_TWO",
      cardInstanceId: "hidden-hand-card",
      source: { type: "CARD", cardInstanceId: "public-source" },
      target: { type: "CARD", cardInstanceId: "hidden-hand-card" },
      stat: "cost",
      before: 5,
      after: 7,
      delta: 2,
    }],
  } as unknown as GameState;
  const projected = sanitizeGameStateForViewer(state, "PLAYER_ONE") as { events: Array<Record<string, unknown>> };
  assert.equal(projected.events[0]?.cardInstanceId, undefined);
  assert.equal(projected.events[0]?.target, undefined);
  assert.equal((projected.events[0]?.source as { cardInstanceId?: string } | undefined)?.cardInstanceId, "public-source");
});

test("hidden card-text grants redact donor metadata while public board grants remain inspectable", () => {
  const state = {
    cardPool: [publicDefinition],
    randomSeed: 123,
    players: [
      { id: "PLAYER_ONE", hand: [], deck: [], board: [{ instanceId: "public-board-card", definitionId: "published-card" }] },
      { id: "PLAYER_TWO", hand: [{ instanceId: "hidden-hand-card", definitionId: "secret" }], deck: [], board: [] },
    ],
    events: [
      {
        type: "CARD_TEXT_GRANTED",
        playerId: "PLAYER_TWO",
        cardInstanceId: "hidden-hand-card",
        source: { type: "CARD", cardInstanceId: "public-board-card" },
        target: { type: "CARD", cardInstanceId: "hidden-hand-card" },
        grantedFromDefinitionId: "secret-donor",
      },
      {
        type: "CARD_TEXT_GRANTED",
        playerId: "PLAYER_ONE",
        cardInstanceId: "public-board-card",
        source: { type: "CARD", cardInstanceId: "public-board-card" },
        target: { type: "CARD", cardInstanceId: "public-board-card" },
        grantedFromDefinitionId: "published-card",
      },
    ],
  } as unknown as GameState;
  const projected = sanitizeGameStateForViewer(state, "PLAYER_ONE") as { events: Array<Record<string, unknown>> };
  assert.equal(projected.events[0]?.grantedFromDefinitionId, undefined);
  assert.equal(projected.events[1]?.grantedFromDefinitionId, "published-card");
});

test("targeting snapshots never expose hidden opponent ids", () => {
  const hidden = { instanceId: "hidden-target", definitionId: "secret" };
  const state = {
    cardPool: [],
    players: [
      { id: "PLAYER_ONE", hand: [], deck: [], board: [] },
      { id: "PLAYER_TWO", hand: [hidden], deck: [], board: [] },
    ],
    events: [],
    targetingState: {
      active: true, playerId: "PLAYER_ONE", sourceInstanceId: "hidden-target",
      sourceCard: hidden, effects: [], effectIndex: 0,
      validTargetIds: ["hidden-target", "public-target"],
      selectedTargetIds: ["hidden-target"], lastTargetIds: ["hidden-target"],
      minTargets: 1, maxTargets: 1, mandatory: true, cancelable: false,
      continuation: {
        active: true, playerId: "PLAYER_ONE", sourceInstanceId: "public-source",
        effects: [], effectIndex: 0, validTargetIds: ["hidden-target"],
        selectedTargetIds: ["hidden-target"], lastTargetIds: ["hidden-target"],
        minTargets: 1, maxTargets: 1, mandatory: true, cancelable: false,
      },
      scriptContinuation: {
        selectedResultId: "selected",
        remainingSteps: [],
        registers: { selected: { ids: ["hidden-target"] } },
        script: { steps: [] },
      },
    },
  } as unknown as GameState;
  const targeting = (sanitizeGameStateForViewer(state, "PLAYER_ONE") as { targetingState: Record<string, any> }).targetingState;
  assert.deepEqual(targeting.validTargetIds, ["public-target"]);
  assert.deepEqual(targeting.selectedTargetIds, []);
  assert.deepEqual(targeting.lastTargetIds, []);
  assert.equal(targeting.sourceCard, undefined);
  assert.deepEqual(targeting.scriptContinuation.registers.selected.ids, []);
  assert.deepEqual(targeting.continuation.validTargetIds, []);
});
test('pending card-play undo snapshots never expose hidden authoritative state', () => {
  const state = { players: [{id:'PLAYER_ONE',hand:[],deck:[]},{id:'PLAYER_TWO',hand:[],deck:[]}], events:[], targetingState:{ active:true,playerId:'PLAYER_ONE',sourceInstanceId:'source',effects:[],effectIndex:0,validTargetIds:[],selectedTargetIds:[],lastTargetIds:[],minTargets:0,maxTargets:0,mandatory:true,cancelable:false,playRollback:{randomSeed:987,players:[{hand:[{definitionId:'secret'}]}]} } } as unknown as GameState;
  const view = sanitizeGameStateForViewer(state,'PLAYER_ONE') as {targetingState?:Record<string,unknown>};
  assert.ok(view.targetingState);
  assert.equal('playRollback' in view.targetingState,false);
});

test('explicit top-card reveal survives both viewer projections without revealing other hidden identities or cards',()=>{
 const state={players:[{id:'one',hand:[],deck:[{instanceId:'revealed-instance',definitionId:'top-definition'},{instanceId:'secret-instance',definitionId:'secret-definition'}]},{id:'two',hand:[],deck:[]}],events:[{type:'CARD_REVEALED',playerId:'one',source:{type:'CARD',cardInstanceId:'public-guide'},reason:'DECK_TOP_REVEAL',revealedCard:{definitionId:'top-definition',name:'공개 카드',cost:2,attack:3,health:4,rulesText:'공개 효과'}}]} as unknown as GameState;
 for(const viewer of ['one','two']){const projected=sanitizeGameStateForViewer(state,viewer) as GameState;assert.deepEqual(projected.events[0]!.revealedCard,state.events[0]!.revealedCard);if(viewer==='two'){assert.equal(JSON.stringify(projected).includes('secret-instance'),false);assert.equal(JSON.stringify(projected).includes('secret-definition'),false);assert.deepEqual(projected.players[0]!.deck,{hidden:true,count:2});}}
});


test('usage metadata never reveals generated enemy definition IDs or server-only cancellation checkpoints',()=>{
 const state={usageObservation:{cancelled:[7],pendingCommit:9},players:[{id:'PLAYER_ONE',hand:[],deck:[]},{id:'PLAYER_TWO',hand:[{instanceId:'hidden-generated',definitionId:'hidden-definition'}],deck:[]}],events:[{type:'CARD_GENERATED',playerId:'PLAYER_TWO',cardInstanceId:'hidden-generated',cardDefinitionId:'hidden-definition'},{type:'CARD_PLAYED',playerId:'PLAYER_ONE',cardInstanceId:'public-played',cardDefinitionId:'public-definition',reason:'PLAY_FROM_HAND'}]} as unknown as GameState;
 const view=sanitizeGameStateForViewer(state,'PLAYER_ONE') as any;
 assert.equal(view.usageObservation,undefined);assert.equal(view.events[0].cardDefinitionId,undefined);assert.equal(view.events[1].cardDefinitionId,'public-definition');assert.equal(state.events[0]!.cardDefinitionId,'hidden-definition');
});

test('선택된 전장은 양쪽에 3턴 전까지 숨기고 공개 후 같은 규칙을 전달한다',async()=>{
 const {createInitialGameState,enableBattlefield}=await import('@workspace/game-engine');
 const state=enableBattlefield(createInitialGameState(),41);
 for(const turn of [1,4,5,10,11]) {
  const current={...state,turn};
  for(const player of current.players){
   const safe=sanitizeGameStateForViewer(current,player.id) as any;
   assert.equal(safe.battlefield.revealsOnRound,3);assert.equal(safe.battlefield.activatesOnRound,6);
   if(turn<5){assert.equal(safe.battlefield.id,'hidden');assert.equal(safe.battlefield.rule,undefined);assert.equal(safe.battlefield.activatedAtTurn,undefined);}
   else assert.deepEqual(safe.battlefield,current.battlefield);
  }
 }
 assert.notEqual(state.battlefield!.id,'hidden');
});

test('암시장 손패 비용 복원 예약은 소유자에게만 보이고 상대에게 원래 비용·식별자를 노출하지 않는다',async()=>{
 const {createInitialGameState}=await import('@workspace/game-engine');const state=createInitialGameState();state.turn=11;
 state.battlefield={version:1,id:'black-market',revealsOnRound:3,activatesOnRound:6,activatedAtTurn:11,market:{turn:11,playerId:state.players[0].id,costs:{'private-card-id':8}}};
 const own=sanitizeGameStateForViewer(state,state.players[0].id) as any;const other=sanitizeGameStateForViewer(state,state.players[1].id) as any;
 assert.deepEqual(own.battlefield.market.costs,{'private-card-id':8});assert.equal(other.battlefield.market,undefined);assert.ok(!JSON.stringify(other).includes('private-card-id'));assert.equal(state.battlefield.market!.costs['private-card-id'],8);
});
