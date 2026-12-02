import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import * as schema from "../src/schema";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  AWAKENING_CARD_IDS,
  AWAKENING_QUEST_TEXT,
  championRecordToDefinition,
  cardRecordToDefinition,
  createInitialGameState,
  generateCardInstance,
} from "../../game-engine/src";
import { applyEffect } from "../../../artifacts/ko-game/src/game/effects/effect-engine";
import { sanitizeGameStateForViewer } from "../../../artifacts/api-server/src/online/sanitizer";
process.env.DATABASE_URL = "postgresql://unused:unused@127.0.0.1:1/unused";
process.env.NODE_ENV = "development";
const pg = new PGlite(),
  database = drizzle(pg, { schema });
for (const ddl of await generateMigration(
  generateDrizzleJson({}),
  generateDrizzleJson(schema),
))
  await pg.exec(ddl);
await pg.exec(
  await readFile(
    new URL("../migrations/0033_server_maintenance.sql", import.meta.url),
    "utf8",
  ),
);
await pg.exec(await readFile(new URL("../migrations/0038_ai_quest_matches.sql", import.meta.url), "utf8"));
await pg.exec(await readFile(new URL("../migrations/0038_ai_quest_matches.sql", import.meta.url), "utf8"));
const { db, pool } = await import("../src/index");
for (const method of [
  "select",
  "insert",
  "update",
  "delete",
  "transaction",
  "execute",
] as const)
  Object.assign(db, { [method]: database[method].bind(database) });
const { hashPassword } =
  await import("../../../artifacts/api-server/src/lib/auth");
