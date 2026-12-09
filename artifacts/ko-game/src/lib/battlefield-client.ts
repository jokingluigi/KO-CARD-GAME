import {requestJson} from './client-request';
import {parseBattlefieldCatalog,type BattlefieldCatalog} from '../../../../lib/game-engine/src/battlefield-catalog';
const base=`${import.meta.env.BASE_URL.replace(/\/$/,'')}/api`;
export async function fetchBattlefieldCatalog():Promise<BattlefieldCatalog>{
 return parseBattlefieldCatalog(await requestJson(`${base}/admin/battlefields`,{cache:'no-store',credentials:'include'}));
}
export async function saveBattlefieldCatalog(value:BattlefieldCatalog):Promise<BattlefieldCatalog>{
 return parseBattlefieldCatalog(await requestJson(`${base}/admin/battlefields`,{method:'PUT',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)}));
}
export async function fetchBattlefieldPool(){
 return parseBattlefieldCatalog(await requestJson(`${base}/battlefields`,{cache:'no-store',credentials:'include'}));
}
