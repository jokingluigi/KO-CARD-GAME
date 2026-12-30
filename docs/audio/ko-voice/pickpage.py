"""듣고 고르는 페이지를 만든다: pickpage.py auditions.json 후보폴더 나올폴더(새 폴더)"""
import json, os, shutil, sys

spec, cast, out = sys.argv[1:4]
os.makedirs(out)
L = json.load(open(cast + '/list.json'))
D = [dict(name=w['name'], line=w['line'], tone=w['tone'], files=L[w['slug']]) for w in json.load(open(spec)) if w['slug'] in L]
for d in D:
    for f in d['files']: shutil.copy(f'{cast}/{f}', out)
HEAD = '''<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>챔피언 목소리 고르기</title>
<meta name="claude:search" content="KO CARD GAME 챔피언들의 목소리 후보를 듣고 고르는 페이지. 챔피언마다 번호 단추 네 개를 누르면 바로 소리가 나고, 마음에 드는 번호를 고르면 아래에 고른 목록이 모여 한 번에 복사할 수 있다. 검정 바탕에 금색 글씨.">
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
.tone{color:var(--dim);font-size:14px}
.row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px}
button{font:inherit;color:inherit;border-radius:10px;border:1px solid #5b4a28;background:#1a1510;min-height:44px;cursor:pointer}
button:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.play{min-height:60px;font-size:20px;font-weight:700}
.play.on{background:var(--gold);color:#171006;border-color:var(--gold)}
.pick{font-size:14px;color:var(--dim)}
.pick.on{background:#3b2d12;color:var(--gold);border-color:var(--gold);font-weight:700}
#bar{position:fixed;inset:auto 0 0;background:#17120b;border-top:1px solid #6b5527;padding:12px 16px 14px}
#bar>div{max-width:648px;margin:auto}
#list{font-size:14px;max-height:66px;overflow:auto}
#copy{width:100%;margin-top:8px;background:var(--gold);color:#171006;font-weight:700;border:0}
#copy:disabled{opacity:.4}
#msg{color:#ffb38a;font-size:14px}
</style></head><body>
<h1>챔피언 목소리 고르기</h1>
<p>번호를 누르면 소리가 나고, 그 아래 "선택"을 누르면 고른 것으로 적힙니다. 다 별로인 챔피언은 고르지 말고 채팅으로 말씀해 주세요.</p>
<p id="msg" role="status"></p>
<main id="all"></main>
<div id="bar"><div><div id="list">아직 고른 것이 없습니다.</div><button id="copy" disabled>고른 것 복사하기</button></div></div>
<script>{
const DATA='''
TAIL = ''';
const $=id=>document.getElementById(id),esc=s=>s.replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const row=(c,i,cls,word)=>c.files.map((f,n)=>`<button class="${cls}" id="${cls[1]}${i}-${n}" data-i="${i}" data-n="${n}" aria-label="${esc(c.name)} ${n+1}번 ${word}">${cls==='play'?'▶ '+(n+1):'선택'}</button>`).join('');
$('all').innerHTML=DATA.map((c,i)=>`<section><h2>${esc(c.name)}</h2><p>${esc(c.line)}</p><p class="tone">말투: ${esc(c.tone)}</p><div class="row">${row(c,i,'play','듣기')}${row(c,i,'pick','선택')}</div></section>`).join('');
let picks={};try{picks=JSON.parse(localStorage.getItem('ko-voice-picks')||'{}')}catch{}
const text=()=>DATA.flatMap((c,i)=>i in picks?[`${c.name} ${picks[i]+1}번`]:[]).join(', ');
const show=()=>{document.querySelectorAll('.pick').forEach(b=>{const on=picks[b.dataset.i]===+b.dataset.n;b.classList.toggle('on',on);b.textContent=on?'✓ 고름':'선택'});const t=text();$('list').textContent=t||'아직 고른 것이 없습니다.';$('copy').disabled=!t};
const audio=new Audio();let ctx=null,src=null,cur=null,turn=0;
const mark=b=>{if(cur){cur.classList.remove('on');cur.textContent=cur.textContent.replace('■','▶')}cur=b;if(b){b.classList.add('on');b.textContent=b.textContent.replace('▶','■')}};
const stop=()=>{turn++;audio.pause();try{src?.stop()}catch{}src=null;mark(null)};
audio.onended=()=>mark(null);
// 폰에 따라 소리 파일을 바로 못 트는 경우가 있어, 안 되면 직접 풀어서 튼다
async function other(url,my){ctx??=new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();const buf=await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());if(my!==turn)return;src=ctx.createBufferSource();src.buffer=buf;src.connect(ctx.destination);src.onended=()=>{if(my===turn)mark(null)};src.start()}
async function play(b){const same=b===cur;stop();if(same)return;const my=turn,url=DATA[b.dataset.i].files[b.dataset.n];mark(b);$('msg').textContent='';
 try{audio.src=url;await audio.play()}catch(e){if(my!==turn)return;try{await other(url,my)}catch(e2){if(my===turn){mark(null);$('msg').textContent='이 폰에서 소리를 틀지 못했습니다. 채팅으로 "페이지도 안 돼"라고 알려 주세요.';$('msg').scrollIntoView({block:'center'})}}}}
$('all').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.classList.contains('play'))return play(b);const i=b.dataset.i,n=+b.dataset.n;if(picks[i]===n)delete picks[i];else picks[i]=n;try{localStorage.setItem('ko-voice-picks',JSON.stringify(picks))}catch{}show()});
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(text());$('copy').textContent='복사했습니다. 채팅에 붙여 넣어 주세요'}catch{$('copy').textContent='복사가 막혔습니다. 위 글을 채팅에 적어 주세요'}setTimeout(()=>$('copy').textContent='고른 것 복사하기',3500)};
show();
}</script></body></html>
'''
open(out + '/index.html', 'w').write(HEAD + json.dumps(D, ensure_ascii=False) + TAIL)
print(len(D), '명', sum(len(d['files']) for d in D), '개')
