import type { CSSProperties } from "react";
import {
  OBSERVER_KINDS,
  type ObserverConfig,
  type ObserverKind,
} from "@workspace/cosmetics";
import "./observer.css";
export function ObserverSprite({ kind, imageUrl }: { kind: ObserverKind; imageUrl?: string | null }) {
  if (imageUrl) return <img className="ko-observer-art" src={imageUrl} alt="" draggable={false} />;
  const index = OBSERVER_KINDS.indexOf(kind);
  return (
    <span
      className="ko-observer-art"
      style={{
        backgroundImage: `url("${import.meta.env.BASE_URL}observer/reactions-v1.webp")`,
        backgroundPosition: `${(index % 3) * 50}% ${Math.floor(index / 3) * 100}%`,
      }}
    />
  );
}
/** 상반신이 가운데 띠에서 솟아오르고, 옆에 밝은 말풍선이 뜬다. art = 그림 한 변(px), life = 보이는 시간(ms, 없으면 계속) */
export function ObserverMessage({
  kind,
  config,
  imageUrl,
  line,
  art,
  phone = false,
  life,
}: {
  kind: ObserverKind;
  config: ObserverConfig;
  imageUrl?: string | null;
  line: string;
  art: number;
  phone?: boolean;
  life?: number;
}) {
  return (
    <div
      className={"ko-observer-message" + (phone ? " is-phone" : "") + ([...line].length > 30 ? " is-long" : "") + (life ? " is-live" : "")}
      style={{ "--observer-art": `${art}px`, ...(life ? { "--observer-life": `${life}ms` } : {}) } as CSSProperties}
      data-testid="observer-message"
      aria-label={`${config.name}: ${line}`}
    >
      <span className="ko-observer-stage">
        <ObserverSprite kind={kind} imageUrl={imageUrl} />
      </span>
      {line && (
        <div className="ko-observer-speech">
          <b>{config.name}</b>
          <p>{line}</p>
        </div>
      )}
    </div>
  );
}
