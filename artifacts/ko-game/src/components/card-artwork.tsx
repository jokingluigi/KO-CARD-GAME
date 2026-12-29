import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { isResizableImage, sizedImage, sizedSrcSet } from "../lib/sized-image";
import { fieldArt, focusedCardArt, noteArtImage, resolveCardArt, useArtBounds } from "../lib/card-art-view";
import type { ArtOpening } from '../lib/subject-art-fit';
import {
  normalizeImageDisplaySettings,
  type ImageDisplaySettings,
} from "../game/cards/types";

/** 이번 접속에서 이미 받은 그림의 실제 주소. 같은 그림이 손패 → 낸 카드 → 필드로 옮겨 갈 때 한순간 비지 않게 바로 깔아 준다 */
const received = new Map<string, string>();

export function CardArtwork(props: Parameters<typeof CardArtworkRequest>[0]) {
  return <CardArtworkRequest key={JSON.stringify([props.src,props.fallbackSrc])} {...props}/>;
}

function CardArtworkRequest({
  src,
  displayOverride,
  fallbackSrc,
  alt,
  className = "",
  imageDisplayMode,
  imageScale,
  imagePositionX,
  imagePositionY,
  interactive = false,
  onPositionChange,
  showHint = false,
  loading = "eager",
  maxImageScale = 2,
  artFit,
  artWindow,
  preserveImageSettings = false,
}: {
  maxImageScale?: 2 | 3;
  /** 선수 카드 그림: 인물 크기를 자동으로 맞춘다. field = 테두리 없는 필드 카드, card = 인쇄 테두리 카드 */
  artFit?: "field" | "card";
  artWindow?: ArtOpening;
  preserveImageSettings?: boolean;
  src?: string | null;
  displayOverride?: Partial<ImageDisplaySettings>;
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
  imageDisplayMode?: ImageDisplaySettings["imageDisplayMode"];
  imageScale?: number;
  imagePositionX?: number;
  imagePositionY?: number;
  interactive?: boolean;
  onPositionChange?: (position: Pick<ImageDisplaySettings, "imagePositionX" | "imagePositionY">) => void;
  showHint?: boolean;
  loading?: "eager" | "lazy";
}) {
  const [loadedSrc,setLoadedSrc]=useState<string|null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (retryTimer.current) clearTimeout(retryTimer.current); }, []);
  const [fallbackFailed,setFallbackFailed]=useState(false);
  const displaySrc=failed ? (fallbackSrc!==src?fallbackSrc:undefined) : src;
  const loaded=loadedSrc===displaySrc;
  // 2026-12-09: 그림이 바뀔 때(챔피언 표정·자세 등) 새 그림이 그려지기 전 한두 장면 동안 빈칸(검은 화면)이 보였다.
  // 새 그림이 준비될 때까지 바로 전 그림을 아래에 그대로 둔다.
  const lastLoaded=useRef<string|null>(null);
  const previousSrc=!loaded&&lastLoaded.current&&lastLoaded.current!==displaySrc?lastLoaded.current:null;
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPositionX: number;
    startPositionY: number;
  } | null>(null);
  useArtBounds(artFit ? displaySrc : null);
  const requested = normalizeImageDisplaySettings({
    imageDisplayMode,
    imageScale,
    imagePositionX,
    imagePositionY,
    ...(!failed ? displayOverride : {}),
  }, maxImageScale);
  const settings = resolveCardArt(displaySrc, requested, artFit === "card", preserveImageSettings);
  const focused = artFit ? focusedCardArt(displaySrc, requested, artFit, artWindow) : null;
  const field = focused ?? (artFit === "field" ? fieldArt(displaySrc) : null);

  useEffect(() => {setFailed(false);setFallbackFailed(false);}, [src,fallbackSrc]);

  // 그림 칸 크기를 재서 그만큼만 받는다 (srcset). 크기가 많이 바뀔 때만 다시 고른다.
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [boxW, setBoxW] = useState(0);
  const resizable = isResizableImage(displaySrc);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || !resizable) return;
    const pick = (w: number) =>
      setBoxW((old) => (w > 0 && (old === 0 || w > old * 1.25 || w < old * .6) ? Math.ceil(w) : old));
    // 그림이 나타날 때마다 즉시 재면 그때마다 레이아웃이 강제 계산된다(카드가 많으면 렉).
    // ResizeObserver는 레이아웃 직후 크기를 알려 주므로 그 값만 쓴다. 미지원 브라우저만 직접 잰다.
    if (typeof ResizeObserver === "undefined") {
      pick(el.getBoundingClientRect().width);
      return undefined;
    }
    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      const box = entry?.borderBoxSize?.[0];
      pick(box ? box.inlineSize : entry?.contentRect.width ?? 0);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [resizable, displaySrc]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!interactive || !onPositionChange || !src) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startPositionX: settings.imagePositionX,
      startPositionY: settings.imagePositionY,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !onPositionChange) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const nextPositionX = Math.min(
      100,
      Math.max(0, drag.startPositionX + ((event.clientX - drag.startClientX) / rect.width) * 100),
    );
    const nextPositionY = Math.min(
      100,
      Math.max(0, drag.startPositionY + ((event.clientY - drag.startClientY) / rect.height) * 100),
    );
    onPositionChange({ imagePositionX: nextPositionX, imagePositionY: nextPositionY });
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
  }


  // 필드 카드: 그림을 통째로 넣은 뒤 인물 자리에 맞춰 키운다. 아직 못 잰 새 그림은 칸을 꽉 채워 보여 준다.
  const warm = !loaded && !previousSrc && displaySrc ? received.get(displaySrc) : undefined;
  const imageStyle = field || artFit === "field" ? (field
    ? { objectFit: "contain", objectPosition: "50% 50%", transform: `translate(${field.x}%, ${field.y}%) scale(${field.scale})`, transformOrigin: "50% 50%" } as const
    : { objectFit: "cover", objectPosition: "50% 18%" } as const) : {
    objectFit: settings.imageDisplayMode === "CONTAIN" ? "contain" : "cover",
    objectPosition: `${settings.imagePositionX}% ${settings.imagePositionY}%`,
    transform: `scale(${settings.imageScale})`,
    transformOrigin: `${settings.imagePositionX}% ${settings.imagePositionY}%`,
  } as const;

  if (!displaySrc || fallbackFailed) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-neutral-950 ${className}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={interactive ? { touchAction: "none" } : undefined}
      >
        <span className="-rotate-12 font-display text-[10px] tracking-wider text-neutral-600">
          이미지 없음
        </span>
      </div>
    );
  }

  return (
    <div
      ref={boxRef}
      className={`relative overflow-hidden ${interactive ? "cursor-grab active:cursor-grabbing" : ""} ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      style={{ ...(interactive ? { touchAction: "none" as const } : {}), ...(focused && artFit === 'card' && artWindow ? { backgroundColor: '#000', clipPath: `inset(${artWindow.top * 100}% ${(1 - artWindow.right) * 100}% ${(1 - artWindow.bottom) * 100}% ${artWindow.left * 100}%)` } : {}) }}
    >
      {/* 불러오는 중: 빛이 지나가는 자리 표시. 실패하면 위의 '이미지 없음'으로 구분된다 (V12). */}
      {!loaded&&previousSrc&&<img aria-hidden="true" src={previousSrc} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none" style={imageStyle}/>}
      {!loaded&&!previousSrc&&!warm&&<span aria-hidden="true" data-art-placeholder className="ko-art-loading pointer-events-none absolute inset-0 border border-neutral-800 bg-neutral-950/40"/>}
      {/* 2026-12-20: 크게 보여 주는 카드(주문 사용·피니셔)는 큰 그림이 올 때까지 손패에서 이미 받아 둔 작은 그림을 먼저 깔아 둔다(검은 빈 칸 방지) */}
      {warm&&<img aria-hidden="true" src={warm} alt="" draggable={false} decoding="sync" className="absolute inset-0 h-full w-full select-none" style={imageStyle}/>}
      {!loaded&&!previousSrc&&!warm&&resizable&&boxW>=150&&<img aria-hidden="true" src={sizedImage(displaySrc,256)} alt="" draggable={false} decoding="async" className="absolute inset-0 h-full w-full select-none" style={imageStyle}/>}
      {(!resizable || boxW > 0) && <img
        key={`${displaySrc}:${retry}`}
        data-art-loading={!loaded}
        onLoad={event=>{if(artFit)noteArtImage(displaySrc,event.currentTarget);if(displaySrc&&event.currentTarget.currentSrc){if(received.size>600)received.clear();received.set(displaySrc,event.currentTarget.currentSrc);}lastLoaded.current=displaySrc??null;setLoadedSrc(displaySrc??null);}}
        src={displaySrc}
        srcSet={resizable ? sizedSrcSet(displaySrc) : undefined}
        sizes={resizable ? `${Math.ceil(boxW * Math.max(1, field ? field.scale : settings.imageScale))}px` : undefined}
        loading={loading}
        decoding="async"
        alt={alt}
        draggable={false}
        className="absolute inset-0 h-full w-full select-none"
        style={imageStyle}
        onDragStart={(event) => event.preventDefault()}
        onError={() => {
          if (resizable && retry < 3) {
            if (retryTimer.current) clearTimeout(retryTimer.current);
            retryTimer.current = setTimeout(() => setRetry(value => value + 1), 3000 * 2 ** retry);
          } else if (failed) setFallbackFailed(true);
          else { setRetry(0); setFailed(true); }
        }}
      />}
      {showHint && (
        <span className="pointer-events-none absolute inset-x-2 bottom-2 z-10 rounded bg-black/65 px-2 py-1 text-center text-[10px] font-bold text-white">
          드래그해서 이미지 위치 조절
        </span>
      )}
    </div>
  );
}
