import {eq,sql} from 'drizzle-orm';
import {db,battlefieldSettingsTable} from '@workspace/db';
import {defaultBattlefieldRules,parseBattlefieldCatalog,type BattlefieldCatalog} from '@workspace/game-engine';

export class BattlefieldConflict extends Error {override name='BattlefieldConflict';}
export function createBattlefieldStore(database:typeof db=db){
 async function read():Promise<BattlefieldCatalog>{
  const [row]=await database.select().from(battlefieldSettingsTable).where(eq(battlefieldSettingsTable.id,'global')).limit(1);
  return row?parseBattlefieldCatalog(row):{revision:0,rules:defaultBattlefieldRules()};
 }
 async function save(value:BattlefieldCatalog):Promise<BattlefieldCatalog>{
  const catalog=parseBattlefieldCatalog(value);
  return database.transaction(async tx=>{
   // 행이 아직 없을 때도 두 관리자의 첫 저장을 같은 기준으로 비교한다.
   await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('ko-battlefield-settings-v1'))`);
   const [current]=await tx.select().from(battlefieldSettingsTable).where(eq(battlefieldSettingsTable.id,'global')).limit(1);
   if((current?.revision??0)!==catalog.revision)throw new BattlefieldConflict('다른 곳에서 전장 설정을 수정했습니다. 새로 불러온 뒤 다시 저장해 주세요.');
   const next={revision:catalog.revision+1,rules:catalog.rules,updatedAt:new Date()};
   await tx.insert(battlefieldSettingsTable).values({id:'global',...next}).onConflictDoUpdate({target:battlefieldSettingsTable.id,set:next});
   return {revision:next.revision,rules:catalog.rules};
  });
 }
 return {read,save};
}
export const battlefieldStore=createBattlefieldStore();
