// 실제 Home 화면을 눌러 진행하는 회귀 검사. 계정·보상은 메모리에서만 모의한다.
import {chromium} from './black-gold-playwright.mjs';
import {replayTutorial} from '../../artifacts/api-server/src/lib/tutorial-replay.ts';
import {TUTORIAL_CATALOG,LESSONS} from '../../lib/game-engine/src/tutorial.ts';
import fs from 'node:fs/promises';import assert from 'node:assert/strict';
const out=process.env.TUTORIAL_OUT??'qa-results/tutorial-flow-20261219',origin=process.env.TUTORIAL_ORIGIN??'http://127.0.0.1:5192',tag=process.env.TUTORIAL_TAG??'regression',registered=process.env.TUTORIAL_ACCOUNT==='registered',chain=process.env.TUTORIAL_CHAIN!=='0';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']}),results=[];
try{for(const width of(process.env.TUTORIAL_WIDTHS??'390,1440').split(',').map(Number)){
 const touch=process.env.TUTORIAL_TOUCH==='1'||width===390;
 const claimed=new Set(),claims=[];const status=()=>({ready:true,normalPack:{id:'qa-normal',name:'노멀팩'},championPack:{id:'qa-champion',name:'확정 챔피언팩'},lessons:LESSONS.map(l=>({id:l.id,title:l.title,claimed:claimed.has(l.id)})),allClaimed:claimed.size===LESSONS.length,message:null});
 const c=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height:Number(process.env.TUTORIAL_HEIGHT??(width===390?844:900))},deviceScaleFactor:touch?2:1,isMobile:touch,hasTouch:touch,reducedMotion:process.env.TUTORIAL_MOTION??'reduce'}),p=await c.newPage(),errors=[];p.setDefaultTimeout(12000);
 await c.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;if(registered&&path==='/api/auth/me')return route.fulfill({json:{authenticated:true,user:{id:'qa-tutorial',nickname:'튜토리얼 검사',role:'USER',currency:0,currencyBalance:0,prismBalance:0,championPrismBalance:0}}});if(registered&&path==='/api/tutorial/status')return route.fulfill({json:status()});if(registered&&path==='/api/tutorial/claim'){const proof=replayTutorial(route.request().postDataJSON(),TUTORIAL_CATALOG);claims.push(proof.lessonId);claimed.add(proof.lessonId);return route.fulfill({json:{status:status()}});}if(route.request().method()!=='GET')return route.fulfill({status:204});if(origin.startsWith('http://127.0.0.1')){const path=new URL(route.request().url()).pathname;const r=await fetch('https://ko-card-game-vr69.onrender.com'+path,{signal:AbortSignal.timeout(60000)});return route.fulfill({status:r.status,body:Buffer.from(await r.arrayBuffer()),contentType:r.headers.get('content-type')??'application/json'});}return route.continue();});p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();localStorage.setItem('ko-controls-hint-v1','done');localStorage.setItem('ko-match-coach-v1','done');});
 const goal=p.getByTestId('tutorial-current-goal');const idle=()=>p.locator('[data-testid="tutorial-current-goal"][data-busy="false"]').waitFor();
 async function hand(){for(let i=0;i<3;i++){await p.locator('.ko-hand-card').first().click();await p.waitForTimeout(180);if(await p.locator('.ko-hand-card--selected').count())return;}throw Error('손패가 선택되지 않음');}
 async function drag(){const source=await p.locator('.ko-hand-card').first().boundingBox(),target=await p.locator('.ko-player-board-row .ko-board-slot').first().boundingBox();assert.ok(source&&target);const a={x:source.x+source.width*.5,y:source.y+source.height*.45},z={x:target.x+target.width*.5,y:target.y+target.height*.5};if(touch){const cd=await c.newCDPSession(p);await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});for(let i=1;i<=12;i++){await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x+(z.x-a.x)*i/12,y:a.y+(z.y-a.y)*i/12}]});await p.waitForTimeout(16);}await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cd.detach();}else{await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(z.x,z.y,{steps:12});await p.mouse.up();}}
 async function end(){await p.locator('.ko-turn-end').click();await p.waitForTimeout(150);const confirm=p.getByRole('button',{name:'남은 행동이 있지만 턴 종료 확정'});if(await confirm.count())await confirm.click();}
 async function hit(slot,target){await p.locator('.ko-player-board-row .ko-board-slot').nth(slot).click();await p.waitForTimeout(150);if(target==='champion')await p.getByRole('button',{name:'상대 챔피언 대상',exact:true}).click();else await p.locator('.ko-opponent-board-row .ko-board-slot').nth(target).click();}
 let nextReady=false;for(const id of LESSONS.map(l=>l.id).filter(id=>!process.env.TUTORIAL_LESSONS||process.env.TUTORIAL_LESSONS.split(',').includes(id))){
  const steps=[];try{
   if(!nextReady){await p.goto(origin+(registered?'/tutorial':'/practice'),{waitUntil:'domcontentloaded',timeout:60000});await p.getByTestId('lesson-'+id).waitFor({timeout:60000});await p.getByTestId('lesson-'+id).click();}nextReady=false;await p.getByTestId('tutorial-start').click();
   for(let i=0;i<12;i++){
    if(await p.getByTestId('tutorial-next').isVisible())break;await idle();const key=await goal.getAttribute('data-goal');steps.push(key);
    switch(key){
     case'mulligan':await p.getByRole('button',{name:'그대로 시작',exact:true}).click();break;
     case'summon':case'rushsummon':case'positionright':if(key==='summon'&&process.env.TUTORIAL_DRAG==='1'){await drag();break;}await hand();await p.locator('.ko-player-board-row .ko-board-slot').nth(key==='positionright'?3:0).click();break;
     case'turn':case'combatturn':await end();break;
     case'combatattack':case'combatretire':await hit(0,0);break;
     case'tauntguard':await hit(0,1);break;
     case'finish':case'rushattack':await hit(0,'champion');break;
     case'tauntfinish':await hit(1,'champion');break;
     case'positionfinish':await hit(3,'champion');break;
     case'cancel':case'spell':await hand();await p.getByRole('button',{name:'사용',exact:true}).click();if(key==='cancel')await p.getByRole('button',{name:/^(사용|선택) 취소$/,exact:true}).click();else await p.locator('.ko-opponent-board-row .ko-board-slot').first().click();break;
     case'active':await p.getByRole('button',{name:'액티브',exact:true}).click();break;
     case'ability':await p.locator('.ko-champion-ability').click();break;
     case'finisher':await hand();await p.getByRole('button',{name:'사용',exact:true}).click();break;
     default:throw Error('알 수 없는 단계 '+key);
    }
    if(['finish','rushattack','tauntfinish','positionfinish','combatretire','active','finisher','spell'].includes(key)){await p.getByTestId('tutorial-next').waitFor({timeout:20000});break;}
    await p.waitForTimeout(700);
   }
   assert.ok(await p.getByTestId('tutorial-next').isVisible(),'완료 창 미표시');await p.screenshot({path:out+'/'+tag+'-'+id+'-'+width+'-complete.png'});results.push({width,id,success:true,steps});console.log(JSON.stringify(results.at(-1)));if(chain&&id!=='position'){await p.getByTestId('tutorial-next').click();nextReady=true;}else if(registered){await p.getByText(/노멀팩 보상 8\/8 수령/).waitFor();assert.equal(claimed.size,8);assert.equal(claims.length,8);await p.screenshot({path:out+'/'+tag+'-rewards-'+width+'.png'});}
  }catch(e){await p.screenshot({path:out+'/'+tag+'-'+id+'-'+width+'-failure.png',fullPage:true});await fs.writeFile(out+'/'+tag+'-'+id+'-'+width+'-failure.json',JSON.stringify({error:String(e),steps,body:await p.locator('body').innerText(),errors},null,2));results.push({width,id,success:false,error:String(e),steps});console.log(JSON.stringify(results.at(-1)));}
 }
 assert.deepEqual(errors,[]);await p.goto(origin+(registered?'/tutorial':'/practice'));await p.getByTestId('lesson-basics').waitFor();await p.screenshot({path:out+'/'+tag+'-progress-'+width+'.png',fullPage:true});await c.close();
}await fs.writeFile(out+'/'+tag+'-results.json',JSON.stringify(results,null,2));assert.ok(results.every(r=>r.success),'실습 진행 실패: '+results.filter(r=>!r.success).map(r=>r.id+'@'+r.width).join(', '));}finally{await browser.close();}
