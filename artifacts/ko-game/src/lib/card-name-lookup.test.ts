import assert from 'node:assert/strict';
import test from 'node:test';
import { findByCardName } from './card-name-lookup';
import { strikeKindOf } from '../components/strike-model';

test('띄어쓰기만 다른 카드 이름은 같은 카드의 연출을 찾는다', () => {
  const table = { '스타킬러': 1, '리온(각성)': 2, '리온': 3 };
  assert.equal(findByCardName(table, '스타킬러'), 1);
  assert.equal(findByCardName(table, '스타 킬러'), 1);
  assert.equal(findByCardName(table, '리온 (각성)'), 2);
  assert.equal(findByCardName(table, '리온'), 3);
  assert.equal(findByCardName(table, '스타'), undefined);
  assert.equal(findByCardName(table, 'constructor'), undefined);
  assert.equal(findByCardName(table, null), undefined);
});

test('스타 킬러는 이름을 띄어 써도 단검으로 공격한다', () => {
  assert.equal(strikeKindOf({ name: '스타킬러' }), 'dagger');
  assert.equal(strikeKindOf({ name: '스타 킬러' }), 'dagger');
  assert.equal(strikeKindOf({ name: '리온 (각성)' }), strikeKindOf({ name: '리온(각성)' }));
});
