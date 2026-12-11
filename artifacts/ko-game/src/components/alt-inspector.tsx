import { effectReferenceLabels } from '../lib/effect-reference-labels';
import { positionSideOf } from "@/lib/position-keyword";
import { getCardDefinitions as referenceCatalog } from '../game/cards/test-cards';
import {CardIntroduction} from "./card-introduction";
import './inspector-peek.css';
import { KEYWORD_LOOKS } from './keyword-fx';
import {TagLabel} from './tag-label';
import {FinisherProgress,championPreparationProgress} from './finisher-progress';
import { currentChampionAbility } from '@/game/champions/types';
import {cardSilenceProtection} from '../lib/card-protection-display';
import {SilenceImmunityNotice} from './silence-immunity-notice';
import {matchTurnNumber} from "@workspace/game-engine/rules";
import {useCosmeticImage} from './cosmetic-battle';
import { CardRulesText } from './card-rules-text';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getCardDefinition,
  type CardInstance,
  type ChampionState,
} from '@/game';
import { CardRenderer } from './card-renderer';
import { FullArtworkProvider, FullCardArtwork } from './full-card-artwork';
import { championQuestRewardText } from './champion-quest-reward-text';
import { CardTagExplorerDialog } from './card-tag-explorer-dialog';
import { CardDetailDialog, type CardDetailRecord } from './card-detail-dialog';
import { getActiveCardKeywords } from '../game/cards/granted-text';
import { TagLinks, TagBrowserHost } from './card-rules-text';
import { getCardRuntimeRulesText } from '../lib/card-display-state';
import { shouldPreventAltWheel, shouldToggleAltInfo } from './alt-inspector-keyboard';
import {
  KEYWORD_LABELS,
  calculateInspectorPosition,
  getCardInspectorMetadata,
  getNumericChanges,
  type NumericChangeStat,
} from './alt-inspector-utils';

interface InspectTarget {
  content: ReactNode;
  anchor: HTMLElement;
  rect: DOMRect;
  showOnHover: boolean;
  showOnTouch: boolean;
  /** Hearthstone-style quick look (mouse hover or touch long-press): no close button, never blocks the board. */
  peek?: boolean;
}

interface AltInspectContextValue {
  isAltPressed: boolean;
  isTouchInspecting: boolean;
  inspect: (target: InspectTarget) => void;
  toggleTouch: (target: InspectTarget) => void;
  clear: () => void;
  scheduleClear: () => void;
  cancelClear: () => void;
  openTagExplorer: (tag: string) => void;
}

const AltInspectContext = createContext<AltInspectContextValue | null>(null);
/** True inside the quick look (hover / press-and-hold): content renders as a big card plus small notes. */
const PeekViewContext = createContext(false);

/** After a long-press peek is released: the next touch outside the panel closes it and is swallowed. */
let releaseHeldPeek: (() => void) | null = null;
let longPressReleasedAt = 0;
/** True right after a press-and-hold quick look ended: the click that follows is not a tap. */
export function justLongPressed() { return Date.now() - longPressReleasedAt < 700; }
const SWALLOWED = ['click', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'] as const;
function keepPeekUntilNextTap(close: () => void) {
  releaseHeldPeek?.();
  const inPanel = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest('[aria-label="상세정보"]'));
  let swallowUntil = 0;
  const swallow = (event: Event) => { if (Date.now() < swallowUntil && !inPanel(event.target)) { event.preventDefault(); event.stopPropagation(); } };
  const onStart = (event: Event) => {
    if (inPanel(event.target)) return;
    // Already closed some other way: let this tap through untouched.
    if (!document.querySelector('[aria-label="상세정보"]')) { done(); return; }
    swallowUntil = Date.now() + 400;
    event.stopPropagation();
    if (event.cancelable) event.preventDefault();
    done();
    window.setTimeout(() => { for (const type of SWALLOWED) document.removeEventListener(type, swallow, true); }, 400);
  };
  const done = () => {
    document.removeEventListener('touchstart', onStart, true);
    document.removeEventListener('pointerdown', onStart, true);
    window.removeEventListener('ko-close-inspector', done);
    if (releaseHeldPeek === done) releaseHeldPeek = null;
    if (!swallowUntil) for (const type of SWALLOWED) document.removeEventListener(type, swallow, true);
    close();
  };
  document.addEventListener('touchstart', onStart, { capture: true, passive: false });
  document.addEventListener('pointerdown', onStart, true);
  for (const type of SWALLOWED) document.addEventListener(type, swallow, { capture: true, passive: false });
  window.addEventListener('ko-close-inspector', done);
  releaseHeldPeek = done;
}

