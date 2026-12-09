/** 실제 관리자 화면과 AI 시작 흐름. 모든 API는 격리된 테스트 응답으로 대체한다. */
import {chromium} from '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {defaultBattlefieldRules,parseBattlefieldCatalog} from '../../../lib/game-engine/src/battlefield-catalog.ts';
const origin=process.env.KO_QA_ORIGIN??'http://127.0.0.1:4177',out=process.env.KO_QA_OUTPUT??'/workspace/outputs/battlefield-management-20261209';await mkdir(out,{recursive:true});
const cards=Array.from({length:5},(_,i)=>({id:`fixture-${i}`,name:`검증 선수 ${i}`,text:'',cardType:'WRESTLER',cost:1,attack:1,health:2,rarity:'NORMAL',status:'PUBLISHED',keywords:[],effectConfig:{},isToken:false,isChampionToken:false,imageUrl:null}));
const champions=Array.from({length:2},(_,i)=>({id:`fixture-champion-${i}`,name:`검증 챔피언 ${i}`,description:'',maxHealth:80,abilityName:'',abilityText:'',abilityCost:1,hasQuest:false,status:'PUBLISHED',imageUrl:null}));
const ids=Array.from({length:25},(_,i)=>cards[i%5].id),deck={id:'fixture-deck',name:'전장 검증 덱',championDefinitionId:champions[0].id,champion:champions[0],cards,cardDefinitionIds:ids,isSelected:true,isValid:true,invalidReasons:[],validationReasons:[],missingCardDefinitionIds:[]};
const ai={...deck,id:'fixture-ai',championDefinitionId:champions[1].id,champion:champions[1],enabled:true,difficulty:'BOSS',displayOrder:1};
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
try{for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1,isMobile:width===390,hasTouch:width===390}),page=await context.newPage(),errors=[],writes=[];
 let saved={revision:0,rules:defaultBattlefieldRules().map(rule=>({...rule,enabled:false}))},failNext=false,conflictNext=false,poolReads=0;
 page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/api/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(request.method()!=='GET')writes.push({path,method:request.method()});
  if(path==='/api/admin/battlefields'){
   if(request.method()==='GET')return route.fulfill({json:saved});
   if(failNext){failNext=false;return route.fulfill({status:503,json:{message:'검증용 저장 실패'}});}
   if(conflictNext){conflictNext=false;saved={...saved,revision:saved.revision+1};return route.fulfill({status:409,json:{message:'다른 곳에서 전장 설정을 수정했습니다.'}});}
   const value=parseBattlefieldCatalog(request.postDataJSON());assert.equal(value.revision,saved.revision);saved={revision:value.revision+1,rules:value.rules};return route.fulfill({json:saved});
  }
  let json={};
  if(path==='/api/battlefields'){poolReads++;json={...saved,rules:saved.rules.filter(rule=>rule.enabled)};}
  else if(path==='/api/auth/me'||path==='/api/admin/session')json={authenticated:true,user:{id:'fixture-admin',nickname:'전장 관리자',role:'ADMIN',isTestAccount:true,currencyBalance:0}};
  else if(path==='/api/server-status'||path==='/api/admin/server-maintenance')json={enabled:false,allowed:true,message:''};
  else if(path==='/api/cards'||path==='/api/admin/cards')json={cards};
  else if(path==='/api/champions'||path==='/api/admin/champions')json={champions};
  else if(path==='/api/decks'||path==='/api/decks/selected')json={decks:[deck]};
  else if(path==='/api/ai-decks')json={decks:[ai],extraCards:[],extraChampions:[]};
  else if(path==='/api/minion-a/cards')json={definitions:[]};
  else if(path==='/api/game-media')json={backgrounds:[],bgms:[]};
  else if(path==='/api/main-content')json={notices:[],background:null,bgm:null};
  else json={cards:[],champions:[],frames:[],labels:{},items:[],loadout:{}};
  await route.fulfill({json});
 });
 await page.goto(origin+'/admin/battlefields',{waitUntil:'domcontentloaded'});
 const root=page.getByTestId('admin-battlefields');await root.getByRole('button',{name:'전장 추가',exact:true}).waitFor();
 await root.getByRole('button',{name:'전장 추가',exact:true}).click();
 await page.getByLabel('전장 이름',{exact:true}).fill('황금의 무대');
 await page.getByLabel('전장 효과 글',{exact:true}).fill('자기 턴 시작에 골드 2를 추가로 얻습니다.');
 assert.equal(await page.getByRole('switch',{name:/추첨에 포함/}).isDisabled(),true);
 assert.match(await root.innerText(),/구현 대기/);
 const save=root.getByRole('button',{name:'전장 설정 저장',exact:true});await save.click();
 await page.getByText('저장했습니다. 새로 시작하는 전장 경기부터 적용됩니다.',{exact:true}).waitFor();
 assert.equal(saved.rules.at(-1).effect,null);assert.equal(saved.rules.at(-1).enabled,false);
 await page.getByTestId('battlefield-effect-preview').scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/editor-pending-${width}.png`});
 // 검토된 문구를 쓰면 기존 구현과 연결된다. 새 수치는 자동으로 실행하지 않는다.
 const known='자기 턴 시작에 카드 1장을 추가로 뽑습니다.';
 await page.getByLabel('전장 효과 글',{exact:true}).fill(known);
 assert.equal(await page.getByRole('switch',{name:/추첨에 포함/}).isDisabled(),false);
 await page.getByRole('switch',{name:/추첨에 포함/}).click();
 await page.getByLabel('추첨 비중',{exact:true}).fill('3');await save.click();
 await page.getByText('저장했습니다. 새로 시작하는 전장 경기부터 적용됩니다.',{exact:true}).waitFor();
 assert.equal(saved.rules.filter(rule=>rule.enabled).length,1);
 await page.getByLabel('전장 효과 글',{exact:true}).fill(known.replace('1장','2장'));
 assert.equal(await page.getByRole('switch',{name:/추첨에 포함/}).isDisabled(),true);
 assert.equal(await page.getByRole('switch',{name:/추첨에 포함/}).getAttribute('aria-checked'),'false');
 await save.click();await page.getByText('저장했습니다. 새로 시작하는 전장 경기부터 적용됩니다.',{exact:true}).waitFor();assert.equal(saved.rules.at(-1).effect,null);
 await page.getByLabel('전장 효과 글',{exact:true}).fill(known);await page.getByRole('switch',{name:/추첨에 포함/}).click();await save.click();
 await page.getByText('저장했습니다. 새로 시작하는 전장 경기부터 적용됩니다.',{exact:true}).waitFor();
 assert.equal(await save.isDisabled(),true);
 await page.getByTestId('battlefield-effect-preview').scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/editor-ready-${width}.png`});
 await page.getByRole('button',{name:'복사해서 추가',exact:true}).click();
 assert.equal(await page.getByRole('switch',{name:/추첨에 포함/}).getAttribute('aria-checked'),'false');
 await page.getByRole('button',{name:'전장 삭제',exact:true}).click();await page.getByRole('alertdialog').locator('.admin-confirm__ok').click();
 // 실패·충돌 시 수정한 글은 남고, 다시 읽기는 공통 확인창을 거친다.
 await page.getByRole('button',{name:'전장 선택: 황금의 무대',exact:true}).click();
 await page.getByLabel('전장 이름',{exact:true}).fill('황금의 무대 수정');failNext=true;await save.click();
 await page.getByText('검증용 저장 실패',{exact:true}).waitFor();assert.equal(await page.getByLabel('전장 이름',{exact:true}).inputValue(),'황금의 무대 수정');
 conflictNext=true;await save.click();await page.getByText('다른 곳에서 전장 설정을 수정했습니다.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'새로 불러오기',exact:true}).click();await page.getByRole('alertdialog').locator('.admin-confirm__ok').click();
 await page.waitForFunction(()=>!document.querySelector('.admin-dirty-status'));
 await page.getByRole('button',{name:'전장 선택: 황금의 무대',exact:true}).click();assert.equal(await page.getByLabel('전장 이름',{exact:true}).inputValue(),'황금의 무대');
 // 새로고침 뒤에도 서버에 저장된 목록과 수치가 복구된다.
 await page.reload();await page.getByRole('button',{name:'전장 선택: 황금의 무대',exact:true}).click();assert.equal(await page.getByLabel('전장 효과 글',{exact:true}).inputValue(),known);
 await page.getByRole('button',{name:'저장된 설정으로 테스트',exact:true}).click();
 await page.getByTestId('battlefield-indicator').waitFor({timeout:30000});assert.ok(poolReads>0);
 await page.getByTestId('match-intro-overlay').waitFor({state:'hidden',timeout:30000});
 const keep=page.getByRole('button',{name:'그대로 시작',exact:true});if(await keep.count())await keep.click();
 // 카드 없이 턴을 넘겨 실제 AI 응답 뒤 3턴 공개를 확인한다.
 for(let step=0;step<2;step++){
  const end=page.locator('.ko-turn-end');await end.waitFor();await page.waitForFunction(()=>{const b=document.querySelector('.ko-turn-end');return b&&!b.disabled;},{},{timeout:30000});
  await end.click();
  // React의 확인 상태 반영과 AI 응답 중 먼저 발생한 쪽을 기다린다.
  await page.waitForFunction(expected=>{const b=document.querySelector('.ko-turn-end'),el=document.querySelector('[data-testid="match-turn-number"]');return b?.getAttribute('aria-label')?.includes('확정')||el?.textContent?.includes('제 '+expected+'턴');},step+2,{timeout:30000});
  if(/확정/.test(await end.getAttribute('aria-label')??''))await end.click();
  try{await page.waitForFunction(expected=>{const el=document.querySelector('[data-testid="match-turn-number"]');return el?.textContent?.includes('제 '+expected+'턴');},step+2,{timeout:30000});}
  catch(error){await page.screenshot({path:`${out}/turn-failure-${width}.png`});console.log(await page.locator('body').innerText());throw error;}
 }
 // 후보를 하나만 켠 경기에서도 새 공개 연출이 끝까지 실행되어야 한다.
 const cinematic=page.locator('.ko-bf-cine');await cinematic.waitFor({state:'visible',timeout:10000});
 await cinematic.waitFor({state:'hidden',timeout:10000});
 await page.getByTestId('battlefield-indicator').click();await page.getByRole('dialog').waitFor();
 assert.match(await page.getByRole('dialog').innerText(),/황금의 무대/);assert.match(await page.getByRole('dialog').innerText(),/카드 1장/);
 await page.screenshot({path:`${out}/saved-rule-in-game-${width}.png`});
 assert.equal(writes.some(write=>write.path!=='/api/admin/battlefields'&&/\/(?:cards|champions|decks|prism|rewards)/.test(write.path)),false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({width,freeTextSavedPending:true,unimplementedCannotEnable:true,textChangeDisables:true,createSaveReload:true,disabledCloneDelete:true,failedSavePreservesDraft:true,versionConflict:true,gameUsesSavedRule:true,revealAtThree:true,errors,productionWrites:false}));
 await context.close();
}}finally{await browser.close();}
