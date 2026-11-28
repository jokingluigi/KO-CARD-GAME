import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {chromium} from '../black-gold-playwright.mjs';
const phase=process.argv[2]??'before';
const origin=process.env.KO_LANDING_ORIGIN??'http://127.0.0.1:5188';
const out=new URL(`./${phase}/`,import.meta.url);await mkdir(out,{recursive:true});
const catalog=JSON.parse(await readFile('artifacts/ko-game/public/tutorial-catalog.json','utf8'));
const art=new Map();for(const c of [...catalog.cards,...catalog.champions])art.set(c.imageUrl,await readFile('/tmp/ko-landing-art/'+c.id+'.png'));
const browser=await chromium.launch({args:['--disable-dev-shm-usage']});
const results=[];
async function setup(page){
 const errors=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();HTMLMediaElement.prototype.pause=()=>{};localStorage.setItem('ko-match-coach-v1','done');localStorage.setItem('ko-inspect-hint-shown','3');});
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(art.has(path))return r.fulfill({contentType:'image/png',body:art.get(path)});
  if(r.request().method()!=='GET'){writes.push(path);return r.fulfill({status:503,json:{message:'QA blocks writes'}});}
  const json=path.endsWith('/auth/me')?{authenticated:false,user:null}:path.endsWith('/server-status')?{enabled:false,allowed:true}:path.endsWith('/cards')?{cards:[]}:path.endsWith('/champions')?{champions:[]}:path.endsWith('/main-content')?{notices:[]}:{};
  return r.fulfill({json});
 });
 return {errors,writes};
}
try{
 for(const width of (phase==='capture'?[]:[360,390,430,768,1440])){
  const p=await browser.newPage({viewport:{width,height:width<768?844:900},reducedMotion:width===390?'reduce':'no-preference'});
  const check=await setup(p);
  await p.goto(origin+'/?utm_source=qa&utm_campaign=first-impression');
  await p.getByRole('button',{name:'로그인',exact:true}).first().waitFor({timeout:60000});
  if(phase==='before')await p.locator('.ko-auth-card').waitFor();else await p.locator('.ko-welcome').waitFor();
  await p.evaluate(()=>document.fonts.ready);
  if(phase!=='before'){
   await p.evaluate(async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=innerHeight/2){scrollTo(0,y);await new Promise(r=>setTimeout(r,60));}scrollTo(0,0);});
   await p.evaluate(()=>Promise.race([Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,5000))]));
   assert.ok(await p.locator('.kw-hero-art img').evaluate(i=>i.naturalWidth>0));
   if(width===390)assert.equal(await p.locator('.kw-hero-art').evaluate(i=>getComputedStyle(i).animationName),'none');
  }
  await p.screenshot({path:new URL(`landing-${width}.png`,out).pathname,fullPage:true});
  const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  assert.equal(overflow,false);
  if(phase!=='before'){
   const cta=p.getByRole('link',{name:'무료로 게임 체험하기',exact:true}).first();
   const box=await cta.boundingBox();assert.ok(box.y+box.height< (width<768?844:900));
   await p.getByRole('button',{name:'로그인',exact:true}).first().click();
   const d=p.getByRole('dialog');await d.waitFor();await d.getByLabel('이메일',{exact:true}).fill('qa@example.invalid');
   await d.getByLabel('비밀번호',{exact:true}).fill('test-password');
   await p.screenshot({path:new URL(`login-${width}.png`,out).pathname});
   await p.keyboard.press('Escape');await d.waitFor({state:'hidden'});
   await p.waitForFunction(()=>document.activeElement?.textContent==='로그인',null,{timeout:2000});
   await p.getByRole('button',{name:'실제 전투 화면 크게 보기',exact:true}).click();
   const preview=p.getByRole('dialog');await preview.waitFor();
   assert.ok(await preview.locator('.kw-preview-scroll').evaluate(n=>n.scrollWidth>=n.clientWidth));
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await p.keyboard.press('Escape');await preview.waitFor({state:'hidden'});
   await p.getByRole('button',{name:'회원가입',exact:true}).first().click();
   await p.getByRole('dialog').getByLabel('닉네임',{exact:true}).waitFor();await p.keyboard.press('Escape');
   await cta.click();await p.getByTestId('lesson-basics').waitFor();assert.ok(p.url().includes('/practice'));
   assert.match(await p.locator('.ko-tutorial-menu').innerText(),/계정.*보상|보상.*계정/);
  }
  results.push({width,noHorizontalOverflow:!overflow,...check});assert.deepEqual(check.errors,[]);assert.deepEqual(check.writes,[]);
  await p.context().close();
 }
 const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});const check=await setup(p);
 await p.goto(origin+'/practice');await p.getByTestId('lesson-basics').click();await p.getByRole('button',{name:'직접 해보기',exact:true}).click();
 await p.getByRole('button',{name:'그대로 시작',exact:true}).click();await p.locator('[data-goal="summon"]').waitFor();
 await p.locator('.ko-hand-card').first().click();await p.locator('.ko-player-board-row .ko-board-slot').first().click();
 await p.locator('[data-goal="turn"][data-busy="false"]').waitFor({timeout:30000});
 await p.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));await document.fonts.ready;});
 await p.mouse.move(1420,880);await p.waitForTimeout(6500);
 await p.screenshot({path:new URL('actual-practice-basics.png',out).pathname});
 await p.getByRole('button',{name:'훈련 안내 열기',exact:true}).click();
 await p.getByRole('button',{name:'실습 목록 · 나가기',exact:true}).click();
 await p.getByTestId('lesson-spell').click();await p.getByRole('button',{name:'직접 해보기',exact:true}).click();
 await p.locator('[data-busy="false"][data-testid="tutorial-current-goal"]').waitFor();await p.mouse.move(1420,880);await p.waitForTimeout(4000);
 await p.locator('.ko-hand-card').first().click();await p.mouse.move(1420,880);await p.waitForTimeout(700);
 await p.screenshot({path:new URL('actual-practice-battle.png',out).pathname});
 await p.getByRole('button',{name:'훈련 안내 열기',exact:true}).click();await p.getByRole('button',{name:'실습 목록 · 나가기',exact:true}).click();
 await p.getByTestId('lesson-champion').click();await p.getByRole('button',{name:'직접 해보기',exact:true}).click();
 await p.locator('[data-busy="false"][data-testid="tutorial-current-goal"]').waitFor();await p.mouse.move(1420,880);await p.waitForTimeout(4000);
 await p.screenshot({path:new URL('actual-practice-champion.png',out).pathname});
 await p.locator('.ko-champion-ability').click();
 await p.getByRole('dialog').getByRole('heading',{name:'실습 성공',exact:true}).waitFor({timeout:30000});
 await p.keyboard.press('Escape');await p.mouse.move(1420,880);await p.waitForTimeout(3000);
 await p.screenshot({path:new URL('actual-practice-finisher.png',out).pathname});
 results.push({battle:'actual guided practice after legal summon',...check});
 await writeFile(new URL('results.json',out),JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
