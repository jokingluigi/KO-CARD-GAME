import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createAdminCardImageSave} from './admin-card-image-save';

const old='/objects/uploads/card-images/old.png',next='/objects/uploads/card-images/new.png';
const original={id:'card-a',version:3,imageAssetId:old,imageUrl:'/api/storage'+old,name:'새 비활성 카드',status:'DISABLED',text:'원래 효과',cost:2,effectConfig:{action:'unchanged'},imageScale:1.2};
let row={...original},cleaned:string[]=[],race=false;
const app=express();app.use(express.json());
app.patch('/cards/:id/image',createAdminCardImageSave({
 authorize:(req,res)=>{if(req.headers['x-role']==='ADMIN')return true;res.status(req.headers['x-role']?403:401).json({message:'권한 없음'});return false;},
 read:async id=>id===row.id?{...row}:undefined,
 verify:async(asset,token)=>asset===next&&token==='verified',
 imageUrl:asset=>'/api/storage'+asset,
 update:async(id,version,values)=>{if(race||id!==row.id||version!==row.version)return undefined;row={...row,...values,version:version+1} as typeof row;return row;},
 cleanup:async asset=>{assert.equal(row.imageAssetId,next);cleaned.push(asset);},
}));
const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));
const origin='http://127.0.0.1:'+(server.address() as {port:number}).port;
after(()=>new Promise<void>(resolve=>server.close(()=>resolve())));
const body=()=>({version:3,imageAssetId:next,imageUploadToken:'verified'});
async function request(value:unknown=body(),role:string|undefined='ADMIN',id='card-a'){return fetch(origin+'/cards/'+id+'/image',{method:'PATCH',headers:{'Content-Type':'application/json',...(role?{'x-role':role}:{})},body:JSON.stringify(value)});}
function reset(){row={...original};cleaned=[];race=false;}

test('이미지 자동 저장도 로그인과 관리자 권한이 필요하다',async()=>{
 reset();assert.equal((await request(body(),'')).status,401);assert.equal((await request(body(),'USER')).status,403);assert.deepEqual(row,original);
});
test('검증되지 않은 파일·잘못된 버전·관계없는 편집 필드를 거절한다',async()=>{
 reset();for(const value of [{...body(),imageUploadToken:'bad'},{...body(),version:0},{...body(),imageAssetId:'https://example.test/file.png'},{...body(),cost:0},{...body(),status:'PUBLISHED'},{}])assert.equal((await request(value)).status,400);
 assert.deepEqual(row,original);assert.deepEqual(cleaned,[]);
});
test('비활성 카드의 그림만 저장하고 효과·수치·자르기·상태를 유지한다',async()=>{
 reset();const response=await request();assert.equal(response.status,200);const result=await response.json() as {card:typeof original};assert.deepEqual(result.card,{...original,version:4,imageAssetId:next,imageUrl:'/api/storage'+next});assert.deepEqual(cleaned,[old]);
});
test('오래된 버전이나 저장 도중 수정 충돌에서는 그림을 덮어쓰거나 삭제하지 않는다',async()=>{
 reset();assert.equal((await request({...body(),version:2})).status,409);race=true;assert.equal((await request()).status,409);assert.deepEqual(row,original);assert.deepEqual(cleaned,[]);
});
test('동시에 같은 버전으로 저장하면 한 번만 성공한다',async()=>{
 reset();const replies=await Promise.all([request(),request()]);assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);assert.equal(row.version,4);assert.deepEqual(cleaned,[old]);
});
test('없는 카드 저장은 다른 카드에 영향을 주지 않는다',async()=>{
 reset();assert.equal((await request(body(),'ADMIN','missing')).status,404);assert.deepEqual(row,original);
});
