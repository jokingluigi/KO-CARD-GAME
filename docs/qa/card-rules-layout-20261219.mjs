// 등록 프레임 유지·재시도와 설명 칸 조작을 검사한다. 예비 그림 요청은 허용하지 않는다.
import {chromium} from './black-gold-playwright.mjs';
import {auditSetup} from './ui-audit-fixture.mjs';
import {CARD_TEXT_REVISIONS_20261219 as revisions} from '../../artifacts/ko-game/src/game/cards/card-text-revisions-20261219.ts';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const out=process.env.SUSTAIN_QA_OUT??'qa-results/card-rules-layout-20261219';
const frameMode=process.env.FRAME_MODE??'relative';
assert.ok(['relative','absolute','unreadable','offline','broken','transient','slow'].includes(frameMode));
const framesResponse=await fetch('https://ko-card-game-vr69.onrender.com/api/card-frames',{signal:AbortSignal.timeout(45000)});assert.ok(framesResponse.ok);
const currentFrames=await framesResponse.json();
if(frameMode==='absolute')for(const frame of currentFrames.frames)if(frame.frameUrl?.startsWith('/'))frame.frameUrl='https://ko-card-game-vr69.onrender.com'+frame.frameUrl;
if(frameMode==='unreadable')for(const frame of currentFrames.frames)if(frame.frameUrl)frame.frameUrl='https://qa-frame.invalid/unreadable.png?asset='+encodeURIComponent(frame.frameUrl);

