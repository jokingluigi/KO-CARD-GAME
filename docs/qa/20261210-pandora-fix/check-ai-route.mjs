// 실제 AI 준비 라우터 → 응답 역직렬화 → 대폭주 실행. DB/인증만 로컬 고정 자료로 대체한다.
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { build } from '../../../artifacts/api-server/node_modules/esbuild/lib/main.js';
import express from '../../../artifacts/api-server/node_modules/express/index.js';
import { cardRecordToDefinition } from '../../../artifacts/ko-game/src/game/cards/published-cards.ts';
import { championRecordToDefinition } from '../../../artifacts/ko-game/src/game/champions/published-champions.ts';
import { createInitialGameState } from '../../../artifacts/ko-game/src/game/engine/create-initial-game-state.ts';
import { generateCardInstance } from '../../../artifacts/ko-game/src/game/cards/generation.ts';
import { executeAction } from '../../../artifacts/ko-game/src/game/actions/engine-actions.ts';
const root = new URL('../../../', import.meta.url);
const app = new URL('artifacts/api-server/', root);
const data = JSON.parse(await readFile(new URL('artifacts/ko-game/src/game/qa/fixtures/pandora-2026-12-10.json', root), 'utf8'));
const pandora = data.champions.find(c=>c.name==='판도라');
const rampage = data.champions.find(c=>c.name==='판도라(폭주)');
const original=structuredClone(data);
globalThis.__pandoraRouteFixture = {
 cards:data.cards,
 champions:[...data.champions,{...pandora,id:'disabled-champion',status:'DISABLED'},{...pandora,id:'champion-tower-vanilla'}],
 decks:[{id:'qa-ai',championDefinitionId:pandora.id,cardDefinitionIds:[data.cards[0].id],requiredCardDefinitionIds:[],isValid:true,champion:pandora,cards:[data.cards[0]]}],
};
const temp=await mkdtemp(fileURLToPath(new URL('.qa-pandora-route-',app)));
let server;
try {
 const outfile=temp+'/router.mjs';
 await build({entryPoints:[fileURLToPath(new URL('src/routes/ai-decks.ts',app))],outfile,bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'silent',plugins:[{
  name:'local-fixture',setup(b){
   b.onResolve({filter:/^@workspace\/db$|^\.\.\/lib\/(auth|ai-deck-service)$/},a=>({path:a.path,namespace:'fixture'}));
   b.onLoad({filter:/.*/,namespace:'fixture'},a=>({loader:'js',resolveDir:fileURLToPath(app),contents:a.path==='@workspace/db'?`
    import{pgTable,text}from'drizzle-orm/pg-core';import{PgDialect}from'drizzle-orm/pg-core';
    export const cardsTable=pgTable('cards',{id:text('id'),name:text('name'),status:text('status')});
    export const championsTable=pgTable('champions',{id:text('id'),name:text('name'),status:text('status')});
    export const db={select(){return{from(table){let rows=[...(table===cardsTable?globalThis.__pandoraRouteFixture.cards:globalThis.__pandoraRouteFixture.champions)];const query={where(c){const q=new PgDialect().sqlToQuery(c);if(q.sql.includes(' <> '))rows=rows.filter(r=>r.status!==q.params[0]);else if(q.sql.includes(' in '))rows=rows.filter(r=>q.params.includes(r.id));else throw Error('검사하지 않은 쿼리 '+q.sql);return query;},orderBy(){rows.sort((a,b)=>a.name.localeCompare(b.name));return query;},then(a,b){return Promise.resolve(rows).then(a,b);}};return query;}}}};
   `:a.path.endsWith('/auth')?`export async function getAuthenticatedUser(req){const role=req.header('x-qa-role');return role?{id:'qa-user',role}:null;}`:`export async function listAIDecks(){return globalThis.__pandoraRouteFixture.decks;}`}));
  },
 }]});
 const router=(await import(pathToFileURL(outfile).href)).default;
 const application=express();application.use('/api/ai-decks',router);
 server=application.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/api/ai-decks';
 assert.equal((await fetch(url)).status,401);
 for(const role of ['USER','ADMIN']) {
  const response=await fetch(url,{headers:{'x-qa-role':role}});
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  const catalog=await response.json();
  assert.ok(catalog.extraChampions.some(c=>c.id===rampage.id&&c.status==='DRAFT'&&c.usageType==='QUEST_ONLY'));
  assert.ok(!catalog.extraChampions.some(c=>c.status==='DISABLED'||c.id==='champion-tower-vanilla'));
  assert.equal(catalog.decks.length,1);
  const definitions=data.cards.map(cardRecordToDefinition);
  const s=createInitialGameState([pandora.id,pandora.id],definitions,catalog.extraChampions.map(championRecordToDefinition));
  Object.assign(s,{status:'IN_PROGRESS',turn:5,activePlayerId:'player-1',openingMulligan:undefined,events:[]});
  for(const p of s.players)Object.assign(p,{board:[null,null,null,null],hand:[],deck:[],currentGold:10,health:10});
  const spell=generateCardInstance(definitions.find(c=>c.name==='대폭주'),{instanceId:'finisher'});
  const victim=generateCardInstance(definitions.find(c=>c.name==='판도라'),{instanceId:'victim'});
  s.players[0].hand=[spell];s.players[1].board[0]={...victim,boardSlot:0,currentHealth:2};
  let r=executeAction(s,{type:'PLAY_TECHNIQUE',playerId:'player-1',cardInstanceId:spell.instanceId});assert.ok(r.success,r.message);
  r=executeAction(JSON.parse(JSON.stringify(r.state)),{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:'victim'});assert.ok(r.success,r.message);
  assert.equal(r.state.players[0].champion.id,rampage.id);
  assert.equal(r.state.players[0].currentGold,7);assert.equal(r.state.players[1].board[0],null);
  assert.ok(r.state.players[0].board.some(c=>c?.definitionId===definitions.find(c=>c.name==='판도라(폭주)').id));
  console.log(JSON.stringify({role,authenticatedRoute:true,championChanged:true,draftQuestOnlyPreserved:true,disabledAndTowerExcluded:true}));
 }
 assert.deepEqual(data,original);
} finally {
 if(server)await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
 delete globalThis.__pandoraRouteFixture;
 await rm(temp,{recursive:true,force:true});
}