await database.insert(schema.usersTable).values({
  id: "usage-admin",
  email: "admin@usage.invalid",
  nickname: "Usage QA",
  passwordHash: await hashPassword("UsageLocalQA123"),
  role: "ADMIN",
});
const { default: app } = await import("../../../artifacts/api-server/src/app");
const server = app.listen(0, "127.0.0.1");
await new Promise<void>((resolve) => server.on("listening", resolve));
const address = server.address();
assert.ok(address && typeof address === "object");
const origin = `http://127.0.0.1:${address.port}`;
let cookie = "";
async function request(path: string, method = "GET", body?: unknown) {
  const response = await fetch(origin + "/api" + path, {
    method,
    headers: { "Content-Type": "application/json", Cookie: cookie },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const session = response.headers.get("set-cookie");
  if (session) cookie = session.split(";")[0];
  return { status: response.status, body: await response.json() };
}
after(async () => {await new Promise<void>(resolve=>server.close(()=>resolve()));await pg.close();await pool.end();});
const championInput={name:'Usage champion',maxHealth:20,abilityName:'Ability',abilityCost:0,abilityText:'',abilityEffects:{},hasQuest:false};
let champion:any;
test('admin usage selector roundtrips create/update/read/duplicate and rejects invalid input',async()=>{
 assert.equal((await request('/auth/login','POST',{email:'admin@usage.invalid',password:'UsageLocalQA123'})).status,200);
 const created=await request('/admin/champions','POST',championInput);assert.equal(created.status,201,JSON.stringify(created.body));champion=created.body.champion;assert.equal(champion.usageType,'STANDARD');
 for(const usageType of ['QUEST_ONLY','NPC_ONLY']){
  const saved=await request('/admin/champions/'+champion.id,'PATCH',{version:champion.version,usageType});assert.equal(saved.status,200,JSON.stringify(saved.body));champion=saved.body.champion;
  const loaded=await request('/admin/champions/'+champion.id);assert.equal(loaded.body.champion.usageType,usageType);assert.equal(championRecordToDefinition(loaded.body.champion).usageType,usageType);
 }
 const partial=await request('/admin/champions/'+champion.id,'PATCH',{version:champion.version,description:'Keep usage'});assert.equal(partial.status,200,JSON.stringify(partial.body));champion=partial.body.champion;assert.equal(champion.usageType,'NPC_ONLY');
 for(const usageType of ['BOGUS',null,['STANDARD']])assert.equal((await request('/admin/champions/'+champion.id,'PATCH',{version:champion.version,usageType})).status,400);
 const copy=await request('/admin/champions/'+champion.id+'/duplicate','POST');assert.equal(copy.status,201);assert.equal(copy.body.champion.usageType,'NPC_ONLY');
 const stale=await request('/admin/champions/'+champion.id,'PATCH',{version:1,usageType:'STANDARD'});assert.equal(stale.status,409);
});
test('owned special champions are unavailable to human decks but NPC_ONLY is allowed in AI decks',async()=>{
 await database.insert(schema.championsTable).values([
  {id:'usage-quest',name:'Quest',abilityName:'Ability',abilityEffects:{},usageType:'QUEST_ONLY',status:'PUBLISHED'},
  {id:'usage-npc',name:'NPC',abilityName:'Ability',abilityEffects:{},usageType:'NPC_ONLY',status:'PUBLISHED'},
  {id:'usage-standard',name:'Standard',abilityName:'Ability',abilityEffects:{},status:'PUBLISHED'},
 ]);
 await database.insert(schema.cardsTable).values({id:'usage-unit',name:'Unit',cardType:'WRESTLER',cost:1,attack:1,health:1,text:'',status:'PUBLISHED'});
 await database.insert(schema.userChampionCollectionsTable).values(['usage-quest','usage-npc','usage-standard'].map(championDefinitionId=>({userId:'usage-admin',championDefinitionId,owned:true})));
 const {validateReferences}=await import('../../../artifacts/api-server/src/routes/decks');
 for(const championDefinitionId of ['usage-quest','usage-npc'])assert.match(await validateReferences({name:'Deck',championDefinitionId,cardDefinitionIds:[]} as any,'usage-admin')??'',/전용/);
 const options=await request('/decks/options');assert.equal(options.status,200);assert.ok(options.body.champions.some((c:any)=>c.id==='usage-standard'));assert.ok(!options.body.champions.some((c:any)=>['usage-npc','usage-quest'].includes(c.id)));
 const {validateAIDeckReferences}=await import('../../../artifacts/api-server/src/lib/ai-deck-service');
 const npc=await validateAIDeckReferences('usage-npc',['usage-unit'],'AI_DECK');assert.ok(npc.isValid,JSON.stringify(npc));
 const quest=await validateAIDeckReferences('usage-quest',['usage-unit'],'AI_DECK');assert.ok(quest.invalidReasons.some(r=>r.includes('퀘스트 변신 전용')));
});
test('starter grants and normal pack display exclude special champions without changing administrator toggles',async()=>{
 await database.insert(schema.usersTable).values({id:'usage-new',email:'new@usage.invalid',nickname:'New',passwordHash:'unused'});
 const {eq,inArray}=await import('drizzle-orm');
 await database.update(schema.championsTable).set({isStarterGrant:true}).where(inArray(schema.championsTable.id,['usage-standard','usage-npc','usage-quest']));
 const {ensureStarterCollection}=await import('../../../artifacts/api-server/src/lib/collection');await ensureStarterCollection('usage-new');
 const owned=await database.select().from(schema.userChampionCollectionsTable).where(eq(schema.userChampionCollectionsTable.userId,'usage-new'));
 assert.deepEqual(owned.map(c=>c.championDefinitionId),['usage-standard']);
 const {getPackDetails}=await import('../../../artifacts/api-server/src/lib/pack-details');
 const detail=await getPackDetails({normalRate:0,epicRate:0,legendaryRate:0,championRate:100,skinChance:0,emoteRate:0,normalCardPool:[],epicCardPool:[],legendaryCardPool:[],championPool:['usage-standard','usage-npc','usage-quest'],skinPool:[],emotePool:[]});
 assert.deepEqual(detail.champions.map(c=>c.id),['usage-standard']);assert.equal(detail.champions[0].individualProbability,100);
});
test('migration defaults old champions, permits all categories and is idempotent',async()=>{
 const local=new PGlite();try{
  await local.exec("CREATE TABLE champions(id text PRIMARY KEY); INSERT INTO champions VALUES ('old');");
  const migration=await readFile(new URL('../migrations/0062_champion_usage_type.sql',import.meta.url),'utf8');
  await local.exec(migration);await local.exec(migration);
  assert.deepEqual((await local.query('SELECT usage_type FROM champions')).rows,[{usage_type:'STANDARD'}]);
  for(const type of ['QUEST_ONLY','NPC_ONLY'])await local.query('INSERT INTO champions(id,usage_type) VALUES ($1,$2)',[type,type]);
  await assert.rejects(local.query("INSERT INTO champions(id,usage_type) VALUES ('bad','INVALID')"));
 }finally{await local.close();}
});
