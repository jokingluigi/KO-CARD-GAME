// 점검을 켠 일회용 로컬 DB에서 실제 API 사본 인증을 검사한다. 운영에는 요청하지 않는다.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {userInfo} from 'node:os';
import {createServer} from 'node:http';
import {openPreviewPostgres} from '../../lib/db/preview-database.ts';
import {applyMirror} from '../../lib/db/preview-mirror.ts';
import {MIRRORED_TABLES,schemaTables} from '../../artifacts/api-server/src/lib/content-mirror.ts';
const require=createRequire(resolve('lib/db/package.json'));const {Pool}=require('pg');
const user=encodeURIComponent(userInfo().username),name=`ko_preview_maintenance_qa_${process.pid}`;
const control=new Pool({connectionString:`postgresql://${user}@127.0.0.1:5432/postgres`});
const source=await openPreviewPostgres(`postgresql://${user}@127.0.0.1:5432/ko_preview_codex`);
let local,server,pool;
try{
 const tables={};for(const key of MIRRORED_TABLES)tables[key]=await source.database.select().from(schemaTables().get(key));
 await control.query(`CREATE DATABASE "${name}"`);
 process.env.DATABASE_URL=`postgresql://${user}@127.0.0.1:5432/${name}`;
 process.env.DEV_CATALOG_READ_TOKEN='local-maintenance-http-fixture-000000000';
 process.env.NODE_ENV='production';
 local=await openPreviewPostgres(process.env.DATABASE_URL);
 await applyMirror(local.pg,local.database,{generatedAt:new Date().toISOString(),revision:'local-read-only-http-fixture',tables},{unlockHidden:false});
 await local.pg.exec("UPDATE ko_server_settings SET maintenance_enabled=true WHERE id='server'");
 const app=(await import('../../artifacts/api-server/src/app.ts')).default;
 pool=(await import('../../lib/db/src/index.ts')).pool;
 server=createServer(app);await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const origin='http://127.0.0.1:'+server.address().port;let count=0;
 for(const [path,method,token,expected] of [
  ['/api/dev/mirror','GET',process.env.DEV_CATALOG_READ_TOKEN,200],
  ['/api/dev/catalog','GET',process.env.DEV_CATALOG_READ_TOKEN,200],
  ['/api/dev/mirror','GET','wrong',503],['/api/dev/mirror','GET','',503],
  ['/api/dev/mirror','POST',process.env.DEV_CATALOG_READ_TOKEN,503],
  ['/api/cards','GET',process.env.DEV_CATALOG_READ_TOKEN,503],
 ]){
  const response=await fetch(origin+path,{method,headers:token?{authorization:`Bearer ${token}`}:{}});
  assert.equal(response.status,expected,path+' '+method);
  if(path==='/api/dev/mirror'&&expected===200){const mirror=await response.json();assert.equal(Object.keys(mirror.tables).length,24);assert.equal(mirror.tables.cards.length,tables.cards.length);assert.equal(mirror.tables.users,undefined);}
  count++;
 }
 console.log(JSON.stringify({passed:count,maintenanceEnabled:true,authenticatedReadOnlyMirrorWorks:true,anonymousAndWritesBlocked:true}));
}finally{
 if(server){server.closeAllConnections();await new Promise(ok=>server.close(ok));}
 if(pool)await pool.end();if(local)await local.pg.close();await source.pg.close();
 await control.query(`DROP DATABASE IF EXISTS "${name}"`);await control.end();
}
