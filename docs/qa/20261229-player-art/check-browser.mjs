/** 운영 사본 로컬 서버의 실제 관리자·컬렉션·카드 테스트 검수. 운영 주소는 거부한다. */
import assert from 'node:assert/strict';
import {mkdir,writeFile,existsSync} from 'node:fs';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const makeDir=promisify(mkdir),save=promisify(writeFile);
const origin=process.env.KO_ART_REVIEW_ORIGIN??'http://127.0.0.1:5204';
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname),'운영 서버에서는 실행하지 않습니다.');
const output=process.env.KO_ART_REVIEW_OUTPUT??'.local/player-art-check';await makeDir(output,{recursive:true});
let email=process.env.KO_ART_ADMIN_EMAIL,password=process.env.KO_ART_ADMIN_PASSWORD;
if((!email||!password)&&process.env.RENDER_API_KEY){
 const r=await fetch('https://api.render.com/v1/services/srv-dbgc9lgu01pc73anufm0/env-vars?limit=100',{headers:{authorization:'Bearer '+process.env.RENDER_API_KEY},signal:AbortSignal.timeout(30000)});assert.ok(r.ok);
 const env=Object.fromEntries((await r.json()).map(x=>{const v=x.envVar??x;return[v.key,v.value]}));email??=env.ADMIN_EMAIL;password??=env.ADMIN_PASSWORD;
}
assert.ok(email&&password,'별도 개발 관리자 설정이 필요합니다.');
const {chromium}=await import(pathToFileURL(process.env.KO_QA_PLAYWRIGHT??'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs').href);
const browser=await chromium.launch({executablePath:process.env.KO_QA_CHROMIUM_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
const results=[],errors=[],blocked=[],limitations=[];let storage,initialDigest;
const expectedRevision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();let previewStatus;
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
try{
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1,isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce',storageState:storage});
  try{
   await context.addInitScript(()=>{localStorage.setItem('ko-admin-spelling-auto','off');localStorage.setItem('ko-game-bgm-muted-v2','true');localStorage.setItem('ko-match-coach-v1','done');localStorage.setItem('ko-controls-hint-v1','done');});
   await context.route('**/api/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname;if(!['GET','HEAD'].includes(req.method())&&(path.startsWith('/api/admin/')||path.startsWith('/api/daily-quests/')||path.startsWith('/api/online-matches/')&&!path.endsWith('/ws-ticket'))){blocked.push({method:req.method(),path});return route.abort();}return route.continue();});
   const page=await context.newPage();page.setDefaultTimeout(45000);page.on('pageerror',error=>errors.push(error.message));
   // 실제 브라우저 로그인으로 로컬 HTTP의 Secure 쿠키도 제품과 같은 방식으로 다룬다.
   await page.goto(origin+'/decks',{waitUntil:'domcontentloaded'});
   if(!storage){await page.waitForFunction(()=>document.querySelector('input[type=email]')||[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='로그인'));if(!await page.locator('input[type=email]').count())await page.getByRole('button',{name:'로그인',exact:true}).first().click();await page.locator('input[type=email]').fill(email);await page.locator('input[type=password]').fill(password);const signed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST');await page.getByRole('button',{name:'로그인',exact:true}).last().click();const response=await signed;assert.equal(response.status(),200);await response.finished();const me=await page.evaluate(async()=>await(await fetch('/api/auth/me',{credentials:'include'})).json());assert.equal(me.authenticated,true);assert.equal(me.user.role,'ADMIN');storage=await context.storageState();}
   const get=async(path)=>page.evaluate(async path=>{const r=await fetch(path,{credentials:'include'});const text=await r.text();let body;try{body=JSON.parse(text);}catch{body={nonJson:true};}return{status:r.status,body};},path);
   const status=await get('/api/preview/status');assert.equal(status.status,200);previewStatus=status.body;assert.equal(previewStatus.codeRevision,expectedRevision);assert.equal(previewStatus.database,'postgresql');assert.equal(previewStatus.mirrorStatus,'ready');const health=await get('/api/healthz');assert.equal(health.status,200);assert.equal(health.body.revision,expectedRevision);
   const version=await get('/version.json');assert.equal(version.body.revision,expectedRevision);
   const r=await get('/api/admin/cards');assert.equal(r.status,200);const cards=r.body.cards;if(!initialDigest)initialDigest=hash(cards);
   const ninja=cards.find(c=>c.name==='닌자');assert.ok(ninja);
   await page.goto(origin+'/admin/cards?card='+ninja.id,{waitUntil:'domcontentloaded'});
   const basic=page.locator('.kst-preview img[data-art-loading="false"]').first();await basic.waitFor();assert.equal(await basic.evaluate(i=>getComputedStyle(i).objectFit),'contain','기본 미리보기에 머리 기준 맞추기 적용');
   await page.locator('.kst-preview').scrollIntoViewIfNeeded();await page.waitForTimeout(1000);await page.screenshot({path:output+'/관리자-'+width+'.png'});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'가로 넘침 없음');
   await page.getByRole('button',{name:'그림',exact:true}).click();const editor=page.locator('#kst-art');const scale=editor.getByTestId('input-image-scale');await scale.waitFor();
   assert.equal(Number(await scale.inputValue()),ninja.imageScale,'편집창을 열기만 해도 저장된 크기가 바뀌지 않음');
   const shown=await editor.locator('img[data-art-loading="false"]').first().evaluate(img=>{const s=getComputedStyle(img),m=new DOMMatrix(s.transform);return{scale:m.a,mode:s.objectFit};});
   assert.ok(Math.abs(shown.scale-Number(await scale.inputValue()))<.002,'이미지 편집 조절값과 실제 확대 비율 일치');
   await editor.locator('.kst-art-card').scrollIntoViewIfNeeded();await page.screenshot({path:output+'/이미지편집-'+width+'.png'});
   results.push({width,test:'관리자 기본 구도·수동 편집·가로 넘침',passed:true,editorScale:shown.scale});
   await page.goto(origin+'/collection',{waitUntil:'domcontentloaded'});await page.locator('[data-catalog-window="ready"] img[data-art-loading="false"]').first().waitFor();await page.waitForTimeout(1000);await page.mouse.move(0,0);await page.screenshot({path:output+'/컬렉션-'+width+'.png'});
   results.push({width,test:'실제 컬렉션',passed:true});
   await page.goto(origin+'/?source=admin&testCardId='+ninja.id,{waitUntil:'domcontentloaded'});await page.locator('.ko-game-stage').waitFor();await page.getByRole('button',{name:'그대로 시작',exact:true}).click();
   await page.waitForFunction(()=>{let node=document.querySelector('.ko-game-stage'),f=node?.[Object.keys(node??{}).find(k=>k.startsWith('__reactFiber$'))];for(;f;f=f.return)if(f.memoizedProps?.state?.players)return f.memoizedProps.canEndTurn&&!f.memoizedProps.interactionStatus&&!f.memoizedProps.introActive;return false;});
   const hand=page.locator('.ko-hand-card').filter({hasText:'닌자'}).first();if(width===390){await hand.scrollIntoViewIfNeeded();await hand.tap({position:{x:24,y:50}});await page.locator('.ko-player-hand[data-zoomed=true]').waitFor();}await hand.scrollIntoViewIfNeeded();if(width===390)await hand.tap({position:{x:24,y:50}});else await hand.click({position:{x:24,y:50}});if(!await page.locator('.ko-hand-card--selected').count()){limitations.push({width,test:'자동 탭·클릭으로 손패 선택',note:'선택이 유지되지 않아 같은 카드의 키보드 Enter 경로로 필드 표시만 별도 검증'});await hand.focus();await hand.press('Enter');}await page.locator('.ko-hand-card--selected').waitFor();const slot=page.getByRole('button',{name:/^1구역에 카드 배치/});if(width===390)await slot.tap({position:{x:24,y:65}});else await slot.click({position:{x:24,y:65}});
   const field=page.locator('.ko-player-board-row [data-card-definition="'+ninja.id+'"][data-kfx]').first();await field.locator('img[data-art-loading="false"]').waitFor();await page.waitForTimeout(2000);await page.locator('.ko-inspect-hint').waitFor({state:'hidden'});await page.mouse.move(0,0);await page.screenshot({path:output+'/테스트전투-'+width+'.png'});
   assert.equal(await field.locator('img[data-art-loading="false"]').evaluate(i=>getComputedStyle(i).objectFit),'contain');
   results.push({width,test:'카드 선택→빈 칸 소환→필드 그림 표시',passed:true});
   const after=await get('/api/admin/cards');assert.equal(hash(after.body.cards),initialDigest,'카드 데이터 미변경');
  }catch(error){const page=context.pages()[0];if(page)await page.screenshot({path:output+'/실패-'+width+'.png'}).catch(()=>{});throw error;}finally{await context.close();}
 }
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 const report={status:'passed',revision:expectedRevision,previewStatus,results,pageErrors:errors,blockedWrites:blocked,limitations,cardRowsUnchanged:true,source:'운영 콘텐츠 사본·별도 PostgreSQL·실제 앱, 관리자 메모리 내 카드 테스트. 운영 쓰기·실제 운영 경기 생성 없음.'};await save(output+'/실제화면-검증.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
