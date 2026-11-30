// 관리자 화면에서 카드를 열 때 맞춤법 자동 고치기(글만 바꾸기)를 해도 운영 카드 182장의 효과가 하나도 바뀌지 않는지 확인한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cardRecordToDefinition, type PublishedCardRecord } from '../cards/published-cards';
import { fixAllSpelling } from '../../lib/card-text-spelling';

const records = (JSON.parse(readFileSync(new URL('./fixtures/cards-2026-11-30-public.json', import.meta.url), 'utf8')) as { cards: PublishedCardRecord[] }).cards;
const names = records.map(r => r.name);
const strip = (d: Record<string, unknown>) => { const { rulesText: _r, text: _t, effectConfig: _e, ...rest } = d; return JSON.parse(JSON.stringify(rest)); };

test('맞춤법 자동 고치기 후에도 모든 카드 효과 동일', () => {
  let changed = 0;
  for (const card of records) {
    const fixed = fixAllSpelling(card.text, names);
    if (fixed === card.text) continue;
    changed++;
    const config = { ...(card.effectConfig ?? {}) } as Record<string, unknown>;
    if (!(typeof config.effectText === 'string' && config.effectText)) config.effectText = card.text;
    const before = cardRecordToDefinition(card), after = cardRecordToDefinition({ ...card, text: fixed, effectConfig: config });
    assert.deepEqual(strip(after as never), strip(before as never), `${card.name}: ${card.text} → ${fixed}`);
    assert.equal(after.rulesText, fixed);
  }
  assert.ok(changed > 20, `fixed ${changed}`);
});
