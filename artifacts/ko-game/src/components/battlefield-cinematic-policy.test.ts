import test from 'node:test';
import assert from 'node:assert/strict';
import { battlefieldCinematicPhase, isBattlefieldSource } from './battlefield-cinematic-policy.ts';

const snap = (revealed: boolean, active: boolean, gameId = 'g1') => ({ gameId, revealed, active });

test('입장·재접속 첫 화면에서는 전장 연출을 틀지 않는다', () => {
  assert.equal(battlefieldCinematicPhase(null, snap(true, true)), null);
  assert.equal(battlefieldCinematicPhase(snap(false, false, 'old'), snap(true, false)), null);
});

test('3턴 공개와 6턴 발동을 한 번씩만 알린다', () => {
  assert.equal(battlefieldCinematicPhase(snap(false, false), snap(true, false)), 'REVEAL');
  assert.equal(battlefieldCinematicPhase(snap(true, false), snap(true, false)), null);
  assert.equal(battlefieldCinematicPhase(snap(true, false), snap(true, true)), 'ACTIVATE');
  assert.equal(battlefieldCinematicPhase(snap(true, true), snap(true, true)), null);
});

test('공개와 발동이 한꺼번에 오면 발동만 보여 준다', () => {
  assert.equal(battlefieldCinematicPhase(snap(false, false), snap(true, true)), 'ACTIVATE');
});

test('전장 효과 출처를 알아본다', () => {
  assert.equal(isBattlefieldSource('battlefield:waiting-room'), true);
  assert.equal(isBattlefieldSource('champion-abc'), false);
  assert.equal(isBattlefieldSource(undefined), false);
});
