import {Router,type Request} from 'express';
import {parseBattlefieldCatalog,type BattlefieldCatalog} from '@workspace/game-engine';

type Dependencies={authenticate:(request:Request)=>Promise<{role:string}|null>;read:()=>Promise<BattlefieldCatalog>;save:(value:BattlefieldCatalog)=>Promise<BattlefieldCatalog>};
/** 저장소·인증을 분리해 권한과 저장 충돌을 독립된 HTTP 검사로 확인한다. */
export function createBattlefieldRouter(deps:Dependencies,admin=true){
 const router=Router();
 router.use(async(req,res,next)=>{
  try{const user=await deps.authenticate(req);if(!user||admin&&user.role!=='ADMIN'){res.status(user?403:401).json({message:'관리자 권한이 필요합니다.'});return;}res.setHeader('Cache-Control','no-store');next();}catch(error){next(error);}
 });
 router.get('/',async(_req,res,next)=>{try{const catalog=await deps.read();res.json(admin?catalog:{...catalog,rules:catalog.rules.filter(rule=>rule.enabled)});}catch(error){next(error);}});
 if(admin)router.put('/',async(req,res,next)=>{
  let catalog:BattlefieldCatalog;
  try{catalog=parseBattlefieldCatalog(req.body);}catch(error){res.status(400).json({message:error instanceof Error?error.message:'전장 설정을 확인해 주세요.'});return;}
  try{res.json(await deps.save(catalog));}catch(error){if(error instanceof Error&&error.name==='BattlefieldConflict'){res.status(409).json({message:error.message});return;}next(error);}
 });
 return router;
}
