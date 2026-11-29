import {chromium} from '../black-gold-playwright.mjs';import{readFile,writeFile,mkdir}from'node:fs/promises';import{createHash}from'node:crypto';
const out=new URL('./profile/',import.meta.url);await mkdir(out,{recursive:true});const b=await chromium.launch();
const results=[];try{
 const seed=await b.newPage();await seed.route('**/api/**',r=>r.fulfill({json:{cards:[],champions:[],frames:[]}}));await seed.goto('http://127.0.0.1:5193/qa/black-gold-board.html');const data=await seed.evaluate(async()=>{const{fixture,definitions}=await import('/qa/playtest-common-fixture.ts');const{generateCardInstance}=await import('/src/game/cards/generation.ts');const s=fixture();s.players[0].hand=Array.from({length:12},(_,i)=>generateCardInstance(definitions[i%definitions.length],{instanceId:'hand-'+i}));return{state:s,definitions};});await seed.close();
 for(const [phase,origin]of[['baseline','http://127.0.0.1:5194'],['work','http://127.0.0.1:5193']]){
 const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();localStorage.setItem('ko-controls-hint-v1','done');localStorage.setItem('ko-inspect-hint-shown','3');window.__long=[];new PerformanceObserver(list=>window.__long.push(...list.getEntries().map(e=>({duration:e.duration,start:e.startTime})))).observe({type:'longtask',buffered:true});});
 await p.route('**/api/**',async r=>{try{return r.fulfill({body:await readFile('/tmp/ko-dialogue-art/'+createHash('sha256').update(new URL(r.request().url()).pathname).digest('hex')),contentType:'image/png'});}catch{return r.fulfill({json:{cards:[],champions:[],frames:[]}});}});
 await p.goto(origin+'/qa/black-gold-board.html');await p.locator('.ko-game-shell').waitFor();const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Profiler.enable');await cdp.send('Profiler.start');
 const metrics=[];for(const count of[0,1500]){
 const detail=structuredClone(data);detail.state.gameId=phase+'-'+count;detail.state.events=Array.from({length:count},(_,i)=>({type:'GOLD_CHANGED',playerId:detail.state.players[0].id,amount:0,reason:'history-'+i}));
 const start=Date.now();await p.evaluate(detail=>{window.__long=[];window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail}));},detail);await p.waitForTimeout(250);
 for(let i=0;i<6;i++){await p.locator('.ko-hand-card').first().click({force:true});await p.waitForTimeout(50);}
 metrics.push({history:count,elapsed:Date.now()-start,long:await p.evaluate(()=>window.__long)});
 }
 const{profile}=await cdp.send('Profiler.stop');await writeFile(new URL(phase+'.cpuprofile',out),JSON.stringify(profile));
 const hits=new Map();for(const n of profile.nodes){if(n.hitCount)hits.set(n.callFrame.functionName+' '+n.callFrame.url.split('/').at(-1),(hits.get(n.callFrame.functionName+' '+n.callFrame.url.split('/').at(-1))??0)+n.hitCount);}results.push({phase,metrics,errors,hottest:[...hits].sort((a,b)=>b[1]-a[1]).slice(0,15)});await p.context().close();
 }await writeFile(new URL('results.json',out),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{await b.close();}
