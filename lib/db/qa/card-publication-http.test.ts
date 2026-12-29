/** Isolated PostgreSQL-compatible checks; no production connections or mutations. */
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import { eq } from 'drizzle-orm';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import * as schema from '../src/schema';
process.env.DATABASE_URL='postgresql://unused:unused@127.0.0.1:1/unused';
const pg=new PGlite(),database=drizzle(pg,{schema});
for(const ddl of await generateMigration(generateDrizzleJson({}),generateDrizzleJson(schema)))await pg.exec(ddl);
await pg.exec(await readFile(new URL('../migrations/0033_server_maintenance.sql',import.meta.url),'utf8'));
const {db,pool}=await import('../src/index');
for(const method of ['select','insert','update','delete','transaction','execute'] as const)Object.assign(db,{[method]:database[method].bind(database)});
const {hashPassword}=await import('../../../artifacts/api-server/src/lib/auth');
const password='IsolatedPublication123';
for(const role of ['ADMIN','USER'])await database.insert(schema.usersTable).values({id:role,email:role.toLowerCase()+'@publication.invalid',nickname:role,passwordHash:await hashPassword(password),role});
const base={cardType:'WRESTLER',rarity:'NORMAL',cost:2,attack:2,health:4,text:'효과 없음',keywords:[],tags:[]};
await database.insert(schema.cardsTable).values([
 {id:'solo-card',name:'공개 상태 검증 선수',status:'PUBLISHED',...base},
 {id:'hidden-card',name:'미공개 검증 선수',status:'DRAFT',...base},
 {id:'inactive-card',name:'비활성 검증 선수',status:'DISABLED',...base},
 {id:'protected-card',name:'참조 보호 검증 선수',status:'PUBLISHED',...base},
 {id:'dependent-card',name:'참조 중인 공개 선수',status:'PUBLISHED',...base,effectConfig:{effects:[{definitionRef:{id:'protected-card'}}]}},
]);
await database.insert(schema.championsTable).values({id:'status-champion',name:'공개 상태 검증 챔피언',abilityName:'검증 능력',abilityEffects:{},status:'PUBLISHED'});
const {default:app}=await import('../../../artifacts/api-server/src/app');
const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.on('listening',resolve));
const address=server.address();assert.ok(address&&typeof address==='object');const origin=`http://127.0.0.1:${address.port}`;
const cookies:Record<string,string>={};
async function request(path:string,role='',method='GET',body?:unknown){const r=await fetch(origin+'/api'+path,{method,headers:{'Content-Type':'application/json',Cookie:cookies[role]??''},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};}
for(const role of ['ADMIN','USER']){const r=await fetch(origin+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:role.toLowerCase()+'@publication.invalid',password})});assert.equal(r.status,200);cookies[role]=r.headers.get('set-cookie')!.split(';')[0]!;}
after(async()=>{if(process.env.KO_PUBLICATION_BROWSER==='1'){await mkdir('qa-results/card-publication',{recursive:true});await writeFile('qa-results/card-publication/fixture.json',JSON.stringify({origin,cookie:cookies.ADMIN}));console.log('PUBLICATION_BROWSER_READY');await new Promise<void>(resolve=>{const timer=setTimeout(resolve,180000);process.once('SIGTERM',()=>{clearTimeout(timer);resolve();});});}await new Promise<void>(resolve=>server.close(()=>resolve()));await pg.close();await pool.end();});
const status=(id:string,value:string,role='ADMIN')=>request('/admin/cards/'+id+'/status',role,'POST',{status:value});
test('이름만 저장하면 나머지 필드를 보존하고 오래된 버전과 일반 계정의 변경을 거부한다',async()=>{
 const [before]=await database.select().from(schema.cardsTable).where(eq(schema.cardsTable.id,'solo-card'));
 const saved=await request('/admin/cards/solo-card','ADMIN','PATCH',{name:'이름만 수정',version:before.version});assert.equal(saved.status,200);
 const after=saved.body.card;assert.equal(after.name,'이름만 수정');assert.equal(after.version,before.version+1);
 const stored=(await database.select().from(schema.cardsTable).where(eq(schema.cardsTable.id,'solo-card')))[0]!;
 for(const key of Object.keys(before))if(!['name','version','updatedAt'].includes(key))assert.deepEqual(stored[key as keyof typeof stored],before[key as keyof typeof before],key);
 assert.equal((await request('/admin/cards/solo-card','ADMIN','PATCH',{name:'덮어쓰기',version:before.version})).status,409);
 assert.equal((await request('/admin/cards/solo-card','USER','PATCH',{name:'권한 없음',version:after.version})).status,403);
 assert.equal((await request('/admin/cards/solo-card','ADMIN','PATCH',{name:'버전 없음'})).status,400);
});
test('정보 팝업 목록만 명시적으로 참조한 비공개 카드를 포함하고 경기 목록과 비활성은 보존한다',async()=>{
 await database.insert(schema.cardsTable).values({id:'popup-source',name:'팝업 검증',status:'PUBLISHED',...base,effectId:'ACTIVE_GAIN_GOLD',effectConfig:{},text:"'미공개검증선수'와 '비활성 검증 선수'의 정보"});
 const before=await database.select().from(schema.cardsTable);
 assert.ok(!(await request('/cards')).body.cards.some((c:any)=>c.id==='hidden-card'));
 for(const role of ['', 'USER']){const r=await request('/cards/references',role);assert.equal(r.status,200);assert.equal(r.body.cards.find((c:any)=>c.id==='hidden-card')?.status,'DRAFT');assert.ok(!r.body.cards.some((c:any)=>c.id==='inactive-card'));}
 assert.deepEqual(await database.select().from(schema.cardsTable),before);
});
test('publication states round-trip without replacing cards or granting ownership',async()=>{
 const before=(await database.select().from(schema.cardsTable).where(eq(schema.cardsTable.id,'solo-card')))[0]!;
 const collectionsBefore=await database.select().from(schema.userCardCollectionsTable);
 for(const value of ['DRAFT','PUBLISHED','DISABLED','DRAFT','PUBLISHED']){
  const r=await status('solo-card',value);assert.equal(r.status,200);assert.equal(r.body.card.status,value);
  const stored=(await database.select().from(schema.cardsTable).where(eq(schema.cardsTable.id,'solo-card')))[0]!;assert.equal(stored.status,value);
  assert.equal((await request('/cards')).body.cards.some((c:any)=>c.id==='solo-card'),value==='PUBLISHED');
  for(const key of ['id','name','text','cost','attack','health','effectConfig','createdAt'] as const)assert.deepEqual(stored[key],before[key]);
 }
 assert.deepEqual(await database.select().from(schema.userCardCollectionsTable),collectionsBefore);
});
test('ordinary users, anonymous callers and invalid state values cannot alter publication',async()=>{
 assert.equal((await status('solo-card','DRAFT','USER')).status,403);
 assert.equal((await status('solo-card','DRAFT','')).status,401);
 assert.equal((await status('solo-card','INVENTED')).status,400);
 assert.equal((await database.select().from(schema.cardsTable).where(eq(schema.cardsTable.id,'solo-card')))[0]!.status,'PUBLISHED');
});
test('public dependent safety remains enforced when attempting to unpublish',async()=>{
 const r=await status('protected-card','DRAFT');assert.equal(r.status,422);assert.ok(r.body.dependents.some((x:string)=>x.includes('dependent-card')));
 assert.equal((await database.select().from(schema.cardsTable).where(eq(schema.cardsTable.id,'protected-card')))[0]!.status,'PUBLISHED');
});
test('champion uses the same existing unpublished state without changing its ability',async()=>{
 for(const value of ['DRAFT','PUBLISHED']){const r=await request('/admin/champions/status-champion/status','ADMIN','POST',{status:value});assert.equal(r.status,200);assert.equal(r.body.champion.status,value);assert.equal(r.body.champion.abilityName,'검증 능력');}
});