export function AltInspectProvider({ children }: { children: ReactNode }) {
  const [isAltPressed, setIsAltPressed] = useState(false);
  const [target, setTarget] = useState<InspectTarget | null>(null);
  const [isTouchInspecting, setIsTouchInspecting] = useState(false);
  const [tagExplorer, setTagExplorer] = useState<string | null>(null);
  const [tagDetailCard, setTagDetailCard] = useState<CardDetailRecord | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAltToggleRef = useRef<number | null>(null);
  const [panelPosition, setPanelPosition] = useState({ left: 8, top: 8 });

  useEffect(() => {
    const clearPendingAltToggle = () => {
      if (pendingAltToggleRef.current !== null) {
        window.clearTimeout(pendingAltToggleRef.current);
        pendingAltToggleRef.current = null;
      }
    };
    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      return Boolean(
        target.isContentEditable ||
        target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]'),
      );
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Alt') {
        if (!shouldToggleAltInfo(event, isEditableTarget(event.target))) return;
        clearPendingAltToggle();
        // Wait one task so a companion shortcut key (for example Alt+Tab) can
        // cancel the toggle before it changes the inspection mode.
        pendingAltToggleRef.current = window.setTimeout(() => {
          pendingAltToggleRef.current = null;
          setIsAltPressed((current) => !current);
        }, 0);
        return;
      }
      // Do not interpret an Alt+key chord as a standalone inspection toggle.
      clearPendingAltToggle();
    };
    const handleVisibility = () => {
      if (document.hidden) clearPendingAltToggle();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', clearPendingAltToggle);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearPendingAltToggle();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', clearPendingAltToggle);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const cancelClear = useCallback(() => {
    if (clearTimerRef.current !== null) clearTimeout(clearTimerRef.current);
    clearTimerRef.current = null;
  }, []);
  useEffect(() => cancelClear, [cancelClear]);
  const clear = useCallback(() => {
    cancelClear();
    // The portalled explanation belongs to this inspector. Keep its source
    // mounted while mouse/focus moves into the modal on desktop.
    if (document.querySelector('[data-card-rules-dialog]')) return;
    setTarget(null);
    setIsTouchInspecting(false);
  }, [cancelClear]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") clear(); };
    window.addEventListener("ko-close-inspector", clear);
    window.addEventListener("keydown", escape);
    return () => {window.removeEventListener("keydown", escape);window.removeEventListener("ko-close-inspector", clear);};
  }, [clear]);
  const scheduleClear = useCallback(() => {
    if (isTouchInspecting) return;
    cancelClear();
    clearTimerRef.current = setTimeout(clear, 180);
  }, [cancelClear, clear, isTouchInspecting]);
  const inspect = useCallback((nextTarget: InspectTarget) => {
    if (isTouchInspecting) return;
    cancelClear();
    if (document.querySelector('[data-card-rules-dialog]')) return;
    setTarget(nextTarget);
    setIsTouchInspecting(false);
  }, [cancelClear, isTouchInspecting]);
  const toggleTouch = useCallback((nextTarget: InspectTarget) => {
    setTarget((current) => {
      if (current?.anchor === nextTarget.anchor && isTouchInspecting) {
        setIsTouchInspecting(false);
        return current;
      }
      setIsTouchInspecting(true);
      return nextTarget;
    });
  }, [isTouchInspecting]);
  const openTagExplorer = useCallback((tag: string) => {
    setTagDetailCard(null);
    setTagExplorer(tag);
  }, []);
  const value = useMemo(
    () => ({ isAltPressed, isTouchInspecting, inspect, toggleTouch, clear, scheduleClear, cancelClear, openTagExplorer }),
    [clear, inspect, isAltPressed, isTouchInspecting, openTagExplorer, toggleTouch, scheduleClear, cancelClear],
  );
  const isVisible = Boolean(
    target && (isAltPressed || target.showOnHover || (target.showOnTouch && isTouchInspecting)),
  );

  useEffect(() => {
    if (!target) return;
    const preventAltWheelHistory = (event: WheelEvent) => {
      if (shouldPreventAltWheel(event)) event.preventDefault();
    };
    window.addEventListener('wheel', preventAltWheelHistory, { passive: false });
    return () => window.removeEventListener('wheel', preventAltWheelHistory);
  }, [target]);

  const updatePanelPosition = useCallback(() => {
    if (!target || !panelRef.current) return;

    if(!target.anchor.isConnected||!target.anchor.getClientRects().length){clear();return;}
    const anchorRect = target.anchor.getBoundingClientRect();
    const panelRect = panelRef.current.getBoundingClientRect();
    setPanelPosition(previous => { const next = calculateInspectorPosition(
        anchorRect,
        panelRect,
        window.innerWidth,
        window.innerHeight,
      ); return previous.left===next.left && previous.top===next.top ? previous : next; });
  }, [target,clear]);

  useLayoutEffect(() => {
    if (!isVisible) return;

    let frame = window.requestAnimationFrame(()=>{frame=0;updatePanelPosition();});
    const handleViewportChange = () => {
      if(!frame) frame=window.requestAnimationFrame(()=>{frame=0;updatePanelPosition();});
    };

    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [isVisible, updatePanelPosition]);

  return (
    <AltInspectContext.Provider value={value}>
      <TagBrowserHost />
      <FullArtworkProvider>
      <div
        className="contents"
        onWheelCapture={(event) => {
          if (target && shouldPreventAltWheel(event)) event.preventDefault();
        }}
      >
        {children}
      </div>
      {isAltPressed && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed right-3 top-3 z-[199] rounded-full border border-amber-500/40 bg-neutral-950/80 px-2.5 py-1 text-[10px] font-bold tracking-wide text-amber-200 shadow-lg backdrop-blur"
          data-testid="status-alt-info-mode"
        >
          ALT 정보: ON
        </div>
      )}
      {isVisible && (
        <aside
          aria-label="상세정보"
          data-peek={target?.peek && !isTouchInspecting ? "true" : undefined}
          className="ko-touch-inspector pointer-events-auto fixed z-[200] w-[min(720px,calc(100vw-24px))] rounded-lg border border-neutral-600 bg-neutral-950/95 p-5 text-neutral-100 shadow-2xl backdrop-blur-md"
          ref={panelRef}
          onMouseEnter={cancelClear}
          onMouseLeave={isTouchInspecting ? undefined : () => { if (!releaseHeldPeek) clear(); }}
          style={{
            left: panelPosition.left,
            top: panelPosition.top,
            maxHeight: 'calc(100dvh - 24px)',
            overflowY: 'auto',
          }}
        >
          {!(target?.peek && !isTouchInspecting) && <button
            type="button"
            className="ko-touch-inspector-close ml-auto mb-2 block min-h-11 min-w-11 rounded border border-neutral-700 px-3 text-xs"
            onClick={clear}
            aria-label="상세정보 닫기"
          >
            닫기
          </button>}
          <PeekViewContext.Provider value={Boolean(target?.peek)}>{target?.content}</PeekViewContext.Provider>
        </aside>
      )}
      <CardTagExplorerDialog
        tag={tagExplorer ?? ''}
        open={tagExplorer !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setTagExplorer(null);
            setTagDetailCard(null);
          }
        }}
        onSelectCard={setTagDetailCard}
      />
      {tagDetailCard && (
        <CardDetailDialog
          card={tagDetailCard}
          open={Boolean(tagDetailCard)}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setTagDetailCard(null);
          }}
        />
      )}
      </FullArtworkProvider>
    </AltInspectContext.Provider>
  );
}

