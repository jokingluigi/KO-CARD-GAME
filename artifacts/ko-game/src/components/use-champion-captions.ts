import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { GameState } from "@/game";
import {
  acceptChampionCaptions,
  captionFromEvent,
  type ChampionCaption,
} from "./champion-caption-policy";
import { ChampionCaptionCursor } from "./champion-caption-cursor";
/** Independent snapshot cursor: captions never interfere with combat/VFX event consumption. */
export function useChampionCaptions(state: GameState, allowQuest: boolean) {
  const [lines, setLines] = useState<Record<string, ChampionCaption>>({});
  const cursor = useRef<{
    game: string;
    count: number;
    events: ChampionCaptionCursor;
  } | null>(null);
  const clear = useCallback(() => setLines({}), []);
  useLayoutEffect(() => {
    const previous = cursor.current;
    if (
      !previous ||
      previous.game !== state.gameId ||
      state.events.length < previous.count
    ) {
      cursor.current = {
        game: state.gameId,
        count: state.events.length,
        events: new ChampionCaptionCursor(state.events),
      };
      clear();
      return;
    }
    const fresh = previous.events.take(state.events).flatMap(({ event, id }) => {
      const line = captionFromEvent(state, event, id, Date.now(), allowQuest);
      return line ? [line] : [];
    });
    previous.count = state.events.length;
    if (state.status === "FINISHED") {
      clear();
      return;
    }
    if (fresh.length)
      setLines((current) =>
        acceptChampionCaptions(current, fresh, Date.now(), state.gameId),
      );
  }, [state, allowQuest, clear]);
  useEffect(() => {
    const expiries = Object.values(lines)
      .filter((l) => l.pausedAt === undefined)
      .map((l) => l.expiresAt);
    if (!expiries.length) return;
    const timer = setTimeout(
      () =>
        setLines((current) =>
          Object.fromEntries(
            Object.entries(current).filter(
              ([, line]) =>
                line.pausedAt !== undefined || line.expiresAt > Date.now(),
            ),
          ),
        ),
      Math.max(0, Math.min(...expiries) - Date.now()) + 1,
    );
    return () => clearTimeout(timer);
  }, [lines]);
  const dismiss = useCallback(
    (playerId: string) =>
      setLines((current) => {
        const next = { ...current };
        delete next[playerId];
        return next;
      }),
    [],
  );
  const hold = useCallback(
    (playerId: string, paused: boolean) =>
      setLines((current) => {
        const line = current[playerId];
        if (!line) return current;
        const now = Date.now();
        if (paused && line.pausedAt === undefined)
          return { ...current, [playerId]: { ...line, pausedAt: now } };
        if (!paused && line.pausedAt !== undefined)
          return {
            ...current,
            [playerId]: {
              ...line,
              pausedAt: undefined,
              expiresAt: line.expiresAt + now - line.pausedAt,
            },
          };
        return current;
      }),
    [],
  );
  return { lines, clear, dismiss, hold };
}
