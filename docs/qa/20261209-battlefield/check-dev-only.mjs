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
try{
 for(const [kind,origin] of [['development',process.env.KO_QA_DEV_ORIGIN??'http://127.0.0.1:4177'],['production',process.env.KO_QA_PROD_ORIGIN??'http://127.0.0.1:4178']]){
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[],calls=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/api/**',async route=>{
   const path=new URL(route.request().url()).pathname;calls.push({path,method:route.request().method()});
   let json={};
   if(path==='/api/auth/me')json={authenticated:true,user};
   else if(path==='/api/server-status')json={enabled:false,allowed:true,message:''};
   else if(path==='/api/decks'||path==='/api/decks/selected')json={decks:[deck]};
   else if(path==='/api/ai-decks')json={decks:[aiDeck],extraCards:[],extraChampions:[]};
   else if(path==='/api/cards')json={cards};
   else if(path==='/api/minion-a/cards')json={definitions:[]};
   else if(path==='/api/champions')json={champions};
   else if(path==='/api/online-matches/active')json={match:null};
   else if(path==='/api/bosses')json={bosses:[]};
   else if(path==='/api/draft/availability')json={enabled:false};
   else if(path==='/api/game-media')json={backgrounds:[],bgms:[]};
   else if(path==='/api/main-content')json={notices:[],background:null,bgm:null};
   else json={cards:[],champions:[],frames:[],labels:{},items:[],loadout:{},count:0};
   await route.fulfill({json});
  });
  await page.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await page.getByTestId('button-mode-ai').waitFor();
  assert.equal(await page.getByTestId('button-mode-battlefield').count(),kind==='development'?1:0);
  await page.screenshot({path:`${output}/${kind}-mode-menu.png`});
  if(kind==='development'){
   await page.getByTestId('button-mode-battlefield').click();
   await page.waitForURL('**/ai-match?mode=battlefield');
   try{await page.getByTestId('battlefield-indicator').waitFor({timeout:20000});}catch(error){console.log(JSON.stringify({body:(await page.locator('body').innerText()).slice(0,3000),errors,calls}));await page.screenshot({path:output+'/development-failure.png'});throw error;}
   assert.match(await page.getByTestId('battlefield-indicator').innerText(),/미공개 전장/);
   assert.equal(await page.getByTestId('battlefield-unavailable').count(),0);
   // Battlefield setup must not create a normal AI-match reward ticket.
   assert.equal(calls.some(c=>c.method==='POST'&&/quest|ai-match/.test(c.path)),false);
   await page.screenshot({path:`${output}/${kind}-started.png`});
  }else{
   const before=calls.length;
   await page.goto(origin+'/ai-match?mode=battlefield',{waitUntil:'domcontentloaded'});
   await page.getByTestId('battlefield-unavailable').waitFor();
   assert.equal(await page.getByTestId('battlefield-indicator').count(),0);
   assert.ok(!calls.slice(before).some(c=>/^\/api\/(ai-decks|decks|cards|champions)/.test(c.path)));
   await page.screenshot({path:`${output}/${kind}-direct-url-blocked.png`});
   await page.getByRole('link',{name:'대전 메뉴로 돌아가기'}).click();
   await page.getByTestId('button-mode-ai').waitFor();
   await page.goto(origin+'/ai-match',{waitUntil:'domcontentloaded'});
   await page.getByTestId('ai-match-setup').waitFor();
   assert.equal(await page.getByTestId('battlefield-unavailable').count(),0);
   assert.equal(await page.getByTestId('battlefield-indicator').count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({kind,menuVisible:kind==='development',battlefieldStarted:kind==='development',directUrlBlocked:kind==='production',ordinaryAiUnaffected:kind==='production',pageErrors:errors}));
  await context.close();
 }
}finally{await browser.close();}
