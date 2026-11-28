/** Virtual HTTPS origin; every request is fulfilled locally. Never contacts production. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from '../black-gold-playwright.mjs';
const origin='https://ko-preview.test',local='http://127.0.0.1:5189';
const events=[],browser=await chromium.launch({args:['--disable-dev-shm-usage']});
const catalog=JSON.parse(await readFile('artifacts/ko-game/public/tutorial-catalog.json','utf8'));
const art=new Map();for(const c of [...catalog.cards,...catalog.champions])art.set(c.imageUrl,await readFile('/tmp/ko-landing-art/'+c.id+'.png'));
try{
 const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await p.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();HTMLMediaElement.prototype.pause=()=>{};});
 await p.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url());
  if(url.pathname.startsWith('/api/')){
   if(req.method()==='POST'&&url.pathname.endsWith('/visitor-events')){events.push(req.postDataJSON());return r.fulfill({status:202,body:''});}
   if(req.method()!=='GET')throw Error('Unexpected write: '+url.pathname);
   if(art.has(url.pathname))return r.fulfill({contentType:'image/png',body:art.get(url.pathname)});
   const json=url.pathname.endsWith('/auth/me')?{authenticated:false,user:null}:url.pathname.endsWith('/server-status')?{enabled:false,allowed:true}:url.pathname.endsWith('/cards')?{cards:[]}:url.pathname.endsWith('/champions')?{champions:[]}:{};
   return r.fulfill({json});
  }
  if(url.origin!==origin)return r.abort();
  return r.fulfill({response:await r.fetch({url:local+url.pathname+url.search})});
 });
 await p.goto(origin+'/?utm_source=discord&utm_medium=social&utm_campaign=season4&utm_term=cards&utm_content=cta&token=secret&email=never-record');
 await p.getByRole('link',{name:'무료로 게임 체험하기',exact:true}).first().click();
 await p.getByTestId('lesson-basics').click();
 await p.getByRole('button',{name:'직접 해보기',exact:true}).waitFor();
 await p.reload();await p.getByTestId('lesson-basics').waitFor();
 await p.getByRole('button',{name:'계정 만들고 덱 준비하기',exact:true}).click();
 await p.getByRole('dialog').getByLabel('닉네임',{exact:true}).waitFor();
 await p.waitForTimeout(200);
 await p.goto(origin+'/ai-match');await p.locator('.ko-welcome').waitFor();assert.equal(await p.getByTestId('ai-match-setup').count(),0);
 const names=events.map(e=>e.event);
 for(const key of ['landing_visit','trial_click','practice_start','signup_start'])assert.equal(names.filter(n=>n===key).length,1);
 for(const e of events){assert.deepEqual(e.attribution,{utm_source:'discord',utm_medium:'social',utm_campaign:'season4',utm_term:'cards',utm_content:'cta'});assert.equal(e.audience,'visitor');assert.equal(e.session,events[0].session);}
 assert.doesNotMatch(JSON.stringify(events),/secret|never-record|email|token/);
 await writeFile(new URL('./telemetry-results.json',import.meta.url),JSON.stringify({transport:'local intercepted HTTPS',events},null,2));console.log(JSON.stringify({events:names,utmPreserved:true,credentialFields:false,productionRequests:0}));
}finally{await browser.close();}
