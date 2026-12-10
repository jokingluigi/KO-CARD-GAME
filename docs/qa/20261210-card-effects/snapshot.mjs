import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const out='/workspace/outputs/card-effects-release-20261210';
const phase=process.argv[2];
assert.ok(['before-release','after-release'].includes(phase));
await mkdir(out,{recursive:true});
const base='https://ko-card-game-vr69.onrender.com';
async function get(url,headers){const response=await fetch(url,{headers,cache:'no-store',signal:AbortSignal.timeout(45000)});assert.ok(response.ok,'Read failed: '+response.status);return response.text();}
const env=JSON.parse(await get('https://api.render.com/v1/services/srv-daml9kqd0e5s73fsnjs0/env-vars?limit=100',{Authorization:'Bearer '+process.env.RENDER_API_KEY}));
const token=env.find(row=>row.envVar?.key==='DEV_CATALOG_READ_TOKEN')?.envVar.value;
assert.ok(token,'Read-only catalog token missing');
const rows=await Promise.all(['cards','champions','dev/catalog'].map(path=>get(base+'/api/'+path,path==='dev/catalog'?{Authorization:'Bearer '+token}:undefined)));
for(const [i,name]of ['cards','champions','catalog'].entries())await writeFile(out+'/'+phase+'-'+name+'.json',rows[i]);
const catalog=JSON.parse(rows[2]);
const fixtures=JSON.parse(await readFile(new URL('../../../artifacts/ko-game/src/game/qa/fixtures/cards-2026-12-10-reviewed.json',import.meta.url),'utf8'));
const norm=s=>s.replace(/\s/gu,'');
for(const reviewed of fixtures){const actual=catalog.cards.find(card=>card.id===reviewed.id);assert.ok(actual,reviewed.name+' missing');assert.equal(norm(actual.text),norm(reviewed.text),reviewed.name+' text changed during implementation');assert.equal(actual.status,reviewed.status,reviewed.name+' status changed during implementation');}
const result={phase,cards:catalog.cards.length,champions:catalog.champions.length,reviewedTextsUnchanged:fixtures.length};
if(phase==='after-release'){
 for(const name of ['cards','champions']){const before=await readFile(out+'/before-release-'+name+'.json','utf8');const after=await readFile(out+'/after-release-'+name+'.json','utf8');assert.equal(after,before,name+' raw response changed');result[name+'ByteIdentical']=true;}
 const before=JSON.parse(await readFile(out+'/before-release-catalog.json','utf8'));
 assert.deepEqual(catalog.cards,before.cards);assert.deepEqual(catalog.champions,before.champions);result.allPrivateDefinitionsUnchanged=true;
}
await writeFile(out+'/'+phase+'-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
