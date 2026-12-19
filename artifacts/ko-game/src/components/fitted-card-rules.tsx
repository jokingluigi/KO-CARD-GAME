import { memo, createContext, useLayoutEffect, useRef, useState } from "react";
import { CardRulesText } from "./card-rules-text";
import { cancelLayoutJob, scheduleLayoutJob } from "../lib/layout-batch";

const PROBE_PROPERTIES = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "white-space",
  "word-break",
  "overflow-wrap",
  "font-synthesis",
];
let probeRoot: ShadowRoot | null = null;
function createProbe() {
  if (!probeRoot?.host.isConnected) {
    const host = document.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.style.cssText =
      "position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;contain:strict;width:0;height:0";
    document.body.append(host);
    // Probes cannot invalidate the application's body:has(...) styles. Each
    // card has its own probe, so ALL writes can precede ALL reads in each round.
    probeRoot = host.attachShadow({ mode: "closed" });
  }
  const probe = document.createElement("span");
  probe.style.cssText =
    "position:absolute;display:block;padding:0;border:0;margin:0;box-sizing:content-box";
  probeRoot.append(probe);
  return probe;
}

let fontEpoch = 0;
if (typeof document !== "undefined" && document.fonts)
  document.fonts.addEventListener("loadingdone", () => {
    fontEpoch++;
    fitCache.clear();
  });
const fitCache = new Map<string, number>();
function rememberFit(key: string, size: number) {
  if (fitCache.size >= 512) fitCache.delete(fitCache.keys().next().value!);
  fitCache.set(key, size);
}

/** The archived QA comparison can still render the original, unfitted card face. */
export const FittedCardRulesContext = createContext(true);

