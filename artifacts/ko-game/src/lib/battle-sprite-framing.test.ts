import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import type { SpriteFrame } from '@workspace/cosmetics';
import { battleSpriteFraming } from './battle-sprite-framing';

const references = JSON.parse(readFileSync(new URL('./battle-sprite-framing.fixture.json', import.meta.url), 'utf8')) as Array<{name: string; reference: string; bodyBounds: number[]; frames: Array<SpriteFrame & {name: string}>}>;
for (const row of references) {
  test(`${row.name}: 양쪽 진영과 모든 표정에 같은 기본 비율을 유지한다`, () => {
    const first = row.frames[0];
    const baseline = battleSpriteFraming(row.reference, first.url, first.self, true);
    assert.ok(baseline, '현재 등록된 기본 자세는 모두 보정되어야 함');
    for (const frame of row.frames) {
      assert.deepEqual(battleSpriteFraming(row.reference, frame.url, frame.self, true), baseline, frame.name + ': 내 쪽');
      assert.deepEqual(battleSpriteFraming(row.reference, frame.url, frame.opponent, false), baseline, frame.name + ': 상대 쪽');
    }
  });
}

test('새 이미지나 일러스트를 기존 캐릭터의 보정값으로 잘못 확대하지 않는다', () => {
  const frame = references[0].frames[0];
  assert.equal(battleSpriteFraming('/api/storage/new-sprite.png', frame.url, frame.self, true), undefined);
  assert.equal(battleSpriteFraming(undefined, frame.url, frame.self, true), undefined);
});

test('관리자가 추가로 조절한 확대와 위치 값은 공통 크기를 기준으로 적용된다', () => {
  const row = references.find(row => row.name === '나토마토')!;
  const frame = row.frames.find(frame => frame.name === 'default')!;
  const original = battleSpriteFraming(row.reference, frame.url, frame.self, true)!;
  const adjusted = battleSpriteFraming(row.reference, frame.url, {...frame.self,scale:1.2,x:60,y:40}, true)!;
  assert.ok(Math.abs(parseFloat(String(adjusted.height)) / parseFloat(String(original.height)) - 1.2) < 1e-9);
  assert.equal(adjusted.left, '60%');
  assert.equal(adjusted.top, '8%');
  assert.equal(adjusted.transform, original.transform);
});

test('원본·축소 이미지 주소의 차이로 보정이 풀리지 않는다', () => {
  const row = references[0], frame = row.frames[0];
  assert.deepEqual(battleSpriteFraming(row.reference+'?w=640&v=2', frame.url+'?w=640&v=2', frame.self, true), battleSpriteFraming(row.reference, frame.url, frame.self, true));
});


test('원본의 실제 그림 영역이 같은 높이에 들어오고 얼굴만 강제 확대하지 않는다', () => {
  for (const row of references) {
    const frame = row.frames.find(f => f.name === 'default')!;
    const fit = battleSpriteFraming(row.reference, frame.url, frame.self, true)!;
    const height = parseFloat(String(fit.height)) / 100;
    const bodyHeight = row.bodyBounds[1]! - row.bodyBounds[0]!;
    assert.ok(Math.abs(height * bodyHeight - .94) < .002, row.name + ' 상반신 영역');
    assert.ok(height < 1.09, row.name + ' 과한 확대');
  }
});
