import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_ART_FIT_20261224 as TABLE } from './card-art-fit-20261224';
import { artFitPatch, artFitSurprises, type ArtFitCard } from './card-art-fit';

const [id, row] = Object.entries(TABLE)[0]!;
const card = { id, name: row.name, text: '효과', attack: 3, version: 1, ...row.from } as ArtFitCard;

test('맞추기 값은 모두 허용 범위 안이고 크기가 서로 비슷하다', () => {
  for (const { to, name } of Object.values(TABLE)) {
    assert.ok(to.imageScale >= .78 && to.imageScale <= .92, name);
    for (const value of [to.imagePositionX, to.imagePositionY]) assert.ok(value >= 0 && value <= 100, name);
  }
});
test('맞추기 전 값과 같은 카드만 바꾸고 직접 조절한 카드는 그대로 둔다', () => {
  assert.deepEqual(artFitPatch(card, row.from, row.to), row.to);
  assert.equal(artFitPatch({ ...card, imageScale: 1.23 }, row.from, row.to), null);
  assert.equal(artFitPatch({ ...card, ...row.to }, row.from, row.to), null);
  assert.deepEqual(artFitPatch({ ...card, ...row.to }, row.to, row.from), row.from, '되돌리기');
});
test('저장 뒤 효과·능력치가 달라지면 알아챈다', () => {
  assert.deepEqual(artFitSurprises(card, { ...card, ...row.to, version: 2 }, row.to), []);
  assert.deepEqual(artFitSurprises(card, { ...card, ...row.to, attack: 9 }, row.to), ['attack']);
  assert.deepEqual(artFitSurprises(card, card, row.to), ['그림 크기']);
});
