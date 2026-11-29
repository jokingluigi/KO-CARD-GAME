/** Bound backing pixels, not CSS geometry or effect timing. No retained canvas references. */
export function canvasRatio(width:number,height:number,maxDpr:number,own?:HTMLCanvasElement){
  const used=typeof document==='undefined'?0:[...document.querySelectorAll('canvas')].reduce((n,c)=>n+(c===own?0:c.width*c.height),0);
  const pixels=Math.min(2_000_000,Math.max(250_000,8_000_000-used));
  return Math.min(maxDpr,typeof window==='undefined'?1:window.devicePixelRatio||1,Math.sqrt(pixels/Math.max(1,width*height)));
}
