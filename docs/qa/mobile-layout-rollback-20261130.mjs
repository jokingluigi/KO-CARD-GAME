import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from './black-gold-playwright.mjs';
import {setup,emit} from './20261128-champion-dialogue/helpers.mjs';
const out='docs/qa/20261130-mobile-layout-rollback';await mkdir(out,{recursive:true});
const cssPath='artifacts/ko-game/src/components/champion-caption-layout.css';
const before=execFileSync('git',['show','HEAD:'+cssPath],{encoding:'utf8'});
const after=await readFile(cssPath,'utf8');
const b=await chromium.launch();const results=[];
try{
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();localStorage.setItem('ko-controls-hint-v1','done');localStorage.setItem('ko-match-coach-v1','done');});
await p.route('**/api/**',r=>r.fulfill({json:{cards:[],champions:[],frames:[],media:[]}}));
await p.goto('http://127.0.0.1:5194/qa/black-gold-board.html');await p.locator('.ko-game-shell').waitFor({timeout:60000});await p.locator('[data-preview-tools]').evaluate(n=>n.style.display='none');
await p.evaluate(()=>{const el=document.querySelector('style[data-vite-dev-id$="/champion-caption-layout.css"]');if(!el)throw Error('Caption stylesheet missing');el.id='rollback-css';});
const style=async text=>{await p.evaluate(text=>{document.querySelector('#rollback-css').textContent=text;},text);await p.waitForTimeout(180);};
const measure=()=>p.evaluate(()=>{
 const box=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
 return {portrait:box('.ko-player-champion'),enemy:box('.ko-opponent-champion'),field:box('.ko-player-board-row .ko-board-slot'),hand:box('.ko-hand-card'),controls:box('.ko-game-controls'),stage:box('.ko-game-stage'),scroll:document.querySelector('.ko-game-shell').scrollHeight,docWidth:document.documentElement.scrollWidth};
});
for(const [width,height] of [[360,640],[360,740],[390,844],[430,932],[768,1024],[844,390],[1440,900]]){
 await p.setViewportSize({width,height});await style(before);const a=await measure();await p.screenshot({path:`${out}/before-${width}x${height}.png`});
 await style(after);const z=await measure();await p.screenshot({path:`${out}/after-${width}x${height}.png`});
 assert.ok(z.docWidth<=width,'horizontal overflow');assert.ok(z.field.width>=44,'minimum field target');assert.ok(z.hand.bottom<=height+1,'hand visible');assert.ok(z.scroll<=height+1,'battle must fit viewport');
 if(width<1000){if(height>width)assert.ok(z.field.height>a.field.height+10,'restored mobile field size');if(height>width)assert.ok(z.portrait.height>=a.portrait.height,'portrait not shrunk');}
 else assert.deepEqual(z,a,'desktop geometry unchanged');
 // The old layout before the caption change is the explicit visual baseline.
 if(width<1000){await style('.ko-champion-caption-dock{display:none}');const old=await measure();assert.deepEqual(z,old,'mobile geometry equals pre-caption-lanes layout');await style(after);}
 results.push({width,height,before:a,after:z});
}
await p.setViewportSize({width:390,height:844});await style(after);
const captionChecks=[];
for(const owner of [0,1]){
 await setup(p,owner);const resting=await measure();
 const caption=await emit(p,owner);await caption.waitFor();await p.waitForTimeout(200);
 assert.deepEqual(await measure(),resting,'caption must not move cards');
 const speaker=await caption.getAttribute('data-champion-speaker');assert.equal(speaker,`player-${owner+1}`);
 const dock=p.locator(`[data-caption-owner="${speaker}"]`);const r=await dock.boundingBox();assert.ok(r&&r.y>=0&&r.y+r.height<=844,'caption remains in viewport');
 await p.screenshot({path:`${out}/caption-${owner}.png`});
 await dock.getByRole('button',{name:/대사 닫기/}).tap();await caption.waitFor({state:'detached'});assert.deepEqual(await measure(),resting,'dismiss must not move cards');
 captionChecks.push({owner,speaker,stable:true,dismissed:true});
}
assert.deepEqual(errors,[]);await writeFile(`${out}/results.json`,JSON.stringify({results,captionChecks,errors},null,2));console.log(JSON.stringify({sizes:results.map(r=>({size:`${r.width}x${r.height}`,fieldBefore:r.before.field.height,fieldAfter:r.after.field.height})),errors}));
}finally{await b.close();}
