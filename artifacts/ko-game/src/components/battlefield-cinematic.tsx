import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GameState } from '@/game/types/game-state';
import { battlefieldDefinition, battlefieldRevealed, battlefieldCandidates } from '@/game/engine/battlefield';
import { audioManager } from '../audio/audio-manager';
import { readCombatPreferences } from './combat-preferences';
import { battlefieldCinematicPhase, type BattlefieldCinematicPhase, type BattlefieldSnapshot } from './battlefield-cinematic-policy';
import './battlefield-cinematic.css';
import { fxRoot } from '../lib/fx-root';

/**
 * 전장 모드 연출 (블랙·골드, 하스스톤식 배너).
 * - 3턴 공개: 가운데 띠가 깔리고 '?' 명판이 뒤집히며 전장 이름·규칙이 나온다.
 * - 6턴 발동: 전장 버튼에서 금빛 고리가 퍼지고 '전장 발동' 띠가 쾅 하고 내려온다.
 * 화면 조작을 막지 않는다(누르면 바로 닫힘). transform/opacity만 움직여 가볍다.
 */
const DURATION: Record<BattlefieldCinematicPhase, number> = { REVEAL: 4200, ACTIVATE: 2400 };
// 공개: 슬롯머신처럼 전장 이름이 빠르게 돌다가 점점 느려지며 멈춘다(ms 간격, 합 약 1.9초)
const ROLL_STEPS = [60, 60, 60, 65, 70, 75, 85, 95, 110, 130, 155, 190, 235, 290, 360];
// 턴 시작 배너(YOUR TURN)와 겹치지 않게 조금 뒤에 시작
const START_DELAY = 900;

export function BattlefieldCinematic({ state }: { state: GameState }) {
  const rule = battlefieldDefinition(state);
  const revealed = battlefieldRevealed(state);
  const active = state.battlefield?.activatedAtTurn !== undefined;
  const previous = useRef<BattlefieldSnapshot | null>(null);
  const [shown, setShown] = useState<{ phase: BattlefieldCinematicPhase; key: number; origin?: { x: number; y: number } } | null>(null);
  const [roll, setRoll] = useState<{ index: number; landed: boolean }>({ index: 0, landed: true });

  useEffect(() => {
    if (!state.battlefield) { previous.current = null; return; }
    const next = { gameId: state.gameId, revealed, active };
    const phase = battlefieldCinematicPhase(previous.current, next);
    previous.current = next;
    if (!phase || !rule || typeof document === 'undefined') return;
    const prefs = readCombatPreferences();
    const start = window.setTimeout(() => {
      const button = document.querySelector('[data-testid="battlefield-indicator"]')?.getBoundingClientRect();
      // 공개는 첫 화면부터 '돌아가는 중'으로 시작(진짜 이름이 한 순간 먼저 보이지 않게)
      setRoll({ index: 0, landed: phase !== 'REVEAL' || prefs.reducedMotion });
      setShown({ phase, key: Date.now(), origin: button ? { x: button.left + button.width / 2, y: button.top + button.height / 2 } : undefined });
      if (!document.hidden) {
        const base = import.meta.env.BASE_URL + 'vendor/hs-mixes/';
        if (phase === 'REVEAL') audioManager.playImpactOverlay(base + 'card-lift.wav', 40, 6);
        else {
          audioManager.playImpactOverlay(base + 'legendary-riser.wav', 48, 6);
          window.setTimeout(() => audioManager.playImpactOverlay(base + 'legendary-slam.wav', 70, 7), 520);
        }
      }
    }, prefs.reducedMotion ? 0 : START_DELAY);
    return () => window.clearTimeout(start);
  }, [Boolean(state.battlefield), rule?.id, rule?.name, rule?.description, state.gameId, revealed, active]);

  // 슬롯머신 돌리기: 칸이 바뀔 때마다 '딸깍', 멈추는 순간 '쿵'
  useEffect(() => {
    if (!shown || shown.phase !== 'REVEAL') { setRoll({ index: 0, landed: true }); return; }
    if (readCombatPreferences().reducedMotion) { setRoll({ index: ROLL_STEPS.length, landed: true }); return; }
    setRoll({ index: 0, landed: false });
    const base = import.meta.env.BASE_URL + 'vendor/hs-mixes/';
    const timers: number[] = [];
    let at = 320; // 띠가 펼쳐진 다음부터
    ROLL_STEPS.forEach((gap, i) => {
      at += gap;
      timers.push(window.setTimeout(() => {
        const last = i === ROLL_STEPS.length - 1;
        setRoll({ index: i + 1, landed: last });
        if (document.hidden) return;
        if (last) audioManager.playImpactOverlay(base + 'legendary-slam.wav', 62, 7);
        else audioManager.playImpactOverlay(base + 'card-draw.wav', 18 + Math.round(i * .8), 3);
      }, at));
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    const reduced = readCombatPreferences().reducedMotion;
    const timer = window.setTimeout(() => setShown(null), reduced ? 1800 : DURATION[shown.phase]);
    return () => window.clearTimeout(timer);
  }, [shown]);

  if (!shown || !rule) return null;
  const activate = shown.phase === 'ACTIVATE';
  // 돌아가는 동안 보여 줄 이름: 진짜 전장은 마지막 칸에만 나온다
  const others = battlefieldCandidates(state).filter((item) => item.id !== rule.id);
  const rolling = !activate && !roll.landed;
  const label = rolling ? (roll.index === 0 || !others.length ? '?' : others[(roll.index * 5 + state.gameId.length) % others.length]!.name) : rule.name;
  // 대전 화면 안쪽 요소(transform이 걸린 곳)에 갇히지 않게 body에 그린다
  return createPortal(
    <div
      key={shown.key}
      className={`ko-bf-cine ko-bf-cine--${activate ? 'activate' : 'reveal'}${rolling ? ' is-rolling' : ' is-landed'}`}
      style={{ ['--bf-dur' as string]: `${DURATION[shown.phase]}ms`, ['--bf-x' as string]: `${shown.origin?.x ?? 0}px`, ['--bf-y' as string]: `${shown.origin?.y ?? 0}px` }}
      role="status"
      aria-live="polite"
      aria-label={rolling ? '전장 공개 중' : `${activate ? '전장 발동' : '전장 공개'}: ${rule.name}. ${rule.description}`}
      onPointerDown={() => setShown(null)}
    >
      {activate && shown.origin && <i className="ko-bf-cine__ring" aria-hidden="true" />}
      {activate && shown.origin && <i className="ko-bf-cine__ring ko-bf-cine__ring--late" aria-hidden="true" />}
      <div className="ko-bf-cine__band">
        <small>{activate ? '전장 발동' : '전장 공개'}</small>
        <div className="ko-bf-cine__plaque" aria-hidden={rolling}>
          <b key={label + roll.index} className={rolling ? 'ko-bf-cine__reel' : 'ko-bf-cine__final'}>{label}</b>
        </div>
        {!rolling && <p>{rule.description}</p>}
        {!activate && !rolling && <em>6턴부터 양쪽에 적용돼요</em>}
      </div>
    </div>,
    fxRoot(),
  );
}
