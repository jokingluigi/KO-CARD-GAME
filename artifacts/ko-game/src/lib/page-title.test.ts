import test from 'node:test';
import assert from 'node:assert/strict';
import { pageTitleFor } from './page-title';

test('화면마다 브라우저 탭 제목이 다르게 보인다', () => {
  assert.equal(pageTitleFor('/'), 'KO CARD GAME');
  assert.equal(pageTitleFor('/collection'), '컬렉션 · KO CARD GAME');
  assert.equal(pageTitleFor('/online/match/abc'), '온라인 대전 · KO CARD GAME');
  assert.equal(pageTitleFor('/online/'), '대전 · KO CARD GAME');
  assert.equal(pageTitleFor('/draft/match/x'), '드래프트 대전 · KO CARD GAME');
  assert.equal(pageTitleFor('/decks?x=1'), '내 덱 · KO CARD GAME');
  assert.equal(pageTitleFor('/nope'), '페이지를 찾을 수 없어요 · KO CARD GAME');
});
