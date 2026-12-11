import test from 'node:test';
import assert from 'node:assert/strict';
import { autoFillDeck } from './deck-autofill.ts';

const card = (id: string, cost: number, rarity = 'NORMAL', extra: Record<string, unknown> = {}) => ({ id, name: id, cardType: 'WRESTLER', cost, attack: 1, health: 1, text: '', rarity, imageUrl: null, imageDisplayMode: 'COVER', imageScale: 1, imagePositionX: 50, imagePositionY: 50, isToken: false, isChampionToken: false, status: 'PUBLISHED', ...extra }) as never;

test('규칙을 지키며 25장까지 채운다', () => {
  const pool = [...Array.from({ length: 12 }, (_, i) => card(`n${i}`, i % 8)), card('l1', 5, 'LEGENDARY'), card('l2', 6, 'LEGENDARY'), card('l3', 7, 'LEGENDARY'), card('l4', 4, 'LEGENDARY'), card('e1', 3, 'EPIC')];
  const deck = autoFillDeck([], pool, { isTestAccount: true });
  assert.equal(deck.length, 25);
  const count = (id: string) => deck.filter((x) => x === id).length;
  for (const c of pool as Array<{ id: string; rarity: string }>) assert.ok(count(c.id) <= (c.rarity === 'LEGENDARY' ? 1 : c.rarity === 'EPIC' ? 2 : 3));
  assert.ok(deck.filter((x) => x.startsWith('l')).length <= 3);
});

test('보유 수량·토큰·비공개를 지킨다', () => {
  const pool = [card('a', 1, 'NORMAL', { quantity: 1 }), card('t', 1, 'NORMAL', { isToken: true }), card('d', 2, 'NORMAL', { status: 'DISABLED' })];
  assert.deepEqual(autoFillDeck(['a'], pool, { isTestAccount: false }), ['a']);
});