test('new and duplicated wrestler/spell cards start disabled and token flags round-trip independently of legendary grade', async () => {
 for (const cardType of ['WRESTLER', 'TECHNIQUE']) {
  const input = {
   ...base, name: `새 카드 ${cardType}`, cardType,
   attack: cardType === 'WRESTLER' ? 2 : 0, health: cardType === 'WRESTLER' ? 4 : 0,
   rarity: cardType === 'WRESTLER' ? 'LEGENDARY' : 'EPIC',
   isToken: false, isChampionToken: false,
   effectId: 'STRUCTURED_EFFECTS_V1', effectConfig: { effects: [] },
   status: 'PUBLISHED',
  };
  const made = await request('/admin/cards', 'ADMIN', 'POST', input);
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const card = made.body.card;
  assert.equal(card.status, 'DISABLED');
  assert.ok(!(await request('/cards')).body.cards.some((c: any) => c.id === card.id));

  const token = await request(`/admin/cards/${card.id}`, 'ADMIN', 'PATCH', {
   ...card, rarity: 'LEGENDARY', isToken: true, isChampionToken: true,
  });
  assert.equal(token.status, 200, JSON.stringify(token.body));
  assert.equal(token.body.card.status, 'DISABLED');
  assert.equal(token.body.card.rarity, 'LEGENDARY');
  assert.equal(token.body.card.isToken, true);
  assert.equal(token.body.card.isChampionToken, true);
  for (const key of ['cardType', 'cost', 'attack', 'health', 'text', 'effectId', 'effectConfig']) {
   assert.deepEqual(token.body.card[key], card[key]);
  }

  assert.equal((await status(card.id, 'PUBLISHED')).status, 200);
  const source = (await database.select().from(schema.cardsTable).where(eq(schema.cardsTable.id, card.id)))[0]!;
  const copy = await request(`/admin/cards/${card.id}/duplicate`, 'ADMIN', 'POST');
  assert.equal(copy.status, 201);
  assert.notEqual(copy.body.card.id, card.id);
  assert.equal(copy.body.card.status, 'DISABLED');
  for (const key of ['rarity', 'isToken', 'isChampionToken', 'cardType', 'effectConfig']) {
   assert.deepEqual(copy.body.card[key], source[key as keyof typeof source]);
  }
  assert.deepEqual((await database.select().from(schema.cardsTable).where(eq(schema.cardsTable.id, card.id)))[0], source);

  const detached = await request(`/admin/cards/${copy.body.card.id}`, 'ADMIN', 'PATCH', {
   ...copy.body.card, rarity: cardType === 'WRESTLER' ? 'NORMAL' : 'EPIC', isToken: false, isChampionToken: false,
  });
  assert.equal(detached.status, 200);
  assert.equal(detached.body.card.isToken, false);
  assert.equal(detached.body.card.isChampionToken, false);
  assert.equal(detached.body.card.status, 'DISABLED');
 }
});

