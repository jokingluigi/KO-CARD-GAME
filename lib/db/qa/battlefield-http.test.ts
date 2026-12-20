import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {createRequire} from 'node:module';
const express=createRequire(new URL('../../../artifacts/api-server/package.json',import.meta.url))('express') as typeof import('../../../artifacts/api-server/node_modules/express');
import {defaultBattlefieldRules} from '../../game-engine/src/battlefield-catalog';
import {createBattlefieldRouter} from '../../../artifacts/api-server/src/lib/battlefield-http';

process.env.DATABASE_URL='postgresql://unused:unused@127.0.0.1:1/unused';
const pg=new PGlite();await pg.exec(await readFile(new URL('../migrations/0063_battlefield_settings.sql',import.meta.url),'utf8'));
const database=drizzle(pg);
const {createBattlefieldStore}=await import('../../../artifacts/api-server/src/lib/battlefield-store');
const store=createBattlefieldStore(database as never),app=express();
const authenticate=async(req:import('../../../artifacts/api-server/node_modules/express').Request)=>req.headers['x-role']?{role:String(req.headers['x-role'])}:null;
app.use(express.json());app.use('/admin/battlefields',createBattlefieldRouter({...store,authenticate}));app.use('/battlefields',createBattlefieldRouter({...store,authenticate},false));
const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));
const address=server.address() as {port:number};const origin='http://127.0.0.1:'+address.port;
async function request(path:string,role?:string,body?:unknown){return fetch(origin+path,{method:body?'PUT':'GET',headers:{...(role?{'x-role':role}:{}),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});}
after(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));await pg.close();const {pool}=await import('../src/index');await pool.end();});

test('비로그인·일반 계정은 관리 설정에 접근할 수 없다',async()=>{
 assert.equal((await request('/admin/battlefields')).status,401);assert.equal((await request('/admin/battlefields','USER')).status,403);
 assert.equal((await request('/admin/battlefields','USER',{revision:0,rules:[]})).status,403);
 assert.equal((await request('/battlefields')).status,401);
});
test('처음 조회하면 기본 9종을 반환하고 DB에는 쓰지 않는다',async()=>{
 const response=await request('/admin/battlefields','ADMIN');assert.equal(response.status,200);assert.match(response.headers.get('Cache-Control')??'',/no-store/);
 const catalog=await response.json();assert.equal(catalog.revision,0);assert.equal(catalog.rules.length,9);
 assert.equal((await pg.query('SELECT * FROM battlefield_settings')).rows.length,0);
});
test('관리자의 추가·수정·제외·삭제를 저장하고 경기에는 포함된 설정만 전달한다',async()=>{
 const rules=defaultBattlefieldRules();rules[0].enabled=false;rules[4].name='두 배 배송 수정';rules.push({...rules[4],id:'custom-ready',name:'검토된 글 복사',enabled:true});rules.push({id:'custom-heal',name:'회복 전장',text:'자기 턴 시작에 체력을 4 회복합니다.',enabled:false,weight:3,effect:null});
 const saved=await request('/admin/battlefields','ADMIN',{revision:0,rules});assert.equal(saved.status,200);assert.equal((await saved.json()).revision,1);
 const pool=await(await request('/battlefields','USER')).json();assert.ok(!pool.rules.some((r:{id:string})=>r.id===rules[0].id));assert.equal(pool.rules.some((r:{id:string})=>r.id==='custom-heal'),false);assert.equal(pool.rules.find((r:{id:string})=>r.id==='custom-ready').effect.amount,1);
 const reloaded=await(await request('/admin/battlefields','ADMIN')).json();assert.deepEqual(reloaded.rules,rules);
 const deleted=rules.filter(r=>r.id!=='custom-heal');assert.equal((await request('/admin/battlefields','ADMIN',{revision:1,rules:deleted})).status,200);
 assert.equal((await store.read()).rules.some(r=>r.id==='custom-heal'),false);
});
test('오래된 버전과 잘못된 효과로 현재 저장 내용을 덮어쓰지 않는다',async()=>{
 const before=await store.read();assert.equal((await request('/admin/battlefields','ADMIN',{revision:0,rules:[]})).status,409);
 assert.equal((await request('/admin/battlefields','ADMIN',{revision:before.revision,rules:[{...before.rules[0],text:'아직 구현하지 않은 효과',enabled:true,effect:{type:'SCRIPT'}}]})).status,400);
 assert.deepEqual(await store.read(),before);
});
test('같은 버전의 동시 저장은 하나만 성공하며 전부 삭제한 뒤 기본값을 되살리지 않는다',async()=>{
 const before=await store.read();const responses=await Promise.all([request('/admin/battlefields','ADMIN',{revision:before.revision,rules:[]}),request('/admin/battlefields','ADMIN',{revision:before.revision,rules:[]})]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);assert.deepEqual((await store.read()).rules,[]);
});

test('운영 20종의 글을 보존하면서 전부 추첨에 넣고 재조회·공개 목록에도 그대로 유지한다',async()=>{
 const fixture=JSON.parse(await readFile(new URL('../../../artifacts/ko-game/src/game/qa/fixtures/battlefields-20261220.json',import.meta.url),'utf8'));
 const before=await store.read(),rules=fixture.rules.map((r:any)=>({...r,enabled:true}));
 const saved=await request('/admin/battlefields','ADMIN',{revision:before.revision,rules});assert.equal(saved.status,200);
 const after=await store.read();assert.equal(after.rules.length,20);assert.ok(after.rules.every(r=>r.enabled&&r.effect));
 for(const [i,r] of after.rules.entries()){assert.equal(r.id,rules[i].id);assert.equal(r.text,rules[i].text);assert.equal(r.name,rules[i].name);assert.equal(r.weight,rules[i].weight);}
 const publicPool=await(await request('/battlefields','USER')).json();assert.deepEqual(publicPool,after);
});
