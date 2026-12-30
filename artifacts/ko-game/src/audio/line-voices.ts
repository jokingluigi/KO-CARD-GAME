import { useEffect, useRef, useState } from "react";
import { HIT_SOUND_SLOTS, lineKey, OBSERVER_VOICES, type LineVoiceSlot, type PublicChampionVoice, type PublicLineVoice } from "@workspace/game-engine/line-voice";
import { correctCopySpelling } from "../lib/korean-copy-display";
import type { GameState } from "../game/types/game-state";
import { audioManager } from "./audio-manager";
import { isSpeaking, noteSpeaking, speechLeft, voiceWait } from "./voice-moments";

/** 대사 목소리(더빙)를 받아 두고, 카드가 말하는 순간에 튼다. 목소리가 없는 대사는 지금처럼 글만 나온다. */
type Phase = "ENTER_FIELD" | "ATTACK" | "CARD_RETIRED" | "CARD_DESTROYED";
type Speech = { id: string; definitionId: string; instanceId: string; phase: Phase; ready: boolean };
export type LineVoiceMap = ReadonlyMap<string, { url: string; volume: number }>;

const BASE = () => (import.meta.env?.BASE_URL ?? "/").replace(/\/$/, "");
/** 말풍선이 뜨고 목소리를 준비하는 짧은 틈. 이 사이에 '언제 쿵 하는지'가 적힌다 */
const CUE_GAP = 50;

export function lineVoiceMap(voices: readonly PublicLineVoice[], base = BASE()): LineVoiceMap {
  return new Map(voices.map((voice) => [`${voice.cardId}:${voice.slot}`, { url: `${base}${voice.url}`, volume: voice.volume }]));
}

/** 글을 고르는 규칙(wrestler-event-line)과 똑같이 고른다: 리타이어와 파괴는 같은 대사. */
export function voiceForSpeech(map: LineVoiceMap, speech: Pick<Speech, "definitionId" | "phase">) {
  const slot: LineVoiceSlot = speech.phase === "ENTER_FIELD" ? "summonLine" : speech.phase === "ATTACK" ? "attackLine" : "retireLine";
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

/** 챔피언 목소리는 화면에 뜬 글로 찾는다(화면 글은 맞춤법을 다듬어 보여 주므로 양쪽을 똑같이 다듬어 비교). */
const championKey = (championId: string, text: string) => `${championId}:${lineKey(correctCopySpelling(text))}`;
export function championVoiceMap(voices: readonly PublicChampionVoice[], base = BASE()): LineVoiceMap {
  return new Map(voices.map((voice) => [championKey(voice.championId, voice.text), { url: `${base}${voice.url}`, volume: voice.volume }]));
}
export const championVoice = (map: LineVoiceMap, championId: string | null | undefined, text: string | null | undefined) => (championId && text ? map.get(championKey(championId, text)) ?? null : null);

let cached: LineVoiceMap = new Map(), champions: LineVoiceMap = new Map(), loadedAt = 0, pending: Promise<LineVoiceMap> | null = null;
async function loadLineVoices(): Promise<LineVoiceMap> {
  if (Date.now() - loadedAt < 60_000) return cached;
  pending ??= fetch(`${BASE()}/api/line-voices`, { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) return cached;
      const body = await response.json() as { voices?: PublicLineVoice[]; champions?: PublicChampionVoice[] };
      if (Array.isArray(body.voices)) { cached = lineVoiceMap(body.voices); champions = championVoiceMap(body.champions ?? []); loadedAt = Date.now(); }
      return cached;
    })
    .catch(() => cached)
    .finally(() => { pending = null; });
  return pending;
}
/** 이 챔피언들의 목소리를 미리 받아 둔다(경기 소개 화면이 뜰 때부터). */
export async function prepareChampionVoices(ids: readonly (string | null | undefined)[]) {
  await loadLineVoices();
  const urls = [...champions].flatMap(([key, voice]) => (ids.some((id) => id && key.startsWith(`${id}:`)) ? [voice.url] : []));
  if (urls.length) audioManager.prepareVoices(urls);
}
/** 이 대사의 목소리 길이(ms). 목소리가 없거나 아직 받지 못했으면 0 */
export const championVoiceMs = (championId: string | null | undefined, text: string | null | undefined) => { const voice = championVoice(champions, championId, text); return voice ? audioManager.voiceMs(voice.url) || 0 : 0; };
const POLITE_WAIT = 700;
let sayRevision = 0;
/** 하던 말과 기다리던 말을 모두 그만둔다(소개·승패 대사 건너뛰기). */
export function hushChampions() { sayRevision++; audioManager.hushVoice(); }
/**
 * 챔피언이 한마디 한다. 다른 사람이 말하는 중이면 잠깐(0.7초까지) 기다렸다가 말한다. afterMs 를 주면 그만큼 뒤에 말한다.
 * 돌려주는 값 = 지금부터 말이 끝날 때까지(ms). 목소리가 없으면 0
 */
