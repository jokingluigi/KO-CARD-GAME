import "./card-tilt.css";
import type { PointerEvent as ReactPointerEvent } from "react";
import {RecoverableArtwork} from "./recoverable-artwork";
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';

const ArtworkContext = createContext<((name: string, imageUrl: string, fallbackImageUrl?:string|null) => void) | null>(null);

export function FullArtworkProvider({ children }: { children: ReactNode }) {
  const [artwork, setArtwork] = useState<{ name: string; imageUrl: string;fallbackImageUrl?:string|null } | null>(null);
  return <ArtworkContext.Provider value={(name, imageUrl,fallbackImageUrl) => setArtwork({ name, imageUrl,fallbackImageUrl })}>
    {children}
    <ArtworkDialog name={artwork?.name ?? ''} imageUrl={artwork?.imageUrl} fallbackImageUrl={artwork?.fallbackImageUrl} open={artwork !== null}
      onOpenChange={(nextOpen) => { if (!nextOpen) setArtwork(null); }} />
  </ArtworkContext.Provider>;
}

function ArtworkDialog({ name, imageUrl,fallbackImageUrl, open, onOpenChange }: {
  name: string; imageUrl?: string | null;fallbackImageUrl?:string|null; open: boolean; onOpenChange: (open: boolean) => void;
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent overlayClassName="!z-[250]" className="!z-[260] flex max-h-[96dvh] max-w-[min(96vw,1050px)] flex-col items-center border-neutral-700 bg-neutral-950 p-3 text-white">
      <DialogTitle className="self-start text-sm">{name} · 풀 일러스트</DialogTitle><DialogDescription className="sr-only">{name} 원본 이미지를 크게 볼 수 있습니다.</DialogDescription>
      {imageUrl && <RecoverableArtwork src={imageUrl} fallbackSrc={fallbackImageUrl} alt={`${name} 전체 일러스트`} className="max-h-[76dvh] max-w-full object-contain" />}
    </DialogContent>
  </Dialog>;
}

/** Artwork opens from the illustration area without changing the card frame. */
/**
 * 2026-12-12: 카드 크게 보기에서 손가락·마우스를 따라 카드가 살짝 기울고, 빛이 그 자리를 스친다(최대 7도).
 * transform만 바꿔 가볍고, '움직임 줄이기'면 기울지 않는다.
 */
function tiltMove(event: ReactPointerEvent<HTMLDivElement>) {
  const el = event.currentTarget;
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const r = el.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (event.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (event.clientY - r.top) / r.height));
  el.style.setProperty("--tilt-x", `${((.5 - y) * 14).toFixed(2)}deg`);
  el.style.setProperty("--tilt-y", `${((x - .5) * 14).toFixed(2)}deg`);
  el.style.setProperty("--glare-x", `${(x * 100).toFixed(1)}%`);
  el.style.setProperty("--glare-y", `${(y * 100).toFixed(1)}%`);
  el.dataset.tilting = "true";
}
function tiltReset(event: ReactPointerEvent<HTMLDivElement>) {
  const el = event.currentTarget;
  el.style.setProperty("--tilt-x", "0deg"); el.style.setProperty("--tilt-y", "0deg");
  delete el.dataset.tilting;
}

export function FullCardArtwork({ name, imageUrl,fallbackImageUrl, children }: {
  name: string;
  imageUrl?: string | null;
  fallbackImageUrl?:string|null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const openShared = useContext(ArtworkContext);
  return <>
    <div className="ko-card-tilt relative mx-auto w-full max-w-[320px]" onPointerMove={tiltMove} onPointerLeave={tiltReset} onPointerCancel={tiltReset}>
      {children}
      <span className="ko-card-tilt__glare" aria-hidden="true" />
      {imageUrl && <button type="button" aria-label={`${name} 풀 일러스트 보기`}
        className="pointer-events-auto absolute left-[12%] right-[12%] top-[16%] bottom-[34%] z-40 cursor-zoom-in rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
        onClick={(event) => { event.stopPropagation(); if (openShared) openShared(name, imageUrl,fallbackImageUrl); else setOpen(true); }} />}
    </div>
    {!openShared && <ArtworkDialog name={name} imageUrl={imageUrl} fallbackImageUrl={fallbackImageUrl} open={open} onOpenChange={setOpen} />}
  </>;
}
