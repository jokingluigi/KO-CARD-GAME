/** 실제 앱의 검색·필터를 검사한다. 모든 API는 테스트 응답이며 저장 요청은 보내지 않는다. */
import {chromium} from '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const origin=process.env.KO_QA_ORIGIN??'http://127.0.0.1:4177';
const out=process.env.KO_QA_OUTPUT??'/workspace/outputs/card-effect-search-20261209';
await mkdir(out,{recursive:true});
const fixture=[
 ['heal-unit','숲의 수호자','등장: 아군 챔피언의 체력을 3 회복합니다.','WRESTLER',2,2,'NORMAL'],
 ['heal-spell','녹색 파동','아군 챔피언의 체력을 2 회복합니다.','TECHNIQUE',1,2,'NORMAL'],
 ['damage','붉은 화살','상대 선수에게 3 데미지를 줍니다.','TECHNIQUE',2,2,'NORMAL'],
 ['name-only','회복사','카드 1장을 뽑습니다.','WRESTLER',1,2,'NORMAL'],
 ['craft','은빛 감시자','아군 선수의 체력을 모두 회복합니다.','WRESTLER',3,0,'EPIC'],
];
const cards=fixture.map(([id,name,text,cardType,cost,quantity,rarity])=>({id,name,text,cardType,cost,quantity,rarity,status:'PUBLISHED',attack:2,health:3,tags:['검증'],keywords:[],effectConfig:{},imageUrl:null,imageDisplayMode:'CONTAIN',imageScale:1,imagePositionX:50,imagePositionY:50,entranceAudioEnabled:false,isToken:false,isChampionToken:false}));
const champion={id:'fixture-champion',name:'검증 챔피언',description:'',maxHealth:20,abilityText:'',abilityCost:1,hasQuest:false,status:'PUBLISHED',imageUrl:null};
const deck={id:'fixture-deck',name:'검색 검증 덱',championDefinitionId:champion.id,champion,cards,cardDefinitionIds:[],isSelected:true,isValid:false,invalidReasons:[],validationReasons:[],missingCardDefinitionIds:[],createdAt:'',updatedAt:''};
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
try{for(const width of [390,1440]){for(const view of ['collection','decks']){
 const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1,isMobile:width===390,hasTouch:width===390});
 const page=await context.newPage(),errors=[],writes=[];page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/api/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(request.method()!=='GET')writes.push({path,method:request.method()});
  let json={};
  if(path==='/api/auth/me')json={authenticated:true,user:{id:'search-fixture',nickname:'검색 검증',role:'USER',isTestAccount:true,currencyBalance:0}};
  else if(path==='/api/server-status')json={enabled:false,allowed:true,message:''};
  else if(path==='/api/main-content')json={notices:[],background:null,bgm:null};
  else if(path==='/api/collection')json={cards:cards.filter(card=>card.quantity>0),craftableCards:cards,champions:[],prismBalance:1000,championPrismBalance:0,championPrismSetting:{configured:false},prismSettings:[{rarity:'NORMAL',configured:true,craftCost:10,disenchantReward:1},{rarity:'EPIC',configured:true,craftCost:20,disenchantReward:1}],isTestAccount:false};
  else if(path==='/api/decks/options')json={cards,champions:[champion],minCardCount:20,maxCardCount:25};
  else if(path==='/api/decks')json={decks:[deck]};
  else if(path==='/api/cards')json={cards};
  else if(path==='/api/champions')json={champions:[champion]};
  else if(path==='/api/player-journal/sync')json={document:{wishes:[],matches:[],removedWishes:[]}};
  else json={cards:[],champions:[],frames:[],labels:{},items:[],loadout:{}};
  await route.fulfill({json});
 });
 await page.goto(origin+'/'+view+(view==='decks'?'?edit=fixture-deck':''),{waitUntil:'domcontentloaded'});
 const search=page.getByTestId('input-card-search');await search.waitFor();
 const selector=view==='collection'?'[data-testid="collection-card-grid"] > article':'[data-testid="grid-card-collection"] > article';
 const expectIds=async expected=>page.waitForFunction(({selector,expected})=>{
  const actual=[...document.querySelectorAll(selector)].map(node=>node.getAttribute('data-motion-key')??node.getAttribute('data-testid')?.replace('card-collection-','')).sort();
  return JSON.stringify(actual)===JSON.stringify([...expected].sort());
 },{selector,expected});
 await expectIds(fixture.map(row=>row[0]));
 await search.fill('없는 문구');await expectIds([]);
 await search.fill('   ');await expectIds(fixture.map(row=>row[0]));
 await search.fill('  회복  ');await expectIds(['heal-unit','heal-spell','name-only','craft']);
 await search.scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/${view}-effect-${width}.png`});
 await search.fill('데미지');await expectIds(['damage']);
 await search.fill('숲의');await expectIds(['heal-unit']);
 await search.fill('회복');
 await page.locator('.kdb-types').getByRole('button',{name:'기술',exact:true}).click();await expectIds(['heal-spell']);
 await page.locator('.kdb-types').getByRole('button',{name:'전체',exact:true}).click();
 await page.getByRole('button',{name:'비용 3',exact:true}).click();await expectIds(['craft']);
 await page.getByRole('button',{name:'비용 3',exact:true}).click();
 const filters=page.locator('details.kdb-morefilter');await filters.locator(':scope > summary').click();
 await page.getByLabel('등급',{exact:true}).selectOption('EPIC');await expectIds(['craft']);
 await page.getByLabel('등급',{exact:true}).selectOption('ALL');
 await page.locator('details.ko-catalog-filter-disclosure > summary').click();
 await page.getByLabel('보유 여부',{exact:true}).selectOption('UNOWNED');await expectIds(['craft']);
 await page.getByLabel('보유 여부',{exact:true}).selectOption('ALL');
 await filters.locator(':scope > summary').click();
 if(view==='collection'){
  await page.getByRole('navigation',{name:'컬렉션 보기'}).getByRole('button',{name:/^제작하기/}).click();
  await expectIds(['heal-unit','heal-spell','name-only','craft']);
  await search.scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/crafting-effect-${width}.png`});
 }
 await page.getByRole('button',{name:'검색어 지우기',exact:true}).click();await expectIds(fixture.map(row=>row[0]));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(writes.filter(item=>/^\/api\/(decks|prism)/.test(item.path)),[]);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({width,view,nameAndEffectSearch:true,craftingIncluded:view==='collection',typeCostRarityOwnershipFilters:true,clearRestoresAll:true,errors,productionWrites:false}));
 await context.close();
}}}finally{await browser.close();}