test('new champions start disabled, idempotent retries preserve state, and published champions duplicate into disabled copies', async () => {
 const input = { name: '생성 상태 검증 챔피언', maxHealth: 20, abilityName: '검증 능력', abilityCost: 1, abilityText: '', abilityEffects: {}, hasQuest: false, status: 'PUBLISHED' };
 const key = randomUUID();
 const create = async () => {
  const response = await fetch(origin + '/api/admin/champions', {
   method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookies.ADMIN!, 'Idempotency-Key': key }, body: JSON.stringify(input),
  });
  return { status: response.status, body: await response.json() };
 };
 const made = await create();
 assert.equal(made.status, 201, JSON.stringify(made.body));
 assert.equal(made.body.champion.status, 'DISABLED');
 assert.ok(!(await request('/champions')).body.champions.some((c: any) => c.id === key));
 const replay = await create();
 assert.equal(replay.status, 200);
 assert.equal(replay.body.replayed, true);
 assert.equal(replay.body.champion.status, 'DISABLED');
 assert.equal(replay.body.champion.id, key);
 const published = await request(`/admin/champions/${key}/status`, 'ADMIN', 'POST', { status: 'PUBLISHED' });
 assert.equal(published.status, 200, JSON.stringify(published.body));
 const afterPublishReplay = await create();
 assert.equal(afterPublishReplay.body.champion.status, 'PUBLISHED');
 const source = (await database.select().from(schema.championsTable).where(eq(schema.championsTable.id, key)))[0]!;
 const duplicate = await request(`/admin/champions/${key}/duplicate`, 'ADMIN', 'POST');
 assert.equal(duplicate.status, 201);
 assert.equal(duplicate.body.champion.status, 'DISABLED');
 assert.notEqual(duplicate.body.champion.id, key);
 assert.deepEqual(duplicate.body.champion.abilityEffects, source.abilityEffects);
 assert.deepEqual((await database.select().from(schema.championsTable).where(eq(schema.championsTable.id, key)))[0], source);
});
