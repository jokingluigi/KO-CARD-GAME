import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { audioManager } from '../audio/audio-manager';
import { prefersReducedMotion } from './presentation-config';
import './mulligan-stage.css';
import './battle-choice-stage.css';

function sound(file: string, volume: number) {
  try { audioManager.playImpactOverlay(`${import.meta.env.BASE_URL}vendor/${file}`, volume, 2); } catch { /* Presentation only. */ }
}

export type BattleChoiceOption = {id: string; name: string; face: ReactNode; details: ReactNode; card?: boolean};
/** Shared mulligan-style selection, used by champion replacement and catalog discovery. */
export function BattleChoiceStage({options: candidates, onSelect, title, description, note, hint, confirmLabel, leavingLabel, optionsLabel}: {
  options: BattleChoiceOption[]; onSelect: (id: string) => void; title: string; description: string;
  note: string; hint: string; confirmLabel: string; leavingLabel: string; optionsLabel: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const reduced = prefersReducedMotion();
  const [dealt, setDealt] = useState(reduced);
  const committed = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const choice = candidates.find(c => c.id === selected);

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
    const id = choice.id;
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
            <DialogTitle>{title}</DialogTitle><span className="ko-mull-title__line" aria-hidden="true"/>
          </div>
          <DialogDescription>{description}</DialogDescription>
        </header>
        <div className="ko-mull-row ko-champion-choice-row" aria-label={optionsLabel}>
          {candidates.map((option, i) => {
            const id = option.id;
            const picked = selected === id;
            return <button type="button" key={option.id} className={`ko-mull-card ko-champion-choice-card ${option.card ? "ko-choice-card--catalog" : ""}`}
              aria-label={`${option.name} 선택`} aria-pressed={picked} data-picked={picked} disabled={leaving}
              style={{'--i':i, '--n':candidates.length} as CSSProperties}
              onClick={() => { if (committed.current) return; setSelected(id); sound('ko-synth/button-clunk.mp3', 28); }}>
              <span className="ko-mull-flip">
                <span className="ko-mull-face ko-mull-face--back"><span className="ko-mull-back-art"><i/><b>KO</b></span></span>
                <span className={`ko-mull-face ko-mull-face--front ko-champion-choice-face ${option.card ? "ko-choice-face--catalog" : ""}`}>{option.face}</span>
              </span>
              <span className="ko-mull-stamp ko-champion-choice-stamp" aria-hidden="true"><em>선택</em></span>
            </button>;
          })}
        </div>
        <section className="ko-champion-choice-details" aria-label="선택한 후보 정보" aria-live="polite" aria-atomic="true">
          {choice ? choice.details : <p className="ko-champion-choice-hint">{hint}</p>}
        </section>
        <p className="ko-champion-choice-note">{note}</p>
        <footer className="ko-mull-actions">
          <button type="button" className="ko-mull-btn ko-mull-btn--gold" disabled={!choice || leaving} onClick={confirm}>
            {leaving ? leavingLabel : confirmLabel}
          </button>
        </footer>
      </div>
    </DialogContent>
  </Dialog>;
}
