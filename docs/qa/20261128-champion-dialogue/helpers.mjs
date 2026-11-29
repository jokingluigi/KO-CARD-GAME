export async function setup(p,turn=0,longName=false){
 await p.evaluate(async({turn,longName})=>{
  const {boardFixture,definitions}=await import('/qa/black-gold-fixture.ts');
  const s=boardFixture();s.gameId='caption-'+crypto.randomUUID();s.events=[];s.activePlayerId=s.players[turn].id;
  for(const [i,pl]of s.players.entries()){
   pl.hand=pl.hand.slice(0,3);pl.champion.questCompleted=false;pl.champion.quest=null;
   if(longName)pl.champion.name=(i?'상대의 아주 긴 챔피언 이름 ':'내 아주 긴 챔피언 이름 ').repeat(4);
   pl.champion.presentationLines={BEFORE_QUEST:{HELLO:i?'상대의 짧은 대사!':'내 짧은 대사!',THANKS:(i?'상대의 ':'나의 ')+'아주 긴 문장을 생략하지 않고 읽을 수 있어야 합니다. '.repeat(12),THREATEN:i?'상대의 새로운 대사':'내 새로운 대사'},QUEST_COMPLETE:i?'상대의 중요한 준비 완료 대사':'내 중요한 준비 완료 대사'};
  }
  window.__caption={state:s,definitions};window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:window.__caption}));
 },{turn,longName});
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=state-json]').textContent).gameId===window.__caption.state.gameId);
 await p.waitForTimeout(80);
}
export async function emit(p,owner,emote='HELLO'){
 await p.evaluate(async({owner,emote})=>{const {executeAction}=await import('/src/game/index.ts');const x=window.__caption;
  const r=executeAction(x.state,{type:'EMOTE',playerId:x.state.players[owner].id,emote});if(!r.success)throw Error(r.message);x.state=r.state;window.dispatchEvent(new CustomEvent('ko-qa-load-state',{detail:x}));
 },{owner,emote});
 return p.locator(`[data-champion-speaker="player-${owner+1}"]`);
}
export async function geometry(p){return p.evaluate(()=>{
 const protectedSelectors=['.ko-board-slot','.ko-player-hand','.ko-champion-ability','.ko-turn-end','.ko-player-champion','.ko-opponent-champion','.ko-player-stats','.ko-opponent-stats','.ko-player-quest','.ko-opponent-quest','.ko-battle-command'];
 const overlaps=[];
 for(const caption of document.querySelectorAll('.ko-champion-caption-dock .ko-champion-speech')){
  const a=caption.getBoundingClientRect();
  for(const selector of protectedSelectors)for(const n of document.querySelectorAll(selector)){
   const b=n.getBoundingClientRect();if(!b.width||!b.height||getComputedStyle(n).visibility==='hidden')continue;
   if(a.left<b.right-.5&&a.right>b.left+.5&&a.top<b.bottom-.5&&a.bottom>b.top+.5)overlaps.push({speaker:caption.dataset.championSpeaker,selector});
  }
 }
 const anchors=Object.fromEntries([...document.querySelectorAll('.ko-champion-caption-dock')].map(n=>{const r=n.getBoundingClientRect();return [n.dataset.captionOwner,{top:r.top,left:r.left,right:r.right,row:getComputedStyle(n).gridRow}];}));
 return {overlaps,anchors,overflow:document.documentElement.scrollWidth>innerWidth};
});}
