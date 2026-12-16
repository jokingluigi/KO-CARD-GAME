import type { CSSProperties } from "react";
import {
  OBSERVER_KINDS,
  type ObserverConfig,
  type ObserverKind,
} from "@workspace/cosmetics";
import "./observer.css";
export function ObserverSprite({
  kind,
  imageUrl,
  reaction,
  compact = false,
  narrow = false,
}: {
  kind: ObserverKind;
  imageUrl?: string | null;
  reaction: ObserverConfig["reactions"][ObserverKind];
  compact?: boolean;
  narrow?: boolean;
}) {
  const scale = narrow ? 34 / 62 : 1;
  const index = OBSERVER_KINDS.indexOf(kind),
    sheet = import.meta.env.BASE_URL + "observer/reactions-v1.webp";
  if (imageUrl)
    return (
      <img
        className={"ko-observer-art " + (compact ? "is-face" : "")}
        src={imageUrl}
        alt=""
        draggable={false}
        style={{ objectPosition: `${reaction.focusX}% ${reaction.focusY}%` }}
      />
    );
  const style = compact
    ? {
        backgroundImage: `url("${sheet}")`,
        backgroundSize: `${384 * scale}px ${256 * scale}px`,
        backgroundPosition: `${(-(index % 3) * 128 - 33) * scale}px ${(-Math.floor(index / 3) * 128 - (index === 4 ? 22 : 12)) * scale}px`,
      }
    : {
        backgroundImage: `url("${sheet}")`,
        backgroundSize: "300% 200%",
        backgroundPosition: `${(index % 3) * 50}% ${Math.floor(index / 3) * 100}%`,
      };
  return (
    <span
      className={"ko-observer-art " + (compact ? "is-face" : "")}
      style={style as CSSProperties}
    />
  );
}
export function ObserverMessage({
  kind,
  config,
  imageUrl,
  line,
  compact = false,
  narrow = false,
}: {
  kind: ObserverKind;
  config: ObserverConfig;
  imageUrl?: string | null;
  line: string;
  compact?: boolean;
  narrow?: boolean;
}) {
  return (
    <div
      className={
        "ko-observer-message " +
        (compact ? "is-compact" : "") +
        (narrow ? " is-narrow" : "")
      }
      data-testid="observer-message"
      aria-label={`${config.name}: ${line}`}
    >
      <ObserverSprite
        kind={kind}
        reaction={config.reactions[kind]}
        imageUrl={imageUrl}
        compact={compact}
        narrow={narrow}
      />
      <div className="ko-observer-speech">
        <b>{config.name}</b>
        {line && <p>{line}</p>}
      </div>
    </div>
  );
}
