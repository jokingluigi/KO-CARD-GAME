import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GameState } from '@/game/types/game-state';
import { battlefieldDefinition, battlefieldRevealed } from '@/game/engine/battlefield';
import { audioManager } from '../audio/audio-manager';
import { readCombatPreferences } from './combat-preferences';
import { battlefieldCinematicPhase, type BattlefieldCinematicPhase, type BattlefieldSnapshot } from './battlefield-cinematic-policy';
import './battlefield-cinematic.css';

/**
 * 전장 모드 연출 (블랙·골드, 하스스톤식 배너).
 * - 3턴 공개: 가운데 띠가 깔리고 '?' 명판이 뒤집히며 전장 이름·규칙이 나온다.
 * - 6턴 발동: 전장 버튼에서 금빛 고리가 퍼지고 '전장 발동' 띠가 쾅 하고 내려온다.
 * 화면 조작을 막지 않는다(누르면 바로 닫힘). transform/opacity만 움직여 가볍다.
 */
const DURATION: Record<BattlefieldCinematicPhase, number> = { REVEAL: 2600, ACTIVATE: 2400 };
// 턴 시작 배너(YOUR TURN)와 겹치지 않게 조금 뒤에 시작
const START_DELAY = 900;

export function BattlefieldCinematic({ state }: { state: GameState }) {
  const rule = battlefieldDefinition(state);
  const revealed = battlefieldRevealed(state);
  const active = state.battlefield?.activatedAtTurn !== undefined;
  const previous = useRef<BattlefieldSnapshot | null>(null);
  const [shown, setShown] = useState<{ phase: BattlefieldCinematicPhase; key: number; origin?: { x: number; y: number } } | null>(null);

  useEffect(() => {
    if (!rule) { previous.current = null; return; }
    const next = { gameId: state.gameId, revealed, active };
    const phase = battlefieldCinematicPhase(previous.current, next);
    previous.current = next;
    if (!phase || typeof document === 'undefined') return;
    const prefs = readCombatPreferences();
    const start = window.setTimeout(() => {
      const button = document.querySelector('[data-testid="battlefield-indicator"]')?.getBoundingClientRect();
      setShown({ phase, key: Date.now(), origin: button ? { x: button.left + button.width / 2, y: button.top + button.height / 2 } : undefined });
      if (!document.hidden) {
        const base = import.meta.env.BASE_URL + 'vendor/hs-mixes/';
        if (phase === 'REVEAL') audioManager.playImpactOverlay(base + 'card-lift.wav', 44, 6);
        else {
          audioManager.playImpactOverlay(base + 'legendary-riser.wav', 48, 6);
          window.setTimeout(() => audioManager.playImpactOverlay(base + 'legendary-slam.wav', 70, 7), 520);
        }
      }
    }, prefs.reducedMotion ? 0 : START_DELAY);
    return () => window.clearTimeout(start);
  }, [rule, state.gameId, revealed, active]);

  useEffect(() => {
    if (!shown) return;
    const reduced = readCombatPreferences().reducedMotion;
    const timer = window.setTimeout(() => setShown(null), reduced ? 1800 : DURATION[shown.phase]);
    return () => window.clearTimeout(timer);
  }, [shown]);

  if (!shown || !rule) return null;
  const activate = shown.phase === 'ACTIVATE';
  // 대전 화면 안쪽 요소(transform이 걸린 곳)에 갇히지 않게 body에 그린다
  return createPortal(
    <div
      key={shown.key}
      className={`ko-bf-cine ko-bf-cine--${activate ? 'activate' : 'reveal'}`}
      style={{ ['--bf-dur' as string]: `${DURATION[shown.phase]}ms`, ['--bf-x' as string]: `${shown.origin?.x ?? 0}px`, ['--bf-y' as string]: `${shown.origin?.y ?? 0}px` }}
      role="status"
      aria-live="polite"
      onPointerDown={() => setShown(null)}
    >
      {activate && shown.origin && <i className="ko-bf-cine__ring" aria-hidden="true" />}
      {activate && shown.origin && <i className="ko-bf-cine__ring ko-bf-cine__ring--late" aria-hidden="true" />}
      <div className="ko-bf-cine__band">
        <small>{activate ? '전장 발동' : '전장 공개'}</small>
        <div className="ko-bf-cine__plaque">
          {!activate && <span className="ko-bf-cine__back" aria-hidden="true">?</span>}
          <b>{rule.name}</b>
        </div>
        <p>{rule.description}</p>
        {!activate && <em>6턴부터 양쪽에 적용돼요</em>}
      </div>
    </div>,
    document.body,
  );
}
