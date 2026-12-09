/** 실제 앱의 카드 편집기를 사용하되 파일 저장과 모든 API는 격리된 응답으로 대체한다. */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
const origin=process.env.KO_QA_ORIGIN??'http://127.0.0.1:4177',out='/workspace/outputs/card-image-autosave-20261209';await mkdir(out,{recursive:true});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS1EAAAAASUVORK5CYII=','base64');
const imageFile={name:'card.png',mimeType:'image/png',buffer:png};
const original={id:'image-test',name:'그림 저장 검증 카드',cardType:'WRESTLER',rarity:'NORMAL',cost:2,attack:2,health:3,text:'',lore:'',keywords:[],tags:[],isToken:false,isChampionToken:false,isStarterGrant:false,effectId:null,effectConfig:{},status:'DISABLED',version:1,createdAt:'2026-12-09T00:00:00Z',updatedAt:'2026-12-09T00:00:00Z',imageAssetId:null,imageUrl:null,imageDisplayMode:'COVER',imageScale:1.2,imagePositionX:40,imagePositionY:60,entranceAudioAssetId:null,entranceAudioUrl:null,entranceAudioVolume:100,entranceAudioEnabled:false,summonLine:null,retireLine:null,destroyLine:null};
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
try{for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1,isMobile:width===390,hasTouch:width===390}),page=await context.newPage();
 let stored={...original,...(width===1440?{cardType:'TECHNIQUE',attack:0,health:0}:{})},upload=0,fullSaves=0,imageSaves=0,fail=false,conflict=false,hold=false,release;
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(path.startsWith('/api/storage/'))return route.fulfill({contentType:'image/png',body:png});
  if(path==='/api/admin/cards/images/upload-url'){upload++;return route.fulfill({json:{uploadURL:origin+'/api/qa-upload/'+upload,objectPath:'/objects/uploads/card-images/test-'+upload+'.png',contentType:'image/png'}});}
  if(path.startsWith('/api/qa-upload/'))return route.fulfill({status:200,body:''});
  if(path==='/api/admin/cards/images/complete'){const {objectPath}=req.postDataJSON();return route.fulfill({json:{imageAssetId:objectPath,imageUrl:'/api/storage'+objectPath,imageUploadToken:'verified'}});}
  if(path==='/api/admin/cards/images/discard')return route.fulfill({json:{ok:true}});
  if(path==='/api/admin/cards/image-test/image'){
   imageSaves++;const body=req.postDataJSON();assert.deepEqual(Object.keys(body).sort(),['version','imageAssetId','imageUploadToken'].sort());
   if(hold)await new Promise(resolve=>{release=resolve;});
   if(fail){fail=false;return route.fulfill({status:503,json:{message:'검증용 이미지 저장 실패'}});}
   if(conflict){conflict=false;return route.fulfill({status:409,json:{message:'검증용 카드 수정 충돌'}});}
   assert.equal(body.version,stored.version);stored={...stored,version:stored.version+1,imageAssetId:body.imageAssetId,imageUrl:'/api/storage'+body.imageAssetId};return route.fulfill({json:{card:stored}});
  }
  if(path==='/api/admin/cards/image-test'&&req.method()==='PATCH'){fullSaves++;stored={...stored,...req.postDataJSON(),status:stored.status,version:stored.version+1};return route.fulfill({json:{card:stored}});}
  let json={};
  if(path==='/api/auth/me'||path==='/api/admin/session')json={authenticated:true,user:{id:'fixture-admin',nickname:'검증 관리자',role:'ADMIN',isTestAccount:true}};
  else if(path==='/api/admin/cards'||path==='/api/cards')json={cards:[stored]};
  else if(path==='/api/server-status'||path==='/api/admin/server-maintenance')json={enabled:false,allowed:true,message:''};
  else if(path==='/api/admin/draft/card-selection')json={excludedCardIds:[]};
  else json={cards:[],champions:[],frames:[],labels:{},items:[]};
  await route.fulfill({json});
 });
 await page.goto(origin+'/admin/cards?card=image-test');await page.locator('.kst-image input').waitFor();
 // 기본 편집의 기존 자동 저장도 유지된다.
 await page.locator('.kst-image input').setInputFiles(imageFile);
 await page.locator('.kst-save[data-kind="saved"]').waitFor();assert.equal(fullSaves,1);assert.equal(stored.status,'DISABLED');assert.equal(stored.imageScale,1.2);
 const openImage=async()=>{await page.getByRole('button',{name:/^이미지 그림 파일 자동 저장$/}).click();await page.getByTestId('input-card-image-file').waitFor({state:'attached'});};
 await openImage();
 const input=page.getByTestId('input-card-image-file'),saved=page.getByTestId('card-image-save-status');
 await input.setInputFiles(imageFile);await saved.waitFor();assert.match(await saved.innerText(),/자동 저장/);assert.equal(imageSaves,1);assert.equal(fullSaves,1);
 await page.waitForFunction(()=>document.querySelector('.admin-workbench-status')?.dataset.status==='saved');
 assert.equal(await page.locator('.admin-dirty-status').count(),0);
 await saved.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/saved-'+width+'.png'});
 // 저장 버튼을 누르지 않고 기본 탭으로 돌아와도 확인창이 없고 저장된 그림이 유지된다.
 await page.getByRole('button',{name:/^기본/}).click();assert.equal(await page.getByRole('alertdialog').count(),0);
 await page.locator('.kst-image input').waitFor();const confirmed=stored.imageAssetId;
 await page.reload();await page.locator('.kst-list li button').filter({hasText:original.name}).click();await openImage();assert.equal(stored.imageAssetId,confirmed);
 // 저장 중 다시 선택하거나 닫기 불가. 효과 입력은 이미지 저장으로 전송되지 않는다.
 await page.getByRole('button',{name:/^효과 및 조건/}).click();await page.getByTestId('input-card-text').fill('아직 저장하지 않은 효과 글');await page.getByRole('button',{name:/^이미지 그림 파일 자동 저장$/}).click();
 hold=true;await input.setInputFiles(imageFile);await page.waitForFunction(()=>document.querySelector('[data-testid="input-card-image-file"]')?.disabled);
 while(!release)await page.waitForTimeout(20);assert.equal(await input.isDisabled(),true);release();hold=false;release=undefined;
 await saved.waitFor();assert.equal(stored.text,'');assert.equal(fullSaves,1);
 await page.getByRole('button',{name:/^효과 및 조건/}).click();assert.equal(await page.getByTestId('input-card-text').inputValue(),'아직 저장하지 않은 효과 글');
 await page.getByRole('button',{name:/^이미지 그림 파일 자동 저장$/}).click();
 // 실패와 충돌은 성공으로 표시되지 않으며 미리보기·재시도를 유지한다.
 fail=true;const prior=stored.imageAssetId;await input.setInputFiles(imageFile);await page.getByText(/검증용 이미지 저장 실패/).first().waitFor();assert.equal(stored.imageAssetId,prior);assert.equal(await saved.count(),0);
 await page.getByRole('button',{name:'이미지 다시 업로드',exact:true}).click();await saved.waitFor();assert.notEqual(stored.imageAssetId,prior);
 conflict=true;await input.setInputFiles(imageFile);await page.getByText(/검증용 카드 수정 충돌/).first().waitFor();assert.equal(await saved.count(),0);
 assert.equal(stored.status,'DISABLED');assert.equal(stored.cost,2);assert.deepEqual(stored.effectConfig,{});assert.equal(stored.imageScale,1.2);assert.deepEqual(errors,[]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 console.log(JSON.stringify({width,basicAutosave:true,detailedAutosave:true,reloadPersists:true,unrelatedDraftPreserved:true,failedSaveAndConflict:true,noFalseDirtyWarning:true,errors,productionWrites:false}));await context.close();
}}finally{await browser.close();}
