import assert from 'node:assert/strict';
import {readFile,writeFile,rm} from 'node:fs/promises';
import {chromium} from '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
const app=new URL('../../../artifacts/ko-game/',import.meta.url),out='/workspace/outputs/rules-popups-20261210';
const catalog=JSON.parse(await readFile(out+'/before-catalog.json','utf8'));
const spell={...catalog.cards.find(c=>c.name==='드래곤 브레스'),id:'qa-tag-spell',name:'검증 주문',isToken:false,isChampionToken:false,rarity:'NORMAL',tags:['검증태그'],status:'PUBLISHED',text:'선택한 상대 선수 카드에게 1 데미지를 줍니다.'};
const unit={...catalog.cards.find(c=>c.name==='조킹루이지'),id:'qa-tag-unit',name:'검증 선수',tags:['검증태그'],status:'PUBLISHED',text:'등장:상대 선수 카드를 파괴합니다.'};
const records=[...catalog.cards,spell,unit];
const html=new URL('qa-popups-20261210.html',app),source=new URL('qa-popups-20261210.tsx',app);
await writeFile(html,'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/qa-popups-20261210.tsx"></script></body></html>');
await writeFile(source,`
import React from 'react';import{createRoot}from'react-dom/client';import{QueryClient,QueryClientProvider}from'@tanstack/react-query';import'./src/index.css';
import{CardRulesText,TagLinks,TagBrowserHost}from'./src/components/card-rules-text';import{CardRenderer}from'./src/components/card-renderer';import{CardDetailDialog}from'./src/components/card-detail-dialog';import{TooltipProvider}from'./src/components/ui/tooltip';
import{RULES_GLOSSARY}from'./src/lib/rules-glossary';import{KEYWORD_LABELS,KEYWORD_DESCRIPTIONS}from'./src/components/alt-inspector-utils';import{setRuntimeCardDefinitions}from'./src/game/cards/test-cards';import{cardRecordToDefinition}from'./src/game/cards/published-cards';import{updateTagLabels}from'./src/lib/tag-labels';
const records=${JSON.stringify(records)};const defs=records.map(cardRecordToDefinition);setRuntimeCardDefinitions(defs.map(c=>c.name==='헌터 에델바이스(본모습)'?{...c,name:'이전 이름',rulesText:'이전 설명'}:c));updateTagLabels({'검증태그':'검증태그'});
window.qa={terms:Object.keys(RULES_GLOSSARY),keywords:Object.entries(KEYWORD_LABELS).filter(([k])=>KEYWORD_DESCRIPTIONS[k]).map(([,label])=>label),actions:0};
function Probe(){const[detail,setDetail]=React.useState(false);return <main className="min-h-screen bg-neutral-950 p-4 text-white" style={{fontFamily:'Arial,sans-serif'}}><h1 className="text-xl">카드 설명·참조 검증</h1><div onClick={()=>window.qa.actions++}>
{Object.keys(RULES_GLOSSARY).map(term=><p className="my-4 text-base" data-term={term} key={term}><CardRulesText text={term}/></p>)}
{window.qa.keywords.map(term=><p className="my-4" data-keyword={term} key={term}><CardRulesText text={term}/></p>)}
<p data-testid="excluded"><CardRulesText text="부활 손패로 가져오기 생성 드로우 현재 체력 최대 체력 토큰 챔피언 토큰"/></p>
<p data-testid="reference"><CardRulesText text="'헌터 에델바이스(본모습)'을 확인합니다."/></p>
<p data-testid="missing-reference"><CardRulesText text="'없는 헌터 에델바이스(본모습)'을 확인합니다."/></p>
<p data-testid="inline-tag"><CardRulesText text="'검증태그' 태그"/></p>
<p data-testid="absorb"><CardRulesText sourceDefinitionId="ec5e966c-15ac-4d03-96f8-99014365c47a" text="턴 종료:아군 실험체를 흡수합니다."/></p>
<p data-testid="crystal"><CardRulesText sourceDefinitionId="f954e9f9-8fbe-452b-9ec3-1718e52dae0c" text="아군 발테리우스가 어디에 있든 강화합니다."/></p>
<p data-testid="numeric"><CardRulesText text="아머(1), 아머(3), '회피(2)', 카운트다운(4)"/></p>
<p data-testid="custom"><CardRulesText text={"등장:'파괴의 사자'로 임명합니다.\\n파괴의 사자:상대 선수를 리타이어 대신 파괴합니다."}/></p>
<div data-testid="card" style={{width:280}}><CardRenderer name="검증 카드" cost={1} attack={2} health={3} rulesText="핀폴:상대 선수를 파괴합니다." size="detail" onClick={()=>window.qa.actions++}/></div>
</div><TagLinks tags={['검증태그']}/><TagBrowserHost/><button data-testid="outer" className="my-4 min-h-12 border p-3" onClick={()=>setDetail(true)}>실제 상세 팝업</button><CardDetailDialog open={detail} onOpenChange={setDetail} card={{...records.find(c=>c.id==='ec5e966c-15ac-4d03-96f8-99014365c47a'),imageUrl:null}}/></main>}
createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient()}><TooltipProvider><Probe/></TooltipProvider></QueryClientProvider>);
`);
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
try{for(const mobile of [true,false]){
 const width=mobile?390:1440,c=await browser.newContext({viewport:{width,height:mobile?844:900},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile}),page=await c.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await c.route('**/api/**',r=>r.fulfill({json:r.request().url().includes('/card-tags')?{labels:{'검증태그':'검증태그'}}:r.request().url().match(/\/cards(?:\?|$)/)?{cards:records}:{frames:[],items:[]}}));
 await page.goto('http://127.0.0.1:4177/qa-popups-20261210.html');
 const act=async locator=>mobile?locator.tap():locator.click(),dialogs=page.locator('[data-card-rules-dialog]');
 const close=async()=>{const target=dialogs.nth(await dialogs.count()-1);await act(target.getByRole('button',{name:'닫기',exact:true}).first());await target.waitFor({state:'detached'});};
 const inside=async()=>{const r=await dialogs.last().boundingBox();assert.ok(r&&r.x>=0&&r.y>=0&&r.x+r.width<=width+1&&r.y+r.height<=(mobile?844:900)+1);};
 const terms=await page.evaluate(()=>window.qa.terms);
 for(const term of terms){await act(page.locator('[data-term]').filter({has:page.getByRole('button',{name:term+' 정보 보기',exact:true})}).getByRole('button',{name:term+' 정보 보기',exact:true}));await dialogs.last().waitFor();await inside();if(['파괴','텍스트 복제','완전히 무작위'].includes(term)){if(term==='파괴')assert.match(await dialogs.last().innerText(),/묘지로 보내지 않고/);if(term==='텍스트 복제')assert.match(await dialogs.last().innerText(),/즉시 한 번/);if(term==='완전히 무작위')assert.match(await dialogs.last().innerText(),/미공개 카드·챔피언과 토큰·전용 챔피언까지 포함해 무작위로 선택합니다\./);await page.waitForFunction(()=>[...document.querySelectorAll('[role="dialog"][data-state="open"]')].every(d=>Number(getComputedStyle(d).opacity)>=0.99));await page.screenshot({path:out+'/'+term.replaceAll(' ','-')+'-'+width+'.png'});}await close();}
 for(const term of await page.evaluate(()=>window.qa.keywords)){await act(page.locator('[data-keyword]').filter({has:page.getByRole('button',{name:term+' 정보 보기',exact:true})}).getByRole('button',{name:term+' 정보 보기',exact:true}));await dialogs.last().waitFor();await inside();await close();}
 assert.equal(await page.getByTestId('excluded').getByRole('button').count(),0);assert.equal(await page.getByTestId('missing-reference').getByRole('button').count(),0);
 await act(page.getByTestId('reference').getByRole('button',{name:'헌터 에델바이스(본모습) 정보 보기',exact:true}));assert.equal(await dialogs.last().getByRole('heading').innerText(),'헌터 에델바이스(본모습)');assert.match(await dialogs.last().innerText(),/리타이어/);await page.waitForFunction(()=>[...document.querySelectorAll('[role="dialog"][data-state="open"]')].every(d=>Number(getComputedStyle(d).opacity)>=0.99));await page.screenshot({path:out+'/card-reference-'+width+'.png'});
 await act(dialogs.last().getByRole('button',{name:'리타이어 정보 보기',exact:true}));assert.equal(await dialogs.count(),2);await close();assert.equal(await dialogs.count(),1);await close();
 await act(page.getByTestId('inline-tag').getByRole('button'));assert.match(await dialogs.last().innerText(),/검증 선수/);assert.match(await dialogs.last().innerText(),/검증 주문/);await act(dialogs.last().getByRole('button',{name:'검증 주문',exact:true}));assert.equal(await dialogs.last().getByRole('heading').innerText(),'검증 주문');await close();
 await act(page.getByRole('button',{name:'검증태그',exact:true}));const tags=page.locator('[data-tag-browser-dialog]');await tags.waitFor();assert.match(await tags.innerText(),/검증 주문/);await page.waitForFunction(()=>[...document.querySelectorAll('[role="dialog"][data-state="open"]')].every(d=>Number(getComputedStyle(d).opacity)>=0.99));await page.screenshot({path:out+'/tag-'+width+'.png'});await act(tags.getByRole('button').filter({hasText:'검증 선수'}));await act(tags.getByRole('button',{name:'파괴 정보 보기',exact:true}));await inside();await close();assert.equal(await tags.count(),1);await act(tags.getByRole('button',{name:'닫기',exact:true}).first());
 for(const [section,term,expected]of [['absorb','흡수',/퇴장 효과를 처리한 뒤/],['crystal','어디에 있든',/덱·손패·필드/]]){await act(page.getByTestId(section).getByRole('button',{name:(section==='absorb'?'흡수':term)+' 정보 보기',exact:true}));assert.match(await dialogs.last().innerText(),expected);await close();}
 const numeric=page.getByTestId('numeric');for(const [index,expected]of [[0,/1 줄입니다/],[1,/3 줄입니다/],[2,/2회/],[3,/카운트다운: 4/]]){await act(numeric.getByRole('button').nth(index));assert.match(await dialogs.last().innerText(),expected);await close();}
 await act(page.getByTestId('custom').getByRole('button',{name:'파괴의 사자 정보 보기',exact:true}));assert.match(await dialogs.last().innerText(),/리타이어 대신 파괴/);await close();
 await act(page.getByTestId('card').getByRole('button',{name:'핀폴 정보 보기',exact:true}));await dialogs.last().waitFor();await close();assert.equal(await page.evaluate(()=>window.qa.actions),0);
 await act(page.getByTestId('outer'));const outer=page.getByRole('dialog',{name:'프로젝트 P(탈피)',exact:true});await outer.waitFor();await act(outer.getByRole('button',{name:'흡수 정보 보기',exact:true}).last());assert.match(await dialogs.last().innerText(),/남은 체력/);await close();assert.equal(await outer.count(),1);await page.keyboard.press('Escape');
 if(mobile){await page.locator('[data-term="파괴"]').getByRole('button').dispatchEvent('pointerdown',{pointerType:'touch',clientX:30,clientY:70});await dialogs.last().waitFor();await close();}
 if(!mobile){const trigger=page.locator('[data-term="파괴"]').getByRole('button');for(const key of ['Enter','Space']){await trigger.focus();await trigger.press(key);await dialogs.last().waitFor();await page.keyboard.press('Escape');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='파괴 정보 보기');}}
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({width,glossary:terms.length,keywords:await page.evaluate(()=>window.qa.keywords.length),excludedTerms:true,latestFullCardName:true,quotedUnknownAtomic:true,tagWrestlersAndSpells:true,nestedDialogs:true,cardContext:true,numericPerOccurrence:true,parentActions:await page.evaluate(()=>window.qa.actions),errors}));await c.close();
}}finally{await browser.close();await Promise.all([rm(html,{force:true}),rm(source,{force:true})]);}