const origin=process.env.TUTORIAL_ORIGIN??'http://127.0.0.1:5192';
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname),'로컬 화면에서만 실행한다');
const fixture=JSON.parse(await fs.readFile(new URL('../../artifacts/ko-game/src/game/qa/fixtures/sustain-wording-20261219.json',import.meta.url),'utf8'));
const response=await fetch('https://ko-card-game-vr69.onrender.com/api/cards',{signal:AbortSignal.timeout(45000)});
assert.ok(response.ok);const published=(await response.json()).cards;
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox']}),results=[],assetCache=new Map();
try{
 for(const width of (process.env.SUSTAIN_WIDTHS??'390,1440').split(',').map(Number))for(const phase of (process.env.SUSTAIN_PHASES??'before,after').split(',')){
  assert.ok(['before','after'].includes(phase));
  const c=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1,isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
  const p=await c.newPage(),errors=[],writes=[],legacyFrames=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
  let releaseFrames,framesReleased=frameMode!=='slow';const frameGate=new Promise(resolve=>{releaseFrames=resolve;});c.on('close',()=>releaseFrames());
  await auditSetup(p);
  await p.route('**/api/card-frames',route=>route.fulfill({json:frameMode==='offline'?{frames:[]}:currentFrames}));
  const cards=fixture.cards.filter(c=>revisions[c.id]).map(card=>({...card,...published.find(p=>p.id===card.id),text:phase==='after'?revisions[card.id].to:card.text,quantity:3}));
  await p.route('**/api/collection',route=>route.fulfill({json:{cards,craftableCards:cards,champions:[],prismBalance:1000,championPrismBalance:0,championPrismSetting:{configured:false},prismSettings:[],isTestAccount:true}}));
  await p.route('**/api/cards',route=>route.fulfill({json:{cards}}));
  await p.route('**/api/storage/**',async route=>{
   assert.equal(route.request().method(),'GET');const url=new URL(route.request().url()),path=url.pathname;
   if(!framesReleased&&currentFrames.frames.some(f=>f.frameUrl===path))await frameGate;
   if(currentFrames.frames.some(f=>f.frameUrl===path)&&(frameMode==='broken'||(frameMode==='transient'&&!url.searchParams.has('_frameRetry'))))return route.abort('failed');
   if(!assetCache.has(path))assetCache.set(path,(async()=>{const r=await fetch('https://ko-card-game-vr69.onrender.com'+path,{signal:AbortSignal.timeout(45000)});return{status:r.status,body:Buffer.from(await r.arrayBuffer()),contentType:r.headers.get('content-type')??'application/octet-stream'};})());
   return route.fulfill(await assetCache.get(path));
  });
  await p.route('**/assets/card-frame-*.webp',route=>{legacyFrames.push(route.request().url());return route.abort();});
  await p.route('https://qa-frame.invalid/unreadable.png?*',async route=>{
   const path=new URL(route.request().url()).searchParams.get('asset');assert.ok(path?.startsWith('/api/storage/'));
   if(!assetCache.has(path))assetCache.set(path,(async()=>{const r=await fetch('https://ko-card-game-vr69.onrender.com'+path,{signal:AbortSignal.timeout(45000)});return{status:r.status,body:Buffer.from(await r.arrayBuffer()),contentType:r.headers.get('content-type')??'image/png'};})());
   return route.fulfill(await assetCache.get(path));
  });
  await c.route('**/api/**',route=>{
   if(route.request().method()!=='GET'){writes.push(new URL(route.request().url()).pathname);return route.fulfill({status:204});}
   return route.fallback();
  });
  await p.goto(origin+'/collection',{waitUntil:'domcontentloaded'});
  for(const name of ['고양이','나토마토(에스페란사)','도적왕 브리간다','카르자엘, 파괴의 천사']){
   await p.getByTestId('input-card-search').fill(name);
   try{await p.getByText(name,{exact:true}).first().click();}
   catch(error){await p.screenshot({path:out+'/failure.png',fullPage:true});await fs.writeFile(out+'/failure.txt',await p.locator('body').innerText());throw error;}
   const dialog=p.getByRole('dialog').filter({has:p.getByRole('heading',{name,exact:true})});
   await dialog.waitFor();
   if(!framesReleased){
    await p.waitForFunction(()=>document.querySelector('[role="dialog"] [data-card-definition]')?.getAttribute('data-frame-layout')==='pending');
    assert.ok(await dialog.locator('[data-card-rules-window]').evaluate(el=>getComputedStyle(el).visibility==='visible'&&el.textContent.trim().length>0),'프레임 로딩 중 효과 설명이 사라짐');
    assert.equal(await dialog.locator('[data-card-stat]').count(),3);
    await p.screenshot({path:out+'/loading-'+width+'.png'});framesReleased=true;releaseFrames();
   }
   await dialog.locator('img').evaluateAll(images=>Promise.all(images.map(image=>image.decode().catch(()=>{}))));
   await p.waitForFunction(mode=>{const dialog=document.querySelector('[role="dialog"]'),card=dialog?.querySelector('[data-card-definition]');return card&&card.getAttribute('data-frame-layout')!=='pending'&&(mode!=='broken'||card.getAttribute('data-frame-retries')==='2')&&(mode!=='transient'||card.getAttribute('data-frame-layout')==='registered')&&[...dialog.querySelectorAll('img')].filter(image=>mode!=='broken'||!image.classList.contains('ko-card-frame')).every(image=>image.complete&&image.naturalWidth>0);},frameMode);
   assert.ok(await dialog.locator('img:not(.ko-card-frame)').evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth>0)),name+' 일러스트 로딩');
   if(phase==='after')assert.ok((await dialog.innerText()).includes('지속:'));
   assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),name+' 상세 가로 넘침');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'페이지 가로 넘침');
   const card=dialog.locator('[data-card-definition]').first(),region=card.locator('[data-card-rules-window]'),copy=region.locator('.ko-card-rules-copy');
   await p.evaluate(()=>document.fonts.ready);
   await p.waitForFunction(()=>document.querySelector('[role="dialog"] [data-card-rules-window]')?.hasAttribute('data-rules-scrollable'));
   assert.equal(await card.getAttribute('data-frame-layout'),frameMode==='unreadable'?'unmeasured':['offline','broken'].includes(frameMode)?'unframed':'registered');
   if(frameMode==='offline')assert.equal(await card.locator('.ko-card-frame').count(),0);
   else assert.ok(!/\/assets\/card-frame-/.test(await card.locator('.ko-card-frame').getAttribute('src')),name+' 예비 프레임으로 바뀜');
   if(frameMode==='transient')assert.ok(Number(await card.getAttribute('data-frame-retries'))>=1,name+' 같은 이미지 재시도 없음');
   const geometryBefore=await card.evaluate(card=>{const region=card.querySelector('[data-card-rules-window]'),copy=region.querySelector('.ko-card-rules-copy');const c=card.getBoundingClientRect(),r=region.getBoundingClientRect();return{top:(r.top-c.top)/c.height,bottom:(r.bottom-c.top)/c.height,font:parseFloat(getComputedStyle(copy).fontSize),overflow:region.scrollHeight>region.clientHeight+1,scrollHeight:region.scrollHeight,clientHeight:region.clientHeight};});
   assert.ok(geometryBefore.font>=12,name+' 본문이 너무 작음');
   if(['relative','absolute'].includes(frameMode)){assert.ok(geometryBefore.top>=.70,name+' 본문이 그림 영역 침범');assert.ok(geometryBefore.bottom<=.96,name+' 본문이 카드 밖으로 넘침');}
   assert.equal(await region.getAttribute('tabindex'),'0');
   let scrollChecked=false;
   if(geometryBefore.overflow){
    await p.waitForFunction(()=>document.querySelector('[role="dialog"] [data-card-rules-window]')?.getAttribute('data-rules-scrollable')==='true');
    const bounds=await region.boundingBox();assert.ok(bounds);
    const outerScroll=await dialog.evaluate(el=>el.scrollTop);
    if(width===390){
     const cd=await c.newCDPSession(p),x=bounds.x+bounds.width*.5,y=bounds.y+bounds.height-8;
     await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
     for(let i=1;i<=10;i++){await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-(bounds.height-16)*i/10}]});await p.waitForTimeout(16);}
     await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cd.detach();
    }else{await region.hover();await p.mouse.wheel(0,300);}
    await p.waitForTimeout(200);assert.ok(await region.evaluate(el=>el.scrollTop>0),name+' 본문 스크롤 불가');
    await region.evaluate(el=>el.focus({preventScroll:true}));await region.press('End');await p.waitForTimeout(100);assert.ok(await region.evaluate(el=>el.scrollTop>=el.scrollHeight-el.clientHeight-2),name+' 키보드로 마지막 문장을 볼 수 없음');
    assert.ok(Math.abs(await dialog.evaluate(el=>el.scrollTop)-outerScroll)<=1,name+' 설명 조작이 바깥 상세창까지 이동시킴');
    await region.evaluate(el=>{el.scrollTop=0;});scrollChecked=true;
   }
   await p.screenshot({path:out+'/'+phase+'-'+name+'-'+width+'.png'});
   if(width===390){await dialog.getByText('카드 효과',{exact:true}).scrollIntoViewIfNeeded();await p.screenshot({path:out+'/'+phase+'-'+name+'-'+width+'-text.png'});}
   const geometry=await dialog.evaluate(el=>{const card=el.querySelector('[data-card-definition]'),region=card?.querySelector('div[data-card-rules]'),copy=region?.querySelector('.ko-card-rules-copy');return card&&region&&copy?{layout:card.getAttribute('data-frame-layout'),card:card.getBoundingClientRect().toJSON(),region:region.getBoundingClientRect().toJSON(),copy:copy.getBoundingClientRect().toJSON(),fontSize:getComputedStyle(copy).fontSize,top:getComputedStyle(region).top,bottom:getComputedStyle(region).bottom,scrollHeight:region.scrollHeight,clientHeight:region.clientHeight}:null;});
   results.push({width,phase,name,frameMode,geometry,scrollChecked,passed:true});
   await dialog.getByRole('button',{name:'닫기',exact:true}).click();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(legacyFrames,[]);await c.close();
 }
 await fs.writeFile(out+'/browser-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify({passed:results.length}));
}finally{await browser.close();}
