/** Frozen 696771b parent worktree; same speaker + same window + only sentence length changes. */
import assert from 'node:assert/strict';
import {chromium} from '../black-gold-playwright.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const b=await chromium.launch();
try{
 const p=await b.newPage({viewport:{width:1440,height:760},reducedMotion:'reduce'});
 await p.route('**/api/**',async r=>{try{return await r.fulfill({body:await readFile('/tmp/ko-dialogue-art/'+createHash('sha256').update(new URL(r.request().url()).pathname).digest('hex')),contentType:'image/png'});}catch{return r.fulfill({json:{cards:[],champions:[],frames:[]}});}});
 await p.goto('http://127.0.0.1:5191/qa/black-gold-board.html');await p.locator('.ko-game-shell').waitFor();await p.locator('[data-preview-tools]').evaluate(n=>n.style.display='none');
 await p.evaluate(async()=>{const {boardFixture,definitions}=await import('/qa/black-gold-fixture.ts');const s=boardFixture();s.gameId='position-before';s.events=[];s.players[0].champion.presentationLines={BEFORE_QUEST:{HELLO:'짧은 대사!',THANKS:'같은 화자가 긴 문장을 말할 때도 위치는 변하면 안 됩니다. '.repeat(10)}};window.__case={state:s,definitions};window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:window.__case}));});
 await p.waitForTimeout(120);await p.evaluate(()=>window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:structuredClone(window.__case)})));await p.waitForTimeout(120);
 const measures=[];
 for(const emote of ['HELLO','THANKS']){
  await p.evaluate(async emote=>{const {executeAction}=await import('/src/game/index.ts');const x=window.__case;x.state=executeAction(x.state,{type:'EMOTE',playerId:'player-1',emote}).state;window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));},emote);
  const bubble=p.locator('.ko-champion-speech');await bubble.waitFor();await p.waitForTimeout(100);
  measures.push(await bubble.evaluate(n=>{const r=n.getBoundingClientRect(),a=document.querySelector('.ko-player-champion').getBoundingClientRect();return {text:n.textContent,bubble:r.toJSON(),portrait:a.toJSON(),side:r.bottom<=a.top?'above':'below'};}));
  await p.screenshot({path:new URL('./before/switch-'+emote+'.png',import.meta.url).pathname});
 }
 assert.equal(measures[0].side,'above');assert.equal(measures[1].side,'below');
 await writeFile(new URL('./before/position-switch.json',import.meta.url),JSON.stringify({revision:'696771b2671a2399275bc3839f792e55a37e9e18',sameSpeaker:true,sameViewport:[1440,760],measures},null,2));console.log(JSON.stringify(measures.map(m=>({side:m.side,y:m.bubble.y,height:m.bubble.height}))));
}finally{await b.close();}