/** Keep fitting readable; clipping uses native layout and retains the full rules in details. */
function FittedCardRulesView({
  text,
  fitFull = false,
  fitThenClip = false,
  interactive,
  sourceDefinitionId,
  className,
}: {
  text: string;
  fitFull?: boolean;
  fitThenClip?: boolean;
  interactive: boolean;
  sourceDefinitionId?: string;
  className: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [nativeClip, setNativeClip] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current,
      box = element?.parentElement;
    if (!element || !box) return;
    let disposed = false,
      lastBox = "",
      boxKey = "",
      changed = false;
    let line = 0,
      height = 0,
      width = 0,
      base = 0,
      ratio = 1,
      floor = 0;
    let low = 0,
      high = 0,
      candidate = 0,
      chosen = 0,
      resolved = false,
      scrollable = false,
      cacheKey = "";
    let properties: string[] = [];
    let probe: HTMLSpanElement | null = null;
    const job = {},
      summary = !fitFull && !fitThenClip;
    const phases = [
      () => {
        changed = false;
        if (disposed) return;
        const key = box.clientWidth + ":" + box.clientHeight + ":" + fontEpoch;
        if (key === lastBox || !box.clientWidth || !box.clientHeight) return;
        boxKey = key;
        changed = true;
      },
      () => {
        if (!changed || disposed) return;
        element.style.fontSize = "";
        element.style.lineHeight = "";
        element.style.display = "block";
        element.style.removeProperty("-webkit-line-clamp");
        element.style.removeProperty("-webkit-box-orient");
        element.style.overflow = "";
      },
      () => {
        if (!changed || disposed) return;
        const style = getComputedStyle(element),
          parent = getComputedStyle(box);
        line = parseFloat(style.lineHeight);
        base = parseFloat(style.fontSize);
        height =
          box.clientHeight -
          parseFloat(parent.paddingTop) -
          parseFloat(parent.paddingBottom);
        width =
          box.clientWidth -
          parseFloat(parent.paddingLeft) -
          parseFloat(parent.paddingRight);
        if (!Number.isFinite(line) || !base || height <= 0 || width <= 0) {
          changed = false;
          return;
        }
        properties = PROBE_PROPERTIES.map((property) =>
          style.getPropertyValue(property),
        );
        ratio = line / base;
        floor = summary
          ? base
          : fitFull
            ? Math.min(base, 12)
            : Math.min(base, Math.max(11, base * 0.7));
        cacheKey = JSON.stringify([
          text,
          properties,
          width,
          height,
          floor,
          fontEpoch,
        ]);
        const cached = fitCache.get(cacheKey);
        resolved = summary || cached !== undefined;
        chosen = cached ?? base;
        low = 0;
        high = Math.ceil((base - floor) / 0.25);
        candidate = 0;
      },
    ];
    // Quarter-pixel font search, batched across every visible card. Never write
    // styles and synchronously measure in the same phase (the former freeze).
    for (let round = 0; round < 10; round++) {
      phases.push(
        () => {
          if (!changed || disposed || resolved) return;
          if (!probe) probe = createProbe();
          if (round === 0) {
            PROBE_PROPERTIES.forEach((property, index) =>
              probe!.style.setProperty(property, properties[index]!),
            );
            probe.style.width = `${width}px`;
            probe.textContent = text;
          }
          candidate = round === 0 ? 0 : Math.floor((low + high) / 2);
          const size = Math.max(floor, base - candidate * 0.25);
          probe.style.fontSize = `${size}px`;
          probe.style.lineHeight = `${size * ratio}px`;
        },
        () => {
          if (!changed || disposed || resolved || !probe) return;
          const fits = probe.getBoundingClientRect().height <= height + 0.5;
          if (round === 0 && fits) {
            chosen = base;
            resolved = true;
            return;
          }
          if (fits) high = candidate;
          else low = candidate + 1;
          if (low >= high) {
            chosen = Math.max(floor, base - high * 0.25);
            resolved = true;
          }
        },
      );
    }
    phases.push(
      () => {
        if (!changed || disposed) return;
        probe?.remove();
        probe = null;
        // The floor also bounds exceptionally large fonts beyond the search rounds.
        if (!resolved) chosen = floor;
        if (!summary) {
          rememberFit(cacheKey, chosen);
          element.style.fontSize = `${chosen}px`;
          element.style.lineHeight = `${chosen * ratio}px`;
        }
        if (!fitFull) {
          element.style.display = "-webkit-box";
          element.style.setProperty("-webkit-box-orient", "vertical");
          element.style.setProperty(
            "-webkit-line-clamp",
            String(Math.max(1, Math.floor(height / (chosen * ratio)))),
          );
          element.style.overflow = "hidden";
        }
      },
      () => {
        if (changed && !disposed) {
          scrollable = fitFull && element.scrollHeight > height + 0.5;
          setNativeClip(!fitFull && element.scrollHeight > height + 0.5);
        }
      },
      () => {
        if (changed && !disposed) {
          box.dataset.rulesScrollable = String(scrollable);
          // 중간에 새 측정으로 취소되면 완료 표시도 확정하지 않는다.
          lastBox = boxKey;
        }
      },
    );
    const schedule = () => {
      if (!disposed) scheduleLayoutJob(job, phases);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(box);
    const fontChanged = () => {
      lastBox = "";
      schedule();
    };
    document.fonts.addEventListener("loadingdone", fontChanged);
    if (document.fonts.status !== "loaded")
      void document.fonts.ready.then(fontChanged);
    schedule();
    return () => {
      disposed = true;
      cancelLayoutJob(job);
      observer.disconnect();
      probe?.remove();
      delete box.dataset.rulesScrollable;
      document.fonts.removeEventListener("loadingdone", fontChanged);
    };
  }, [text, className, fitFull, fitThenClip]);
  return (
    <span
      ref={ref}
      className={`ko-card-rules-copy ${className}`}
      data-card-rules="true"
      data-truncated={String(nativeClip)}
      data-full-text={text}
    >
      <CardRulesText text={text} interactive={interactive} sourceDefinitionId={sourceDefinitionId} />
    </span>
  );
}
export const FittedCardRules = memo(FittedCardRulesView);
