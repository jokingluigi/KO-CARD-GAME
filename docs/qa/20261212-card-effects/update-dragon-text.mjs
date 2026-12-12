// 대표님이 승인한 전설의 드래곤의 생성 카드 이름만 관리자 저장 경로로 수정한다.
// 인증 정보는 메모리에서만 사용하고 파일·출력에 남기지 않는다.
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
const base='https://ko-card-game-vr69.onrender.com';
const id='2f11ae64-c827-4f96-8914-c08b9ffb1eb7';
const expected="내 손에 있는 카드들을 모두 덱으로 보내고, 그 수만큼 '드래곤 브레스'를 추가합니다. 그 후 '헌터 에델바이스(본모습)'을 소환합니다.";
const wanted=expected.replace("'드래곤 브레스'를","'사냥'을");
const intermediate=expected.replace('드래곤 브레스','사냥');
async function json(url,init={}){const r=await fetch(url,{...init,signal:AbortSignal.timeout(45000)});assert.ok(r.ok,'요청 실패 '+r.status);return r.json();}
const env=await json('https://api.render.com/v1/services/srv-daml9kqd0e5s73fsnjs0/env-vars?limit=100',{headers:{Authorization:'Bearer '+process.env.RENDER_API_KEY}});
const value=key=>env.find(row=>row.envVar?.key===key)?.envVar.value;
assert.ok(value('ADMIN_EMAIL')&&value('ADMIN_PASSWORD'));
const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:value('ADMIN_EMAIL'),password:value('ADMIN_PASSWORD')}),signal:AbortSignal.timeout(45000)});
assert.ok(login.ok,'관리자 로그인 실패 '+login.status);
const cookie=login.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');assert.ok(cookie);
const headers={Cookie:cookie,'Content-Type':'application/json'};
const read=()=>json(base+'/api/admin/cards',{headers});
const before=await read(),card=before.cards.find(c=>c.id===id);assert.ok(card);
assert.ok(card.text===expected||card.text===wanted||card.text===intermediate,'승인한 글 이후에 다른 수정이 있어 중단');
if(card.text===wanted){console.log(JSON.stringify({id,alreadyUpdated:true,text:wanted}));process.exit(0);}
const again=await read();assert.deepEqual(again.cards.find(c=>c.id===id),card,'동시 수정 감지');
await json(base+'/api/admin/cards/'+id,{method:'PATCH',headers,body:JSON.stringify({...card,text:wanted,version:card.version})});
const after=await read(),updated=after.cards.find(c=>c.id===id);assert.ok(updated);assert.equal(updated.text,wanted);
const changes=Object.keys(updated).filter(k=>JSON.stringify(updated[k])!==JSON.stringify(card[k]));
assert.ok(changes.every(k=>['text','version','updatedAt'].includes(k)),'의도하지 않은 카드 필드 변경: '+changes.join(','));
for(const c of before.cards.filter(c=>c.id!==id))assert.deepEqual(after.cards.find(n=>n.id===c.id),c,'다른 카드가 변경됨: '+c.name);
const result={id,name:updated.name,text:updated.text,changedFields:changes,statusPreserved:updated.status===card.status,otherCardsUnchanged:true};
await mkdir('/workspace/outputs/card-effects-20261212',{recursive:true});await writeFile('/workspace/outputs/card-effects-20261212/authorized-dragon-text-change.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
