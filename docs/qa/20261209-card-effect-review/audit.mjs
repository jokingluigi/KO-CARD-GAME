import {readFile,writeFile} from 'node:fs/promises';
import {cardRecordToDefinition,cardRecordToDefinitionFromText} from '../../../artifacts/ko-game/src/game/cards/published-cards.ts';
import {reviewedDecember2Abilities} from '../../../artifacts/ko-game/src/game/cards/reviewed-admin-content-20261202.ts';
const root='/workspace/outputs/card-effect-review-20261209';
const {cards}=JSON.parse(await readFile(root+'/catalog-after-wording.json','utf8'));
const rows=cards.map(card=>{
 try{const definition=cardRecordToDefinition(card),byText=cardRecordToDefinitionFromText({...card,effectConfig:{...card.effectConfig,effectText:undefined}});
 return {id:card.id,name:card.name,status:card.status,text:card.text,updatedAt:card.updatedAt,keywords:definition.keywords,abilities:definition.abilities,reviewed:!!reviewedDecember2Abilities(card),usesOldText:typeof card.effectConfig?.effectText==='string'&&card.effectConfig.effectText!==card.text&&!reviewedDecember2Abilities(card),diffFromText:JSON.stringify(definition.abilities)!==JSON.stringify(byText.abilities)};
 }catch(error){return {id:card.id,name:card.name,status:card.status,error:String(error)};}
});
await writeFile(root+'/definitions.json',JSON.stringify(rows,null,2));
for(const row of rows.filter(r=>r.error||r.updatedAt>='2026-12-09T15:00:00Z'||r.status==='DISABLED'))console.log(JSON.stringify(row));
console.log(JSON.stringify({cards:rows.length,errors:rows.filter(r=>r.error).length,nonemptyTextWithoutAbilities:rows.filter(r=>r.text?.trim()&&!r.abilities?.length).map(r=>({id:r.id,name:r.name,status:r.status,keywords:r.keywords})),usesOldText:rows.filter(r=>r.usesOldText).length}));