// 2026-12-12: PC에서 카드를 낸 직후 마우스가 그 칸 위에 있으면 큰 설명 창이 바로 떠 판을 가렸다.
// 카드가 내려앉은 뒤 잠깐은 '마우스 올려 크게 보기'를 쉬게 한다.
let hoverPeekQuietUntil = 0;
export function quietHoverPeek(ms = 1200) { hoverPeekQuietUntil = Date.now() + ms; }

export function Inspectable({
  children,
  content,
  showOnHover = false,
  touchInspectTriggerOnly = false,
  className,
}: {
  children: ReactNode;
  content: ReactNode;
  showOnHover?: boolean;
  touchInspectTriggerOnly?: boolean;
  className?: string;
}) {
  const context = useContext(AltInspectContext);
  const lastTouchAt = useRef(0);
  const hoverTimer = useRef<number | null>(null);
  const press = useRef<{ timer: number | null; x: number; y: number; shown: boolean; suppressUntil: number }>({ timer: null, x: 0, y: 0, shown: false, suppressUntil: 0 });
  useEffect(() => () => {
    if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
    if (press.current.timer !== null) window.clearTimeout(press.current.timer);
  }, []);
  if (!context) return <>{children}</>;
  const peek = (element: HTMLElement) =>
    context.inspect({ content, anchor: element, rect: element.getBoundingClientRect(), showOnHover: true, showOnTouch: false, peek: true });
  const cancelHover = () => { if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current); hoverTimer.current = null; };
  const cancelPress = () => { if (press.current.timer !== null) window.clearTimeout(press.current.timer); press.current.timer = null; };

  const inspect = (element: HTMLElement) =>
    context.inspect({
      content,
      anchor: element,
      rect: element.getBoundingClientRect(),
      showOnHover,
      showOnTouch: false,
    });
  const toggleTouch = (element: HTMLElement) =>
    context.toggleTouch({
      content,
      anchor: element,
      rect: element.getBoundingClientRect(),
      showOnHover,
      showOnTouch: true,
    });

  return (
    <div
      className={className}
      onMouseEnter={(event) => {
        if (Date.now() - lastTouchAt.current <= 1000) return;
        if (context.isAltPressed) { inspect(event.currentTarget); return; }
        // Hearthstone: just rest the mouse on a card for a moment to see it big.
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        const element = event.currentTarget;
        cancelHover();
        // Dragging an attack onto a card (or the attack playing out) must not pop the big preview over the hit.
        if (event.buttons !== 0) return;
        hoverTimer.current = window.setTimeout(() => { hoverTimer.current = null; if (element.isConnected && !document.querySelector('.attack-animation') && Date.now() >= hoverPeekQuietUntil) peek(element); }, 320);
      }}
      onMouseDown={() => { cancelHover(); if (releaseHeldPeek || press.current.shown || Date.now() < press.current.suppressUntil) return; if (!context.isAltPressed && !context.isTouchInspecting) context.clear(); }}
      onMouseLeave={(event) => {
        cancelHover();
        if (releaseHeldPeek || press.current.shown) return;
        const next = event.relatedTarget;
        if (next instanceof Element && next.closest('[aria-label="상세정보"]')) return;
        context.scheduleClear();
      }}
      onFocus={(event) => {
        if (Date.now() - lastTouchAt.current > 1000 && event.target instanceof HTMLElement && event.target.matches(':focus-visible')) inspect(event.currentTarget);
      }}
      onPointerDown={(event) => { if (event.pointerType === 'touch') lastTouchAt.current = Date.now(); }}
      // Press and hold a card to see it big; it stays up after letting go until the next tap.
      // Raw touch events, not pointer events: phones fire pointercancel as soon as they think a scroll
      // may start, which used to kill the hold. Small wobbles are fine; only a real drag cancels.
      onTouchStart={(event) => {
        if (event.touches.length !== 1) { cancelPress(); return; }
        lastTouchAt.current = Date.now();
        const element = event.currentTarget;
        const touch = event.touches[0]!;
        cancelPress();
        press.current.x = touch.clientX; press.current.y = touch.clientY; press.current.shown = false;
        press.current.timer = window.setTimeout(() => {
          press.current.timer = null;
          if (!element.isConnected) return;
          press.current.shown = true;
          if (navigator.vibrate) try { navigator.vibrate(8); } catch { /* ignore */ }
          peek(element);
          // Letting go keeps the card up so it can be read; the next tap anywhere else closes it
          // (and that tap does nothing else, so it can't play or select a card by accident).
          const release = () => {
            document.removeEventListener('touchend', release, true);
            document.removeEventListener('touchcancel', release, true);
            if (!press.current.shown) return;
            press.current.shown = false;
            press.current.suppressUntil = Date.now() + 600;
            longPressReleasedAt = Date.now();
            keepPeekUntilNextTap(() => context.clear());
          };
          document.addEventListener('touchend', release, true);
          document.addEventListener('touchcancel', release, true);
        }, 360);
      }}
      onTouchMove={(event) => {
        const touch = event.touches[0];
        if (!touch || Math.hypot(touch.clientX - press.current.x, touch.clientY - press.current.y) <= 18) return;
        cancelPress();
        // Held, then started dragging the card: the card is being played, so the quick look gets out of the way.
        if (press.current.shown) { press.current.shown = false; context.clear(); }
      }}
      onTouchEnd={() => { cancelPress(); }}
      onContextMenu={(event) => { if (Date.now() - lastTouchAt.current < 1500) event.preventDefault(); }}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Element && next.closest('[aria-label="상세정보"]')) return;
        if (!context.isTouchInspecting && !releaseHeldPeek && !press.current.shown) context.clear();
      }}
      onClickCapture={(event) => {
        // The click that ends a long-press must not also play / select the card.
        if (Date.now() < press.current.suppressUntil) { event.preventDefault(); event.stopPropagation(); return; }
        const isInfoButton = Boolean((event.target as Element).closest('[data-touch-inspect-trigger]'));
        const isTouchClick = Date.now() - lastTouchAt.current <= 1000;
        const isActionControl = Boolean((event.target as Element).closest('button, a, input, select, textarea, [role="button"], [contenteditable="true"]'));
        // Open after the tap's click is delivered. Opening on pointerup lets the
        // following compatibility click hit the new panel's artwork button.
        if (isInfoButton || (isTouchClick && !touchInspectTriggerOnly && !isActionControl)) {
          toggleTouch(event.currentTarget);
          if (isInfoButton) {
            event.preventDefault();
            event.stopPropagation();
          }
        } else if (isTouchClick) {
          context.clear();
        }
      }}
    >
      {children}
    </div>
  );
}

