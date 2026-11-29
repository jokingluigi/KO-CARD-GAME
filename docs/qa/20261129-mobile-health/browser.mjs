import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from '../black-gold-playwright.mjs';
import {setup,emit,geometry} from '../20261128-champion-dialogue/helpers.mjs';
const phase=process.argv[2]??'after';
const origin=process.env.KO_HEALTH_ORIGIN??'http://127.0.0.1:5190';
const sizes=JSON.parse(process.env.KO_HEALTH_SIZES??'[[360,740],[390,844],[430,932],[768,1024],[844,390],[1440,900]]');
const out=new URL(`./${phase}/`,import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--disable-dev-shm-usage']});const results=[];
async function measure(p){return p.evaluate(()=>[...document.querySelectorAll('.ko-portrait-health')].map(n=>{
 const rect=n=>n.getBoundingClientRect().toJSON();
 const label=n.querySelector('.ko-portrait-health__label'),value=n.querySelector('.ko-portrait-health__value'),track=n.querySelector('.ko-portrait-health-track'),name=n.parentElement.querySelector('.ko-portrait-name');
 const a=rect(value),b=rect(track),c=rect(n),d=rect(name),l=rect(label);
 return {speaker:n.closest('.ko-player-champion')?'self':'opponent',text:n.textContent,plate:c,label:l,value:a,track:b,name:d,barOverlapsValue:b.top<a.bottom-.25,nameOverlapsPlate:d.bottom>c.top+.25,contentEscapesPlate:a.bottom>c.bottom||b.bottom>c.bottom||l.top<c.top,trackMode:track.dataset.mode,font:getComputedStyle(value).fontSize};
}));}
try{for(const [width,height]of sizes){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<1000,isMobile:width<1000});const errors=[],writes=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();localStorage.setItem('ko-inspect-hint-shown','3');localStorage.setItem('ko-controls-hint-v1','done');});
 await p.route('**/api/**',async r=>{if(r.request().method()!=='GET'){writes.push(r.request().url());return r.abort();}try{return r.fulfill({body:await readFile('/tmp/ko-dialogue-art/'+createHash('sha256').update(new URL(r.request().url()).pathname).digest('hex')),contentType:'image/png'});}catch{return r.fulfill({json:{cards:[],champions:[],frames:[]}});}});
 await p.goto(origin+'/qa/black-gold-board.html');await p.locator('.ko-game-shell').waitFor();await p.locator('[data-preview-tools]').evaluate(n=>n.style.display='none');await setup(p);await p.mouse.move(0,0);await p.waitForTimeout(150);
 const cases=[];
 for(const [health,maxHealth]of [[25,25],[4,25],[0,25],[12.5,25],[125,150]]){
  await p.evaluate(({health,maxHealth})=>{const x=window.__caption;x.state=structuredClone(x.state);for(const pl of x.state.players){pl.health=health;pl.maxHealth=maxHealth;}window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));},{health,maxHealth});await p.waitForTimeout(160);
  const plates=await measure(p);cases.push({health,maxHealth,plates});
  if(health===25){await p.screenshot({path:new URL(`board-${width}x${height}.png`,out).pathname});await p.locator('.ko-opponent-champion').screenshot({path:new URL(`portrait-${width}x${height}.png`,out).pathname});}
  if(phase==='after')for(const plate of plates){assert.equal(plate.barOverlapsValue,false,JSON.stringify(plate));assert.equal(plate.nameOverlapsPlate,false,JSON.stringify(plate));assert.equal(plate.contentEscapesPlate,false,JSON.stringify(plate));}
 }
 if(phase==='after'){
  // Ordinary captions still have reserved space after the chrome correction.
  await emit(p,0);await emit(p,1);await p.locator('[data-champion-speaker="player-2"]').waitFor();assert.deepEqual((await geometry(p)).overlaps,[]);assert.equal((await geometry(p)).overflow,false);
  await p.setViewportSize({width:height,height:width});await p.waitForTimeout(80);for(const plate of await measure(p)){assert.equal(plate.barOverlapsValue,false);assert.equal(plate.nameOverlapsPlate,false);assert.equal(plate.contentEscapesPlate,false);}
  assert.deepEqual((await geometry(p)).overlaps,[]);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);results.push({width,height,cases,errors,writes});console.log('PASS',phase,width,height);await p.context().close();
}await writeFile(new URL('results.json',out),JSON.stringify(results,null,2)+'\n');}finally{await browser.close();}
