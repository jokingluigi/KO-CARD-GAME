import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from '../black-gold-playwright.mjs';
import {setup,emit,geometry} from './helpers.mjs';
const out=new URL('./advanced/',import.meta.url);await mkdir(out,{recursive:true});
const origin=process.env.KO_DIALOGUE_ORIGIN??'http://127.0.0.1:5190';
const browser=await chromium.launch({args:['--disable-dev-shm-usage']});const results=[];
try{for(const [width,height,reduced]of JSON.parse(process.env.KO_CAPTION_ADVANCED_SIZES??'[[390,844,false],[1440,900,false],[390,844,true]]')){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:reduced?'reduce':'no-preference'});p.setDefaultTimeout(15000);
 const errors=[],writes=[];p.on('pageerror',e=>errors.push(e.stack??e.message));
 await p.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();HTMLMediaElement.prototype.pause=()=>{};localStorage.setItem('ko-inspect-hint-shown','3');localStorage.setItem('ko-controls-hint-v1','done');});
 await p.route('**/api/**',async r=>{if(r.request().method()!=='GET'){writes.push(new URL(r.request().url()).pathname);return r.fulfill({status:503,json:{}});}try{return await r.fulfill({body:await readFile('/tmp/ko-dialogue-art/'+createHash('sha256').update(new URL(r.request().url()).pathname).digest('hex')),contentType:'image/png'});}catch{return r.fulfill({json:{cards:[],champions:[],frames:[]}});}});
 try{
  await p.goto(origin+'/qa/black-gold-board.html');await p.locator('.ko-game-shell').waitFor({timeout:60000});await p.locator('[data-preview-tools]').evaluate(n=>n.style.display='none');
  await p.evaluate(()=>{window.__ownerGlitches=[];new MutationObserver(()=>{for(const n of document.querySelectorAll('.ko-champion-caption-dock .ko-champion-speech')){const owner=n.closest('[data-caption-owner]').dataset.captionOwner;if(n.dataset.championSpeaker!==owner)window.__ownerGlitches.push([owner,n.dataset.championSpeaker,n.textContent]);}}).observe(document.body,{subtree:true,childList:true,characterData:true});});
  await setup(p);const short=await emit(p,0);await short.waitFor();const beforeReading=await p.getByTestId('state-json').textContent();
  await short.focus();await p.waitForTimeout(3400);assert.equal(await short.count(),1);
  assert.equal(await p.getByTestId('state-json').textContent(),beforeReading);assert.equal(await p.locator('.ko-turn-end').isEnabled(),true);
  await p.mouse.move(0,0);await p.locator('.ko-turn-end').focus();await short.waitFor({state:'detached',timeout:6500});
  assert.equal(await p.getByTestId('state-json').textContent(),beforeReading);
  // Real existing impact hook: Full/Off shake, zoom on/off, then reduced motion.
  await setup(p);await emit(p,0,'THANKS');await emit(p,1,'THANKS');
  await p.evaluate(async()=>{const {installCaptionMotionProbe}=await import('/qa/champion-caption-motion.tsx');window.__disposeMotion=installCaptionMotionProbe();});await p.waitForFunction(()=>window.__captionMotion);
  const motion=[];
  for(const [mode,zoom,settingReduced] of [['FULL',1,false],['OFF',1,false],['FULL',0,false],['OFF',0,false],['FULL',1,true]]){
   await p.evaluate(({mode,zoom,settingReduced})=>window.__captionMotion.configure(mode,zoom,settingReduced),{mode,zoom,settingReduced});await p.waitForTimeout(20);
   const sample=await p.evaluate(async()=>{
    const anchors=()=>[...document.querySelectorAll('.ko-champion-caption-dock')].map(n=>[n.dataset.captionOwner,n.offsetTop,n.offsetLeft,n.offsetWidth,n.offsetHeight]);
    const before=anchors();window.__captionMotion.request();const frames=[];
    for(let i=0;i<35;i++){await new Promise(requestAnimationFrame);const n=document.querySelector('.ko-game-stage'),s=getComputedStyle(n);const collisions=[];
     for(const caption of document.querySelectorAll('.ko-champion-caption-dock .ko-champion-speech')){
      const a=caption.getBoundingClientRect();for(const target of document.querySelectorAll('.ko-board-slot,.ko-champion-ability,.ko-turn-end,.ko-battle-command')){
       const b=target.getBoundingClientRect();if(!b.width||!b.height||getComputedStyle(target).visibility==='hidden')continue;if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top){
        // A shared rotation can overlap axis-aligned bounding rectangles without
        // overlapping the painted elements. Confirm with Chromium hit testing.
        const left=Math.max(a.left,b.left),right=Math.min(a.right,b.right),top=Math.max(a.top,b.top),bottom=Math.min(a.bottom,b.bottom);let paintedOverlap=false;
        for(let x=left+.2;x<right&&!paintedOverlap;x+=Math.max(1,(right-left)/16))for(let y=top+.2;y<bottom;y+=Math.max(1,(bottom-top)/8)){
         const stack=document.elementsFromPoint(x,y);
         if(stack.some(n=>n===caption||caption.contains(n))&&stack.some(n=>n===target||target.contains(n))){paintedOverlap=true;break;}
        }
        if(paintedOverlap)collisions.push({target:target.className,caption:a.toJSON(),targetBox:b.toJSON(),owner:caption.dataset.championSpeaker});
       }
      }
     }
     frames.push({translate:s.translate,scale:s.scale,transform:s.transform,rotate:s.rotate,collisions});}
    return {before,after:anchors(),frames};
   });
   await writeFile(new URL(`motion-${width}-${reduced}-${mode}-${zoom}-${settingReduced}.json`,out),JSON.stringify(sample,null,2));assert.deepEqual(sample.after,sample.before);assert.ok(sample.frames.every(f=>f.collisions.length===0),JSON.stringify(sample.frames.filter(f=>f.collisions.length)));assert.deepEqual((await geometry(p)).overlaps,[]);
   const moved=sample.frames.some(f=>f.translate!=='none'||f.scale!=='none'||f.transform!=='none');
   if(reduced||settingReduced||mode==='OFF'&&zoom===0)assert.equal(moved,false);
   else assert.equal(moved,true);
   motion.push({mode,zoom,settingReduced,moved});
  }
  await p.evaluate(()=>{window.__captionMotion.configure('FULL',1,false);window.__disposeMotion();});
  // Attack -> actual target damage crossing low health -> existing healing rule.
  await setup(p);await p.evaluate(()=>{const x=window.__caption;x.state=structuredClone(x.state);x.state.players[0].board[0].currentAttack=21;x.state.players[1].board=[null,null,null,null];window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));});await p.waitForTimeout(100);
  await p.evaluate(async()=>{const {executeAction}=await import('/src/game/index.ts');const x=window.__caption;const r=executeAction(x.state,{type:'ATTACK',playerId:x.state.players[0].id,attackerInstanceId:x.state.players[0].board[0].instanceId,target:{type:'PLAYER',playerId:x.state.players[1].id}});if(!r.success)throw Error(r.message);x.state=r.state;window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));});
  await emit(p,1,'HELLO');await p.locator('[data-champion-speaker="player-2"]').waitFor();
  const hp=await p.evaluate(()=>window.__caption.state.players[1].health);assert.ok(hp<=5);
  await p.evaluate(async()=>{const {healNewCardAware}=await import('/src/game/engine/new-card-rules.ts');const x=window.__caption;x.state=healNewCardAware(x.state,x.state.players[1].id,8);window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));});await emit(p,1,'THANKS');
  await p.locator('[data-champion-speaker="player-2"]').getByText(/아주 긴 문장/).waitFor();assert.ok(await p.evaluate(()=>window.__caption.state.players[1].health)>hp);assert.deepEqual((await geometry(p)).overlaps,[]);
  // The real preparation/awakening overlay clears without moving normal wells.
  await setup(p);await emit(p,0);await p.locator('.ko-champion-speech').waitFor();const beforeSpecial=(await geometry(p)).anchors;
  await p.evaluate(()=>{const x=window.__caption;x.state=structuredClone(x.state);const owner=x.state.players[0];owner.champion.questCompleted=true;owner.champion.questProgress=1;owner.champion.quest={id:'qa-goal',name:'검증',description:'검증',trackedEvent:'CARD_PLAYED',requiredProgress:1,reward:{type:'GAIN_GOLD',amount:1}};x.state.events.push({type:'CHAMPION_QUEST_COMPLETED',playerId:owner.id,championId:owner.champion.id});window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));});
  await p.locator('.quest-presentation').waitFor();await p.locator('.quest-presentation').waitFor({state:'detached',timeout:12000});
  assert.deepEqual((await geometry(p)).anchors,beforeSpecial);const dismiss=p.getByRole('button',{name:'내 챔피언 대사 닫기',exact:true});if(await dismiss.count())await dismiss.click();
  await emit(p,0);await p.locator('[data-champion-speaker="player-1"]').getByText('내 짧은 대사!',{exact:true}).waitFor();
  // Actual lethal attack -> dedicated two-speaker KO scene -> real result UI.
  await setup(p);await p.evaluate(()=>{const x=window.__caption;x.state=structuredClone(x.state);x.state.players[1].health=2;x.state.players[1].board=[null,null,null,null];x.state.players[0].board[0].currentAttack=2;for(const pl of x.state.players)pl.champion.presentationLines.BEFORE_QUEST={...pl.champion.presentationLines.BEFORE_QUEST,VICTORY:'승리 대사 확인!',DEFEAT:'패배 대사 확인!'};window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));});await p.waitForTimeout(80);
  await p.evaluate(async()=>{const {executeAction}=await import('/src/game/index.ts');const x=window.__caption;const r=executeAction(x.state,{type:'ATTACK',playerId:'player-1',attackerInstanceId:x.state.players[0].board[0].instanceId,target:{type:'PLAYER',playerId:'player-2'}});if(!r.success)throw Error(r.message);x.state=r.state;window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));});
  await p.locator('.ko-champion-dialogue').waitFor({timeout:15000});assert.equal(await p.locator('.ko-result-caption').count(),2);assert.equal(await p.locator('.ko-champion-caption-dock .ko-champion-speech').count(),0);
  assert.equal(await p.locator('[data-ko-speaker="player-1"]').getAttribute('data-ko-outcome'),'VICTORY');assert.equal(await p.locator('[data-ko-speaker="player-2"]').getAttribute('data-ko-outcome'),'DEFEAT');
  await p.screenshot({path:new URL(`result-lines-${width}-${reduced}.png`,out).pathname});await p.getByRole('button',{name:'대사 넘기기',exact:true}).click();await p.locator('.ko-champion-dialogue').waitFor({state:'detached'});
  await p.evaluate(async()=>{const React=(await import('/node_modules/.vite/deps/react.js')).default;const client=await import('/node_modules/.vite/deps/react-dom_client.js');const createRoot=client.createRoot??client.default.createRoot;const {MatchResultOverlay}=await import('/src/components/match-result-overlay.tsx');const host=document.createElement('div');host.id='caption-result-check';document.body.appendChild(host);window.__resultRoot=createRoot(host);window.__resultRoot.render(React.createElement(MatchResultOverlay,{state:window.__caption.state,onReturnToMainMenu:()=>{}}));});
  await p.locator('#caption-result-check').getByText('VICTORY',{exact:true}).waitFor();assert.equal(await p.locator('.ko-champion-caption-dock .ko-champion-speech').count(),0);await p.evaluate(()=>{window.__resultRoot.unmount();document.getElementById('caption-result-check').remove();});
  await setup(p);await emit(p,1);await p.locator('[data-champion-speaker="player-2"]').getByText('상대의 짧은 대사!',{exact:true}).waitFor();assert.equal(await p.locator('.ko-champion-dialogue').count(),0);
  assert.deepEqual(await p.evaluate(()=>window.__ownerGlitches),[]);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  results.push({width,height,reduced,readingPauseAndResume:true,gameUnchangedWhileReading:true,motion,attackLowHeal:true,preparationTransition:true,actualLethalAndKo:true,resultTransition:true,noWrongSpeakerFrame:true,errors,writes});
 }catch(e){await p.screenshot({path:new URL(`failure-${width}-${reduced}.png`,out).pathname,fullPage:true});throw e;}finally{await p.context().close();}
 console.log('PASS advanced',width,reduced);await writeFile(new URL('results.json',out),JSON.stringify(results,null,2));
}}finally{await browser.close();}
