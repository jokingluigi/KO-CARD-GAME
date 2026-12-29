import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isTextlessSlot, lineKey, VOICE_REQUEST_MAX, type BuiltInLineVoice, type ChampionVoiceSlot, type LineVoiceRow, type LineVoiceSlot, type VoiceOwnerKind, type VoiceRequestRow } from "@workspace/game-engine/line-voice";
import { forgetLineVoices } from "../audio/line-voices";
import { prepareVoiceFile } from "../lib/voice-file";
import { adminFetch, errorText, SaveLine, useAutosave } from "./admin-kit";
import "./admin-line-voice.css";

/** 카드·챔피언 대사 한 줄의 목소리(더빙): 듣기·파일 올리기·바로 녹음·크기·끄기. 누르면 바로 저장된다. */
type Data = { voices: LineVoiceRow[]; requests: VoiceRequestRow[]; builtIn: BuiltInLineVoice[] };
const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const canRecord = () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/** 편집 화면에서 한 번만 받아 여러 칸이 같이 쓴다. */
export function useAdminVoices(onUnauthorized: () => void) {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    let alive = true;
    adminFetch<Data>("/line-voices", undefined, onUnauthorized).then((next) => { if (alive) setData(next); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return {
    data,
    update: (voices: LineVoiceRow[]) => { forgetLineVoices(); setData((current) => ({ voices, requests: current?.requests ?? [], builtIn: current?.builtIn ?? [] })); },
    updateRequests: (requests: VoiceRequestRow[]) => setData((current) => current && { ...current, requests }),
  };
}

/** 이 카드·챔피언의 목소리를 어떻게 만들지 적어 두는 칸. 잠깐 멈추면 저절로 저장되고, 비우면 요청이 없는 것으로 본다. 게임에는 나오지 않는다. */
export function AdminVoiceRequest({ ownerKind, ownerId, data, onRequests, onUnauthorized }: { ownerKind: VoiceOwnerKind; ownerId: string; data: Data; onRequests: (requests: VoiceRequestRow[]) => void; onUnauthorized: () => void }) {
  const [note, setNote] = useState(() => data.requests?.find((row) => row.ownerKind === ownerKind && row.ownerId === ownerId)?.note ?? "");
  const { state } = useAutosave(ownerId, note, async (value) => {
    onRequests((await adminFetch<{ requests: VoiceRequestRow[] }>("/line-voices/request", { method: "PUT", json: { ownerKind, ownerId, note: value } }, onUnauthorized)).requests);
    return value.trim() ? "요청 저장됨" : "요청 없음으로 저장됨";
  });
  return (
    <div className="avr">
      <label className="ak-field"><span>목소리 요청사항</span>
        <textarea rows={3} maxLength={VOICE_REQUEST_MAX} value={note} onChange={(event) => setNote(event.target.value)}
          placeholder={"예) 50대 남자, 아주 낮고 굵게. 여유롭게 깔보는 말투.\n리타이어는 피식 웃으면서."} />
      </label>
      <SaveLine state={state} idle={note.trim() ? "이 글대로 목소리를 만들어요. 게임에는 안 보여요" : "비워 두면 요청 없음. 게임에는 안 보여요"} />
    </div>
  );
}

let playing: HTMLAudioElement | null = null;
const stopPlaying = () => { playing?.pause(); playing = null; };

export function AdminLineVoice({ ownerKind, ownerId, slot, line, label, data, onVoices, onUnauthorized }: {
  ownerKind: VoiceOwnerKind; ownerId: string; slot: LineVoiceSlot | ChampionVoiceSlot; line: string; label: string; data: Data | null; onVoices: (voices: LineVoiceRow[]) => void; onUnauthorized: () => void;
}) {
  const row = data?.voices.find((voice) => voice.ownerKind === ownerKind && voice.ownerId === ownerId && voice.slot === slot);
  const own = data?.builtIn.find((voice) => voice.ownerKind === ownerKind && voice.ownerId === ownerId && voice.slot === slot && lineKey(voice.line) === lineKey(line));
  const textless = isTextlessSlot(slot), thing = textless ? "소리" : "목소리";
  const muted = !!row && !row.audioAssetId;
  const stale = !!row?.audioAssetId && lineKey(row.lineText) !== lineKey(line);
  const url = row ? (row.audioAssetId ? `${base}/api/storage${row.audioAssetId}` : null) : own ? `${base}${own.url}` : null;
  const [busy, setBusy] = useState(""), [error, setError] = useState(""), [on, setOn] = useState(false), [volume, setVolume] = useState(row?.volume ?? 100);
  const [recording, setRecording] = useState<{ stop: () => void; at: number } | null>(null), [seconds, setSeconds] = useState(0);
  const input = useRef<HTMLInputElement>(null), volumeTimer = useRef(0);
  useEffect(() => { setVolume(row?.volume ?? 100); }, [row?.volume, row?.audioAssetId]);
  const live = useRef(recording); live.current = recording;
  const left = useRef(false);
  useEffect(() => { left.current = false; return () => { left.current = true; stopPlaying(); live.current?.stop(); window.clearTimeout(volumeTimer.current); }; }, []);
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => { const now = (Date.now() - recording.at) / 1000; setSeconds(now); if (now >= 12) recording.stop(); }, 100);
    return () => window.clearInterval(timer);
  }, [recording]);

  const run = async (text: string, job: () => Promise<void>) => {
    setBusy(text); setError("");
    try { await job(); } catch (reason) { setError(errorText(reason, "저장하지 못했어요.")); } finally { setBusy(""); }
  };
  const put = async (body: Record<string, unknown>) =>
    onVoices((await adminFetch<{ voices: LineVoiceRow[] }>("/line-voices", { method: "PUT", json: { ownerKind, ownerId, slot, lineText: line, volume, ...body } }, onUnauthorized)).voices);
  const upload = (source: Blob) => run("목소리 다듬는 중…", async () => {
    stopPlaying(); setOn(false);
    const { file } = await prepareVoiceFile(source, `voice-${slot.replaceAll("_", "-").toLowerCase()}`), form = new FormData();
    form.append("file", file, file.name);
    setBusy("올리는 중…");
    const asset = await adminFetch<{ audioAssetId: string; audioUploadToken: string }>("/audio/upload", { method: "POST", body: form }, onUnauthorized);
    await put({ audioAssetId: asset.audioAssetId, audioUploadToken: asset.audioUploadToken, volume: 100 });
  });
  const record = async () => {
    setError("");
    try {
      stopPlaying();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false } });
      const recorder = new MediaRecorder(stream), parts: Blob[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) parts.push(event.data); };
      recorder.onstop = () => { stream.getTracks().forEach((track) => track.stop()); if (left.current) return; setRecording(null); if (parts.length) void upload(new Blob(parts, { type: recorder.mimeType })); };
      recorder.start();
      setSeconds(0);
      setRecording({ at: Date.now(), stop: () => { if (recorder.state !== "inactive") recorder.stop(); } });
    } catch { setError("마이크를 쓸 수 없어요. 브라우저에서 마이크를 허용해 주세요."); }
  };
  const listen = () => {
    if (on) { stopPlaying(); setOn(false); return; }
    if (!url) return;
    stopPlaying();
    const audio = new Audio(url);
    audio.volume = Math.min(1, volume / 100);
    playing = audio;
    audio.onended = audio.onpause = () => setOn(false);
    audio.onerror = () => { setOn(false); setError("소리를 불러오지 못했어요."); };
    setOn(true);
    void audio.play().catch(() => setOn(false));
  };
  if (!data) return null;
  if (!textless && !line.trim()) return row?.audioAssetId ? <p className="alv-note">대사를 비워서 목소리도 나오지 않아요.</p> : null;
  const state = recording ? `녹음 중 ${seconds.toFixed(1)}초` : busy || (stale ? "대사가 바뀌어 소리가 안 나와요" : muted ? "소리 끔" : row ? textless ? `${label.slice(-1)}번 소리` : "직접 넣은 목소리" : own ? `기본 ${thing}` : textless ? `${label.slice(-1)}번 비어 있음` : "목소리 없음");
  return (
    <div className="alv" data-on={(!!url && !stale) || undefined} aria-label={textless ? label : `${label} 목소리`} role="group">
      <span className="alv-state" data-tone={stale ? "warn" : recording ? "rec" : undefined} role="status">{state}</span>
      {recording ? <button type="button" className="alv-btn" data-kind="rec" onClick={recording.stop}>녹음 끝내기</button> : <>
        {url && <button type="button" className="alv-btn" disabled={!!busy} onClick={listen}>{on ? "■ 멈춤" : "▶ 듣기"}</button>}
        {stale && <button type="button" className="alv-btn" disabled={!!busy} onClick={() => void run("저장 중…", () => put({ audioAssetId: row!.audioAssetId }))}>이 목소리 그대로 쓰기</button>}
        <button type="button" className="alv-btn" disabled={!!busy} onClick={() => input.current?.click()}>{url ? "바꾸기" : "파일 올리기"}</button>
        {canRecord() && <button type="button" className="alv-btn" disabled={!!busy} onClick={() => void record()}>● 녹음</button>}
        {url && own && <button type="button" className="alv-btn" disabled={!!busy} onClick={() => void run("저장 중…", () => { stopPlaying(); return put({ audioAssetId: "" }); })}>끄기</button>}
        {row && <button type="button" className="alv-btn" disabled={!!busy} onClick={() => void run("저장 중…", async () => { stopPlaying(); onVoices((await adminFetch<{ voices: LineVoiceRow[] }>("/line-voices", { method: "DELETE", json: { ownerKind, ownerId, slot } }, onUnauthorized)).voices); })}>{own ? "기본 목소리로" : muted ? "되돌리기" : "지우기"}</button>}
        {row?.audioAssetId && !stale && <label className="alv-volume">크기 <input type="range" min={20} max={150} step={5} value={volume} aria-label={`${label} 목소리 크기`} onChange={(event) => {
          const next = Number(event.target.value); setVolume(next);
          window.clearTimeout(volumeTimer.current);
          volumeTimer.current = window.setTimeout(() => void run("저장 중…", () => put({ audioAssetId: row.audioAssetId, volume: next })), 500);
        }} /><b>{volume}%</b></label>}
      </>}
      {error && <p className="alv-note" data-tone="warn" role="alert">{error}</p>}
      {createPortal(<input ref={input} type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a" hidden aria-label={`${label} 목소리 파일`} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void upload(file); }} />, document.body)}
    </div>
  );
}
