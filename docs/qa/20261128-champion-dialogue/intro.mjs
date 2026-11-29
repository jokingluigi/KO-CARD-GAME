import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {chromium} from '../black-gold-playwright.mjs';import {setup,emit,geometry} from './helpers.mjs';
const out=new URL('./intro/',import.meta.url);await mkdir(out,{recursive:true});const browser=await chromium.launch();const results=[];
try{for(const [width,height]of [[390,844],[1440,900]]){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();HTMLMediaElement.prototype.pause=()=>{};localStorage.setItem('ko-inspect-hint-shown','3');});
 await p.route('**/api/**',async r=>{assert.equal(r.request().method(),'GET');try{return await r.fulfill({body:await readFile('/tmp/ko-dialogue-art/'+createHash('sha256').update(new URL(r.request().url()).pathname).digest('hex')),contentType:'image/png'});}catch{return r.fulfill({json:{cards:[],champions:[],frames:[]}});}});
 await p.goto('http://127.0.0.1:5190/qa/black-gold-board.html?intro');await p.locator('.ko-game-shell').waitFor();await p.getByTestId('match-intro-overlay').waitFor();await setup(p);const anchors=(await geometry(p)).anchors;
 await emit(p,0);assert.equal(await p.locator('.ko-champion-caption-dock .ko-champion-speech').count(),0);
 await p.getByTestId('match-intro-overlay').waitFor({state:'detached',timeout:10000});await p.waitForTimeout(100);assert.equal(await p.locator('.ko-champion-caption-dock .ko-champion-speech').count(),0);
 const line=await emit(p,1);await line.waitFor();assert.deepEqual((await geometry(p)).anchors,anchors);assert.deepEqual((await geometry(p)).overlaps,[]);assert.deepEqual(errors,[]);
 await p.screenshot({path:new URL(`restored-${width}.png`,out).pathname});results.push({width,height,actualMatchIntro:true,noStaleLineAfterIntro:true,restoredSpeakerDock:true,errors});await p.context().close();
}await writeFile(new URL('results.json',out),JSON.stringify(results,null,2));console.log(JSON.stringify(results));}finally{await browser.close();}
