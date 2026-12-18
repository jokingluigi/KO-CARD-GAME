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
  const latest = useRef(state);
  latest.current = state;
  const spokenSwaps = useRef(new Set<string>());
  const cursor = useRef<{
    game: string;
    count: number;
    events: ChampionCaptionCursor;
    champions: Map<string, string | undefined>;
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
        champions: new Map(state.players.map(player => [player.id, player.champion?.id])),
      };
      spokenSwaps.current.clear();
      clear();
      return;
    }
    const changed = new Set(state.players.filter(player => previous.champions.get(player.id) !== player.champion?.id).map(player => player.id));
    previous.champions = new Map(state.players.map(player => [player.id, player.champion?.id]));
    if (changed.size) setLines(current => Object.fromEntries(Object.entries(current).filter(([playerId,line]) => !changed.has(playerId) || line.championId === previous.champions.get(playerId))));
    const fresh = previous.events.take(state.events).flatMap(({ event, id }) => {
      // 교대 대사는 연출 완료 콜백에서 시작한다. 교대 전 대사를 새 화자에게 붙이지 않는다.
      if (event.type === 'CHAMPION_CHANGED' || (event.playerId && changed.has(event.playerId))) return [];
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
  const speakSwap = useCallback((gameId: string, playerId: string, championId: string, swapId: string) => {
    const current = latest.current;
    if (current.gameId !== gameId || spokenSwaps.current.has(swapId)) return;
    const champion = current.players.find(player => player.id === playerId)?.champion;
    if (current.status !== 'IN_PROGRESS' || champion?.id !== championId) return;
    spokenSwaps.current.add(swapId);
    const now = Date.now();
    const line = captionFromEvent(current, {type:'CHAMPION_CHANGED',playerId,championId}, swapId, now, false);
    if (line) setLines(old => acceptChampionCaptions(old, [line], now, gameId));
  }, []);
  return { lines, clear, dismiss, hold, speakSwap };
}
