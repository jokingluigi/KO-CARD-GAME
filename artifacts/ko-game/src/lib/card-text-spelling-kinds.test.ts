import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCardText, fixAllSpelling } from './card-text-spelling.ts';

test('효과 글은 지금처럼 게임 용어까지 고친다', () => {
  assert.equal(fixAllSpelling('등장: 상대에게 2피해를 줍니다'), '등장:상대에게 2 데미지를 줍니다.');
});

test('카드 소개 글은 오타·띄어쓰기·조사는 고치고, 게임 용어·쌍점·따옴표는 그대로 둔다', () => {
  const lore = '그날 도시는 큰 피해를 입었다. 아무도 "영웅"을 몰랐다 되요';
  const fixed = fixAllSpelling(lore, [], 'prose');
  assert.match(fixed, /큰 피해를/);
  assert.match(fixed, /"영웅"/);
  assert.match(fixed, /돼요/);
  assert.equal(fixAllSpelling('그는  묘지를 지켰다', [], 'prose'), '그는 묘지를 지켰다.');
});

test('이름은 오타와 빈칸만 본다(조사·마침표·게임 용어는 안 건드림)', () => {
  assert.equal(fixAllSpelling(' 피해 복구반  ', [], 'name'), '피해 복구반');
  assert.equal(fixAllSpelling('깍아지른 절벽', [], 'name'), '깎아지른 절벽');
  assert.equal(checkCardText('깍두기 대장', [], 'name').length, 0); // 깍두기는 맞는 말
  assert.equal(checkCardText('마왕 벨모르트', [], 'name').length, 0);
  assert.equal(checkCardText('스타킬러', [], 'name').length, 0);
});
