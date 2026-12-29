import { useEffect, useRef, useState } from "react";
import type { LineVoiceSlot, PublicLineVoice } from "@workspace/game-engine/line-voice";
import type { GameState } from "../game/types/game-state";
import { audioManager } from "./audio-manager";
import { voiceWait } from "./voice-moments";

/** 대사 목소리(더빙)를 받아 두고, 카드가 말하는 순간에 튼다. 목소리가 없는 대사는 지금처럼 글만 나온다. */
type Phase = "ENTER_FIELD" | "CARD_RETIRED" | "CARD_DESTROYED";
type Speech = { id: string; definitionId: string; instanceId: string; phase: Phase; ready: boolean };
export type LineVoiceMap = ReadonlyMap<string, { url: string; volume: number }>;

const BASE = () => (import.meta.env?.BASE_URL ?? "/").replace(/\/$/, "");
/** 말풍선이 뜨고 목소리를 준비하는 짧은 틈. 이 사이에 '언제 쿵 하는지'가 적힌다 */
const CUE_GAP = 50;

export function lineVoiceMap(voices: readonly PublicLineVoice[], base = BASE()): LineVoiceMap {
  return new Map(voices.map((voice) => [`${voice.cardId}:${voice.slot}`, { url: `${base}${voice.url}`, volume: voice.volume }]));
}

/** 파괴 대사가 따로 없으면 리타이어 대사를 쓰는 규칙(wrestler-event-line)과 똑같이 고른다. */
export function voiceForSpeech(map: LineVoiceMap, speech: Pick<Speech, "definitionId" | "phase">, hasDestroyLine: boolean) {
  const slot: LineVoiceSlot = speech.phase === "ENTER_FIELD" ? "summonLine" : speech.phase === "CARD_DESTROYED" && hasDestroyLine ? "destroyLine" : "retireLine";
  return map.get(`${speech.definitionId}:${slot}`) ?? null;
}

/** 지금 필요한 목소리만: 내 손패와 양쪽 필드. 상대 손패는 들여다보지 않는다. */
export function neededVoiceUrls(map: LineVoiceMap, state: GameState | null | undefined, selfId: string): string[] {
  if (!state || !map.size) return [];
  const ids = new Set<string>();
  for (const player of state.players) {
    for (const card of player.board) if (card) ids.add(card.definitionId);
    if (player.id === selfId && Array.isArray(player.hand)) for (const card of player.hand) if (card) ids.add(card.definitionId);
  }
  return [...map].flatMap(([key, voice]) => (ids.has(key.slice(0, key.lastIndexOf(":"))) ? [voice.url] : []));
}

let cached: LineVoiceMap = new Map(), loadedAt = 0, pending: Promise<LineVoiceMap> | null = null;
async function loadLineVoices(): Promise<LineVoiceMap> {
  if (Date.now() - loadedAt < 60_000) return cached;
  pending ??= fetch(`${BASE()}/api/line-voices`, { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) return cached;
      const body = await response.json() as { voices?: PublicLineVoice[] };
      if (Array.isArray(body.voices)) { cached = lineVoiceMap(body.voices); loadedAt = Date.now(); }
      return cached;
    })
    .catch(() => cached)
    .finally(() => { pending = null; });
  return pending;
}
/** 관리자 화면에서 목소리를 바꾸면 다음 경기에서 바로 새로 받는다. */
export function forgetLineVoices() { loadedAt = 0; }

/**
 * 맨 앞 대사를 그 카드의 목소리로 말하게 한다. 돌려주는 값 = 말이 끝날 때까지 글을 보여 줄 시간(ms, 목소리가 없으면 0).
 * 말풍선이 먼저 닫혀도(화면을 누르거나 공격을 시작해도) 하던 말은 끝까지 한다.
 */
export function useLineVoices(state: GameState | null | undefined, selfId: string, head: Speech | undefined, hasDestroyLine: (definitionId: string) => boolean): number {
  const [map, setMap] = useState<LineVoiceMap>(cached);
  const [hold, setHold] = useState<{ id: string; ms: number } | null>(null);
  const spoken = useRef(new Set<string>()), timers = useRef(new Set<number>());
  const gameId = state?.gameId;
  useEffect(() => {
    let alive = true;
    void loadLineVoices().then((next) => { if (alive) setMap(next); });
    const waiting = timers.current;
    spoken.current.clear();
    return () => { alive = false; for (const timer of waiting) window.clearTimeout(timer); waiting.clear(); };
  }, [gameId]);
  const needed = neededVoiceUrls(map, state, selfId).join("\n");
  useEffect(() => { if (needed) audioManager.prepareVoices(needed.split("\n")); }, [needed]);
  useEffect(() => {
    if (!head?.ready || spoken.current.has(head.id)) return;
    spoken.current.add(head.id);
    const voice = voiceForSpeech(map, head, hasDestroyLine(head.definitionId));
    if (!voice || document.hidden) return;
    const { id, instanceId } = head;
    const later = (run: () => void, ms: number) => { const timer = window.setTimeout(() => { timers.current.delete(timer); run(); }, ms); timers.current.add(timer); };
    audioManager.prepareVoices([voice.url]);
    later(() => {
      const wait = voiceWait(instanceId);
      setHold({ id, ms: CUE_GAP + wait + (audioManager.voiceMs(voice.url) || 1800) + 300 });
      later(() => audioManager.playVoice(voice.url, voice.volume), wait);
    }, CUE_GAP);
  }, [head?.id, head?.ready, map]);
  return hold && hold.id === head?.id ? hold.ms : 0;
}
