import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const out='/workspace/outputs/rules-popups-20261210',phase=process.argv[2];
assert.ok(['before','after'].includes(phase));await mkdir(out,{recursive:true});
async function get(url,headers){const r=await fetch(url,{headers,cache:'no-store',signal:AbortSignal.timeout(45000)});assert.ok(r.ok,'Read failed '+r.status);return r.text();}
const env=JSON.parse(await get('https://api.render.com/v1/services/srv-daml9kqd0e5s73fsnjs0/env-vars?limit=100',{Authorization:'Bearer '+process.env.RENDER_API_KEY}));
const token=env.find(x=>x.envVar?.key==='DEV_CATALOG_READ_TOKEN')?.envVar.value;assert.ok(token);
const raw=await Promise.all(['cards','champions','dev/catalog'].map(p=>get('https://ko-card-game-vr69.onrender.com/api/'+p,p==='dev/catalog'?{Authorization:'Bearer '+token}:undefined)));
for(const[i,name]of ['cards','champions','catalog'].entries())await writeFile(out+'/'+phase+'-'+name+'.json',raw[i]);
const all=JSON.parse(raw[2]),result={phase,cards:all.cards.length,champions:all.champions.length};
if(phase==='after'){for(const[i,name]of ['cards','champions'].entries()){assert.equal(raw[i],await readFile(out+'/before-'+name+'.json','utf8'));result[name+'ByteIdentical']=true;}const before=JSON.parse(await readFile(out+'/before-catalog.json','utf8'));assert.deepEqual(all.cards,before.cards);assert.deepEqual(all.champions,before.champions);result.allDefinitionsUnchanged=true;}
await writeFile(out+'/'+phase+'-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
