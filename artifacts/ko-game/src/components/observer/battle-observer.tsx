import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  OBSERVER_KINDS,
  parseObserverConfig,
  type ObserverArtwork,
} from "@workspace/cosmetics";
import { cosmeticsRequest } from "@/lib/cosmetics-client";
import { readCombatPreferences } from "../combat-preferences";
import { prepareObserverVoices, speakObserver } from "@/audio/line-voices";
import { ObserverMessage } from "./observer-sprite";
import { placeObserver, type ObserverPlace } from "./observer-placement";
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
    [slot, setSlot] = useState<(ObserverPlace & { host: HTMLElement }) | null>(null);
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
    const watched = [".ko-player-board-row", ".ko-opponent-board-row"];
    const check = () => {
      const view = { width: window.visualViewport?.width ?? window.innerWidth, height: window.visualViewport?.height ?? window.innerHeight };
      const row = document.querySelector(".ko-opponent-board-row"), first = row?.querySelector(".ko-board-cards > *");
      // 폰을 눕히면 안내 띠가 오른쪽 좁은 칸으로 간다. 그때는 턴 표시 띠에 서되 '턴 종료' 버튼은 비워 둔다
      const band = command.getBoundingClientRect(), turn = band.height < 24 || band.width < 240 ? document.querySelector(".ko-game-controls")?.getBoundingClientRect() : null;
      const floor = turn ? { left: turn.left, top: turn.top, right: turn.right - turn.width * .2, bottom: turn.bottom } : band;
      const place = commandAvailable ? placeObserver(view, floor, row?.getBoundingClientRect() ?? null, first?.getBoundingClientRect() ?? null) : null;
      setSlot(place && { ...place, host: command });
    };
    check();
    const resize = new ResizeObserver(check);
    resize.observe(command);
    for (const s of watched)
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
  // 말풍선이 처음 보이는 순간 한 번만 말한다(가려졌다 다시 떠도 되풀이하지 않는다)
  const spoken = useRef<Reaction | null>(null);
  useEffect(() => {
    if (!visible || !reaction?.line || spoken.current === reaction) return;
    spoken.current = reaction;
    speakObserver(reaction.line);
  }, [visible, reaction]);
  useEffect(() => {
    if (config?.enabled && prefs.observerReactions)
      prepareObserverVoices(OBSERVER_KINDS.flatMap((k) => (config.reactions[k].enabled ? config.reactions[k].lines : [])));
  }, [config, prefs.observerReactions]);
  useLayoutEffect(() => {
    onVisible(visible);
    if (visible && slot) slot.host.dataset.observerActive = "true";
    return () => {
      onVisible(false);
      if (slot) delete slot.host.dataset.observerActive;
    };
  }, [visible, slot?.host, onVisible]);
  if (!visible || !reaction || !config || !slot) return null;
  return createPortal(
    <div
      className="ko-observer-overlay"
      style={{ left: slot.left, bottom: slot.bottom, width: slot.art + slot.speech }}
      data-reduced-motion={prefs.reducedMotion || undefined}
      aria-hidden="true"
    >
      <ObserverMessage
        kind={reaction.kind}
        config={config}
        imageUrl={config.imageUrls[reaction.kind]}
        line={reaction.line}
        art={slot.art}
        phone={slot.phone}
        life={reaction.duration}
      />
    </div>,
    document.body,
  );
}
