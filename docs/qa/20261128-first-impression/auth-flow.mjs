/** Mock auth transport only. No account is created and no production request is made. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '../black-gold-playwright.mjs';
const origin=process.env.KO_LANDING_ORIGIN??'http://127.0.0.1:5188';
const out=new URL('./flow/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--disable-dev-shm-usage']});const results=[];
try{
 for(const mode of ['login','register','refused','restored','unsafe']){
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  let authed=mode==='restored';const writes=[],errors=[];const authWrites=()=>writes.filter(p=>/\/auth\/(login|register)$/.test(p));
  const user={id:'qa-user',email:'qa@example.invalid',nickname:'QA',role:'USER',currency:0,currencyBalance:0,prismBalance:0,championPrismBalance:0,isTestAccount:true};
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();HTMLMediaElement.prototype.pause=()=>{};});
  await page.route('**/api/**',r=>{
   const path=new URL(r.request().url()).pathname;
   if(r.request().method()!=='GET'){
    writes.push(path);
    if(path.endsWith('/auth/login')||path.endsWith('/auth/register')){
     if(mode==='refused')return r.fulfill({status:401,json:{message:'이메일 또는 비밀번호를 확인해 주세요.'}});
     authed=true;return r.fulfill({json:{authenticated:true,user}});
    }
    return r.fulfill({status:503,json:{message:'QA blocks writes'}});
   }
   let json=path.endsWith('/auth/me')?{authenticated:authed,user:authed?user:null}:path.endsWith('/server-status')?{enabled:false,allowed:true}:path.endsWith('/decks')?{decks:[]}:path.endsWith('/cards')?{cards:[]}:path.endsWith('/champions')?{champions:[]}:path.endsWith('/main-content')?{notices:[]}:{};
   return r.fulfill({json});
  });
  const requested=mode==='register'?'register':'login';
  const next=mode==='unsafe'?'https://external.invalid':'/decks';
  await page.goto(origin+'/?auth='+requested+'&next='+encodeURIComponent(next)+'&utm_source=discord&utm_campaign=season4&token=never-store');
  if(mode==='restored'){
   await page.waitForURL('**/decks');assert.equal(authWrites().length,0);
  }else{
   const dialog=page.getByRole('dialog');await dialog.waitFor();
   await dialog.getByLabel('이메일',{exact:true}).fill('qa@example.invalid');
   if(mode==='register'){
    await dialog.getByLabel('닉네임',{exact:true}).fill('QA');await dialog.getByLabel('비밀번호 확인',{exact:true}).fill('test-password');
   }
   await dialog.getByLabel('비밀번호',{exact:true}).fill('test-password');
   await dialog.getByRole('button',{name:mode==='register'?'계정 만들기':'로그인',exact:true}).last().click();
   if(mode==='refused'){
    await dialog.getByRole('alert').waitFor();assert.ok(page.url().includes('auth=login'));assert.equal(authWrites().length,1);
    await page.screenshot({path:new URL('login-error.png',out).pathname});
   }else{
    await page.waitForURL(mode==='unsafe'?origin+'/':'**/decks');assert.equal(authWrites().length,1);
    assert.equal(authWrites()[0],mode==='register'?'/api/auth/register':'/api/auth/login');
   }
  }
  const storage=await page.evaluate(()=>sessionStorage.getItem('ko-visitor-attribution-v1'));
  if(mode!=='restored'){assert.match(storage,/discord/);assert.doesNotMatch(storage,/never-store|token/);}
  assert.deepEqual(errors,[]);results.push({mode,destination:new URL(page.url()).pathname,authPosts:authWrites(),errors});
  await page.context().close();
 }
 await writeFile(new URL('results.json',out),JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
