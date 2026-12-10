import assert from 'node:assert/strict';import{writeFile,mkdir}from'node:fs/promises';
const out='/workspace/outputs/pandora-audit-20261210';await mkdir(out,{recursive:true});
async function get(url,headers){const r=await fetch(url,{headers,cache:'no-store',signal:AbortSignal.timeout(45000)});assert.ok(r.ok,'Read failed '+r.status);return r.json();}
const env=await get('https://api.render.com/v1/services/srv-daml9kqd0e5s73fsnjs0/env-vars?limit=100',{Authorization:'Bearer '+process.env.RENDER_API_KEY});const token=env.find(x=>x.envVar?.key==='DEV_CATALOG_READ_TOKEN')?.envVar.value;assert.ok(token);
const catalog=await get('https://ko-card-game-vr69.onrender.com/api/dev/catalog',{Authorization:'Bearer '+token});
await writeFile(out+'/catalog.json',JSON.stringify(catalog,null,2));
const [front,api]=await Promise.all([get('https://ko-card-game-vr69.onrender.com/version.json'),get('https://ko-card-game-vr69.onrender.com/api/healthz')]);
const selected={generatedAt:catalog.generatedAt,frontRevision:front.revision,apiRevision:api.revision,cards:catalog.cards.filter(c=>/판도라|대폭주/.test(c.name)),champions:catalog.champions.filter(c=>/판도라/.test(c.name))};
await writeFile(out+'/pandora-current.json',JSON.stringify(selected,null,2));
console.log(JSON.stringify({frontRevision:front.revision,apiRevision:api.revision,cards:catalog.cards.length,champions:catalog.champions.length}));
for(const c of selected.cards)console.log(JSON.stringify({id:c.id,name:c.name,status:c.status,cost:c.cost,attack:c.attack,health:c.health,text:c.text,keywords:c.keywords,updatedAt:c.updatedAt}));
for(const c of selected.champions)console.log(JSON.stringify({id:c.id,name:c.name,status:c.status,abilityCost:c.abilityCost,abilityText:c.abilityText,questText:c.questText,questCondition:c.questCondition,questProgressRequired:c.questProgressRequired,questRewardText:c.questRewardText,championTokenDefinitionId:c.championTokenDefinitionId,updatedAt:c.updatedAt}));
