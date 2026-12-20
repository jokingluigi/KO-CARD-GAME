import { audioManager } from "../audio/audio-manager";
import {cloneRenderedCard} from './rendered-card-clone';
import {handGestureIntent} from './player-ux/gesture-intent';
import { useEffect, useRef, type RefObject } from "react";
import { getLegalActions, type GameState, type BoardSlot } from "@/game";
import { hasPositionEffect } from "@/lib/position-keyword";
import {
  rectSnapshot,
  type CardAnimationRect,
} from "./card-play-animation-utils";
import { prefersReducedMotion } from "./presentation-config";
import { createSwing, stepSwing, swingTarget, swingTransform, type SwingState } from "./card-swing-physics";
import { viewportHeight, viewportWidth } from "../lib/viewport-size";
import { fxRoot } from '../lib/fx-root';

type Props = {
  state: GameState;
  enabled: boolean;
  selectedCardId: string | null;
  hand: RefObject<Map<string, HTMLDivElement>>;
  slots: RefObject<Map<number, HTMLDivElement>>;
  select: (id: string) => void;
  cancel: (id: string) => void;
  summon: (
    slot: BoardSlot,
    geometry: { source: CardAnimationRect; target: CardAnimationRect },
  ) => void;
  spell: (id: string, source: CardAnimationRect, drop: {x:number;y:number}) => void;
};
/** Local pointer presentation only. Drop calls the same validated actions as tap. */
export function BattleCardDrag(props: Props) {
  const latest = useRef(props);
  latest.current = props;
  const cancelRef = useRef<() => void>(() => {});
  const validateRef=useRef(()=>{});
  useEffect(()=>validateRef.current(),[props.state]);
  useEffect(() => {
    cancelRef.current();
  }, [props.enabled, props.state.gameId, props.state.turn]);
  useEffect(() => {
    type Gesture = {
      id: string;
      pointer: number;
      node: HTMLDivElement;
      startX: number;
      startY: number;
      offsetX: number;
      offsetY: number;
      source: CardAnimationRect;
      ghost: HTMLElement | null;
      slot: number | null;
      /** 포지션 카드면 끄는 동안 칸마다 L/R 효과 표시 */
      position: boolean;
      started: boolean;
      lastX: number;
      lastY: number;
      lastAt: number;
      /** Smoothed pointer velocity (px/ms) feeding the swing springs. */
      vx: number;
      vy: number;
      x: number;
      y: number;
      lift: number;
      swing: SwingState;
      frame: number | null;
    };
    let gesture: Gesture | null = null,
      suppressUntil = 0;
    const returns = new Map<HTMLElement, HTMLDivElement>();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const returnFrames = new Set<number>();
    const clearMarks = () => {
      for (const node of latest.current.slots.current.values()) {
        delete node.dataset.dragValid;
        delete node.dataset.dragHover;
        node.querySelector(":scope > .ko-position-hint")?.remove();
      }
      removeSplit();
    };
    // 포지션(SWITCH_EFFECT_BRANCH) 효과가 있는 카드인지 — 끄는 동안 칸에 L/R 표시를 붙이기 위해
    const hasPosition = (id: string) =>
      hasPositionEffect(latest.current.state.players[0].hand.find((c) => c.instanceId === id));
    // 포지션 카드를 드는 동안: 내 필드 가운데 금색 세로선 + 손가락이 있는 쪽 절반(두 칸) 강조
    let splitLine: HTMLElement | null = null, splitHalf: HTMLElement | null = null, splitOther: HTMLElement | null = null;
    let splitRects: { line: { x: number; top: number; height: number }; L: DOMRect; R: DOMRect } | null = null;
    const removeSplit = () => { splitLine?.remove(); splitHalf?.remove(); splitOther?.remove(); splitLine = splitHalf = splitOther = null; splitRects = null; };
    const showSplit = (nearest: number | null) => {
      if (!splitRects) {
        const r = [0, 1, 2, 3].map((slot) => latest.current.slots.current.get(slot)?.getBoundingClientRect());
        if (r.some((rect) => !rect || !rect.width)) return;
        const [a, b, c, d] = r as DOMRect[];
        const top = Math.min(a.top, d.top) - 14, bottom = Math.max(a.bottom, d.bottom) + 14;
        const union = (x: DOMRect, y: DOMRect) => new DOMRect(x.left - 4, Math.min(x.top, y.top) - 4, y.right - x.left + 8, Math.max(x.bottom, y.bottom) - Math.min(x.top, y.top) + 8);
        splitRects = { line: { x: (b.right + c.left) / 2, top, height: bottom - top }, L: union(a, b), R: union(c, d) };
      }
      if (!splitLine) {
        splitLine = document.createElement("div");
        splitLine.className = "ko-position-split-line";
        splitLine.setAttribute("aria-hidden", "true");
        Object.assign(splitLine.style, { left: `${splitRects.line.x}px`, top: `${splitRects.line.top}px`, height: `${splitRects.line.height}px` });
        splitHalf = document.createElement("div");
        splitHalf.className = "ko-position-split-half";
        splitHalf.setAttribute("aria-hidden", "true");
        splitOther = document.createElement("div");
        splitOther.className = "ko-position-split-other";
        splitOther.setAttribute("aria-hidden", "true");
        fxRoot().append(splitOther, splitHalf, splitLine);
      }
      const half = nearest === null ? null : nearest <= 1 ? splitRects.L : splitRects.R;
      if (!half) { delete splitHalf!.dataset.on; delete splitOther!.dataset.on; return; }
      const other = half === splitRects.L ? splitRects.R : splitRects.L;
      Object.assign(splitHalf!.style, { left: `${half.left}px`, top: `${half.top}px`, width: `${half.width}px`, height: `${half.height}px` });
      Object.assign(splitOther!.style, { left: `${other.left}px`, top: `${other.top}px`, width: `${other.width}px`, height: `${other.height}px` });
      splitHalf!.dataset.on = "";
      splitOther!.dataset.on = "";
    };
    const positionHint = (node: HTMLDivElement, slot: number, show: boolean, hover: boolean) => {
      let hint = node.querySelector<HTMLElement>(":scope > .ko-position-hint");
      if (!show) { hint?.remove(); return; }
      if (!hint) {
        hint = document.createElement("span");
        hint.className = "ko-position-hint";
        hint.setAttribute("aria-hidden", "true");
        hint.textContent = slot <= 1 ? "L 효과" : "R 효과";
        node.appendChild(hint);
      }
      if (hover) hint.dataset.on = ""; else delete hint.dataset.on;
    };
    const allowed = (id: string) =>
      getLegalActions(
        latest.current.state,
        latest.current.state.players[0].id,
      ).filter((a) => "cardInstanceId" in a && a.cardInstanceId === id);
    const clean = (restore = false) => {
      const g = gesture;
      if (!g) return;
      gesture = null;
      if (g.frame !== null) cancelAnimationFrame(g.frame);
      // Settle flat before the return flight so it starts from the card's real position.
      if (g.ghost && g.started) {
        g.ghost.style.transformOrigin = "";
        g.ghost.style.transform = `translate3d(${g.x}px,${g.y}px,0) scale(${prefersReducedMotion()?1:1.04})`;
      }
      clearMarks();
      delete g.node.dataset.dragging;
      try {
        if (g.node.hasPointerCapture(g.pointer))
          g.node.releasePointerCapture(g.pointer);
      } catch {}
      if (g.started) suppressUntil = performance.now() + 450;
      if (restore && g.ghost && !prefersReducedMotion()) {
        const ghost = g.ghost;
        returns.set(ghost, g.node);
        g.node.dataset.dragReturning = "true";
        // The selected hand card is still settling when cancellation commits.
        // Follow its live rectangle instead of flying to an obsolete selected pose.
        const start = new DOMMatrixReadOnly(getComputedStyle(ghost).transform);
        const startX = start.m41, startY = start.m42;
        const startScale = Math.hypot(start.m11,start.m12);
        const startAngle = Math.atan2(start.m12,start.m11)*180/Math.PI;
        const began = performance.now();
        const finish = () => {
          if (!returns.delete(ghost)) return;
          ghost.remove();
          delete g.node.dataset.dragReturning;
        };
        const step = () => {
          if (!returns.has(ghost)) return;
          if (!g.node.isConnected || prefersReducedMotion()) {finish();return;}
          const r = g.node.getBoundingClientRect();
          const t = Math.min(1,(performance.now()-began)/220),ease=1-Math.pow(1-t,3);
          const targetX=r.left+(r.width-g.source.width)/2;
          const targetY=r.top+(r.height-g.source.height)/2;
          const x=startX+(targetX-startX)*ease;
          const y=startY+(targetY-startY)*ease-Math.sin(Math.PI*t)*Math.min(12,Math.hypot(r.left-startX,r.top-startY)*.03);
          const targetScale=r.width/Math.max(1,g.source.width);
          ghost.style.transform=`translate3d(${x}px,${y}px,0) rotate(${startAngle*(1-ease)}deg) scale(${startScale+(targetScale-startScale)*ease})`;
          ghost.style.boxShadow=`0 ${12*(1-ease)}px ${10*(1-ease)}px #0008`;
          if(t>=1){finish();return;}
          schedule();
        };
        const schedule = () => {
          const frame=requestAnimationFrame(()=>{returnFrames.delete(frame);step();});
          returnFrames.add(frame);
        };
        schedule();
        const timer=setTimeout(()=>{timers.delete(timer);finish();},280);
        timers.add(timer);
      } else g.ghost?.remove();
    };
    const cancel = () => {
      const g = gesture;
      clean(true);
      if (g?.started) latest.current.cancel(g.id);
    };
    cancelRef.current = cancel;
    validateRef.current=()=>{if(gesture&&!allowed(gesture.id).length)cancel();};
    const down = (e: PointerEvent) => {
      suppressUntil = 0; // A new gesture must never lose its intentional click.
      if (!latest.current.enabled || e.button !== 0 || !e.isPrimary || gesture)
        return;
      const target = e.target as Element;
      const info = target.closest("[data-touch-inspect-trigger]");
      if (!info && target.closest("button,a,input,select"))
        return;
      const entry = Array.from(latest.current.hand.current).find(([id, n]) =>
        n.contains(target) || Boolean(info && n.parentElement?.contains(info)),
      );
      if (!entry || allowed(entry[0]).length === 0) return;
      for(const [ghost,source] of returns)if(source===entry[1]){ghost.remove();returns.delete(ghost);delete source.dataset.dragReturning;}
      const [id, node] = entry,
        r = node.getBoundingClientRect();
      gesture = {
        id,
        node,
        pointer: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastAt: performance.now(),
        vx: 0,
        vy: 0,
        x: r.left,
        y: r.top,
        lift: 0,
        swing: createSwing(),
        frame: null,
        offsetX: e.clientX - r.left,
        offsetY: e.clientY - r.top,
        source: rectSnapshot(r),
        ghost: null,
        slot: null,
        position: hasPosition(id),
        started: false,
      };
    };
    const move = (e: PointerEvent) => {
      const g = gesture;
      if (!g || e.pointerId !== g.pointer) return;
      const dx = e.clientX - g.startX,
        dy = e.clientY - g.startY;
      if (!g.started) {
        const intent=handGestureIntent(dx,dy,e.pointerType==="touch");
        if(intent==="WAIT")return;
        // Horizontal touch movement belongs to the hand scroller.
        if (intent==="SCROLL") {
          window.dispatchEvent(new Event("ko-card-gesture-start"));
          clean();
          return;
        }
        g.started = true;
        window.dispatchEvent(new Event("ko-card-gesture-start"));
        g.node.dataset.dragging = "true";
        const ghost = cloneRenderedCard(g.node);
        g.ghost = ghost;
        ghost.removeAttribute("id");
        ghost.removeAttribute("data-dragging");
        ghost.removeAttribute("data-drag-returning");
        ghost.removeAttribute("role");
        ghost.setAttribute("aria-hidden", "true");
        ghost.inert = true;
        ghost.classList.add("ko-card-drag-ghost");
        ghost.classList.remove("ko-hand-card--selected");
        Object.assign(ghost.style, {
          position: "fixed",
          left: "0",
          top: "0",
          margin: "0",
          transition: "none",
          animation: "none",
          zIndex: "260",
          pointerEvents: "none",
        });
        fxRoot().appendChild(ghost);
        // Picking a card up off the hand: a quick paper whoosh.
        audioManager.playImpactOverlay(import.meta.env.BASE_URL+'sfx/card-lift.wav',34,3);
        try {
          g.node.setPointerCapture(e.pointerId);
        } catch {}
        if (!prefersReducedMotion()) {
          // The card hangs from where it was grabbed and swings on springs every frame,
          // so it keeps wobbling and settles even after the pointer stops.
          ghost.style.transformOrigin = `${g.offsetX}px ${g.offsetY}px`;
          let last = performance.now();
          const tick = () => {
            if (gesture !== g || !g.ghost) return;
            const now = performance.now(), dt = now - last;
            last = now;
            // Pointer events stop when the hand stops: let the measured speed die away.
            const idle = now - g.lastAt;
            if (idle > 24) { const fade = Math.pow(.82, dt / 16); g.vx *= fade; g.vy *= fade; }
            g.swing = stepSwing(g.swing, swingTarget(g.vx, g.vy), dt);
            const pose = swingTransform(g.swing);
            g.ghost.style.transform = `translate3d(${g.x}px,${g.y}px,0) ${pose.transform} scale(1.06)`;
            g.ghost.style.boxShadow = `${(pose.shadowX).toFixed(1)}px ${(14 + g.lift + pose.shadowY).toFixed(1)}px ${(12 + g.lift * .5).toFixed(1)}px #0009`;
            g.frame = requestAnimationFrame(tick);
          };
          g.frame = requestAnimationFrame(tick);
        }
        if (latest.current.selectedCardId !== g.id) latest.current.select(g.id);
      }
      e.preventDefault();
      e.stopPropagation();
      const actions = allowed(g.id),
        valid = actions.flatMap((a) =>
          a.type === "PLAY_WRESTLER" ? [a.boardSlot] : [],
        );
      let nearest: number | null = null,
        distance = Infinity;
      for (const [slot, node] of latest.current.slots.current) {
        node.dataset.dragValid = String(valid.includes(slot as BoardSlot));
        delete node.dataset.dragHover;
        const r = node.getBoundingClientRect(),
          gap = Math.hypot(
            Math.max(r.left - e.clientX, 0, e.clientX - r.right),
            Math.max(r.top - e.clientY, 0, e.clientY - r.bottom),
          );
        if (valid.includes(slot as BoardSlot) && gap <= 12 && gap < distance) {
          nearest = slot;
          distance = gap;
        }
      }
      g.slot = nearest;
      if (nearest !== null)
        latest.current.slots.current.get(nearest)!.dataset.dragHover = "true";
      if (g.position)
        for (const [slot, node] of latest.current.slots.current)
          positionHint(node, slot, valid.includes(slot as BoardSlot), slot === nearest);
      if (g.position) showSplit(nearest);
      if (g.position && g.ghost) {
        // 끄는 카드가 칸을 덮어 칸의 표시가 가려지므로, 들고 있는 카드 위에도 지금 칸의 효과를 띄운다
        let tag = g.ghost.querySelector<HTMLElement>(":scope > .ko-position-ghost-tag");
        if (!tag) {
          tag = document.createElement("span");
          tag.className = "ko-position-ghost-tag";
          tag.setAttribute("aria-hidden", "true");
          g.ghost.appendChild(tag);
        }
        const label = nearest === null ? "" : nearest <= 1 ? "L 효과 발동" : "R 효과 발동";
        if (tag.textContent !== label) tag.textContent = label;
        tag.hidden = !label;
      }
      const now = performance.now(), elapsed = Math.max(4, now - g.lastAt);
      g.vx = g.vx * .6 + ((e.clientX - g.lastX) / elapsed) * .4;
      g.vy = g.vy * .6 + ((e.clientY - g.lastY) / elapsed) * .4;
      g.lastX = e.clientX;
      g.lastY = e.clientY;
      g.lastAt = now;
      g.lift = Math.min(24,Math.abs(dy)*.08);
      g.x = Math.max(0, Math.min(viewportWidth() - g.source.width, e.clientX - g.offsetX));
      g.y = Math.max(0, Math.min(viewportHeight() - g.source.height, e.clientY - g.offsetY));
      if (prefersReducedMotion() || g.frame === null) {
        g.ghost!.style.boxShadow = `0 ${8+g.lift}px ${6+g.lift*.4}px #0008`;
        g.ghost!.style.transform = `translate3d(${g.x}px,${g.y}px,0) scale(${prefersReducedMotion()?1:1.025})`;
      }
    };
    const up = (e: PointerEvent) => {
      const g = gesture;
      if (!g || g.pointer !== e.pointerId) return;
      if (!g.started) {
        clean();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const p = latest.current,
        actions = allowed(g.id),
        slot = g.slot,
        source = g.ghost
          ? rectSnapshot(g.ghost.getBoundingClientRect())
          : g.source;
      const target = slot !== null ? p.slots.current.get(slot) : null;
      if (
        p.enabled &&
        target &&
        actions.some((a) => a.type === "PLAY_WRESTLER" && a.boardSlot === slot)
      ) {
        const geometry = {
          source,
          target: rectSnapshot(target.getBoundingClientRect()),
        };
        clean();
        p.summon(slot as BoardSlot, geometry);
        return;
      }
      // Display:contents has no box. Accept actual fields and both champion
      // portraits, including a spell dropped directly onto a champion.
      const castArea = Array.from(g.node.closest('.ko-game-shell')?.querySelectorAll(
        '.ko-opponent-board-row,.ko-player-board-row,.ko-opponent-champion,.ko-player-champion',
      ) ?? []).some(node => {
        const r=node.getBoundingClientRect();
        return r.width>0&&r.height>0&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
      });
      if (p.enabled && actions.some(a=>a.type==='PLAY_TECHNIQUE') && castArea) {
        clean();
        p.spell(g.id, source, {x:e.clientX,y:e.clientY});
        return;
      }
      cancel();
    };
    const click = (e: MouseEvent) => {
      if (performance.now() < suppressUntil && e.detail !== 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    const lost = (e: PointerEvent) => {
      if (gesture && e.pointerId===gesture.pointer && e.target===gesture.node) cancel();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    const hidden = () => {
      if (document.hidden) cancel();
    };
    const pointerCancel = (event: PointerEvent) => { if (gesture?.pointer === event.pointerId) cancel(); };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointermove", move, {
      capture: true,
      passive: false,
    });
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", pointerCancel, true);
    document.addEventListener("lostpointercapture", lost, true);
    document.addEventListener("click", click, true);
    document.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("resize", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("ko-gamepad-cancel", cancel);
    return () => {
      clean();
      returns.forEach((source,ghost) => {ghost.remove();delete source.dataset.dragReturning;});
      timers.forEach(clearTimeout);
      returnFrames.forEach(cancelAnimationFrame);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointermove", move, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", pointerCancel, true);
      document.removeEventListener("lostpointercapture", lost, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("resize", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("ko-gamepad-cancel", cancel);
    };
  }, [props.state.gameId]);
  return null;
}
