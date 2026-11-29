import {setup,emit,geometry} from '../20261128-champion-dialogue/helpers.mjs';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from '../black-gold-playwright.mjs';
const origin=process.env.KO_DIALOGUE_ORIGIN??'http://127.0.0.1:5193';
const out=new URL('./dialogue-regression/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--disable-dev-shm-usage']});
const results=[];
const sizes=JSON.parse(process.env.KO_CAPTION_SIZES??'[[360,740,false,1],[390,844,false,1],[430,932,true,1.3],[768,1024,true,1],[1440,900,false,1],[844,390,false,1],[390,640,true,1.3]]');
try{
 for(const [width,height,reduced,scale] of sizes){
  const p=await browser.newPage({viewport:{width,height},reducedMotion:reduced?'reduce':'no-preference'});p.setDefaultTimeout(12000);
  const errors=[],writes=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(({scale})=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();HTMLMediaElement.prototype.pause=()=>{};localStorage.setItem('ko-inspect-hint-shown','3');localStorage.setItem('ko-controls-hint-v1','done');},{scale});
  await p.route('**/api/**',async r=>{
   if(r.request().method()!=='GET'){writes.push(new URL(r.request().url()).pathname);return r.fulfill({status:503,json:{}});}
   try{return await r.fulfill({body:await readFile('/tmp/ko-dialogue-art/'+createHash('sha256').update(new URL(r.request().url()).pathname).digest('hex')),contentType:'image/png'});}catch{return r.fulfill({json:{cards:[],champions:[],frames:[]}});}
  });
  try{
   await p.goto(origin+'/qa/black-gold-board.html');await p.locator('.ko-game-shell').waitFor({timeout:60000});await p.locator('[data-preview-tools]').evaluate(n=>n.style.display='none');await p.evaluate(scale=>document.documentElement.style.setProperty('--ko-dialogue-scale',String(scale)),scale);
   await p.mouse.move(0,0);
   // Both speakers on both turns, including the very first event after new match.
   for(const turn of [0,1]){
    await setup(p,turn);let a=await emit(p,0);await a.waitFor();let b=await emit(p,1);await b.waitFor();
    assert.equal(await p.locator('.ko-champion-caption-dock .ko-champion-speech').count(),2);
    assert.match(await a.innerText(),/내 짧은 대사/);assert.match(await b.innerText(),/상대의 짧은 대사/);
    const g=await geometry(p);assert.deepEqual(g.overlaps,[]);assert.equal(g.overflow,false);
    if(turn===0)await p.screenshot({path:new URL(`both-${width}x${height}.png`,out).pathname});
   }
   await setup(p);const short=await emit(p,1);await short.waitFor();
   const before=await geometry(p);const shortBox=await short.boundingBox();assert.ok(shortBox.width<360);
   const long=await emit(p,1,'THANKS');await long.getByText(/아주 긴 문장/).waitFor();const after=await geometry(p);
   assert.deepEqual(after.anchors,before.anchors);assert.deepEqual(after.overlaps,[]);
   const longBox=await long.boundingBox();assert.ok(Math.abs(shortBox.y-longBox.y)<1);assert.ok(Math.abs(shortBox.x+shortBox.width-longBox.x-longBox.width)<1);
   const reading=await long.evaluate(n=>({font:parseFloat(getComputedStyle(n.querySelector('.ko-champion-speech__text')).fontSize),scrollable:n.scrollHeight>n.clientHeight,text:n.textContent}));
   assert.ok(reading.font>=18*scale-.1);assert.equal(reading.scrollable,true);assert.match(reading.text,/생략하지 않고/);
   await long.focus();await long.evaluate(n=>n.scrollTop=n.scrollHeight);await p.screenshot({path:new URL(`long-${width}x${height}.png`,out).pathname});
   // Two names longer than normal catalog names: full strings remain scrollable.
   await setup(p,0,true);await emit(p,0,'THANKS');await emit(p,1,'THANKS');
   assert.equal(await p.locator('.ko-champion-speech__header strong').count(),2);
   for(const n of await p.locator('.ko-champion-speech__header strong').all())assert.ok((await n.innerText()).length>40);
   assert.deepEqual((await geometry(p)).overlaps,[]);
   // Resize/rotate the existing scene without resetting the speech or game.
   const game=await p.evaluate(()=>window.__caption.state.gameId);await p.setViewportSize({width:height,height:width});await p.waitForTimeout(120);
   assert.deepEqual((await geometry(p)).overlaps,[]);assert.equal(await p.evaluate(()=>window.__caption.state.gameId),game);
   await p.setViewportSize({width,height});
   // A completion event protects its speaker from a later ordinary emote.
   await setup(p);
   await p.evaluate(async()=>{const x=window.__caption;x.state=structuredClone(x.state);x.state.players[0].champion.questCompleted=true;x.state.events.push({type:'CHAMPION_QUEST_COMPLETED',playerId:x.state.players[0].id});window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));});
   const important=p.locator('[data-champion-speaker="player-1"]');await important.getByText('내 중요한 준비 완료 대사',{exact:true}).waitFor();
   await emit(p,0,'THREATEN');await emit(p,1);assert.match(await important.innerText(),/중요한 준비 완료/);
   await p.getByRole('button',{name:'내 챔피언 대사 닫기',exact:true}).click();assert.equal(await important.count(),0);
   await emit(p,0,'HELLO');await p.locator('[data-champion-speaker="player-1"]').getByText('내 짧은 대사!',{exact:true}).waitFor();
   // Identical snapshots never restart the captions after explicit dismissal.
   await p.getByRole('button',{name:'내 챔피언 대사 닫기',exact:true}).click();
   await p.evaluate(()=>window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:structuredClone(window.__caption)})));await p.waitForTimeout(80);
   assert.equal(await p.locator('[data-champion-speaker="player-1"]').count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
   results.push({width,height,reduced,scale,bothSpeakersBothTurns:true,firstEvent:true,stableReplacement:true,fullLongText:true,longNames:true,rotation:true,importantPriority:true,noSnapshotReplay:true,noProtectedOverlap:true,errors,writes});
  }catch(error){await p.screenshot({path:new URL(`failure-${width}x${height}.png`,out).pathname,fullPage:true});throw error;}
  finally{await p.context().close();}
  console.log('PASS',width,height);await writeFile(new URL('results.json',out),JSON.stringify(results,null,2));
 }
}finally{await browser.close();}
