import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./targeting-arrow.css";
import { flinch, startAimTension, stopAimTension } from "./hit-feel";
import { aimLethalLock } from "./hit-feel-4";
import { fxRoot } from '../lib/fx-root';

/**
 * Hearthstone's aiming arrow: while an attacker or an effect is choosing a target, a curved
 * arrow runs from the source to the pointer; over a legal target its head becomes a reticle.
 * Pointer-only and purely visual: it never handles clicks.
 */
export function TargetingArrow({ sourceId, validIds, championValid, koIds }: {
  /** data-card-instance-id of the source card, or "champion" for the viewer's champion. */
  sourceId: string | null;
  validIds: ReadonlySet<string>;
  /** Whether the opposing champion is a legal target. */
  championValid: boolean;
  /** 4차 17: 이번 공격으로 확실히 쓰러뜨릴 수 있는 카드(K.O. 표시). 휴대폰은 화살표가 없어도 표시가 뜬다. */
  koIds?: ReadonlySet<string>;
}) {
  const [pointer, setPointer] = useState<{ x: number; y: number; valid: boolean; ko?: boolean } | null>(null);
  const valid = useRef({ validIds, championValid, koIds });
  valid.current = { validIds, championValid, koIds };
  const koKey = koIds ? [...koIds].sort().join(",") : "";
  useEffect(() => {
    if (!sourceId || !koKey) return;
    const marked: HTMLElement[] = [];
    for (const id of koKey.split(",")) {
      const node = document.querySelector<HTMLElement>(`[data-card-instance-id="${CSS.escape(id)}"]`);
      if (node) { node.dataset.koPreview = "true"; marked.push(node); }
    }
    return () => { for (const node of marked) delete node.dataset.koPreview; };
  }, [sourceId, koKey]);
  useEffect(() => {
    setPointer(null);
    if (!sourceId) return;
    // 7. 조준하는 동안 내 카드가 힘을 모으며 떨리고 낮은 긴장음이 깔린다
    const sourceNode = sourceId === "champion"
      ? document.querySelector<HTMLElement>(".ko-player-champion .ko-portrait-window")
      : document.querySelector<HTMLElement>(`[data-card-instance-id="${CSS.escape(sourceId)}"]`);
    startAimTension(sourceNode);
    let lastTarget: Element | null = null;
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const el = event.target instanceof Element ? event.target : null;
      const cardNode = el?.closest<HTMLElement>("[data-card-instance-id]") ?? null;
      const card = cardNode?.dataset.cardInstanceId;
      const cardOk = card !== undefined && card !== sourceId && valid.current.validIds.has(card);
      const champNode = valid.current.championValid ? el?.closest<HTMLElement>(".ko-opponent-champion") ?? null : null;
      const ok = cardOk || Boolean(champNode);
      // 8. 화살표가 닿은 상대가 움찔
      const hit = cardOk ? cardNode : champNode ? champNode.querySelector<HTMLElement>(".ko-portrait-window") ?? champNode : null;
      if (hit !== lastTarget) {
        lastTarget = hit;
        if (hit) flinch(hit);
        // 4차 17: '잡을 수 있는' 대상에 조준이 걸리면 톡 + 작은 확인음
        if (hit && cardOk && card && valid.current.koIds?.has(card)) aimLethalLock(event.clientX);
      }
      setPointer({ x: event.clientX, y: event.clientY, valid: ok, ko: Boolean(cardOk && card && valid.current.koIds?.has(card)) });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); stopAimTension(); };
  }, [sourceId]);
  if (!sourceId || !pointer) return null;
  const node = sourceId === "champion"
    ? document.querySelector(".ko-player-champion .ko-portrait-window") ?? document.querySelector(".ko-player-champion")
    : document.querySelector(`[data-card-instance-id="${CSS.escape(sourceId)}"]`);
  const r = node?.getBoundingClientRect();
  if (!r) return null;
  const sx = r.left + r.width / 2, sy = r.top + r.height / 2;
  const dx = pointer.x - sx, dy = pointer.y - sy, dist = Math.hypot(dx, dy);
  if (dist < 40) return null;
  // Bow the arrow upward like a thrown line.
  const cx = sx + dx / 2, cy = sy + dy / 2 - Math.min(140, dist * .35);
  const ex = pointer.x, ey = pointer.y;
  const angle = Math.atan2(ey - cy, ex - cx) * 180 / Math.PI;
  const path = `M${sx.toFixed(1)} ${sy.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  return createPortal(
    <svg className={`ko-target-arrow${pointer.valid ? " ko-target-arrow--locked" : ""}${pointer.ko ? " ko-target-arrow--ko" : ""}`} aria-hidden="true" width="100%" height="100%">
      <path className="ko-target-arrow__glow" d={path} />
      <path className="ko-target-arrow__body" d={path} />
      {pointer.valid ? (
        <g transform={`translate(${ex} ${ey})`}>
          {/* spin lives on an inner group so it turns around the reticle's own centre */}
          <g className="ko-target-arrow__reticle">
            <circle r="22" /><circle r="9" />
            <path d="M-32 0H-14M14 0H32M0 -32V-14M0 14V32" />
          </g>
        </g>
      ) : (
        <path className="ko-target-arrow__head" d="M0 -15 L26 0 L0 15 L6 0 Z" transform={`translate(${ex} ${ey}) rotate(${angle.toFixed(1)}) translate(-14 0)`} />
      )}
    </svg>,
    fxRoot(),
  );
}
