export type RulesReferencePiece={text:string;at:number};
/** Quoted phrases are atomic: an unavailable full name must never link a different suffix card. */
export function rulesReferencePieces(text:string,names:readonly string[]|RegExp|null):RulesReferencePiece[]{
 const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const sources=[...new Set(Array.isArray(names)?names:[])].filter(Boolean).sort((a,b)=>b.length-a.length).map(escape);
 const pattern=names instanceof RegExp?names:sources.length?new RegExp(sources.join('|'),'g'):null;
 const result:RulesReferencePiece[]=[];
 const plain=(start:number,end:number)=>{
  const chunk=text.slice(start,end);let last=0;
  if(pattern)for(const m of chunk.matchAll(pattern)){if(m.index!>last)result.push({text:chunk.slice(last,m.index),at:-1});result.push({text:m[0],at:start+m.index!});last=m.index!+m[0].length;}
  if(last<chunk.length)result.push({text:chunk.slice(last),at:-1});
 };
 let last=0;
 for(const m of text.matchAll(/['‘“"]([^'’“”"\n]+)['’”"]/gu)){
  plain(last,m.index!);result.push({text:m[0][0]!,at:-1},{text:m[1]!,at:m.index!+1},{text:m[0].slice(-1),at:-1});last=m.index!+m[0].length;
 }
 plain(last,text.length);return result;
}
export const FULL_RANDOM_DESCRIPTION='완전히 무작위는 해당 효과가 사용할 수 있는 전체 후보에서 뽑습니다. 카드 생성·소환에는 미공개 카드와 토큰·챔피언 토큰도 포함될 수 있고, 챔피언 변경에는 퀘스트 변신 전용·NPC 전용 챔피언도 포함됩니다. 현재 챔피언은 변경 후보에서 제외됩니다. 효과에 적힌 카드 종류·태그·비용 등의 조건과 사용 불가 대상 제한은 그대로 적용됩니다.';