export function CardInspectContent({ card, definition:override,cosmeticOwnerId }: { card: CardInstance;cosmeticOwnerId?:string; definition?:ReturnType<typeof getCardDefinition> }) {
  const altInspectContext = useContext(AltInspectContext);
  const { definition, tags, keywords, statuses, rulesText } = getCardInspectorMetadata(card,override);
  const cosmetic=useCosmeticImage(cosmeticOwnerId,card.definitionId,'CARD_SKIN',definition?.imageUrl);
  const numericChanges = getNumericChanges(card);
  const peekView = useContext(PeekViewContext);
  if (peekView) {
    const silence = cardSilenceProtection(card,definition);
    const fullText = getCardRuntimeRulesText(card, definition?.rulesText ?? '');
    // Long effects are hard to read in the card's text box: the full text also gets its own note, first.
    const longText = fullText.replace(/\s+/g, '').length > 60;
    const notes: { key: string; title: string; text: string; tone: 'kw' | 'status' | 'change' | 'text' }[] = [
      ...(longText ? [{ key: 'text', title: '효과', text: fullText, tone: 'text' as const }] : []),
      ...keywords.map(k => ({ key: 'k'+k.key, title: k.label, text: k.description, tone: 'kw' as const })),
      ...statuses.map(st => ({ key: 's'+st.key, title: st.label, text: st.description, tone: 'status' as const })),
    ];
    const changed = numericChanges.filter(c => c.stat !== 'maxHealth' || numericChanges.every(o => o.stat !== 'health'));
    return (
      <div className="kpk" data-testid="card-peek" data-position-side={positionSideOf(card) ?? undefined} data-many={notes.length + (changed.length ? 1 : 0) > 3 || undefined}>
        <div className="kpk-card">
          <CardRenderer
            cardId={card.definitionId} cosmeticOwnerId={cosmeticOwnerId}
            name={definition?.name ?? '알 수 없는 카드'} cardType={card.cardType}
            cost={card.currentCost} attack={card.currentAttack} health={card.currentHealth}
            rulesText={getCardRuntimeRulesText(card, definition?.rulesText ?? '효과 없음')}
            imageUrl={definition?.imageUrl} rarity={definition?.rarity} size="detail" className="w-full"
            imageDisplaySettings={definition}
            keywordConfig={{ ...definition?.effectConfig, armor: card.grantedText?.armor ?? card.armor }}
            isSilenced={card.isSilenced} isStunned={card.isStunned} isAbilityDisabled={card.isAbilityDisabled}
            dodgeCharges={card.dodgeCharges ?? (card.dodgeAvailable ? 1 : 0)}
            countdownTurns={card.grantedText?.countdownTurns ?? card.countdownTurns}
            countdownRemaining={card.countdownRemaining} countdownResolved={card.countdownResolved}
            isChampionToken={card.isChampionToken} isToken={card.isToken} isSilenceImmune={card.isSilenceImmune}
          />
          {tags.length > 0 && <div className="kpk-tagrow"><span>태그</span><TagLinks tags={tags} /></div>}
        </div>
        {(notes.length > 0 || changed.length > 0 || silence.immune) && <div className="kpk-notes">
          {notes.map(n => <div key={n.key} className="kpk-note" data-tone={n.tone}><b>{n.title}</b><p>{n.tone === 'text' ? <CardRulesText text={n.text}/> : n.text}</p></div>)}
          {changed.length > 0 && <div className="kpk-note" data-tone="change"><b>수치 변화</b><p>{changed.slice(-3).map((c,i) => <span key={i} className="kpk-change">{STAT_LABELS[c.stat]} {c.before}→<em data-up={c.after >= c.before || undefined}>{c.after}</em>{c.sourceName && c.sourceName !== '기본 수치' ? <small> · {c.sourceName}</small> : null}</span>)}</p></div>}
          <SilenceImmunityNotice {...silence}/>
        </div>}
      </div>
    );
  }
  return (
    <div className="ko-inspector-content space-y-4">
      <div className="border-b border-neutral-800 pb-3">
          <div className="mb-1 text-[clamp(0.9rem,1.2vw,1rem)] font-bold tracking-[0.18em] text-blue-300">
        {card.isChampionToken ? '챔피언 토큰' : card.isToken ? '토큰 선수' : '선수 카드'}
        </div>
        <h3 className="text-[clamp(1.35rem,1.8vw,1.7rem)] font-black leading-tight text-white">
          {definition?.name ?? '알 수 없는 카드'}
        </h3>
      </div>
      <SilenceImmunityNotice {...cardSilenceProtection(card,definition)}/>
      <FullCardArtwork name={definition?.name ?? '카드'} imageUrl={cosmetic.src} fallbackImageUrl={definition?.imageUrl}>
      <CardRenderer
        cardId={card.definitionId} cosmeticOwnerId={cosmeticOwnerId}
        name={definition?.name ?? '알 수 없는 카드'}
        cardType={card.cardType}
        cost={card.currentCost}
        attack={card.currentAttack}
        health={card.currentHealth}
         rulesText={getCardRuntimeRulesText(card, definition?.rulesText ?? '효과 없음')}
        imageUrl={definition?.imageUrl}
        rarity={definition?.rarity}
        size="detail"
        className="mx-auto w-full max-w-[260px]"
        showRules={false}
        imageDisplaySettings={definition}
          runtimeKeywords={getActiveCardKeywords(card)}
          keywordConfig={{ ...definition?.effectConfig, armor: card.grantedText?.armor ?? card.armor }}
         isSilenced={card.isSilenced}
         isStunned={card.isStunned}
         isAbilityDisabled={card.isAbilityDisabled}
         dodgeCharges={card.dodgeCharges ?? (card.dodgeAvailable ? 1 : 0)}
         countdownTurns={card.grantedText?.countdownTurns ?? card.countdownTurns}
         countdownRemaining={card.countdownRemaining}
         countdownResolved={card.countdownResolved}
         isChampionToken={card.isChampionToken}
         isToken={card.isToken}
         isSilenceImmune={card.isSilenceImmune}
      />
      </FullCardArtwork>
      <div className="grid grid-cols-3 gap-2">
        <InspectorStat label="비용" value={card.currentCost} />
        <InspectorStat label="공격력" value={card.currentAttack} />
        <InspectorStat label="체력" value={card.currentHealth} />
      </div>
      <InspectorSection title="키워드" tone="amber">
        {keywords.length === 0 ? (
              <p className="text-[clamp(0.875rem,1.1vw,0.98rem)] text-neutral-500">고유 키워드 없음</p>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              {keywords.map((keyword) => (
                <span key={keyword.key} className="rounded-full border border-amber-500/60 bg-amber-950/60 px-3 py-1 text-[clamp(0.875rem,1.2vw,1.0625rem)] font-black text-amber-100">
                  {keyword.label}
                </span>
              ))}
            </div>
            <div className="space-y-1.5">
              {keywords.map((keyword) => (
                <p key={`${keyword.key}-description`} className="ko-readable-content text-neutral-300">
                  <strong className="font-bold text-amber-200">{keyword.label}:</strong> {keyword.description}
                  {KEYWORD_LOOKS[keyword.key] && <span className="mt-0.5 block text-[0.85em] text-neutral-400">필드에서는: {KEYWORD_LOOKS[keyword.key]}</span>}
                </p>
              ))}
            </div>
          </div>
        )}
      </InspectorSection>
      {tags.length > 0 && (
        <InspectorSection title="태그" tone="cyan">
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                data-testid="inspector-card-tag"
                aria-label={`${tag} 태그 카드 보기`}
                onClick={(event) => {
                  event.stopPropagation();
                  altInspectContext?.openTagExplorer(tag);
                }}
                className="pointer-events-auto rounded-full border border-cyan-500/60 bg-cyan-950/60 px-3 py-1 text-[clamp(0.875rem,1.2vw,1.0625rem)] font-black text-cyan-100 transition hover:bg-cyan-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <TagLabel tag={tag}/>
              </button>
            ))}
          </div>
        </InspectorSection>
      )}
      {statuses.length > 0 && (
        <InspectorSection title="현재 상태" tone="rose">
          <div className="flex flex-wrap gap-2">
            {statuses.map((status) => (
                <span key={status.key} className="rounded-full border border-rose-500/60 bg-rose-950/60 px-3 py-1 text-[clamp(0.875rem,1.2vw,1.0625rem)] font-black text-rose-100">
                {status.label}
              </span>
            ))}
          </div>
          <div className="mt-2 space-y-1.5">
            {statuses.map((status) => (
              <p key={`${status.key}-description`} className="ko-readable-content text-neutral-300">
                <strong className="font-bold text-rose-200">{status.label}:</strong> {status.description}
              </p>
            ))}
          </div>
        </InspectorSection>
      )}
      {card.draftMutation && <InspectorSection title="드래프트 변형" tone="neutral"><p>{card.draftMutation.name} · ATK {card.draftMutation.attack >= 0 ? '+' : ''}{card.draftMutation.attack} · HP {card.draftMutation.health >= 0 ? '+' : ''}{card.draftMutation.health} · 비용 {card.draftMutation.cost >= 0 ? '+' : ''}{card.draftMutation.cost}</p><p>{card.draftMutation.keywords.map(k => KEYWORD_LABELS[k]).join(' · ')}</p></InspectorSection>}
      <InspectorSection title="효과 설명" tone="neutral"><div className="ko-readable-content">
        <p data-testid="inspector-card-rules" className="whitespace-pre-wrap break-words text-[clamp(0.9375rem,1.25vw,1.125rem)] leading-[1.55] text-neutral-100">
          <CardRulesText text={rulesText} sourceDefinitionId={card.definitionId}/>
        </p>
      </div></InspectorSection>
      <CardIntroduction lore={definition?.lore}/>
      {card.isGenerated && card.lineage && (
        <div className="rounded-lg border border-neutral-800 bg-neutral-900/70 px-3 py-2 text-xs text-neutral-300">
          <strong className="text-amber-300">생성 출처 · </strong>
          {card.lineage.sourceDefinitionId
            ? getCardDefinition(card.lineage.sourceDefinitionId)?.name ?? '다른 카드의 효과'
            : card.lineage.sourceChampionId ? '챔피언 고유 능력' : '카드 효과'}
        </div>
      )}
      <div className="rounded-lg border border-neutral-800 bg-neutral-900/70 p-3">
        <div className="mb-2 text-[clamp(0.875rem,1.1vw,1rem)] font-black text-neutral-200">수치 변경</div>
        {numericChanges.length === 0 ? (
          <div className="text-[clamp(0.8125rem,1vw,0.9375rem)] text-neutral-500">변경 없음</div>
        ) : (
          <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {numericChanges.map((change, index) => (
              <div key={`${change.stat}-${change.before}-${change.after}-${index}`} className="rounded border border-neutral-800 px-2 py-1.5 text-[clamp(0.8125rem,1vw,0.9375rem)] text-neutral-400">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-neutral-300">{STAT_LABELS[change.stat]}</span>
                  <span className={change.after >= change.before ? 'text-emerald-300' : 'text-red-300'}>
                    {change.before} → {change.after}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-2 text-[clamp(0.75rem,0.95vw,0.875rem)] text-neutral-500">
                  <span>{change.delta >= 0 ? '+' : ''}{change.delta}</span>
                  {change.sourceName && <span>출처: {change.sourceName}</span>}
                  {change.turnNumber !== undefined && <span>턴 {matchTurnNumber(change.turnNumber!)}</span>}
                  {change.duration && <span>{change.duration === 'THIS_TURN' ? '현재 행동 턴까지' : change.duration === 'UNTIL_NEXT_TURN' ? '다음 행동 턴까지' : '영구 변경'}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function InspectorStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-neutral-800 bg-neutral-900/80 px-3 py-2.5 text-center">
      <div className="text-[0.8rem] font-bold text-neutral-500">{label}</div>
      <div className="mt-1 font-display text-[clamp(1.2rem,1.7vw,1.5rem)] font-black text-amber-200">{value}</div>
    </div>
  );
}

function InspectorSection({
  title,
  tone,
  children,
}: {
  title: string;
  tone: 'amber' | 'cyan' | 'rose' | 'neutral';
  children: ReactNode;
}) {
  const titleClass = {
    amber: 'text-amber-300',
    cyan: 'text-cyan-300',
    rose: 'text-rose-300',
    neutral: 'text-neutral-300',
  }[tone];
  return (
    <section data-inspector-section={title} className="rounded-lg border border-neutral-800 bg-black/20 p-3.5">
      <h4 className={`mb-2 text-[0.95rem] font-black tracking-wide ${titleClass}`}>{title}</h4>
      {children}
    </section>
  );
}

const STAT_LABELS: Record<NumericChangeStat, string> = {
  attack: '공격력',
  health: '체력',
  maxHealth: '최대 체력',
  currentHealth: '현재 체력',
  cost: '비용',
};

export function ChampionAbilityInspectContent({
  champion,
  available,
  unavailableReason,
}: {
  champion: ChampionState;
  available: boolean;
  unavailableReason: string;
}) {
  const ability =
    currentChampionAbility(champion)!;
  return (
    <div>
      <div className="text-[clamp(0.875rem,1.1vw,1rem)] font-bold tracking-widest text-blue-300">챔피언 고유 능력</div>
      <div className="my-3 font-display text-[clamp(1rem,1.3vw,1.125rem)] font-bold text-primary">비용 {ability.cost ?? champion.abilityCost} 골드</div>
      <p className="ko-readable-content text-neutral-300"><CardRulesText text={ability.description}/></p>
      {effectReferenceLabels(ability.effects,referenceCatalog()).map(ref=><p key={ref.id} className="ko-readable-content text-amber-200">효과가 참조하는 카드: {ref.name}</p>)}
      <div className={`mt-3 text-[clamp(0.875rem,1.1vw,1rem)] font-bold ${available ? 'text-emerald-300' : 'text-red-300'}`}>
        {available ? '현재 사용할 수 있습니다.' : unavailableReason}
      </div>
    </div>
  );
}

function FinisherCards({ ids }: { ids: string[] }) {
  const cards = ids.map((id) => getCardDefinition(id)).filter((card): card is NonNullable<typeof card> => Boolean(card));
  if (!cards.length) return null;
  return (
    <div className="ko-finisher-cards" data-testid="finisher-card-preview">
      {cards.map((card) => (
        <CardRenderer key={card.id} cardId={card.id} name={card.name} cardType={card.cardType} cost={card.cost} attack={card.attack} health={card.health}
          rulesText={card.rulesText ?? "효과 없음"} imageUrl={card.imageUrl} rarity={card.rarity as "NORMAL" | "EPIC" | "LEGENDARY" | "CHAMPION"} keywords={card.keywords} keywordConfig={card.effectConfig}
          imageDisplaySettings={{ imageDisplayMode: card.imageDisplayMode, imageScale: card.imageScale, imagePositionX: card.imagePositionX, imagePositionY: card.imagePositionY }}
          size="detail" className="w-full" />
      ))}
    </div>
  );
}

export function ChampionQuestInspectContent({ champion }: { champion: ChampionState }) {
  const quest = champion.quest;
  if (!quest) return <div className="text-sm text-neutral-400">피니셔 준비 조건이 없습니다.</div>;
  const finisherIds = [
    ...(quest.finisherChoices?.map((choice) => choice.cardDefinitionId) ?? []),
    ...(quest.finisher?.cardDefinitionId ? [quest.finisher.cardDefinitionId] : []),
    ...(quest.reward?.type === 'FINISHER' && quest.reward.cardDefinitionId ? [quest.reward.cardDefinitionId] : []),
  ].filter((id, index, all) => id && all.indexOf(id) === index);
  if (quest.finisherChoices?.length) return <div className="ko-quest-inspect"><FinisherCards ids={finisherIds} /><div><h3 className="mb-3 text-lg font-bold text-amber-200">피니셔 준비 · 선택지</h3><FinisherProgress champion={champion}/><p className="mt-3 text-xs text-neutral-400">하나를 획득하면 나머지는 이번 대전에서 비활성화됩니다. 동시에 달성하면 선택합니다.</p></div></div>;
  return (
    <div className="ko-quest-inspect">
    <FinisherCards ids={finisherIds} />
    <div>
      <div className="text-[clamp(0.875rem,1.1vw,1rem)] font-bold tracking-widest text-purple-300">피니셔 준비</div>
      <div className="mt-3 text-[clamp(0.8125rem,1vw,0.9375rem)] font-bold text-neutral-500">조건</div>
      <p className="ko-readable-content text-neutral-300"><CardRulesText text={quest.description}/></p>
      <div className="mt-3 text-[clamp(0.8125rem,1vw,0.9375rem)] font-bold text-neutral-500">진행</div>
      <div className="font-display text-[clamp(1rem,1.3vw,1.125rem)] font-black text-white">
        {champion.questCompleted
          ? '완료됨'
          : `${championPreparationProgress(champion).current} / ${championPreparationProgress(champion).required}`}
      </div>
      <div className="mt-3 text-[clamp(0.8125rem,1vw,0.9375rem)] font-bold text-neutral-500">피니셔 획득 / 현재 완료 효과</div>
      <p className="ko-readable-content text-neutral-300"><CardRulesText text={championQuestRewardText(champion)}/></p>
      <p className="mt-2 text-xs text-neutral-500">피니셔 카드 연계 전까지 기존 완료 효과가 적용됩니다.</p>
    </div>
    </div>
  );
}
