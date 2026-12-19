// 실제 API·DB·화면을 쓰는 로컬 통합 검사. 게임 응답을 모의하지 않는다.
import {chromium} from './black-gold-playwright.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const origin=process.env.KO_DEV_QA_ORIGIN??'http://127.0.0.1:5201';
const peer=process.env.KO_DEV_QA_PEER??'http://127.0.0.1:5202';
for(const url of [origin,peer])assert.ok(['127.0.0.1','localhost'].includes(new URL(url).hostname),'실제 쓰기 검사는 로컬 서버에서만 실행한다');
const out=process.env.KO_DEV_QA_OUT??'qa-results/shared-dev-environment-20261219';
await fs.mkdir(out,{recursive:true});
async function environment(service){
 const response=await fetch(`https://api.render.com/v1/services/${service}/env-vars?limit=100`,{headers:{authorization:`Bearer ${process.env.RENDER_API_KEY}`},signal:AbortSignal.timeout(30000)});
 assert.ok(response.ok);return Object.fromEntries((await response.json()).map(x=>{const e=x.envVar??x;return[e.key,e.value];}));
}
const admin=await environment('srv-dbgc9lgu01pc73anufm0');
const prod=await environment('srv-daml9kqd0e5s73fsnjs0');
const mirrorResponse=await fetch('https://ko-card-game-vr69.onrender.com/api/dev/mirror',{headers:{authorization:`Bearer ${prod.DEV_CATALOG_READ_TOKEN}`},signal:AbortSignal.timeout(30000)});
// 운영 점검 중에는 이미 정상 수신한 로컬 사본으로 UI 흐름만 검증한다.
// 이 경우 새로운 운영 원본과의 비교를 통과했다고 보고하지 않는다.
if(!mirrorResponse.ok)assert.equal(mirrorResponse.status,503);
const source=mirrorResponse.ok?await mirrorResponse.json():null;
const results=[],diagnostics=[];
const proxyUrl=process.env.HTTPS_PROXY?new URL(process.env.HTTPS_PROXY):null;
const browser=await chromium.launch({args:['--no-sandbox'],...(proxyUrl?{proxy:{server:`${proxyUrl.protocol}//${proxyUrl.host}`,bypass:'127.0.0.1,localhost'}}:{})});
async function login(page,base){
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 const response=await page.evaluate(async data=>{
  const r=await fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  return{status:r.status,body:await r.json()};
 },{email:admin.ADMIN_EMAIL,password:admin.ADMIN_PASSWORD});
 assert.equal(response.status,200);assert.equal(response.body.user.role,'ADMIN');
}
async function json(page,url){
 return page.evaluate(async url=>{const r=await fetch(url);if(!r.ok)throw Error('로컬 API 응답 '+r.status);return r.json();},url);
}
async function beginBattle(page){
 const keep=page.getByRole('button',{name:'그대로 시작',exact:true});
 await keep.waitFor({timeout:45000});await keep.click();await keep.waitFor({state:'hidden'});
 const help=page.getByRole('button',{name:'확인',exact:true});
 if(await help.count()&&await help.first().isVisible())await help.first().click();
 await page.getByTestId('match-turn-number').waitFor();
}
try{
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1,isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce',ignoreHTTPSErrors:true});
  const page=await context.newPage(),errors=[],externalWrites=[],sockets=[];page.setDefaultTimeout(20000);
  page.on('pageerror',e=>{errors.push(e.message);diagnostics.push({width,type:'pageerror',message:e.message});});page.on('websocket',socket=>sockets.push(socket.url()));
  page.on('requestfailed',request=>diagnostics.push({width,type:'requestfailed',path:new URL(request.url()).pathname,error:request.failure()?.errorText}));
  await context.route('https://*.onrender.com/**',route=>{
   if(!['GET','HEAD','OPTIONS'].includes(route.request().method())){externalWrites.push(new URL(route.request().url()).pathname);return route.abort();}
   return route.continue();
  });
  assert.equal((await context.request.get(origin+'/api/preview/status')).status(),401);
  await login(page,origin);
  const status=await json(page,origin+'/api/preview/status');
  assert.equal(status.database,'postgresql');assert.equal(status.nodeVersion,'24.21.0');assert.equal(status.mirrorStatus,'ready');assert.equal(status.unlockHidden,true);
  if(source){assert.equal(status.sourceRevision,source.revision);assert.equal(status.counts.cards,source.tables.cards.length);assert.equal(status.counts.champions,source.tables.champions.length);}
  const localCards=(await json(page,origin+'/api/admin/cards')).cards;
  for(const card of source?.tables.cards??[]){
   const local=localCards.find(c=>c.id===card.id);assert.ok(local,card.id);
   for(const field of ['name','text','imageUrl','cost','attack','health'])assert.deepEqual(local[field],card[field],`${card.id} ${field}`);
   assert.equal(local.status,card.status==='DISABLED'?'DRAFT':card.status);
  }
  // 비활성 표본은 앞서 운영 사본에서 DISABLED였음을 실제로 확인한 카드다.
  const disabled=source?source.tables.cards.find(c=>c.status==='DISABLED'&&c.cardType==='WRESTLER'&&!c.isToken&&!c.isChampionToken&&c.rarity!=='TOKEN'&&c.imageUrl):localCards.find(c=>c.name==='피 스타 세븐 & 만드릴쿤');
  const draft=(source?.tables.cards??localCards).find(c=>c.status==='DRAFT'&&c.id!==disabled?.id&&!c.isToken&&!c.isChampionToken&&c.rarity!=='TOKEN'&&c.imageUrl);
  assert.ok(disabled&&draft,'검사용 비활성 출신·미공개 카드가 필요함');
  const sourceChampion=source?.tables.champions.find(c=>c.status==='DISABLED'||c.status==='DRAFT');
  const collection=await json(page,origin+'/api/collection');
  assert.ok(collection.cards.some(c=>c.id===disabled.id));assert.ok(collection.cards.some(c=>c.id===draft.id));
  const champions=(await json(page,origin+'/api/champions')).champions;
  if(sourceChampion)assert.ok(champions.some(c=>c.id===sourceChampion.id));

  await page.goto(origin+'/admin/cards',{waitUntil:'domcontentloaded'});
  await page.locator('.kst-search').fill(disabled.name);
  await page.locator('.kst-list li button').filter({hasText:disabled.name}).first().click();
  await page.locator('.kst-fields').waitFor({state:'attached'});
  await page.locator('.kst-fields').evaluate(el=>el.scrollIntoView({block:'start'}));
  const effectText=page.locator('.kst-fields textarea').first();
  await effectText.waitFor();
  assert.equal(await page.locator('.kst-fields input').first().inputValue(),disabled.name);
  await effectText.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('.kst-preview [data-frame-layout="registered"]'));
  await page.screenshot({path:`${out}/disabled-editor-${width}.png`});

  if(width===1440){
   const before=localCards.find(c=>c.id===disabled.id);
   const lore=page.locator('.kst-fields textarea').last();
   const original=await lore.inputValue();const marker='테스트 DB에서만 저장 검증';
   await lore.fill(marker);await lore.blur();
   await page.waitForFunction(async ({base,id,marker})=>{const r=await fetch(base+'/api/admin/cards');return(await r.json()).cards.find(c=>c.id===id)?.lore===marker;},{base:origin,id:disabled.id,marker});
   const peerContext=await browser.newContext();const peerPage=await peerContext.newPage();await login(peerPage,peer);
   const peerStatus=await json(peerPage,peer+'/api/preview/status');
   assert.equal(peerStatus.database,'postgresql');assert.equal(peerStatus.nodeVersion,status.nodeVersion);assert.equal(peerStatus.codeRevision,status.codeRevision);
   assert.equal(peerStatus.counts.cards,status.counts.cards);
   const peerCards=(await json(peerPage,peer+'/api/admin/cards')).cards;
   assert.equal(peerCards.find(c=>c.id===disabled.id).lore,before.lore,'다른 작업자 DB에 편집이 전파됨');
   await peerContext.close();
   await lore.fill(original);await lore.blur();
   await page.waitForFunction(async({base,id,original})=>{const r=await fetch(base+'/api/admin/cards');return(await r.json()).cards.find(c=>c.id===id)?.lore===original;},{base:origin,id:disabled.id,original});
   results.push({case:'비활성 출신 카드 실제 편집·저장 및 작업자 DB 분리',pass:true});
  }
  await page.locator('.kst-preview').getByRole('button',{name:'테스트 게임',exact:true}).click();
  await beginBattle(page);
  await page.screenshot({path:`${out}/disabled-card-battle-${width}.png`});
  results.push({case:'비활성 출신 카드 관리 화면에서 실제 테스트 진입',width,pass:true});

  await page.goto(origin+'/ai-match',{waitUntil:'domcontentloaded'});
  const start=page.getByRole('button',{name:'경기 시작',exact:true});
  await Promise.race([start.waitFor({timeout:45000}),page.getByRole('button',{name:'그대로 시작',exact:true}).waitFor({timeout:45000})]);
  if(await start.isVisible()){
   if(await start.isDisabled())await page.locator('button[aria-pressed="false"]').first().click();
   await start.click();
  }
  await beginBattle(page);
  await page.screenshot({path:`${out}/real-ai-battle-${width}.png`});
  results.push({case:'운영 AI 덱을 복사한 덱으로 실제 AI 대전 시작',width,pass:true});

  await page.goto(origin+'/online/friendly',{waitUntil:'domcontentloaded'});
  await page.getByTestId('status-online-connection').filter({hasText:'서버 연결됨'}).waitFor();
  assert.ok(sockets.length,'실제 온라인 연결 요청이 없음');
  assert.ok(sockets.every(url=>['127.0.0.1','localhost'].includes(new URL(url).hostname)),'운영 서버로 웹소켓 연결됨');
  assert.deepEqual(externalWrites,[]);assert.deepEqual(errors,[]);
  results.push({case:'실제 온라인 화면의 연결 목적지는 로컬 서버',width,pass:true,socketCount:sockets.length});
  await context.close();
 }
 await fs.writeFile(`${out}/browser-results.json`,JSON.stringify({results,liveSourceCompared:!!source,liveMirrorStatus:mirrorResponse.status,sourceRevision:source?.revision??null,sourceCardCount:source?.tables.cards.length??null,sourceChampionCount:source?.tables.champions.length??null},null,2));
 console.log(JSON.stringify({passed:results.length,liveSourceCompared:!!source}));
}catch(error){
 await fs.writeFile(`${out}/diagnostics.json`,JSON.stringify(diagnostics,null,2));
 const pages=browser.contexts().flatMap(c=>c.pages());
 for(const [i,p]of pages.entries()){await p.screenshot({path:`${out}/failure-${i}.png`}).catch(()=>{});await fs.writeFile(`${out}/failure-${i}.txt`,await p.locator('body').innerText()).catch(()=>{});}
 throw error;
}finally{await browser.close();}
