import test from 'node:test';
import assert from 'node:assert/strict';
import { breakStyleOf, defaultTagWeapon, namedStrikes, setTagWeapons, strikeChoice, noteStrike, strikeFlight, strikeFrames, strikeKindOf, strikeMotionOf, strikeOn, type StrikeKind } from './strike-model';

test('cards strike with the weapon their art holds', () => {
  assert.equal(strikeKindOf({ name: '베테랑 모험가' }), 'great');
  assert.equal(strikeKindOf({ name: '용병' }), 'gun');
  assert.equal(strikeKindOf({ name: '화염술사' }), 'fire');
  // 이름에 쉼표가 든 천사도 통째로 찾는다
  assert.equal(strikeKindOf({ name: '리브, 지식의 천사' }), 'page');
  assert.equal(strikeKindOf({ name: '네브라, 어둠의 천사' }), 'feather');
  assert.ok(!namedStrikes().some((n) => n.startsWith(' ') || n === '지식의 천사'));
});
test('new cards need no code: base name, tag, word in the name, keyword, then bare hands', () => {
  assert.equal(strikeKindOf({ name: '화염술사(각성)' }), 'fire');
  assert.equal(strikeKindOf({ name: '새 병사', tags: ['솔져'] }), 'gun');
  assert.deepEqual(strikeChoice({ name: '그림자 암살자', tags: [] }), { kind: 'dagger', from: 'word', hint: '암살' });
  assert.equal(strikeKindOf({ name: '얼음 궁전의 여왕' }), 'ice');
  assert.equal(strikeKindOf({ name: '택배기사' }), 'coin');
  assert.deepEqual(strikeChoice({ name: '밤손님', keywords: ['RUSH', 'LIFESTEAL'] }), { kind: 'blood', from: 'keyword', hint: '흡혈' });
  assert.deepEqual(strikeChoice({ name: '뭔가 큰 것', attack: 7 }), { kind: 'smash', from: 'body' });
  const plain = strikeChoice({ name: '처음 보는 것', tags: [], attack: 2 });
  assert.ok(plain.from === 'body' && ['fist', 'kick'].includes(plain.kind));
  assert.deepEqual(strikeChoice({ name: '처음 보는 것', tags: [], attack: 2 }), plain, '같은 카드는 늘 같은 무기');
  assert.equal(strikeKindOf(undefined), 'fist');
});
test('the weapon picked in the admin screen wins over everything and survives a rename', () => {
  assert.deepEqual(strikeChoice({ name: '화염술사', tags: ['솔져'], attackWeapon: 'ice' }), { kind: 'ice', from: 'chosen' });
  assert.equal(strikeKindOf({ name: '이름을 바꾼 화염술사', attackWeapon: 'fire' }), 'fire');
  assert.equal(strikeKindOf({ name: '화염술사', attackWeapon: '없는무기' }), 'fire', '모르는 값은 무시한다');
});
test('tag weapons from the admin screen: priority, then chosen tags, then tag order; named cards keep theirs', () => {
  setTagWeapons({ 닌자단: { weapon: 'dagger', priority: 0 }, 해적단: { weapon: 'water', priority: 1 }, 솔져: { weapon: 'cannon', priority: 0 }, 나중: { weapon: 'star', priority: -1 }, 이상함: { weapon: 'x', priority: 0 } });
  try {
    assert.equal(strikeKindOf({ name: '새얼굴', tags: ['닌자단'] }), 'dagger');
    assert.equal(strikeKindOf({ name: '새얼굴', tags: ['닌자단', '해적단'] }), 'water');
    assert.equal(strikeKindOf({ name: '새얼굴', tags: ['솔져'] }), 'cannon', '관리자가 정하면 처음 값 대신 쓴다');
    assert.equal(strikeKindOf({ name: '새얼굴', tags: ['기계', '닌자단'] }), 'dagger', '관리자가 정한 태그가 먼저');
    assert.equal(strikeKindOf({ name: '새얼굴', tags: ['나중', '기계'] }), 'gear');
    assert.equal(strikeKindOf({ name: '용병', tags: ['해적단'] }), 'gun', '이미 무기가 정해진 카드는 태그를 붙여도 그대로');
    assert.equal(strikeKindOf({ name: '새얼굴2', tags: ['이상함'], attack: 9 }), 'smash');
  } finally { setTagWeapons({}); }
  assert.equal(defaultTagWeapon('솔져'), 'gun'); assert.equal(defaultTagWeapon('toString'), null);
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
