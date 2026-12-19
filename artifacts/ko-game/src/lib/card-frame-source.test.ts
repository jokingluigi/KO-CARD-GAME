import test from 'node:test';
import assert from 'node:assert/strict';
import {cardFrameSource,cardFrameRetrySource} from './card-frame-source';

const path='/api/storage/objects/uploads/card-images/registered-frame.png';
for(const value of [path,'https://ko-card-game-vr69.onrender.com'+path,'https://ko-card-game.onrender.com'+path,'//ko-card-game.onrender.com'+path]){
 test('등록 프레임을 같은 출처의 이미지 창구로 읽는다: '+value,()=>assert.equal(cardFrameSource(value),path));
}
test('캐시 확인 쿼리와 조각 식별자는 유지한다',()=>{
 assert.equal(cardFrameSource('https://ko-card-game.onrender.com'+path+'?v=2#frame'),path+'?v=2#frame');
});
test('하위 경로 배포는 현재 화면의 경로를 사용하고 중복해서 붙이지 않는다',()=>{
 for(const value of [path,'https://ko-card-game.onrender.com'+path,'/game'+path])assert.equal(cardFrameSource(value,'/game/'),'/game'+path);
});
for(const value of ['https://art.example/frame.png','/assets/example.webp','/api/storage/objects/uploads/audio/test.mp3','data:image/png;base64,abc','blob:https://example.test/frame']){
 test('프레임 업로드 경로가 아닌 자산은 그대로 둔다: '+value,()=>assert.equal(cardFrameSource(value),value));
}
test('빈 등록 이미지에는 기본 프레임 선택을 유지한다',()=>{
 assert.equal(cardFrameSource(null),null);assert.equal(cardFrameSource(undefined),null);assert.equal(cardFrameSource(''),null);
});
test('프레임 재시도는 같은 업로드에 확인 쿼리만 추가하고 기존 쿼리·조각을 유지한다',()=>{
 assert.equal(cardFrameRetrySource(path,0),path);
 assert.equal(cardFrameRetrySource(path+'?v=3#frame',1),path+'?v=3&_frameRetry=1#frame');
 assert.equal(cardFrameRetrySource('https://art.example/frame.png',2),'https://art.example/frame.png?_frameRetry=2');
 assert.equal(cardFrameRetrySource('blob:https://example.test/frame',1),'blob:https://example.test/frame');
});
