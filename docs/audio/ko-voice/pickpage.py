"""듣고 고르는 페이지를 만든다: pickpage.py auditions.json 후보폴더 나올폴더(새 폴더) [전체 대사.json]
전체 대사.json: [{name, note, lines:[{slot, line, files:[소리 경로 A, B]}]}] — 캐릭터마다 접었다 펴고, 대사마다 A·B 듣기와 '별로' 표시"""
import json, os, shutil, sys

spec, cast, out, *full = sys.argv[1:]
os.makedirs(out)
L = json.load(open(cast + '/list.json'))
D = [dict(name=w['name'], line=w['line'], tone=w['tone'], files=L[w['slug']], fresh=w.get('fresh', ''), ask=w.get('ask', ''), pic=os.path.basename(w['pic']) if w.get('pic') else '') for w in json.load(open(spec)) if w['slug'] in L]
for w in json.load(open(spec)):
    if w.get('pic') and w['slug'] in L: shutil.copy(w['pic'], out)
for d in D:
    for f in d['files']: shutil.copy(f'{cast}/{f}', out)
FULL = json.load(open(full[0])) if full else []
for i, w in enumerate(FULL):
    for j, l in enumerate(w['lines']):
        names = [f"{i}-{j}{'ab'[k]}.mp3" for k in range(len(l['files']))]
        for f, name in zip(l['files'], names): shutil.copy(f, f'{out}/{name}')
        l['files'] = names
