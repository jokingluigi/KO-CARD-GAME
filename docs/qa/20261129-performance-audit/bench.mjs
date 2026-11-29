import {writeFile} from 'node:fs/promises';
import {fixture,definitions} from '../../../artifacts/ko-game/qa/playtest-common-fixture.ts';
import {getLegalActions} from '../../../artifacts/ko-game/src/game/actions/engine-actions.ts';
import {chooseBestAction} from '../../../artifacts/ko-game/src/game/actions/ai-evaluator.ts';
const results=[];const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
for(const n of [0,1500,10000]){
 const s=fixture();s.events=Array.from({length:n},(_,i)=>({type:'GOLD_CHANGED',playerId:s.players[0].id,amount:0,reason:'synthetic-'+i}));
 const measure=fn=>{const a=[];for(let i=0;i<5;i++){const t=performance.now();fn();a.push(performance.now()-t);}return +median(a).toFixed(3);};
 const cloneMs=measure(()=>structuredClone(s)),jsonMs=measure(()=>JSON.stringify(s));
 const legalColdMs=measure(()=>getLegalActions({...s},s.players[0].id));
 const actions=getLegalActions(s,s.players[0].id);const legalWarmMs=measure(()=>getLegalActions(s,s.players[0].id));
 const aiMs=measure(()=>chooseBestAction(s,actions,s.players[0].id));
 results.push({events:n,bytes:Buffer.byteLength(JSON.stringify(s)),actions:actions.length,cloneMs,jsonMs,legalColdMs,legalWarmMs,aiMs});
}
await writeFile(new URL('./bench.json',import.meta.url),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
