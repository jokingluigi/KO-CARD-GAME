import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_ART_TABLE } from './card-art-table';
import { artKey, fieldArt, resolveCardArt } from './card-art-view';
import { boundsFromPixels, CARD_ASPECT, fieldFit, printedFit, type ArtBounds } from './field-art-fit';

const url = (key: string) => `/api/storage/objects/uploads/card-images/${key}.png`;
/** 필드 카드 칸에서 인물이 실제로 놓이는 자리(칸 = 1) */
const placed = (b: ArtBounds, aspect: number) => {
  const f = fieldFit(b, aspect), cw = Math.min(1, aspect / CARD_ASPECT), ch = Math.min(1, CARD_ASPECT / aspect);
  const X = (u: number) => .5 + f.scale * ((1 - cw) / 2 + u * cw - .5) + f.x / 100, Y = (v: number) => .5 + f.scale * ((1 - ch) / 2 + v * ch - .5) + f.y / 100;
  return { l: X(b.l), r: X(b.r), t: Y(b.t), b: Y(b.b), scale: f.scale };
};

test('필드: 지금 카드 그림 모두 머리가 보이고, 크기가 고르고, 옆으로 크게 잘리지 않는다', () => {
  const rows = Object.entries(CARD_ART_TABLE);
  assert.ok(rows.length > 180);
  for (const [key, { b: [t, b, l, r, hx], full }] of rows) {
    assert.ok(fieldArt(url(key)), key);
    if (full) continue;
    const p = placed({ t, b, l, r, hx, full: false }, .75);
    assert.ok(p.t >= .03 && p.t < .2, `${key} 머리 ${p.t}`);
    assert.ok(p.b > .7, `${key} 발 ${p.b}`);
    assert.ok(p.r - p.l <= 1.121 && p.l > -.14 && p.r < 1.14, `${key} 좌우 ${p.l} ${p.r}`);
    assert.ok(Math.max(p.b - p.t, (p.r - p.l) * .85) > .9, `${key} 너무 작음`);
  }
});
test('필드: 배경까지 그려진 그림은 칸에 빈틈이 없다', () => {
  for (const aspect of [.667, .75, 1, 1.333]) {
    const f = fieldFit({ t: 0, b: 1, l: 0, r: 1, hx: .5, full: true }, aspect), p = placed({ t: 0, b: 1, l: 0, r: 1, hx: .5, full: true }, aspect);
    assert.ok(p.l <= .001 && p.t <= .001 && p.r >= .999 && p.b >= .999, `${aspect} ${JSON.stringify(f)}`);
  }
});
test('손패: 맞추기 전 값 그대로인 카드만 맞춘 크기로 보이고, 관리자가 조절한 값은 그대로 둔다', () => {
  const [key, row] = Object.entries(CARD_ART_TABLE).find(([, r]) => r.from && !r.from[3])!;
  const now = { imageDisplayMode: 'COVER' as const, imageScale: row.from![0], imagePositionX: row.from![1], imagePositionY: row.from![2] };
  assert.equal(resolveCardArt(url(key), now).imageScale, row.to![0]);
  const mine = { ...now, imageScale: 1.23 };
  assert.equal(resolveCardArt(url(key), mine), mine);
  assert.equal(resolveCardArt(url('brand-new'), now), now, '그림을 새로 올린 카드에는 옛 표가 붙지 않는다');
  const custom = { imageDisplayMode: 'CUSTOM' as const, imageScale: 1, imagePositionX: 50, imagePositionY: 50 };
  assert.equal(resolveCardArt(url('brand-new'), custom), custom);
});
test('새 그림: 검은 바탕 위 인물의 자리를 재고, 흩날리는 점은 무시한다', () => {
  const w = 96, h = 128, px = new Uint8Array(w * h * 4);
  const put = (x: number, y: number) => { const i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = 200; px[i + 3] = 255; };
  for (let y = 40; y < 100; y++) for (let x = 30; x < 60; x++) put(x, y);
  put(5, 3); put(90, 120);
  const b = boundsFromPixels(px, w, h)!;
  assert.deepEqual([b.t, b.b, b.l, b.r, b.full], [.313, .781, .313, .625, false]);
  const p = placed(b, .75);
  assert.ok(p.t > .04 && p.t < .12 && p.b - p.t > .9, JSON.stringify(p));
  assert.ok(Math.abs((p.l + p.r) / 2 - .5) < .02);
  const printed = printedFit(b, .75)!;
  assert.ok(printed.imageScale <= .9 && printed.imagePositionX >= 0 && printed.imagePositionX <= 100);
  assert.equal(boundsFromPixels(new Uint8Array(w * h * 4), w, h), null, '새까만 그림');
});
test('그림 주소에서 파일 이름만 뽑는다', () => {
  assert.equal(artKey(url('ab-12') + '?w=256&v=2'), 'ab-12');
  assert.equal(artKey('blob:http://x/ab-13'), 'ab-13');
  assert.equal(artKey(null), '');
});
