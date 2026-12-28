import test from 'node:test';
import assert from 'node:assert/strict';
import { breakStyleOf, namedStrikes, noteStrike, strikeFlight, strikeFrames, strikeKindOf, strikeMotionOf, strikeOn, type StrikeKind } from './strike-model';

test('cards strike with the weapon their art holds', () => {
  assert.equal(strikeKindOf({ name: '베테랑 모험가' }), 'great');
  assert.equal(strikeKindOf({ name: '용병' }), 'gun');
  assert.equal(strikeKindOf({ name: '화염술사' }), 'fire');
  // 이름에 쉼표가 든 천사도 통째로 찾는다
  assert.equal(strikeKindOf({ name: '리브, 지식의 천사' }), 'page');
  assert.equal(strikeKindOf({ name: '네브라, 어둠의 천사' }), 'feather');
  assert.ok(!namedStrikes().some((n) => n.startsWith(' ') || n === '지식의 천사'));
});
test('unknown cards fall back: base name, then tag, then fists', () => {
  assert.equal(strikeKindOf({ name: '화염술사(각성)' }), 'fire');
  assert.equal(strikeKindOf({ name: '새 병사', tags: ['솔져'] }), 'gun');
  assert.equal(strikeKindOf({ name: '처음 보는 카드', tags: [] }), 'fist');
  assert.equal(strikeKindOf(undefined), 'fist');
});
test('every motion keeps the shared clock: ordered offsets, starts and ends at home', () => {
  const t = { duration: 680, impact: 325, release: 410 };
  for (const motion of ['rush', 'swing', 'thrust', 'slam', 'shoot', 'cast'] as const) for (const [dx, dy] of [[0, -180], [120, -90], [-260, 40], [0, 0]]) for (const attack of [0, 4, 30]) {
    const frames = strikeFrames(motion, dx, dy, t, attack), offsets = frames.map((f) => Number(f.offset));
    assert.equal(offsets[0], 0); assert.equal(offsets.at(-1), 1);
    offsets.forEach((o, i) => { assert.ok(Number.isFinite(o) && o >= 0 && o <= 1); if (i) assert.ok(o >= offsets[i - 1], `${motion} ${offsets}`); });
    assert.equal(frames.at(-1)!.transform, 'translate3d(0.0px,0.0px,0) scale(1.000) rotate(0.0deg)');
    assert.ok(frames.every((f) => !/NaN|Infinity/.test(String(f.transform))));
  }
});
test('body blows arrive with the card, thrown weapons fly first', () => {
  assert.equal(strikeFlight('fist'), 0); assert.equal(strikeFlight('blade'), 0);
  assert.ok(strikeFlight('arrow') > 0 && strikeFlight('fire') > 0);
  assert.equal(strikeMotionOf('hammer'), 'slam');
});
test('the last weapon decides how a card breaks, and is forgotten after a while', () => {
  noteStrike('a', 'blade', 0, -10, 4, 1000);
  assert.equal(strikeOn('a', 2000)?.kind, 'blade');
  assert.equal(strikeOn('a', 9000), null);
  assert.equal(strikeOn(undefined), null);
  assert.equal(breakStyleOf('blade').style, 'cut'); assert.equal(breakStyleOf('fire').style, 'burn'); assert.equal(breakStyleOf('fist').style, 'knock');
  for (const kind of ['ice', 'dark', 'ink', 'coin'] as StrikeKind[]) assert.ok(breakStyleOf(kind).tone);
});
