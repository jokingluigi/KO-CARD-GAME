import assert from 'node:assert/strict';
import test from 'node:test';
import {createMaintenanceGate,MAINTENANCE_MESSAGE} from './maintenance';
test('maintenance blocks guests and ordinary sessions with explicit 503 while admin recovery stays available',async()=>{
 for(const enabled of [false,true])for(const role of [undefined,'USER','ADMIN']){
  const gate=createMaintenanceGate(async()=>({enabled,message:MAINTENANCE_MESSAGE}),async()=>role?{role} as never:null);
  for(const path of ['/cards','/online-matches','/admin/cards','/auth/register','/healthz','/auth/login','/auth/me']){
   let next=false,status=0,body:any;const response={setHeader(){},status(code:number){status=code;return this;},json(data:any){body=data;}};
   await gate({path} as never,response as never,()=>{next=true;});
   const allowed=!enabled||role==='ADMIN'||['/healthz','/auth/login','/auth/me'].includes(path);
   assert.equal(next,allowed,`${enabled} ${role} ${path}`);if(!allowed){assert.equal(status,503);assert.equal(body.code,'SERVER_MAINTENANCE');assert.match(body.message,/서버 점검/);}
  }
 }
});
test('maintenance store failure reaches error handling and does not grant access',async()=>{
 let failure:any;const gate=createMaintenanceGate(async()=>{throw Error('unavailable');});await gate({path:'/cards'} as never,{} as never,e=>{failure=e;});assert.match(failure.message,/unavailable/);
});

test('maintenance shares only the verified user within the same request',async()=>{
 const user={id:'admin',role:'ADMIN'},req:any={path:'/admin/session'};
 const gate=createMaintenanceGate(async()=>({enabled:true,message:'maintenance'}),async()=>user as never);
 let allowed=false;await gate(req,{} as never,()=>{allowed=true});
 assert.equal(allowed,true);assert.equal(req.authUser,user);
 const other:any={path:'/admin/session'};
 const deny=createMaintenanceGate(async()=>({enabled:true,message:'maintenance'}),async()=>null);
 let blocked=false;await deny(other,{setHeader(){},status(){return this},json(){blocked=true}} as never,()=>{});
 assert.equal(blocked,true);assert.equal(other.authUser,undefined);
});

test('maintenance keeps public card image reads available without opening writes or gameplay',async()=>{
 const gate=createMaintenanceGate(async()=>({enabled:true,message:'maintenance'}),async()=>null);
 for(const [method,path,allowed] of [
  ['GET','/storage/objects/uploads/card-images/abc-123.png',true],
  ['HEAD','/storage/objects/uploads/cosmetics/abc.webp',true],
  ['PUT','/storage/objects/uploads/card-images/abc.png',false],
  ['POST','/admin/cards/images/upload-url',false],
  ['GET','/storage/objects/uploads/card-images/abc.txt',false],
  ['GET','/cards',false],['GET','/online-matches',false],
 ] as const){let next=false,status=0;await gate({method,path} as never,{setHeader(){},status(n:number){status=n;return this;},json(){}} as never,()=>{next=true;});assert.equal(next,allowed,method+' '+path);if(!allowed)assert.equal(status,503);}
});

test('점검 중 콘텐츠 사본은 유효한 읽기 열쇠와 정확한 GET 요청만 허용한다',async()=>{
 const before=process.env.DEV_CATALOG_READ_TOKEN;
 const token='maintenance-mirror-fixture-token-0000000000';
 process.env.DEV_CATALOG_READ_TOKEN=token;
 try{
  const gate=createMaintenanceGate(async()=>({enabled:true,message:'maintenance'}),async()=>null);
  for(const [method,path,key,allowed] of [
   ['GET','/dev/mirror',token,true],['GET','/dev/catalog',token,true],
   ['GET','/dev/mirror','wrong',false],['GET','/dev/mirror','',false],
   ['POST','/dev/mirror',token,false],['PATCH','/admin/cards',token,false],
   ['GET','/dev/mirror/extra',token,false],['GET','/cards',token,false],
  ] as const){
   let next=false,status=0;
   const request={method,path,header:()=>key?`Bearer ${key}`:undefined};
   await gate(request as never,{setHeader(){},status(code:number){status=code;return this;},json(){}} as never,()=>{next=true;});
   assert.equal(next,allowed,`${method} ${path} ${key===token?'valid':'invalid'}`);
   if(!allowed)assert.equal(status,503);
  }
 }finally{if(before===undefined)delete process.env.DEV_CATALOG_READ_TOKEN;else process.env.DEV_CATALOG_READ_TOKEN=before;}
});

test('점검 중 사본의 음악·효과음·배경은 인증된 읽기 요청만 허용한다',async()=>{
 const before=process.env.DEV_CATALOG_READ_TOKEN,token='maintenance-media-fixture-token-0000000000';process.env.DEV_CATALOG_READ_TOKEN=token;
 try{
  const gate=createMaintenanceGate(async()=>({enabled:true,message:'maintenance'}),async()=>null);
  for(const [method,path,key,allowed] of [
   ['GET','/storage/objects/uploads/audio/abc.mp3',token,true],
   ['HEAD','/storage/objects/uploads/game-bgm/abc.mp3',token,true],
   ['GET','/storage/objects/uploads/game-attack/abc.wav',token,true],
   ['GET','/storage/objects/uploads/game-backgrounds/abc.webp',token,true],
   ['GET','/storage/objects/uploads/game-bgm/abc.mp3','wrong',false],
   ['GET','/storage/objects/uploads/game-backgrounds/abc.webp','',false],
   ['PUT','/storage/objects/uploads/audio/abc.mp3',token,false],
   ['GET','/storage/objects/uploads/private/abc.mp3',token,false],
   ['GET','/storage/objects/uploads/audio/../abc.mp3',token,false],
  ] as const){
   let next=false,status=0;await gate({method,path,header:()=>key?`Bearer ${key}`:undefined} as never,{setHeader(){},status(code:number){status=code;return this;},json(){}} as never,()=>{next=true;});
   assert.equal(next,allowed,method+' '+path);if(!allowed)assert.equal(status,503);
  }
 }finally{if(before===undefined)delete process.env.DEV_CATALOG_READ_TOKEN;else process.env.DEV_CATALOG_READ_TOKEN=before;}
});
