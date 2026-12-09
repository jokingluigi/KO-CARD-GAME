import test from 'node:test';
import assert from 'node:assert/strict';
import { createCardSearch } from './card-search';

test('이름에 없는 효과 문구로 선수와 주문을 찾는다', () => {
  const cards = [
    { name: '치유사', text: '등장: 아군 챔피언의 체력을 3 회복합니다.' },
    { name: '푸른 불꽃', text: '상대 선수에게 3 데미지를 줍니다.' },
    { name: '치유의 약속', text: '카드 1장을 뽑습니다.' },
  ];
  assert.deepEqual(cards.filter(createCardSearch('회복')).map(card => card.name), ['치유사']);
  assert.deepEqual(cards.filter(createCardSearch('데미지')).map(card => card.name), ['푸른 불꽃']);
  assert.deepEqual(cards.filter(createCardSearch('치유')).map(card => card.name), ['치유사', '치유의 약속']);
});

test('기존 이름 부분 검색·대소문자·앞뒤 공백 처리를 유지한다', () => {
  const card = { name: 'Hunter 에델바이스', text: '드래곤 BREATH를 손패에 생성합니다.' };
  assert.equal(createCardSearch(' hunter ')(card), true);
  assert.equal(createCardSearch(' 에델 ')(card), true);
  assert.equal(createCardSearch(' breath ')(card), true);
  assert.equal(createCardSearch('없는 문구')(card), false);
});

test('빈 검색어는 전체를 유지하고 효과 글이 없는 카드도 이름으로 찾는다', () => {
  for (const card of [{ name: '기본 선수' }, { name: '기본 선수', text: null }, { name: '기본 선수', text: '' }]) {
    assert.equal(createCardSearch('  ')(card), true);
    assert.equal(createCardSearch('기본')(card), true);
    assert.equal(createCardSearch('회복')(card), false);
  }
});

test('표시되지 않는 옛 효과 글·내부 설정·로어를 검색 대상으로 섞지 않는다', () => {
  const card = { name: '검증 선수', text: '카드 1장을 뽑습니다.', effectConfig: { effectText: '체력 회복' }, lore: '불꽃 이야기' };
  assert.equal(createCardSearch('회복')(card), false);
  assert.equal(createCardSearch('불꽃')(card), false);
  assert.equal(createCardSearch('1장')(card), true);
});

test('이름과 설명의 경계를 합쳐 존재하지 않는 문구를 만들지 않는다', () => {
  assert.equal(createCardSearch('파란 회복')({ name: '파란', text: '회복합니다.' }), false);
});
