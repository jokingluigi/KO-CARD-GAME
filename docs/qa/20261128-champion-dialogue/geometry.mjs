import {chromium} from '../black-gold-playwright.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const out=new URL('./'+(process.argv[2]??'before')+'/',import.meta.url);await mkdir(out,{recursive:true});
const b=await chromium.launch();const results=[];
try{for(const [width,height] of [[390,844],[1440,900],[844,390]]){
 const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'});await p.route('**/api/**',async r=>{try{return await r.fulfill({body:await readFile('/tmp/ko-dialogue-art/'+createHash('sha256').update(new URL(r.request().url()).pathname).digest('hex')),contentType:'image/png'});}catch{return r.fulfill({json:{cards:[],champions:[],frames:[]}});}});
 await p.goto((process.env.KO_DIALOGUE_ORIGIN??'http://127.0.0.1:5190')+'/qa/black-gold-board.html');await p.locator('.ko-game-shell').waitFor();
 await p.locator('[data-preview-tools]').evaluate(n=>n.style.display='none').catch(()=>{});
 await p.evaluate(async()=>{const {boardFixture,definitions}=await import('/qa/black-gold-fixture.ts');let s=boardFixture();s.gameId='dialogue-baseline';s.events=[];s.players.forEach(p=>p.champion.presentationLines={BEFORE_QUEST:{HELLO:'안녕!'}});window.__case={state:s,definitions};window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:window.__case}));});
 await p.waitForTimeout(150);await p.evaluate(()=>window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:structuredClone(window.__case)})));await p.waitForTimeout(150);
 await p.evaluate(async()=>{const {executeAction}=await import('/src/game/index.ts');window.__case.state=executeAction(window.__case.state,{type:'EMOTE',playerId:'player-2',emote:'HELLO'}).state;window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:window.__case}));});
 await p.waitForTimeout(400);await p.screenshot({path:new URL(`debug-${width}.png`,out).pathname});console.log(await p.evaluate(()=>({speech:document.querySelector('.ko-champion-speech')?.outerHTML,state:JSON.parse(document.querySelector('[data-testid=state-json]').textContent).events})));await p.locator('.ko-champion-speech').waitFor({state:'attached',timeout:2000});
 const boxes=await p.evaluate(()=>Object.fromEntries(['.ko-game-stage','.ko-opponent-hud','.ko-player-info','.ko-opponent-champion','.ko-player-champion','.ko-player-board-row','.ko-opponent-board-row','.ko-game-controls','.ko-player-hand','.ko-champion-speech'].map(s=>{const n=document.querySelector(s),r=n?.getBoundingClientRect();return [s,r?{...r.toJSON(),row:getComputedStyle(n).gridRow,column:getComputedStyle(n).gridColumn}:null];})));
 await p.screenshot({path:new URL(`opponent-${width}.png`,out).pathname});results.push({width,height,boxes});await p.close();
}await writeFile(new URL('geometry.json',out),JSON.stringify(results,null,2));console.log(JSON.stringify(results));}finally{await b.close();}
