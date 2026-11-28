/** Read-only public baseline comparison. All API requests are fulfilled locally. */
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from '../black-gold-playwright.mjs';
const browser=await chromium.launch({...(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
const cards=JSON.parse(await readFile('artifacts/ko-game/public/tutorial-catalog.json','utf8'));
const art=new Map();for(const c of [...cards.cards,...cards.champions])art.set(c.imageUrl,await readFile('/tmp/ko-landing-art/'+c.id+'.png'));
try{
 const p=await browser.newPage({viewport:{width:740,height:360},ignoreHTTPSErrors:true,reducedMotion:'reduce'});
 await p.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();HTMLMediaElement.prototype.pause=()=>{};localStorage.setItem('ko-match-coach-v1','done');localStorage.setItem('ko-inspect-hint-shown','3');});
 const writes=[];
 await p.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(r.request().method()!=='GET'){writes.push(path);return r.abort();}
  if(art.has(path))return r.fulfill({contentType:'image/png',body:art.get(path)});
  const json=path.endsWith('/auth/me')?{authenticated:false,user:null}:path.endsWith('/server-status')?{enabled:false,allowed:true}:path.endsWith('/cards')?{cards:[]}:path.endsWith('/champions')?{champions:[]}:{};
  return r.fulfill({json});
 });
 await p.goto('https://ko-card-game-vr69.onrender.com/practice',{timeout:60000});
 const version=await p.evaluate(()=>fetch('/version.json').then(r=>r.json()));
 await p.getByTestId('lesson-basics').click();await p.getByRole('button',{name:'직접 해보기',exact:true}).click();
 await p.getByRole('button',{name:'그대로 시작',exact:true}).click();await p.locator('[data-goal="summon"]').waitFor();
 await p.locator('.ko-hand-card').first().click();
 const blocked=await p.locator('.ko-player-board-row .ko-board-slot').first().evaluate(n=>{const r=n.getBoundingClientRect();const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {slot:r.toJSON(),hitElement:top?.className,hitInsideSlot:n.contains(top)};});
 await p.screenshot({path:new URL('./landscape-baseline.png',import.meta.url).pathname});
 await writeFile(new URL('./landscape-baseline.json',import.meta.url),JSON.stringify({version,blocked,writesForwardedToProduction:0,blockedWrites:writes},null,2));console.log(JSON.stringify({revision:version.revision,blocked,writesForwardedToProduction:0}));
}finally{await browser.close();}
