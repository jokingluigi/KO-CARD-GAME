// 지연된 보상 조회가 화면·계정 교체 후 청구를 이어 가지 않는지 실제 React 컴포넌트로 확인한다.
// 보상 요청은 모두 메모리에서 처리하며 운영 서버에는 접근하지 않는다.
import {chromium} from './black-gold-playwright.mjs';
import {createTutorialLesson,TUTORIAL_CATALOG,LESSONS} from '../../lib/game-engine/src/tutorial.ts';
import {replayTutorial} from '../../artifacts/api-server/src/lib/tutorial-replay.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const origin=process.env.TUTORIAL_ORIGIN??'http://127.0.0.1:5192';
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname),'로컬 화면 서버에서만 실행한다');
const out=process.env.TUTORIAL_LIFECYCLE_OUT??'qa-results/tutorial-reward-lifecycle-20261219';
await fs.mkdir(out,{recursive:true});
const transformed=await (await fetch(origin+'/src/components/tutorial/tutorial-rewards.tsx')).text();
const reactPath=transformed.match(/from "([^"]+\/react\.js\?[^\"]+)"/)?.[1];
assert.ok(reactPath,'Vite의 React 경로를 찾지 못함');
const reactDomPath=reactPath.replace('/react.js?','/react-dom_client.js?');
const gameId='tutorial:lifecycle-active';
const state=createTutorialLesson(TUTORIAL_CATALOG,'active',gameId);
const proof={lessonId:'active',gameId,actions:[{type:'USE_ACTIVE',playerId:'player-1',cardInstanceId:state.players[0].board[0].instanceId}]};
replayTutorial(proof,TUTORIAL_CATALOG);
const storageKey='ko-tutorial-proof-v1:qa-lifecycle-A:active';
const browser=await chromium.launch({args:['--no-sandbox']}),results=[];
try{
 for(const scenario of ['switch-account','unmount','same-account','switch-during-claim']){
  const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const page=await c.newPage(),claims=[],errors=[];
  let account='qa-lifecycle-A',holdNext=false,held,heldClaim;
  const paid=new Set();
  const status=(owner=account)=>({ready:true,normalPack:{id:'qa-normal',name:'노멀팩'},championPack:{id:'qa-champion',name:'확정 챔피언팩'},lessons:LESSONS.map(l=>({id:l.id,title:l.title,claimed:paid.has(owner)&&l.id==='active'})),allClaimed:false,message:null});
  page.on('pageerror',e=>errors.push(e.message));
  await c.route('**/api/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/api/tutorial/status'){
    if(holdNext){holdNext=false;const owner=account;held=()=>route.fulfill({json:status(owner)});return;}
    return route.fulfill({json:status()});
   }
   if(path==='/api/tutorial/claim'){
    replayTutorial(route.request().postDataJSON(),TUTORIAL_CATALOG);
    const owner=account;claims.push({account:owner,proof:route.request().postDataJSON()});
    const finish=()=>{paid.add(owner);return route.fulfill({json:{status:status(owner)}});};
    if(scenario==='switch-during-claim'){heldClaim=finish;return;}
    return finish();
   }
   throw Error('예상하지 않은 API 요청: '+path);
  });
  await page.route('**/qa-tutorial-panel',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="panel"></div><script type="module">
   import RefreshRuntime from '/@react-refresh';
   RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;
   const React=(await import(${JSON.stringify(reactPath)})).default;
   const {createRoot}=(await import(${JSON.stringify(reactDomPath)})).default;
   const {TutorialRewardsPanel}=await import('/src/components/tutorial/tutorial-rewards.tsx');
   const root=createRoot(document.getElementById('panel'));
   window.renderPanel=account=>root.render(account?React.createElement(TutorialRewardsPanel,{accountId:account}):null);
   window.renderPanel('qa-lifecycle-A');
   </script>`}));
  try{
   await page.addInitScript(({storageKey,proof})=>localStorage.setItem(storageKey,JSON.stringify(proof)),{storageKey,proof});
   await page.goto(origin+'/qa-tutorial-panel');
   await page.getByRole('button',{name:'보상 다시 확인',exact:true}).waitFor();
   holdNext=true;
   await page.getByRole('button',{name:'보상 다시 확인',exact:true}).click();
   await assert.doesNotReject(async()=>{for(let i=0;i<100&&!held;i++)await new Promise(resolve=>setTimeout(resolve,20));assert.ok(held,'지연 조회가 시작되지 않음');});
   if(scenario==='switch-account'){
    account='qa-lifecycle-B';
    await page.evaluate(()=>window.renderPanel('qa-lifecycle-B'));
    await page.getByText('노멀팩 보상 0/8 수령',{exact:false}).waitFor();
   }else if(scenario==='unmount'){
    await page.evaluate(()=>window.renderPanel(null));
    await page.locator('.ko-tutorial-rewards').waitFor({state:'detached'});
   }
   await held();
   if(scenario==='switch-during-claim'){
    for(let i=0;i<100&&!heldClaim;i++)await new Promise(resolve=>setTimeout(resolve,20));
    assert.ok(heldClaim,'보상 청구가 시작되지 않음');
    account='qa-lifecycle-B';
    await page.evaluate(()=>window.renderPanel('qa-lifecycle-B'));
    await page.getByText('노멀팩 보상 0/8 수령',{exact:false}).waitFor();
    await heldClaim();await page.waitForTimeout(400);
    assert.equal(claims.length,1);assert.equal(claims[0].account,'qa-lifecycle-A');
    assert.ok(await page.evaluate(k=>localStorage.getItem(k),storageKey),'이전 화면의 늦은 청구 응답이 보류 기록을 삭제함');
    assert.equal(await page.getByText('노멀팩 보상 0/8 수령',{exact:false}).count(),1);
   }else if(scenario==='same-account'){
    await page.getByText('노멀팩 보상 1/8 수령',{exact:false}).waitFor();
    assert.equal(claims.length,1);assert.equal(claims[0].account,'qa-lifecycle-A');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),storageKey),null);
   }else{
    await page.waitForTimeout(400);
    assert.deepEqual(claims,[],'폐기된 보상 조회가 새 계정/화면에서 청구를 실행함');
    assert.ok(await page.evaluate(k=>localStorage.getItem(k),storageKey),'이전 계정의 보류 완료 기록이 삭제됨');
   }
   assert.deepEqual(errors,[]);
   results.push({scenario,passed:true});
  }catch(error){results.push({scenario,passed:false,error:String(error),claims});}
  console.log(JSON.stringify(results.at(-1)));
  await c.close();
 }
 await fs.writeFile(out+'/results.json',JSON.stringify(results,null,2));
 assert.ok(results.every(r=>r.passed),'보상 수명 검사 실패');
}finally{await browser.close();}
