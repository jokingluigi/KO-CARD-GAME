import test from 'node:test';
import assert from 'node:assert/strict';
import { cardTriggerMarks } from './card-trigger-marks';

test('나중에 발동하는 능력만 표시하고, 침묵이면 숨긴다', () => {
  assert.deepEqual(cardTriggerMarks({ abilities: [{ trigger: 'ENTER_FIELD' }, { trigger: 'ACTIVE' }] }), []);
  assert.deepEqual(cardTriggerMarks({ abilities: [{ trigger: 'SELF_RETIRE' }, { trigger: 'TURN_END' }, { trigger: 'SELF_DAMAGED' }] }), ['retire', 'turn', 'react']);
  assert.deepEqual(cardTriggerMarks({ abilities: [{ trigger: 'LEAVE_FIELD' }], grantedText: { abilities: [{ trigger: 'TURN_START' }] } }), ['retire', 'turn']);
  assert.deepEqual(cardTriggerMarks({ abilities: [{ trigger: 'SELF_RETIRE' }], isSilenced: true }), []);
});
