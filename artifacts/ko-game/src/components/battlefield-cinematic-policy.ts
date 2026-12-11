/** 전장 모드 연출을 언제 보여 줄지 정하는 순수 함수(화면·소리 없음). */
export type BattlefieldSnapshot = { gameId: string; revealed: boolean; active: boolean };
export type BattlefieldCinematicPhase = 'REVEAL' | 'ACTIVATE';

/**
 * 직전 상태와 지금 상태를 비교해 새로 일어난 일만 연출한다.
 * - 처음 본 경기(입장·재접속)는 연출하지 않는다: 이미 지난 일을 다시 틀면 헷갈린다.
 * - 공개와 발동이 한 번에 넘어오면(오래 끊겼다 다시 연결 등) 발동만 보여 준다.
 */
export function battlefieldCinematicPhase(previous: BattlefieldSnapshot | null, next: BattlefieldSnapshot): BattlefieldCinematicPhase | null {
  if (!previous || previous.gameId !== next.gameId) return null;
  if (!previous.active && next.active) return 'ACTIVATE';
  if (!previous.revealed && next.revealed) return 'REVEAL';
  return null;
}

/** 효과 출처가 전장인지(엔진이 `battlefield:<id>`로 출처를 남긴다). */
export function isBattlefieldSource(instanceId: string | undefined | null): boolean {
  return typeof instanceId === 'string' && instanceId.startsWith('battlefield:');
}

/** 발동 중인 전장의 성격 → 판 가장자리 빛 색. 차가움(봉인) / 붉음(공격) / 초록(성장·회복) / 금(자원) */
export type BattlefieldTone = 'cold' | 'crimson' | 'verdant' | 'gold';
export function battlefieldTone(effectType: string | undefined | null): BattlefieldTone {
  switch (effectType) {
    case 'SUPPRESS_ENTER': case 'SUPPRESS_RETIRE': return 'cold';
    case 'GRANT_RUSH': case 'GRANT_SURPRISE': case 'NO_RETALIATION': case 'DAMAGE_END': return 'crimson';
    case 'HEAL_START': case 'BUFF_HAND_END': case 'BUFF_BOARD_END': return 'verdant';
    default: return 'gold';
  }
}
