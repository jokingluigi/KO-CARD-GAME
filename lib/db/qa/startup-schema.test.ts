import { generateDrizzleJson,generateMigration } from "drizzle-kit/api";
import * as schema from "../src/schema";
import { fileURLToPath } from "node:url";
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
const require = createRequire(new URL('../../../artifacts/api-server/package.json', import.meta.url));
const { build } = require('esbuild');
process.env.DATABASE_URL = 'postgresql://unused:unused@127.0.0.1:1/unused';
const output = new URL('../../../artifacts/api-server/dist/startup-schema-qa.mjs', import.meta.url);
await build({ entryPoints: [fileURLToPath(new URL('../../../artifacts/api-server/src/lib/startup-schema.ts', import.meta.url))], outfile: fileURLToPath(output), bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.sql': 'text' } });
const { ensureApplicationStorage } = await import(output.href);
const { pool } = await import('../src/index');

test('built startup installer atomically adds application storage and AI difficulty, preserves existing data and flags on restart', async () => {
 const pg = new PGlite();
 try {
 for(const ddl of await generateMigration(generateDrizzleJson({}),generateDrizzleJson(schema)))await pg.exec(ddl);
 await pg.exec("INSERT INTO users(id,email,nickname,password_hash) VALUES ('preserved','startup@qa.invalid','Startup QA','fixture-only'); INSERT INTO ai_decks(id,name) VALUES ('saved','Existing deck');");

  await ensureApplicationStorage(drizzle(pg));
  assert.equal((await pg.query<{ difficulty: string }>('SELECT difficulty FROM ai_decks')).rows[0].difficulty, 'NORMAL');
  await pg.exec("UPDATE ai_decks SET difficulty='BOSS';");
  await ensureApplicationStorage(drizzle(pg));
  assert.deepEqual((await pg.query('SELECT id,name,difficulty FROM ai_decks WHERE id=\'saved\'')).rows, [{id:'saved', name:'Existing deck', difficulty:'BOSS'}]);
  assert.deepEqual((await pg.query('SELECT id FROM users')).rows, [{id:'preserved'}]);
  assert.equal((await pg.query("SELECT to_regclass('draft_settings') IS NOT NULL AS present")).rows[0].present, true);
 } finally { await pg.close(); }
});
test('built startup installer rolls back all new tables if the final migration fails', async () => {
 const pg = new PGlite();
 try {
  await pg.exec('CREATE TABLE users (id text PRIMARY KEY)');
  await assert.rejects(ensureApplicationStorage(drizzle(pg)));
  assert.equal((await pg.query("SELECT to_regclass('tower_settings') IS NULL AS absent")).rows[0].absent, true);
 } finally { await pg.close(); }
});
test('restart never recreates deleted catalog IDs or rewrites administrator-created cards and champions', async () => {
 const pg = new PGlite();
 try {
  for (const ddl of await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema))) await pg.exec(ddl);
  const database = drizzle(pg, { schema });
  await database.insert(schema.cardsTable).values([
   { id: 'epic-spell-forced-exchange', name: '강제 교환', cardType: 'TECHNIQUE', cost: 4, attack: 0, health: 0, text: '관리자 최신 효과', rarity: 'NORMAL' },
   { id: 'owner-card', name: '좀비', cardType: 'WRESTLER', cost: 5, attack: 7, health: 9, text: '관리자 최신 효과', isToken: true },
  ]);
  await database.insert(schema.championsTable).values([
   { id: 'crisis-awakening-champion', name: '각성 챔피언', abilityName: '최신 능력', abilityEffects: {} },
   { id: 'champion-minion-a', name: '챔피언 미니언 A', abilityName: '최신 능력', abilityEffects: {} },
   { id: 'champion-tower-vanilla', name: '타워 일반 상대', abilityName: '최신 능력', abilityEffects: {} },
   { id: 'owner-champion', name: '퍼플레인', abilityName: '최신 능력', abilityText: '관리자 최신 효과', abilityEffects: {}, hasQuest: false },
  ]);
  await pg.exec("DELETE FROM cards WHERE id='epic-spell-forced-exchange'; DELETE FROM champions WHERE id<>'owner-champion';");
  const beforeCards = (await pg.query('SELECT * FROM cards ORDER BY id')).rows;
  const beforeChampions = (await pg.query('SELECT * FROM champions ORDER BY id')).rows;
  for (let restart = 0; restart < 3; restart++) {
   await ensureApplicationStorage(drizzle(pg));
   assert.deepEqual((await pg.query('SELECT * FROM cards ORDER BY id')).rows, beforeCards);
   assert.deepEqual((await pg.query('SELECT * FROM champions ORDER BY id')).rows, beforeChampions);
  }
 } finally { await pg.close(); }
});
test('authorized AI/pack rollout upgrades the previous schema before serving and preserves odds, inventory and settings',async()=>{
 const pg=new PGlite();try{
  for(const ddl of await generateMigration(generateDrizzleJson({}),generateDrizzleJson(schema)))await pg.exec(ddl);
  await pg.exec("DROP TABLE ai_deck_cosmetics; ALTER TABLE pack_definitions DROP COLUMN emote_rate; ALTER TABLE pack_definitions DROP COLUMN emote_pool; INSERT INTO users(id,email,nickname,password_hash) VALUES ('rollout-user','rollout@qa.invalid','QA','local'); INSERT INTO ai_decks(id,name) VALUES ('rollout-deck','Existing'); INSERT INTO pack_definitions(id,name,normal_rate,skin_chance) VALUES ('rollout-pack','Keep original odds',90,10); INSERT INTO user_pack_inventory(user_id,pack_definition_id,quantity) VALUES ('rollout-user','rollout-pack',7);");
  const before=(await pg.query('SELECT id,normal_rate,epic_rate,legendary_rate,champion_rate,skin_chance FROM pack_definitions')).rows;
  await ensureApplicationStorage(drizzle(pg));await ensureApplicationStorage(drizzle(pg));
  assert.deepEqual((await pg.query('SELECT id,normal_rate,epic_rate,legendary_rate,champion_rate,skin_chance FROM pack_definitions')).rows,before);
  assert.deepEqual((await pg.query('SELECT emote_rate,emote_pool FROM pack_definitions')).rows,[{emote_rate:0,emote_pool:[]}]);
  assert.equal((await pg.query('SELECT quantity FROM user_pack_inventory')).rows[0].quantity,7);
  assert.equal((await pg.query("SELECT relrowsecurity FROM pg_class WHERE oid='ai_deck_cosmetics'::regclass")).rows[0].relrowsecurity,true);
  assert.equal((await pg.query('SELECT name FROM ai_decks')).rows[0].name,'Existing');
 }finally{await pg.close();}
});
test.after(async () => { await pool.end(); });