HEAD = '''<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>캐릭터 목소리 듣고 고르기</title>
<meta name="claude:search" content="KO CARD GAME 캐릭터들의 목소리를 듣고 고르는 페이지. 위쪽은 새 목소리 후보를 번호로 고르는 곳, 아래쪽은 캐릭터마다 펼쳐서 전체 대사를 듣는 곳이다. 고른 것과 별로라고 표시한 것이 아래에 모여 한 번에 복사할 수 있다. 검정 바탕에 금색 글씨.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{color-scheme:dark;--bg:#0d0b08;--ink:#f3ebd9;--dim:#b3a78e;--gold:#dcb563;--line:#3a2f1a}
*{box-sizing:border-box;min-width:0}
html{background:var(--bg)}
body{color-scheme:dark;margin:0 auto;max-width:680px;padding:20px 16px 190px;background:var(--bg);color:var(--ink);font:16px/1.5 "Noto Sans KR",system-ui,sans-serif;word-break:keep-all}
h1{margin:0 0 6px;font-size:27px;line-height:1.2;color:var(--gold)}
h2{margin:0;font-size:21px;color:var(--gold)}
p{margin:4px 0}
section{border-top:1px solid var(--line);padding:18px 0 20px}
.new{display:inline-block;vertical-align:3px;padding:1px 9px;border-radius:99px;background:var(--gold);color:#171006;font-size:13px;font-weight:700}
.tone{color:var(--dim);font-size:14px}
.ask{color:#ffcf8a;font-size:14px}
.who{display:flex;gap:14px;align-items:flex-start}
.who img{flex:none;width:76px;height:95px;object-fit:cover;object-position:50% 0;border-radius:8px;border:1px solid #5b4a28;background:#000}
.row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px}
button{font:inherit;color:inherit;border-radius:10px;border:1px solid #5b4a28;background:#1a1510;min-height:44px;cursor:pointer}
button:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.play{min-height:60px;font-size:20px;font-weight:700}
.play.on{background:var(--gold);color:#171006;border-color:var(--gold)}
h3{margin:34px 0 4px;font-size:22px;color:var(--ink)}
details{border-top:1px solid var(--line)}
summary{padding:16px 0;font-size:20px;font-weight:700;color:var(--gold);cursor:pointer;list-style-position:inside}
summary small{display:block;color:var(--dim);font-size:14px;font-weight:400}
.line{padding:10px 0 14px;border-top:1px dashed var(--line)}
.line b{color:var(--dim);font-size:14px;font-weight:400}
.mood{color:#ffcf8a;font-size:14px}
.three{display:grid;grid-template-columns:1fr 1fr .8fr;gap:8px;margin-top:8px}
.three .play{min-height:48px;font-size:18px}
.bad{font-size:14px;color:var(--dim)}
.bad.on{background:#4a1c14;color:#ffc3ac;border-color:#c0563c;font-weight:700}
.pick{font-size:14px;color:var(--dim)}
.pick.on{background:#3b2d12;color:var(--gold);border-color:var(--gold);font-weight:700}
#bar{position:fixed;inset:auto 0 0;background:#17120b;border-top:1px solid #6b5527;padding:12px 16px 14px}
#bar>div{max-width:648px;margin:auto}
#list{white-space:pre-line;font-size:14px;max-height:66px;overflow:auto}
#copy{width:100%;margin-top:8px;background:var(--gold);color:#171006;font-weight:700;border:0}
#copy:disabled{opacity:.4}
#msg{color:#ffb38a;font-size:14px}
</style></head><body>
<h1>캐릭터 목소리 듣고 고르기</h1>
<p>▶ 를 누르면 소리가 납니다. 이상하게 들리는 대사는 "별로"를 눌러 주세요. 누른 것은 아래에 모이니, 다 들으시고 복사해서 채팅에 붙여 주시면 됩니다.</p>
<p id="msg" role="status"></p>
<main id="all"></main>
<div id="bar"><div><div id="list">아직 누른 것이 없습니다.</div><button id="copy" disabled>누른 것 복사하기</button></div></div>
<script>{
const [DATA,FULL]='''
TAIL = ''';
const $=id=>document.getElementById(id),esc=s=>s.replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const row=(c,i,cls,word)=>c.files.map((f,n)=>`<button class="${cls}" id="${cls[1]}${i}-${n}" data-i="${i}" data-n="${n}" aria-label="${esc(c.name)} ${n+1}번 ${word}">${cls==='play'?'▶ '+(n+1):'선택'}</button>`).join('');
const part=(title,want,say='이름을 누르면 펼쳐집니다. "말투 다시"는 더 빠르고 편하게 다시 녹음한 대사입니다.',open='')=>{const L=FULL.map((w,i)=>[w,i]).filter(x=>want(x[0])).sort((a,b)=>(b[0].top||0)-(a[0].top||0));return L.length?`<h3>${title}</h3><p class="tone">${say}</p>`+L.map(([w,i])=>`<details ${open}><summary>${esc(w.name)}${w.fresh?` <span class="new">${esc(w.fresh)}</span>`:''}<small>${esc(w.note)}</small></summary>${w.lines.map((l,j)=>`<div class="line"><b>${esc(l.slot)}</b><p>${esc(l.line)}</p>${l.mood?`<p class="mood">속마음: ${esc(l.mood)}</p>`:''}<div class="three">${l.files.map((f,n)=>`<button class="play" data-f="${f}" aria-label="${esc(w.name)} ${esc(l.slot)} ${'AB'[n]} 듣기">▶ ${'AB'[n]}</button>`).join('')}${l.files.length<2?'<span></span>':''}<button class="bad" data-w="${i}" data-l="${j}">별로</button></div></div>`).join('')}</details>`).join(''):''};
$('all').innerHTML=part('말투를 고쳐 본 것',w=>w.cmp,'A가 고치기 전이고 B가 고친 뒤입니다. 번갈아 들어 보세요.','open')+(DATA.length?`<h3>목소리를 골라 주실 캐릭터 ${DATA.length}명</h3><p class="tone">번호마다 다른 목소리입니다. 마음에 드는 번호의 "선택"을 눌러 주세요.</p>`:'')+DATA.map((c,i)=>`<section><div class="who">${c.pic?`<img src="${c.pic}" alt="" width="76" height="95">`:''}<div><h2>${esc(c.name)}${c.fresh?` <span class="new">${esc(c.fresh)}</span>`:''}</h2><p>${esc(c.line)}</p><p class="tone">말투: ${esc(c.tone)}</p>${c.ask?`<p class="ask">${esc(c.ask)}</p>`:''}</div></div><div class="row" style="grid-template-columns:repeat(${c.files.length},minmax(0,1fr))">${row(c,i,'play','듣기')}${row(c,i,'pick','선택')}</div></section>`).join('')+part('새로 만든 대사',w=>w.fresh,'이름을 누르면 펼쳐집니다. "말투 다시"는 더 빠르고 편하게 다시 녹음한 대사입니다. "속마음"은 그 대사에 제가 정한 감정입니다.')+part('지난번에 들려드린 대사',w=>!w.fresh&&!w.cmp);
let bads={};try{bads=JSON.parse(localStorage.getItem('ko-voice-bads-5')||'{}')}catch{}
let picks={};try{picks=JSON.parse(localStorage.getItem('ko-voice-picks-10')||'{}')}catch{}
const text=()=>[DATA.flatMap((c,i)=>i in picks?[`${c.name} ${picks[i]+1}번`]:[]).join(', '),FULL.flatMap((w,i)=>{const b=w.lines.filter((l,j)=>bads[i+'-'+j]).map(l=>l.slot);return b.length?[`${w.name}: ${b.join('·')}`]:[]}).join(' / ')].map((t,n)=>t&&n?'별로인 대사 → '+t:t).filter(Boolean).join('\\n');
const show=()=>{document.querySelectorAll('.pick').forEach(b=>{const on=picks[b.dataset.i]===+b.dataset.n;b.classList.toggle('on',on);b.textContent=on?'✓ 고름':'선택'});document.querySelectorAll('.bad').forEach(b=>{const on=!!bads[b.dataset.w+'-'+b.dataset.l];b.classList.toggle('on',on);b.textContent=on?'✓ 별로':'별로'});const t=text();$('list').textContent=t||'아직 누른 것이 없습니다.';$('copy').disabled=!t};
const audio=new Audio();let ctx=null,src=null,cur=null,turn=0;
const mark=b=>{if(cur){cur.classList.remove('on');cur.textContent=cur.textContent.replace('■','▶')}cur=b;if(b){b.classList.add('on');b.textContent=b.textContent.replace('▶','■')}};
const stop=()=>{turn++;audio.pause();try{src?.stop()}catch{}src=null;mark(null)};
audio.onended=()=>mark(null);
// 폰에 따라 소리 파일을 바로 못 트는 경우가 있어, 안 되면 직접 풀어서 튼다
async function other(url,my){ctx??=new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();const buf=await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());if(my!==turn)return;src=ctx.createBufferSource();src.buffer=buf;src.connect(ctx.destination);src.onended=()=>{if(my===turn)mark(null)};src.start()}
async function play(b){const same=b===cur;stop();if(same)return;const my=turn,url=b.dataset.f||DATA[b.dataset.i].files[b.dataset.n];mark(b);$('msg').textContent='';
 try{audio.src=url;await audio.play()}catch(e){if(my!==turn)return;try{await other(url,my)}catch(e2){if(my===turn){mark(null);$('msg').textContent='이 폰에서 소리를 틀지 못했습니다. 채팅으로 "페이지도 안 돼"라고 알려 주세요.';$('msg').scrollIntoView({block:'center'})}}}}
$('all').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.classList.contains('play'))return play(b);if(b.classList.contains('bad')){const k=b.dataset.w+'-'+b.dataset.l;if(bads[k])delete bads[k];else bads[k]=1;try{localStorage.setItem('ko-voice-bads-5',JSON.stringify(bads))}catch{}return show()}const i=b.dataset.i,n=+b.dataset.n;if(picks[i]===n)delete picks[i];else picks[i]=n;try{localStorage.setItem('ko-voice-picks-10',JSON.stringify(picks))}catch{}show()});
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(text());$('copy').textContent='복사했습니다. 채팅에 붙여 넣어 주세요'}catch{$('copy').textContent='복사가 막혔습니다. 위 글을 채팅에 적어 주세요'}setTimeout(()=>$('copy').textContent='누른 것 복사하기',3500)};
show();
}</script></body></html>
'''
open(out + '/index.html', 'w').write(HEAD + json.dumps([D, FULL], ensure_ascii=False) + TAIL)
print(len(D), '명', sum(len(d['files']) for d in D), '개')
