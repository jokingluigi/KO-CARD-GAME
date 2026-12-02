import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { GameState } from '@/game/types/game-state';
import { CardArtwork } from './card-artwork';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { audioManager } from '../audio/audio-manager';
import { prefersReducedMotion } from './presentation-config';
import './mulligan-stage.css';
import './champion-choice-stage.css';

function sound(file: string, volume: number) {
  try { audioManager.playImpactOverlay(`${import.meta.env.BASE_URL}vendor/${file}`, volume, 2); } catch { /* Presentation only. */ }
}

/** Same stage, deal animation and controls as mulligan; no champion change until confirmation. */
export function ChampionChoiceStage({state, onSelect}: {state: GameState; onSelect: (id: string) => void}) {
  const pending = state.targetingState!;
  const [selected, setSelected] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const reduced = prefersReducedMotion();
  const [dealt, setDealt] = useState(reduced);
  const committed = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const candidates = (pending.championChoice?.definitionIds ?? []).flatMap(id => {
    const champion = state.championPool?.find(c => c.id === id);
    return champion && pending.validTargetIds.includes(`champion:${id}`) ? [champion] : [];
  });
  const choice = candidates.find(c => `champion:${c.id}` === selected);

  useEffect(() => {
    if (!reduced) {
      candidates.forEach((_, i) => timers.current.push(setTimeout(() => sound('hs-mixes/card-draw.wav', 30), 260 + i * 170)));
      timers.current.push(setTimeout(() => setDealt(true), 940 + candidates.length * 170));
    }
    return () => timers.current.forEach(clearTimeout);
  }, [reduced, candidates.length]);

  const confirm = () => {
    if (!choice || committed.current) return;
    committed.current = true;
    const id = `champion:${choice.id}`;
    sound('ko-synth/button-clunk.mp3', 34);
    if (reduced) { onSelectRef.current(id); return; }
    setLeaving(true);
    timers.current.push(setTimeout(() => onSelectRef.current(id), 320));
  };

  return <Dialog open onOpenChange={() => {}}>
    <DialogContent overlayClassName="ko-champion-choice-overlay" className="ko-mull-stage ko-champion-choice-stage"
      data-dealt={dealt} data-leaving={leaving} data-count={candidates.length}
      onEscapeKeyDown={e => e.preventDefault()} onPointerDownOutside={e => e.preventDefault()}>
      <div className="ko-mull-backdrop" aria-hidden="true"><span className="ko-mull-rays"/><span className="ko-mull-dust"/></div>
      <div className="ko-mull-sheet ko-champion-choice-sheet">
        <header className="ko-mull-head">
          <div className="ko-mull-title"><span className="ko-mull-title__line" aria-hidden="true"/>
            <DialogTitle>교체할 챔피언 선택</DialogTitle><span className="ko-mull-title__line" aria-hidden="true"/>
          </div>
          <DialogDescription>새로 함께할 챔피언 한 명을 고른 뒤 확정하세요.</DialogDescription>
        </header>
        <div className="ko-mull-row ko-champion-choice-row" aria-label="챔피언 후보">
          {candidates.map((champion, i) => {
            const id = `champion:${champion.id}`;
            const picked = selected === id;
            return <button type="button" key={champion.id} className="ko-mull-card ko-champion-choice-card"
              aria-label={`${champion.name} 선택`} aria-pressed={picked} data-picked={picked} disabled={leaving}
              style={{'--i':i, '--n':candidates.length} as CSSProperties}
              onClick={() => { if (committed.current) return; setSelected(id); sound('ko-synth/button-clunk.mp3', 28); }}>
              <span className="ko-mull-flip">
                <span className="ko-mull-face ko-mull-face--back"><span className="ko-mull-back-art"><i/><b>KO</b></span></span>
                <span className="ko-mull-face ko-mull-face--front ko-champion-choice-face">
                  <span className="ko-champion-choice-art"><CardArtwork src={champion.imageUrl} alt="" imageDisplayMode="CONTAIN"/></span>
                  <strong>{champion.name}</strong>
                </span>
              </span>
              <span className="ko-mull-stamp ko-champion-choice-stamp" aria-hidden="true"><em>선택</em></span>
            </button>;
          })}
        </div>
        <section className="ko-champion-choice-details" aria-label="선택한 챔피언 정보" aria-live="polite" aria-atomic="true">
          {choice ? <>
            <h3>{choice.name}</h3>
            <p><b>고유 능력 · 비용 {choice.ability.cost ?? choice.abilityCost}</b> {choice.ability.description}</p>
            {choice.quest && <p><b>퀘스트</b> {choice.quest.description}</p>}
            {choice.quest?.rewardText && <p><b>보상</b> {choice.quest.rewardText}</p>}
          </> : <p className="ko-champion-choice-hint">챔피언을 선택하면 능력과 퀘스트를 확인할 수 있어요.</p>}
        </section>
        <p className="ko-champion-choice-note">현재 체력·최대 체력과 이번 턴 능력 사용 여부는 유지돼요. 새 퀘스트는 처음부터 시작해요.</p>
        <footer className="ko-mull-actions">
          <button type="button" className="ko-mull-btn ko-mull-btn--gold" disabled={!choice || leaving} onClick={confirm}>
            {leaving ? '챔피언 교체 중…' : '선택한 챔피언으로 교체'}
          </button>
        </footer>
      </div>
    </DialogContent>
  </Dialog>;
}