test('application startup no longer requires or creates retired mode tables',async()=>{
 const pg=new PGlite();try{
  for(const ddl of await generateMigration(generateDrizzleJson({}),generateDrizzleJson(schema)))await pg.exec(ddl);
  const old=await pg.query<{tablename:string}>("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'tower_%'");
  for(const {tablename}of old.rows)await pg.exec('DROP TABLE IF EXISTS "'+tablename+'" CASCADE');
  await ensureApplicationStorage(drizzle(pg));
  assert.equal((await pg.query("SELECT to_regclass('tower_runs') IS NULL AS absent")).rows[0].absent,true);
  assert.equal((await pg.query("SELECT to_regclass('ai_quest_matches') IS NOT NULL AS present")).rows[0].present,true);
 }finally{await pg.close();}
});

test('전장 저장소 설치와 재시작은 저장한 빈 목록·버전과 기존 카드 정보를 보존한다',async()=>{
 const pg=new PGlite();try{
  for(const ddl of await generateMigration(generateDrizzleJson({}),generateDrizzleJson(schema)))await pg.exec(ddl);
  await pg.exec('DROP TABLE battlefield_settings');
  await ensureApplicationStorage(drizzle(pg));
  assert.equal((await pg.query("SELECT relrowsecurity FROM pg_class WHERE oid='battlefield_settings'::regclass")).rows[0].relrowsecurity,true);
  assert.equal((await pg.query('SELECT * FROM battlefield_settings')).rows.length,0);
  await pg.exec("INSERT INTO battlefield_settings(id,revision,rules) VALUES ('global',7,'[]')");
  const beforeCards=(await pg.query('SELECT * FROM cards ORDER BY id')).rows;
  await ensureApplicationStorage(drizzle(pg));
  assert.deepEqual((await pg.query('SELECT revision,rules FROM battlefield_settings')).rows,[{revision:7,rules:[]}]);
  assert.deepEqual((await pg.query('SELECT * FROM cards ORDER BY id')).rows,beforeCards);
 }finally{await pg.close();}
});
