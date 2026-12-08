/** Run with Vite on KO_QA_ORIGIN (default localhost:4177). All saves are isolated promises. */
import assert from 'node:assert/strict';
import {writeFile,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE ?? '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const root=fileURLToPath(new URL('../../../',import.meta.url));
const file=path.join(root,'artifacts/ko-game/qa-autosave-regression.html');
const origin=process.env.KO_QA_ORIGIN ?? 'http://127.0.0.1:4177';
await writeFile(file,`<!doctype html><html><body><div id="root"></div><script type="module">
import React from '/node_modules/.vite/deps/react.js';
import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
import {AdminDirtyContext} from '/src/components/admin-editor-sections.tsx';
import {useAutosave,SaveLine} from '/src/components/admin-kit.tsx';
const {useCallback,useState}=React;
window.saveJobs=[];window.stored={};
function Editor(){
 const[key,setKey]=useState('record-a');
 const[value,setValue]=useState({id:'record-a',name:'original'});
 const save=useAutosave(key,value,next=>new Promise((resolve,reject)=>window.saveJobs.push({
  next,resolve:()=>{window.stored[next.id]=next;resolve('저장됨')},reject:()=>reject(Error('저장 요청 실패'))
 })),80);
 window.autosave={flush:save.flush,acknowledge:save.markSaved,switchRecord:(id)=>{setKey(id);setValue({id,name:'original'})}};
 return React.createElement(React.Fragment,null,
  React.createElement('input',{id:'value',value:value.name,onChange:e=>setValue({...value,name:e.target.value})}),
  React.createElement(SaveLine,{state:save.state}));
}
function Probe(){
 const[guards,setGuards]=useState({});
 const register=useCallback((id,dirty)=>setGuards(old=>old[id]===dirty?old:{...old,[id]:dirty}),[]);
 return React.createElement(AdminDirtyContext.Provider,{value:{register}},
  React.createElement('output',{id:'guard'},String(Object.values(guards).some(Boolean))),React.createElement(Editor));
}
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Probe));
</script></body></html>`);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
let passed=0;
try {
 const run=async(name,test)=>{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(10000);
  try{await page.goto(origin+'/qa-autosave-regression.html');await page.locator('#value').waitFor();await test(page);assert.deepEqual(errors,[]);passed++;console.log('PASS '+name);}
  finally{await page.close();}
 };
 const state=(page,kind)=>page.waitForFunction(kind=>document.querySelector('.ak-save')?.dataset.kind===kind,kind);
 const jobs=(page,count)=>page.waitForFunction(count=>window.saveJobs.length===count,count);
 const resolve=(page,index)=>page.evaluate(index=>window.saveJobs[index].resolve(),index);
 const reject=(page,index)=>page.evaluate(index=>window.saveJobs[index].reject(),index);
 const unload=page=>page.evaluate(()=>{const event=new Event('beforeunload',{cancelable:true});window.dispatchEvent(event);return event.defaultPrevented;});
 const clean=async page=>{assert.equal(await page.locator('#guard').innerText(),'false');assert.equal(await unload(page),false);};
 await run('unchanged editor does not warn',async page=>{await state(page,'idle');await clean(page);});
 await run('successful save clears navigation and browser warnings',async page=>{await page.locator('#value').fill('saved');await jobs(page,1);await resolve(page,0);await state(page,'saved');await clean(page);});
 await run('older failure cannot replace a newer successful save',async page=>{
  await page.locator('#value').fill('first');await jobs(page,1);await page.locator('#value').fill('latest');await jobs(page,2);
  await resolve(page,1);await state(page,'saved');await reject(page,0);await page.waitForTimeout(30);
  assert.equal(await page.locator('.ak-save').getAttribute('data-kind'),'saved');await clean(page);
  assert.equal(await page.evaluate(()=>window.stored['record-a'].name),'latest');
 });
 await run('real failures still warn and Ctrl+S retries the failed value',async page=>{
  await page.locator('#value').fill('retry me');await jobs(page,1);await reject(page,0);await state(page,'error');
  assert.equal(await page.locator('#guard').innerText(),'true');assert.equal(await unload(page),true);
  await page.keyboard.press('Control+s');await jobs(page,2);assert.equal(await page.evaluate(()=>window.saveJobs[1].next.name),'retry me');
  await resolve(page,1);await state(page,'saved');await clean(page);
 });
 await run('confirmed external save clears a prior error and stale retry',async page=>{
  await page.locator('#value').fill('confirmed');await jobs(page,1);await reject(page,0);await state(page,'error');
  await page.evaluate(()=>window.autosave.acknowledge({id:'record-a',name:'confirmed'}));await state(page,'saved');await clean(page);
  assert.equal(await page.getByRole('button',{name:'다시 저장'}).count(),0);
  await page.keyboard.press('Control+s');await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.saveJobs.length),1);
 });
 await run('edits made during a save remain pending until their own success',async page=>{
  await page.locator('#value').fill('first');await jobs(page,1);await page.locator('#value').fill('new edit');await resolve(page,0);
  assert.notEqual(await page.locator('.ak-save').getAttribute('data-kind'),'saved');assert.equal(await unload(page),true);
  await jobs(page,2);await resolve(page,1);await state(page,'saved');await clean(page);
 });
 await run('acknowledging an older value preserves newer pending edits',async page=>{
  await page.locator('#value').fill('first');await jobs(page,1);await resolve(page,0);await state(page,'saved');
  await page.locator('#value').fill('pending edit');
  await page.evaluate(()=>window.autosave.acknowledge({id:'record-a',name:'first'}));assert.equal(await unload(page),true);
  await jobs(page,2);assert.equal(await page.evaluate(()=>window.saveJobs[1].next.name),'pending edit');
  await resolve(page,1);await state(page,'saved');await clean(page);
 });
 await run('late response for another record does not mark the current record dirty',async page=>{
  await page.locator('#value').fill('old record');await jobs(page,1);await page.evaluate(()=>window.autosave.switchRecord('record-b'));
  await state(page,'idle');await reject(page,0);await page.waitForTimeout(30);await clean(page);
  assert.equal(await page.locator('#value').inputValue(),'original');
 });
 console.log(JSON.stringify({tests:passed,passed,failed:0,productionWrites:false}));
} finally {await browser.close();await rm(file,{force:true});}