export function speakChampion(championId: string | null | undefined, text: string | null | undefined, afterMs?: number): number {
  const voice = championVoice(champions, championId, text);
  if (!voice || document.hidden) return 0;
  const wait = afterMs ?? Math.min(POLITE_WAIT, speechLeft()), ms = audioManager.voiceMs(voice.url), revision = sayRevision;
  const say = () => { if (revision !== sayRevision) return; audioManager.playVoice(voice.url, voice.volume); if (ms) noteSpeaking(`champion:${championId}`, ms); };
  if (wait > 0) window.setTimeout(say, wait); else say();
  return wait + (ms || 1800);
}
/** 화면에 뜬 챔피언 말풍선(감정표현·교대·고유 능력)을 한 번씩만 말한다. 말풍선이 가려졌다 다시 떠도 되풀이하지 않는다. */
export function useChampionVoices(state: GameState | null | undefined, lines: Readonly<Record<string, { id: string; championId?: string; text: string }>>) {
  const spoken = useRef(new Set<string>());
  const ids = state?.players.map((player) => player.champion?.id ?? "").join("|") ?? "";
  useEffect(() => { spoken.current.clear(); }, [state?.gameId]);
  useEffect(() => { void prepareChampionVoices(ids.split("|")); }, [ids]);
  useEffect(() => {
    for (const line of Object.values(lines)) {
      if (spoken.current.has(line.id)) continue;
      spoken.current.add(line.id);
      speakChampion(line.championId, line.text);
    }
  }, [lines]);
}

/**
 * 해설자가 말풍선의 말을 소리로 한다. 카드나 챔피언이 말하는 중이면 끼어들지 않고 글만 보여 준다(해설자는 거드는 역할).
 * 돌려주는 값 = 말 길이(ms), 말하지 않으면 0
 */
export function speakObserver(line: string): number {
  const url = OBSERVER_VOICES.get(lineKey(line));
  if (!url || document.hidden || speechLeft() > 0) return 0;
  audioManager.playVoice(`${BASE()}${url}`, 90);
  // '말하는 중'으로 적지 않는다: 카드와 챔피언이 해설자를 기다리지 않고 바로 말해야 한다
  return audioManager.voiceMs(`${BASE()}${url}`) || 1800;
}
/** 이번 경기에 해설자가 할 수 있는 말을 미리 받아 둔다 */
export function prepareObserverVoices(lines: readonly string[]) {
  const urls = lines.flatMap((line) => { const url = OBSERVER_VOICES.get(lineKey(line)); return url ? [`${BASE()}${url}`] : []; });
  if (urls.length) audioManager.prepareVoices(urls);
}

/** 공격을 시작하는 순간 하는 말. 게임은 기다리지 않는다. 돌려주는 값 = 말 길이(ms), 목소리가 없으면 0 */
export function speakAttack(definitionId: string, instanceId: string): number {
  const voice = cached.get(`${definitionId}:attackLine`);
  if (!voice || document.hidden) return 0;
  audioManager.playVoice(voice.url, voice.volume);
  const ms = audioManager.voiceMs(voice.url);
  if (ms) noteSpeaking(instanceId, ms);
  return ms;
}

