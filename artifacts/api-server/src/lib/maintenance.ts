import {db} from '@workspace/db';
import {sql} from 'drizzle-orm';
import type {Request,Response,NextFunction} from 'express';
import {getAuthenticatedUser} from './auth';
import {shortLivedRead} from './short-lived-read';
import {devCatalogAuthorized} from './dev-catalog-auth';
export const MAINTENANCE_MESSAGE='서버 점검 중입니다. 점검이 끝나면 다시 접속해 주세요.';
export async function readMaintenance(){
 const result=await db.execute(sql`SELECT maintenance_enabled, maintenance_message FROM ko_server_settings WHERE id='server'`);
 const row=result.rows[0];return {enabled:row?.maintenance_enabled===true,message:String(row?.maintenance_message??MAINTENANCE_MESSAGE)};
}
export function maintenanceAllows(enabled:boolean,role?:string){return !enabled||role==='ADMIN';}
// 점검 여부는 모든 요청마다 확인한다 → DB를 매번 읽지 않도록 3초 동안 재사용 (관리자가 바꾸면 즉시 갱신)
export const socketMaintenance=shortLivedRead(readMaintenance,3000);
export function createMaintenanceGate(read=readMaintenance,authenticate=getAuthenticatedUser){return async(req:Request,res:Response,next:NextFunction)=>{
 try{
  const publicCardImage = (req.method === 'GET' || req.method === 'HEAD') && /^\/storage\/objects\/uploads\/(?:card-images|cosmetics)\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp)$/i.test(req.path);
  if(publicCardImage)return next();
  // 점검 중에도 인증된 읽기 전용 콘텐츠 사본은 개발 환경에서 받을 수 있어야 한다.
  // 주소만 예외로 두지 않고, GET·정확한 경로·기존 읽기 열쇠를 모두 확인한다.
  if(req.method==='GET'&&['/dev/catalog','/dev/mirror'].includes(req.path)&&devCatalogAuthorized(req))return next();
  // 사본이 참조하는 공개 미디어도 같은 읽기 열쇠로 제공한다. 계정·업로드·쓰기 경로는 포함하지 않는다.
  const devMediaRead = (req.method==='GET'||req.method==='HEAD') && /^\/storage\/objects\/uploads\/(?:card-images|cosmetics|audio|game-bgm|game-attack|game-backgrounds)\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|avif|gif|mp3|m4a|wav|ogg|opus|aac|mp4|webm)$/i.test(req.path);
  if(devMediaRead&&devCatalogAuthorized(req))return next();
  if(['/healthz','/server-status','/auth/me','/auth/login','/auth/logout'].includes(req.path))return next();
  const settings=await read();if(!settings.enabled)return next();
  const user=await authenticate(req);
  if(user)req.authUser=user;
  if(maintenanceAllows(true,user?.role))return next();
  res.setHeader('Retry-After','30');res.status(503).json({code:'SERVER_MAINTENANCE',message:settings.message});
 }catch(error){next(error);}
};}
export const maintenanceGate=createMaintenanceGate(()=>socketMaintenance.get());
