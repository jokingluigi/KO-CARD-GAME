import {getAuthenticatedUser} from '../lib/auth';
import {battlefieldStore} from '../lib/battlefield-store';
import {createBattlefieldRouter} from '../lib/battlefield-http';
const dependencies={authenticate:getAuthenticatedUser,...battlefieldStore};
export const adminBattlefieldsRouter=createBattlefieldRouter(dependencies);
export const battlefieldPoolRouter=createBattlefieldRouter(dependencies,false);
