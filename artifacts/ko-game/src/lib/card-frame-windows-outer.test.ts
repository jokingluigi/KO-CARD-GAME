import test from 'node:test';
import assert from 'node:assert/strict';
import { detectFrameWindows } from './card-frame-windows';

// 100×140 그림: 바깥은 불투명한 검정, 금색 테두리(x 10~89, y 8~131), 왼쪽 위 비용 고리, 가운데 그림 창(불투명 검정)
function frame(outsideTransparent: boolean) {
  const W = 100, H = 140, d = new Uint8ClampedArray(W * H * 4);
  const put = (x: number, y: number, gold: boolean) => { const o = (y * W + x) * 4; d[o] = gold ? 220 : 0; d[o + 1] = gold ? 170 : 0; d[o + 2] = gold ? 60 : 0; d[o + 3] = 255; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const inside = x >= 10 && x <= 89 && y >= 8 && y <= 131;
    if (!inside) { if (outsideTransparent) { d[(y * W + x) * 4 + 3] = 0; } else put(x, y, false); continue; }
    const border = x < 13 || x > 86 || y < 11 || y > 128;
    const costRing = x >= 14 && x <= 27 && y >= 12 && y <= 25 && !(x >= 16 && x <= 25 && y >= 14 && y <= 23);
    const divider = y >= 30 && y <= 32 || y >= 90 && y <= 92;
    put(x, y, border || costRing || divider);
  }
  return { d, W, H };
}

test('틀 바깥이 불투명한 검정이면 테두리 범위를 따로 알려 준다(카드 밖 검은 네모 잘라내기)', () => {
  const { d, W, H } = frame(false);
  const r = detectFrameWindows(d, W, H);
  assert.ok(r?.opaqueOuter, '바깥 테두리 범위가 있어야 함');
  assert.ok(Math.abs(r!.opaqueOuter!.left - 10) < 0.6 && Math.abs(r!.opaqueOuter!.right - 10) < 0.6);
  assert.ok(Math.abs(r!.opaqueOuter!.top - 8 / 1.4) < 0.6 && Math.abs(r!.opaqueOuter!.bottom - 8 / 1.4) < 0.6);
});

test('틀 바깥이 원래 투명하면 아무것도 바꾸지 않는다', () => {
  const { d, W, H } = frame(true);
  const r = detectFrameWindows(d, W, H);
  assert.ok(r, '창은 그대로 찾음');
  assert.equal(r!.opaqueOuter, undefined);
});

test('바깥에서 이어진 검정만 투명해지고, 테두리 안쪽 검은 창은 그대로 남는다', async () => {
  const { clearDarkExterior } = await import('./card-frame-windows');
  const { d, W, H } = frame(false);
  assert.equal(clearDarkExterior(d, W, H), true);
  assert.equal(d[(2 * W + 2) * 4 + 3], 0, '바깥 모서리는 투명');
  assert.equal(d[(70 * W + 50) * 4 + 3], 255, '가운데 그림 창(검정)은 불투명 유지');
  assert.equal(d[(70 * W + 11) * 4 + 3], 255, '금색 테두리는 그대로');
});

test('그림 창의 위치는 투명도와 관계없이 읽어 확대 그림의 자르기 영역으로 제공한다', () => {
 for(const transparent of [false,true]){
  const {d,W,H}=frame(transparent);
  if(transparent)for(let y=33;y<90;y++)for(let x=13;x<=86;x++)d[(y*W+x)*4+3]=0;
  const r=detectFrameWindows(d,W,H)!;
  assert.ok(r.artWindow);
  assert.ok(Math.abs(r.artWindow.left-13.2)<.01);
  assert.ok(Math.abs(r.artWindow.right-13.2)<.01);
  assert.ok(r.artWindow.top>23&&r.artWindow.top<25);
  assert.ok(r.artWindow.bottom>35&&r.artWindow.bottom<37);
  assert.equal(Boolean(r.opaqueArtWindow),!transparent);
 }
});