export type Hit = { instanceId: string; definitionId: string; /** 이어서 쓰러지는 대사를 말할 카드 */ falling?: boolean };
const HIT_GAP = 320, HIT_CROWD = 150;
const lastHits = new Map<string, number>();
/** 카드마다 바로 전에 낸 피격음. 넣어 둔 소리가 여러 개면 같은 소리를 연달아 내지 않는다 */
const lastGrunt = new Map<string, string>();
let crowd: number[] = [];
/**
 * 이번에 피격음을 낼지 정한다. 광역 공격에 온 필드가 한꺼번에 소리 지르지 않게 0.15초 안에는 두 명까지만,
 * 같은 카드는 0.3초에 한 번만. 말하고 있거나 곧 쓰러지는 대사를 말할 카드는 내지 않는다.
 */
export function hitVoice(map: LineVoiceMap, hit: Hit, now: number, random: () => number = Math.random) {
  const all = HIT_SOUND_SLOTS.flatMap((slot) => map.get(`${hit.definitionId}:${slot}`) ?? []);
  if (!all.length || isSpeaking(hit.instanceId, now) || (hit.falling && map.has(`${hit.definitionId}:retireLine`))) return null;
  if (now - (lastHits.get(hit.instanceId) ?? -HIT_GAP) < HIT_GAP) return null;
  crowd = crowd.filter((at) => now - at < HIT_CROWD);
  if (crowd.length >= 2) return null;
  crowd.push(now); lastHits.delete(hit.instanceId); lastHits.set(hit.instanceId, now);
  if (lastHits.size > 24) lastHits.delete(lastHits.keys().next().value!);
  const fresh = all.filter((voice) => voice.url !== lastGrunt.get(hit.definitionId)), pool = fresh.length ? fresh : all;
  const voice = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!;
  lastGrunt.set(hit.definitionId, voice.url);
  return voice;
}
export function playHitVoice(hit: Hit, x?: number) {
  if (document.hidden) return;
  const voice = hitVoice(cached, hit, performance.now());
  if (voice) audioManager.playGrunt(voice.url, voice.volume, x);
}

/** 관리자 화면에서 목소리를 바꾸면 다음 경기에서 바로 새로 받는다. */
export function forgetLineVoices() { loadedAt = 0; }

/**
 * 맨 앞 대사를 그 카드의 목소리로 말하게 한다. 돌려주는 값 = 말이 끝날 때까지 글을 보여 줄 시간(ms, 목소리가 없으면 0).
 * 말풍선이 먼저 닫혀도(화면을 누르거나 공격을 시작해도) 하던 말은 끝까지 한다.
 */
export function useLineVoices(state: GameState | null | undefined, selfId: string, head: Speech | undefined): number {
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
    const voice = voiceForSpeech(map, head);
    if (!voice || document.hidden) return;
    const { id, instanceId } = head;
    const later = (run: () => void, ms: number) => { const timer = window.setTimeout(() => { timers.current.delete(timer); run(); }, ms); timers.current.add(timer); };
    audioManager.prepareVoices([voice.url]);
    later(() => {
      // 공격한 쪽이 아직 말하는 중이면 그 말이 거의 끝난 뒤에 말한다
      const wait = Math.max(voiceWait(instanceId), Math.min(900, speechLeft() - 120));
      setHold({ id, ms: CUE_GAP + wait + (audioManager.voiceMs(voice.url) || 1800) + 300 });
      later(() => { audioManager.playVoice(voice.url, voice.volume); noteSpeaking(instanceId, audioManager.voiceMs(voice.url)); }, wait);
    }, CUE_GAP);
  }, [head?.id, head?.ready, map]);
  return hold && hold.id === head?.id ? hold.ms : 0;
}
