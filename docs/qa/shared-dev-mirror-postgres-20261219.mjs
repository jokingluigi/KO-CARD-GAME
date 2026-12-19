// 운영에는 GET만 하고, 일회용 로컬 PostgreSQL에서 전체 사본·실패 복구를 검증한다.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {userInfo} from 'node:os';
import {resolve} from 'node:path';
import {openPreviewPostgres} from '../../lib/db/preview-database.ts';
import {applyMirror,loadMirror} from '../../lib/db/preview-mirror.ts';
import {MIRRORED_TABLES,schemaTables} from '../../artifacts/api-server/src/lib/content-mirror.ts';
const require=createRequire(resolve('lib/db/package.json'));
const {Pool}=require('pg');
const control=new Pool({connectionString:`postgresql://${encodeURIComponent(userInfo().username)}@127.0.0.1:5432/postgres`});
const name=`ko_preview_qa_${process.pid}`;
let local;
function canonical(v){
 if(Array.isArray(v))return v.map(canonical);
 if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
 return v;
}
const normalized=rows=>JSON.parse(JSON.stringify(rows)).map(canonical).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
try{
 const response=await fetch('https://api.render.com/v1/services/srv-daml9kqd0e5s73fsnjs0/env-vars?limit=100',{headers:{authorization:`Bearer ${process.env.RENDER_API_KEY}`}});assert.ok(response.ok);
 const rows=await response.json();const token=rows.map(x=>x.envVar??x).find(e=>e.key==='DEV_CATALOG_READ_TOKEN')?.value;assert.ok(token);
 const mirror=await loadMirror({KO_PREVIEW_MIRROR_URL:'https://ko-card-game-vr69.onrender.com/api/dev/mirror',KO_PREVIEW_MIRROR_TOKEN:token});assert.ok(mirror);
 assert.equal((await control.query('SELECT 1 FROM pg_database WHERE datname=$1',[name])).rowCount,0);
 await control.query(`CREATE DATABASE "${name}"`);
 local=await openPreviewPostgres(`postgresql://${encodeURIComponent(userInfo().username)}@127.0.0.1:5432/${name}`);
 const {pg,database}=local;
 await applyMirror(pg,database,mirror,{unlockHidden:false});
 const tables=schemaTables();const before={};
 for(const tableName of MIRRORED_TABLES){
  before[tableName]=await database.select().from(tables.get(tableName));
  assert.deepEqual(normalized(before[tableName]),normalized(mirror.tables[tableName]),tableName+' 전체 필드');
 }
 const broken=structuredClone(mirror);broken.tables.cards[0].name='돌아와야 할 수정';broken.tables.draft_settings=[{id:null}];
 await assert.rejects(applyMirror(pg,database,broken,{unlockHidden:true}));
 for(const tableName of MIRRORED_TABLES)assert.deepEqual(normalized(await database.select().from(tables.get(tableName))),normalized(before[tableName]),tableName+' 실패 복구');
 assert.equal((await pg.query('SHOW session_replication_role')).rows[0].session_replication_role,'origin');
 assert.equal((await pg.query('SELECT count(*)::int AS n FROM users')).rows[0].n,0);
 console.log(JSON.stringify({passed:3,checks:['운영 사본 24개 표 전체 필드 일치','마지막 표 실패 시 24개 표 전체 복구','운영 계정 미복사'],cards:mirror.tables.cards.length,champions:mirror.tables.champions.length,revision:mirror.revision},null,2));
}finally{
 if(local)await local.pg.close();
 await control.query(`DROP DATABASE IF EXISTS "${name}"`);
 await control.end();
}
