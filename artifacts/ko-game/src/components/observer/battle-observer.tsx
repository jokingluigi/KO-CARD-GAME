import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  OBSERVER_KINDS,
  parseObserverConfig,
  type ObserverArtwork,
} from "@workspace/cosmetics";
import { cosmeticsRequest } from "@/lib/cosmetics-client";
import { readCombatPreferences } from "../combat-preferences";
import { ObserverMessage } from "./observer-sprite";
import {
  OBSERVER_EVENT,
  ObserverPolicy,
  type ObserverEvent,
} from "./observer-policy";
type Reaction = NonNullable<ReturnType<ObserverPolicy["take"]>>;
export function BattleObserver({
  gameId,
  turn,
  blocked,
  busy,
  commandAvailable,
  onVisible,
}: {
  gameId: string;
  turn: number;
  blocked: boolean;
  busy: boolean;
  commandAvailable: boolean;
  onVisible: (visible: boolean) => void;
}) {
  const [config, setConfig] = useState<ObserverArtwork | null>(null),
    [prefs, setPrefs] = useState(readCombatPreferences),
    [reaction, setReaction] = useState<Reaction | null>(null),
    [tick, setTick] = useState(0),
    [slot, setSlot] = useState<{
      host: HTMLElement;
      compact: boolean;
      narrow?: boolean;
      height?: number;
      left: number;
      top: number;
    } | null>(null);
  const policy = useRef(new ObserverPolicy()),
    latest = useRef({ config, prefs, blocked, busy, commandAvailable, slot });
  latest.current = { config, prefs, blocked, busy, commandAvailable, slot };
  useEffect(() => {
    const change = () => setPrefs(readCombatPreferences());
    window.addEventListener("ko-combat-preferences", change);
    return () => window.removeEventListener("ko-combat-preferences", change);
  }, []);
  useEffect(() => {
    if (!prefs.observerReactions) {
      setConfig(null);
      return;
    }
    setConfig(null);
    const abort = new AbortController();
    void cosmeticsRequest<{ observer: ObserverArtwork }>("/observer", {
      signal: abort.signal,
    })
      .then(({ observer }) => {
        if (
          parseObserverConfig(observer) &&
          observer.imageUrls &&
          OBSERVER_KINDS.every(
            (k) =>
              observer.imageUrls[k] === null ||
              typeof observer.imageUrls[k] === "string",
          )
        )
          setConfig(observer);
      })
      .catch(() => {});
    return () => abort.abort();
  }, [prefs.observerReactions, gameId]);
  useEffect(() => {
    policy.current = new ObserverPolicy();
    setReaction(null);
  }, [gameId]);
  useEffect(() => {
    policy.current.pending = null;
    setReaction(null);
  }, [turn]);
  // DOM 크기는 창·구성 변경 때만 측정한다. 전투 루프와 독립적이다.
  useLayoutEffect(() => {
    if (!config?.enabled || !prefs.observerReactions) return;
    const command = document.querySelector<HTMLElement>(".ko-battle-command");
    if (!command) return;
    const protectedSelectors = [
      ".ko-player-champion",
      ".ko-opponent-champion",
      ".ko-player-board-row",
      ".ko-opponent-board-row",
      ".ko-player-hand",
      ".ko-game-controls",
    ];
    const check = () => {
      const width = window.visualViewport?.width ?? window.innerWidth,
        height = window.visualViewport?.height ?? window.innerHeight;
      if (width < 900) {
        const r = command.getBoundingClientRect();
        const rows = [
          ...document.querySelectorAll(
            ".ko-player-board-row,.ko-opponent-board-row",
          ),
        ]
          .map((e) => e.getBoundingClientRect())
          .filter((q) => q.top > r.top && q.left < r.right && q.right > r.left);
        const safeHeight =
          Math.floor(
            Math.min(
              r.height,
              height - r.top,
              ...rows.map((q) => q.top - r.top - 4),
            ),
          ) - 2;
        setSlot(
          commandAvailable &&
            r.top >= 0 &&
            ((r.width >= 280 && safeHeight >= 46) ||
              (r.width >= 90 && safeHeight >= 82))
            ? {
                host: command,
                compact: true,
                narrow: r.width < 280,
                height: safeHeight,
                left: 0,
                top: 0,
              }
            : null,
        );
        return;
      }
      const candidate = { left: 12, top: 12, right: 288, bottom: 204 };
      const occupied = protectedSelectors
        .flatMap((s) => [...document.querySelectorAll(s)])
        .some((e) => {
          const r = e.getBoundingClientRect();
          return (
            candidate.left < r.right &&
            candidate.right > r.left &&
            candidate.top < r.bottom &&
            candidate.bottom > r.top
          );
        });
      setSlot(
        !occupied && height >= 204
          ? { host: document.body, compact: false, left: 12, top: 12 }
          : commandAvailable &&
              command.clientWidth >= 280 &&
              command.clientHeight >= 46
            ? { host: command, compact: true, left: 0, top: 0 }
            : null,
      );
    };
    check();
    const resize = new ResizeObserver(check);
    resize.observe(command);
    for (const s of protectedSelectors)
      document.querySelectorAll(s).forEach((e) => resize.observe(e));
    window.addEventListener("resize", check);
    window.visualViewport?.addEventListener("resize", check);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", check);
      window.visualViewport?.removeEventListener("resize", check);
    };
  }, [config?.enabled, prefs.observerReactions, commandAvailable]);
  useEffect(() => {
    const receive = (e: Event) => {
      const event = (e as CustomEvent<ObserverEvent>).detail,
        live = latest.current;
      if (
        !event ||
        event.gameId !== gameId ||
        !live.config?.enabled ||
        !live.prefs.observerReactions ||
        document.hidden
      )
        return;
      policy.current.offer(event, Date.now(), live.config);
      setTick((t) => t + 1);
    };
    window.addEventListener(OBSERVER_EVENT, receive);
    return () => window.removeEventListener(OBSERVER_EVENT, receive);
  }, [gameId]);
  const observedIntro = useRef("");
  useEffect(() => {
    if (
      config?.enabled &&
      !blocked &&
      !busy &&
      prefs.observerReactions &&
      observedIntro.current !== gameId
    ) {
      observedIntro.current = gameId;
      policy.current.offer(
        { gameId, key: "opening-observation", kind: "observe" },
        Date.now(),
        config,
      );
      setTick((t) => t + 1);
    }
  }, [gameId, config, blocked, busy, prefs.observerReactions]);
  useEffect(() => {
    const hide = () => {
      policy.current.pending = null;
      setReaction(null);
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  useEffect(() => {
    if (blocked || !config?.enabled || !prefs.observerReactions || !slot) {
      if (!config?.enabled || !prefs.observerReactions)
        policy.current.pending = null;
      setReaction(null);
    }
  }, [blocked, config?.enabled, prefs.observerReactions, slot?.host]);
  useEffect(() => {
    if (busy) setReaction(null);
  }, [busy]);
  useEffect(() => {
    if (
      !config ||
      !prefs.observerReactions ||
      blocked ||
      reaction ||
      !policy.current.pending
    )
      return;
    const wait = () => {
      if (busy || !slot) {
        if (
          policy.current.pending &&
          policy.current.pending.expires > Date.now()
        )
          setTick((t) => t + 1);
        else policy.current.pending = null;
        return;
      }
      const r = policy.current.take(Date.now(), config);
      if (r) setReaction(r);
    };
    const timer = setTimeout(wait, busy || !slot ? 200 : 180);
    return () => clearTimeout(timer);
  }, [tick, busy, slot, config, blocked, reaction, prefs.observerReactions]);
  // 이미지가 준비되지 않으면 연출을 생략하고 전투를 계속한다.
  const [decoded, setDecoded] = useState<string | null>(null);
  const asset =
    reaction && config
      ? (config.imageUrls[reaction.kind] ??
        import.meta.env.BASE_URL + "observer/reactions-v1.webp")
      : null;
  useEffect(() => {
    setDecoded(null);
    if (!asset || !reaction || !config?.enabled || !prefs.observerReactions)
      return;
    let active = true;
    const deadline = setTimeout(() => {
      if (active) setReaction(null);
    }, 2500);
    const image = new Image();
    image.src = asset;
    void image
      .decode()
      .then(() => {
        clearTimeout(deadline);
        if (active) setDecoded(asset);
      })
      .catch(() => {
        if (active) setReaction(null);
      });
    return () => {
      active = false;
      clearTimeout(deadline);
    };
  }, [asset, reaction?.key, config?.enabled, prefs.observerReactions]);
  const visible = !!(
    reaction &&
    config &&
    slot &&
    decoded === asset &&
    !blocked &&
    !busy &&
    !document.hidden
  );
  useEffect(() => {
    if (!reaction || !visible) return;
    const timer = setTimeout(() => setReaction(null), reaction.duration);
    return () => clearTimeout(timer);
  }, [reaction, visible]);
  useLayoutEffect(() => {
    onVisible(visible);
    if (visible && slot?.compact) slot.host.dataset.observerActive = "true";
    return () => {
      onVisible(false);
      if (slot?.compact) delete slot.host.dataset.observerActive;
    };
  }, [visible, slot?.host, slot?.compact, onVisible]);
  const contentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!visible || !contentRef.current || !slot) return;
    const box = contentRef.current.getBoundingClientRect(),
      available = slot.host.getBoundingClientRect();
    if (
      slot.compact &&
      (box.height > (slot.height ?? available.height) + 1 ||
        contentRef.current.scrollHeight >
          Math.ceil(slot.height ?? available.height) + 1 ||
        box.width > available.width + 1)
    )
      setReaction(null);
    if (
      !slot.compact &&
      [
        ...document.querySelectorAll(
          ".ko-player-champion,.ko-opponent-champion,.ko-player-board-row,.ko-opponent-board-row,.ko-player-hand,.ko-game-controls",
        ),
      ].some((e) => {
        const r = e.getBoundingClientRect();
        return (
          box.left < r.right &&
          box.right > r.left &&
          box.top < r.bottom &&
          box.bottom > r.top
        );
      })
    )
      setReaction(null);
  }, [visible, reaction, slot]);
  if (!visible || !reaction || !config || !slot) return null;
  return createPortal(
    <div
      ref={contentRef}
      className={slot.compact ? "ko-observer-command" : "ko-observer-overlay"}
      style={
        slot.compact
          ? { height: slot.height, bottom: "auto" }
          : { left: slot.left, top: slot.top, width: 276 }
      }
      data-reduced-motion={prefs.reducedMotion || undefined}
      aria-hidden="true"
    >
      <ObserverMessage
        kind={reaction.kind}
        config={config}
        imageUrl={config.imageUrls[reaction.kind]}
        line={reaction.line}
        compact={slot.compact}
        narrow={slot.narrow}
      />
    </div>,
    slot.host,
  );
}
