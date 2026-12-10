import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {cardRecordToDefinition} from '../../../artifacts/ko-game/src/game/cards/published-cards.ts';
const out='/workspace/outputs/card-effects-release-20261210';
const baseline=JSON.parse(await readFile('/workspace/outputs/card-effect-review-20261209/definitions.json','utf8'));
const current=JSON.parse(await readFile(out+'/before-release-catalog.json','utf8')).cards.filter(c=>c.status==='PUBLISHED');
const changed=[];
for(const record of current){const d=cardRecordToDefinition(record),b=baseline.find(c=>c.id===d.id);if(!b||JSON.stringify([b.abilities,b.keywords])!==JSON.stringify([d.abilities,d.keywords]))changed.push({id:d.id,name:d.name});}
const result={cards:current.length,changes:changed};await writeFile(out+'/public-definition-comparison.json',JSON.stringify(result,null,2));assert.deepEqual(changed,[]);console.log(JSON.stringify(result));
