import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_ART_FOCUS } from './card-art-focus';
import { CARD_ART_TABLE } from './card-art-table';
import { focusedCardArt, resolveCardArt, fieldArt } from './card-art-view';
import { CARD_ASPECT } from './field-art-fit';
import { subjectArtFit } from './subject-art-fit';
import type { ImageDisplaySettings } from '../game/cards/types';

const url = (key: string) => `/api/storage/objects/uploads/card-images/${key}.png`;
const settings = (from: (typeof CARD_ART_FOCUS)[string]['from']): ImageDisplaySettings => ({imageDisplayMode:from[0],imageScale:from[1],imagePositionX:from[2],imagePositionY:from[3]});
const height = (head: readonly number[], aspect: number, scale: number) => (head[2]!-head[1]!)*Math.min(1,CARD_ASPECT/aspect)*scale;
const cv = (values: number[]) => {const mean=values.reduce((n,v)=>n+v,0)/values.length;return Math.sqrt(values.reduce((n,v)=>n+(v-mean)**2,0)/values.length)/mean;};

test('검토한 192종은 원본 파일별로 연결되고, 167종의 머리와 25종의 특수 구도를 구별한다', () => {
 const entries=Object.entries(CARD_ART_FOCUS);assert.equal(entries.length,192);
 assert.equal(entries.filter(([,p])=>p.head).length,167);
 for(const [key,p]of entries){assert.ok(CARD_ART_TABLE[key],key);assert.ok(p.aspect>0&&Number.isFinite(p.aspect));assert.ok(p.from.slice(1).every(Number.isFinite));if(p.head){const[x,t,b]=p.head;assert.ok(x>=0&&x<=1&&t>=0&&b<=1&&b>t,key);}if(!p.head||p.from[0]==='CUSTOM')assert.equal(focusedCardArt(url(key),settings(p.from),'card'),null);}
 assert.equal(entries.filter(([,p])=>p.head&&p.from[0]!=='CUSTOM').length,165);
});

test('머리는 같은 높이에 놓이고, 넓은 자세를 한쪽으로 크게 잘라내지 않는다', () => {
 for(const [key,p]of Object.entries(CARD_ART_FOCUS))for(const view of ['card','field'] as const){
  if(!p.head||p.from[0]==='CUSTOM')continue;
  const f=focusedCardArt(url(key),settings(p.from),view)!;assert.ok(f,key);assert.ok(Object.values(f).every(Number.isFinite),key);
  const ch=Math.min(1,CARD_ASPECT/p.aspect),cw=Math.min(1,p.aspect/CARD_ASPECT);
  const Y=(y:number)=>.5+f.scale*((1-ch)/2+y*ch-.5)+f.y/100;
  const X=(x:number)=>.5+f.scale*((1-cw)/2+x*cw-.5)+f.x/100;
  assert.ok(Math.abs(Y(p.head[1])-(view==='card'?.14:.07))<1e-6,key);
  assert.ok(Y(p.head[2])<.53,key+' 머리가 설명칸을 침범');
  const b=CARD_ART_TABLE[key]!.b;const l=X(b[2]),r=X(b[3]);
  assert.ok(l>=-.061&&r<=1.061,key+' 양쪽 실루엣 잘림');
 }
});

test('같은 사람형 기준에서 머리 크기의 편차가 기존 보정보다 줄어든다', () => {
 for(const view of ['card','field'] as const){
  const before:number[]=[],after:number[]=[];
  for(const [key,p]of Object.entries(CARD_ART_FOCUS)){
   if(!p.head||p.kind||p.from[0]==='CUSTOM')continue;
   const now=settings(p.from),base=resolveCardArt(url(key),now);
   const baseScale=view==='field'?fieldArt(url(key))!.scale:base.imageScale*(base.imageDisplayMode==='CONTAIN'?1:Math.max(p.aspect/CARD_ASPECT,CARD_ASPECT/p.aspect));
   const f=focusedCardArt(url(key),now,view)!;
   before.push(height(p.head,p.aspect,baseScale));after.push(height(p.head,p.aspect,f.scale));
  }
  assert.ok(cv(after)<cv(before)*.9,`${view}: 기존 ${cv(before)}, 변경 ${cv(after)}`);
 }
});

