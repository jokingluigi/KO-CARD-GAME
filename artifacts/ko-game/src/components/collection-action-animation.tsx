
import { flyBetween } from "./physical-feedback";
import { prefersReducedMotion } from "./presentation-config";
import { interfaceFrames } from "./motion/interface-motion-policy";
import { useEffect, useRef } from "react";
import { Gift, Hammer, Shield, Sparkles } from "lucide-react";
import { CardArtwork } from "./card-artwork";

export type CollectionActionScene = {
  id: number;
  kind: "CRAFT" | "DISENCHANT" | "CHAMPION_CRAFT" | "PACK_PURCHASE" | "REWARD";
  name: string;
  imageUrl?: string | null;
  quantity?: number;
};

export function CollectionActionAnimation({
  scene,
  onComplete,
}: {
  scene: CollectionActionScene;
  onComplete: () => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  useEffect(() => {
    const reduced = prefersReducedMotion();

    let a: Animation | undefined;
    try {
      a = surface.current?.animate(interfaceFrames("SUCCESS", reduced), {
        duration: reduced ? 120 : 320,
        easing: "ease-out",
      });
    } catch {}
    const transfer = window.setTimeout(
      () => {
        if (scene.kind === "REWARD" || scene.kind === "DISENCHANT")
          flyBetween(
            surface.current?.querySelector(".collection-action__visual"),
            document.querySelector("[data-ui-balance]"),
          );
      },
      reduced ? 0 : 280,
    );
    const timer = window.setTimeout(
      () => onCompleteRef.current(),
      reduced ? 500 : 1600,
    );
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(transfer);
      a?.cancel();
    };
  }, [scene.id]);

  const disenchant = scene.kind === "DISENCHANT";
  const champion = scene.kind === "CHAMPION_CRAFT";
  const reward = scene.kind === "PACK_PURCHASE" || scene.kind === "REWARD";
  return (
    <div
      className={`collection-action collection-action--${disenchant ? "disenchant" : champion ? "champion" : reward ? "reward" : "craft"}`}
      role="status"
      aria-live="polite"
    >
      <div className="collection-action__particles" aria-hidden="true" />
      <div ref={surface} className="collection-action__content">
        <p className="collection-action__label">
          {disenchant
            ? "프리즘 변환"
            : champion
              ? "챔피언 제작"
              : scene.kind === "PACK_PURCHASE"
                ? "팩 획득"
                : scene.kind === "REWARD"
                  ? "보상 수령"
                  : "카드 제작"}
        </p>
        <div className="collection-action__visual-wrap">
          {/* 26. 프리즘 가루가 카드로 모여듦(제작) / 카드에서 흩어짐(분해) — 2026-12-12 */}
          {!reward && <span className="collection-action__shards" data-mode={disenchant ? "out" : "in"} aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ["--a" as string]: `${i * 30}deg`, ["--d" as string]: `${(i % 4) * 70}ms` }} />)}</span>}
        <div className="collection-action__visual">
          {scene.imageUrl ? (
            <CardArtwork
              src={scene.imageUrl}
              alt=""
              className="h-full w-full"
            />
          ) : champion ? (
            <Shield className="h-20 w-20" />
          ) : disenchant ? (
            <Sparkles className="h-20 w-20" />
          ) : reward ? (
            <Gift className="h-20 w-20" />
          ) : (
            <Hammer className="h-20 w-20" />
          )}
        </div>
        </div>
        <h2>{scene.name}</h2>
        <p>
          {disenchant
            ? `${scene.quantity ?? 1}장 분해 · 프리즘 획득`
            : champion
              ? "챔피언 제작 완료"
              : scene.kind === "PACK_PURCHASE"
                ? `팩 ${scene.quantity ?? 1}개 획득`
                : scene.kind === "REWARD"
                  ? "보상 수령 완료"
                  : "카드 제작 완료"}
        </p>
        <button type="button" onClick={onComplete}>
          계속
        </button>
      </div>
    </div>
  );
}
