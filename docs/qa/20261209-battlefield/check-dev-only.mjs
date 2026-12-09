import {defaultBattlefieldRules} from '../../../lib/game-engine/src/battlefield-catalog.ts';
/** Local browser verification. Every API request is intercepted; no real accounts/DB writes. */
import {chromium} from '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const output=process.env.KO_QA_OUTPUT??'/workspace/outputs/battlefield-20261209';
await mkdir(output,{recursive:true});
const user={id:'qa-internal',nickname:'전장 검증',email:'qa@localhost.test',role:'USER',currency:0,currencyBalance:0,prismBalance:0,championPrismBalance:0,isTestAccount:true};
const cards=Array.from({length:5},(_,i)=>({id:`qa-card-${i}`,name:`검증 선수 ${i}`,cardType:'WRESTLER',cost:1,attack:1,health:2,text:'',rarity:'NORMAL',keywords:[],tags:[],isToken:false,isChampionToken:false,status:'PUBLISHED',imageUrl:null,effectConfig:{}}));
const champions=Array.from({length:2},(_,i)=>({id:`qa-champion-${i}`,name:`검증 챔피언 ${i}`,description:'',maxHealth:30,abilityName:'검증',abilityText:'',abilityCost:1,abilityEffect:null,hasQuest:false,questCondition:null,questName:null,questText:null,questRewardText:null,status:'PUBLISHED',imageUrl:null,championTokenDefinitionId:null}));
const ids=Array.from({length:25},(_,i)=>cards[i%cards.length].id);
const deck={id:'qa-deck',name:'검증 덱',championDefinitionId:champions[0].id,cardDefinitionIds:ids,isSelected:true,champion:champions[0],cards,missingCardDefinitionIds:[],isValid:true,invalidReasons:[],validationReasons:[],createdAt:'',updatedAt:''};
const aiDeck={...deck,id:'qa-ai',championDefinitionId:champions[1].id,champion:champions[1],difficulty:'BOSS',enabled:true,displayOrder:1,requiredCardDefinitionIds:[]};
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
const scenarios=[
 {name:'dev-user',development:true,role:'USER'},
 {name:'prod-user',development:false,role:'USER'},
 {name:'prod-admin',development:false,role:'ADMIN'},
 {name:'prod-login',development:false,role:null},
];
try{for(const scenario of scenarios.filter(item=>!process.env.KO_QA_SCENARIO||item.name===process.env.KO_QA_SCENARIO)){for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1,isMobile:width===390,hasTouch:width===390});
 const page=await context.newPage(),errors=[],calls=[];
 let currentUser=scenario.role?{...user,role:scenario.role}:null;
 page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname,method=route.request().method();calls.push({path,method});
  let json={};
  if(path==='/api/auth/login'){currentUser={...user,role:'ADMIN'};json={authenticated:true,user:currentUser};}
  else if(path==='/api/auth/me'||path==='/api/admin/session')json={authenticated:Boolean(currentUser),user:currentUser};
  else if(path==='/api/server-status'||path==='/api/admin/server-maintenance')json={enabled:false,allowed:true,message:''};
  else if(path==='/api/decks'||path==='/api/decks/selected')json={decks:[deck]};
  else if(path==='/api/battlefields')json={revision:0,rules:defaultBattlefieldRules()};
  else if(path==='/api/ai-decks')json={decks:[aiDeck],extraCards:[],extraChampions:[]};
  else if(path==='/api/cards'||path==='/api/admin/cards')json={cards};
  else if(path==='/api/minion-a/cards')json={definitions:[]};
  else if(path==='/api/champions'||path==='/api/admin/champions')json={champions};
  else if(path==='/api/online-matches/active')json={match:null};
  else if(path==='/api/bosses')json={bosses:[]};
  else if(path==='/api/draft/availability')json={enabled:false};
  else if(path==='/api/game-media')json={backgrounds:[],bgms:[]};
  else if(path==='/api/main-content')json={notices:[],background:null,bgm:null};
  else json={cards:[],champions:[],frames:[],labels:{},items:[],loadout:{},count:0};
  await route.fulfill({json});
 });
 const origin=scenario.development?(process.env.KO_QA_DEV_ORIGIN??'http://127.0.0.1:4177'):(process.env.KO_QA_PROD_ORIGIN??'http://127.0.0.1:4178');
 if(scenario.role){
  await page.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await page.getByTestId('button-mode-ai').waitFor();
  assert.equal(await page.getByTestId('button-mode-battlefield').count(),scenario.development?1:0);
 }
 if(scenario.name==='prod-admin'){
  await page.goto(origin+'/admin',{waitUntil:'domcontentloaded'});
  const start=page.getByTestId('button-admin-battlefield');await start.waitFor();await start.scrollIntoViewIfNeeded();
  await page.screenshot({path:`${output}/admin-entry-${width}.png`});
  await start.click();
 }else{
  await page.goto(origin+'/ai-match?mode=battlefield',{waitUntil:'domcontentloaded'});
 }
 if(scenario.name==='prod-user'||scenario.name==='prod-login'){
  await page.getByTestId('battlefield-unavailable').waitFor();
  assert.equal(await page.getByTestId('battlefield-indicator').count(),0);
  assert.ok(!calls.some(c=>c.path==='/api/ai-decks'));
  await page.screenshot({path:`${output}/${scenario.name}-blocked-${width}.png`});
  if(scenario.name==='prod-login'){
   await page.getByLabel('이메일',{exact:true}).fill('browser-fixture@localhost.test');
   await page.getByLabel('비밀번호',{exact:true}).fill('qa-browser-only');
   await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();
  }
 }
 if(scenario.name!=='prod-user'){
  try{await page.getByTestId('battlefield-indicator').waitFor({timeout:30000});}catch(error){console.log(JSON.stringify({scenario:scenario.name,width,body:(await page.locator('body').innerText()).slice(0,2000),errors,calls}));throw error;}
  assert.match(page.url(),/ai-match\?mode=battlefield/);
  assert.match(await page.getByTestId('battlefield-indicator').innerText(),/미공개 전장/);
  assert.equal(calls.some(c=>c.method==='POST'&&/quest|ai-match/.test(c.path)),false);
  if(scenario.name==='prod-admin'){
   await page.getByTestId('match-intro-overlay').waitFor({state:'hidden',timeout:30000});
   const keep=page.getByRole('button',{name:'그대로 시작',exact:true});if(await keep.count())await keep.click();
   await page.getByTestId('battlefield-indicator').click();await page.getByRole('dialog').waitFor();
   assert.match(await page.getByRole('dialog').innerText(),/3턴 시작에 공개/);await page.keyboard.press('Escape');
  }
  await page.screenshot({path:`${output}/${scenario.name}-started-${width}.png`});
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({scenario:scenario.name,width,passed:true,started:scenario.name!=='prod-user',publicMenuVisible:scenario.development,errors}));
 await context.close();
}}}finally{await browser.close();}
