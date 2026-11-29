import assert from 'node:assert/strict';
import{writeFile}from'node:fs/promises';
import{chromium}from'../black-gold-playwright.mjs';
const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:844}});const errors=[],requests=[],writes=[];
p.on('pageerror',e=>errors.push(e.message));
await p.route('**/api/**',async r=>{const q=r.request();requests.push(q.url());if(q.method()!=='GET'){writes.push(q.url());return r.abort();}if(q.url().includes('/api/draft')){const x=await p.evaluate(()=>window.__draftQa);return r.fulfill({json:q.url().includes('/sessions/')?x.view:x.settings});}return r.fulfill({json:{}});});
try{
 await p.goto('http://127.0.0.1:5193/qa/playtest-draft.html');
 await p.getByRole('heading',{name:'승리 · 11턴',exact:true}).waitFor();
 const next=p.getByRole('button',{name:'새 드래프트',exact:true}).first();
 const order=await next.evaluate(n=>Boolean(n.compareDocumentPosition([...document.querySelectorAll('h3')].find(x=>x.textContent.includes('상대 드래프트 덱')))&Node.DOCUMENT_POSITION_FOLLOWING));assert.equal(order,true);
 await p.screenshot({path:new URL('./browser/draft-finished-390.png',import.meta.url).pathname,fullPage:true});
 await next.click();await p.getByRole('button',{name:'AI 드래프트 시작',exact:true}).waitFor();assert.equal(new URL(p.url()).searchParams.get('new'),'1');
 const before=requests.filter(u=>u.includes('/sessions/')).length;
 await p.goto('http://127.0.0.1:5193/qa/playtest-draft.html?new=1');await p.getByRole('button',{name:'AI 드래프트 시작',exact:true}).waitFor();assert.equal(requests.filter(u=>u.includes('/sessions/')).length,before);
 await p.screenshot({path:new URL('./browser/draft-new-390.png',import.meta.url).pathname});assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
 await writeFile(new URL('./browser/draft-results.json',import.meta.url),JSON.stringify({rawTurns:22,displayTurns:11,newButtonBeforeDeck:true,newEntryIgnoresFinishedSession:true,errors,writes},null,2));console.log('PASS draft result and new draft route');
}finally{await b.close();}