test('관리자가 새로 조절한 크기·위치·맞춤 방식과 다른 그림에는 검토표를 강제하지 않는다', () => {
 for(const [key,p]of Object.entries(CARD_ART_FOCUS)){
  if(!p.head||p.from[0]==='CUSTOM')continue;
  const now=settings(p.from);
  for(const changed of [{...now,imageScale:now.imageScale+.01},{...now,imagePositionX:now.imagePositionX+.01},{...now,imagePositionY:now.imagePositionY+.01},{...now,imageDisplayMode:now.imageDisplayMode==='CUSTOM'?'COVER' as const:'CUSTOM' as const}])
   for(const view of ['card','field'] as const)assert.equal(focusedCardArt(url(key),changed,view),null,key);
  assert.deepEqual(focusedCardArt(url(key)+'?w=384&v=2',now,'card'),focusedCardArt(url(key),now,'card'));
 }
 const now=settings(Object.values(CARD_ART_FOCUS)[0]!.from);
 assert.equal(focusedCardArt(url('brand-new-upload'),now,'card'),null);
 assert.ok(focusedCardArt(url(Object.keys(CARD_ART_FOCUS)[0]!),{imageDisplayMode:'COVER',imageScale:1,imagePositionX:50,imagePositionY:50},'card'),'자동으로 맞추기·초기화 버튼은 검토한 머리 기준으로 돌아감');
 assert.equal(resolveCardArt(url(Object.keys(CARD_ART_FOCUS)[0]!),now,false,true),now,'명시된 스킨·이미지 편집 설정은 이전 표도 적용하지 않음');
 const [key,row]=Object.entries(CARD_ART_TABLE).find(([,r])=>r.from&&!r.from[3])!;
 const previous={imageDisplayMode:'COVER' as const,imageScale:row.from![0],imagePositionX:row.from![1],imagePositionY:row.from![2]};
 assert.equal(resolveCardArt(url(key),previous,false).imageScale,row.to![0],'선수 보정에 참여하지 않는 기존 호출 경로의 동작 보존');
});

test('이름칸이 더 아래인 사용자 프레임에서는 그림 창 아래로 머리를 내린다', () => {
 const [key,p]=Object.entries(CARD_ART_FOCUS).find(([,p])=>p.head&&!p.kind)!;
 const opening={top:.2,bottom:.72,left:.08,right:.92};
 const f=focusedCardArt(url(key),settings(p.from),'card',opening)!;
 const ch=Math.min(1,CARD_ASPECT/p.aspect),t=.5+f.scale*((1-ch)/2+p.head![1]*ch-.5)+f.y/100;
 assert.ok(Math.abs(t-.212)<1e-6);
 const portrait=Object.entries(CARD_ART_FOCUS).find(([,p])=>p.kind==='portrait')!;
 const small={top:.25,bottom:.45,left:.3,right:.7};
 const fit=focusedCardArt(url(portrait[0]),settings(portrait[1].from),'card',small)!;
 const h=Math.min(1,CARD_ASPECT/portrait[1].aspect);
 const chin=.5+fit.scale*((1-h)/2+portrait[1].head![2]*h-.5)+fit.y/100;
 assert.ok(chin<=small.bottom-.011,'그림 창을 작게 바꿔도 턱이 설명칸에 잘리지 않음');
});

test('비정상 머리 좌표는 화면에 NaN이나 무한대 변환을 만들지 않는다', () => {
 const p=Object.values(CARD_ART_FOCUS).find(p=>p.head)!;
 const bounds={t:0,b:1,l:0,r:1,hx:.5,full:false};
 for(const head of [[.5,.2,.2],[NaN,0,.2],[.5,-.1,.2],[.5,0,Infinity]] as const)
  assert.equal(subjectArtFit({...p,head},bounds,'card',1),null);
 for(const opening of [{left:.9,right:.1,top:.1,bottom:.7},{left:0,right:1,top:NaN,bottom:.7},{left:0,right:1,top:.8,bottom:.4}])
  assert.equal(subjectArtFit(p,bounds,'card',1,opening),null);
});
