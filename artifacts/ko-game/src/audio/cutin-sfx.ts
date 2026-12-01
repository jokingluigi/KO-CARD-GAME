/**
 * 고유 능력 컷인 · 피니셔 스플래시 효과음.
 * 바람 가르는 소리·도장 소리는 짧게 합성하고, 큰 타격·유리 깨짐은 게임에 있던 효과음을 겹친다.
 * 효과음 볼륨 설정을 따른다.
 */
import { readStoredSfxVolume } from "./audio-settings";
import { audioManager } from "./audio-manager";

let context: AudioContext | null = null;
function ctx() {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  }
  if (context.state === "suspended") void context.resume().catch(() => {});
  return context;
}
const level = () => Math.max(0, Math.min(1, readStoredSfxVolume() / 100));

function noiseBuffer(audio: AudioContext, seconds: number) {
  const length = Math.floor(audio.sampleRate * seconds);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** 바람 가르는 '쉬익' (띠가 들어올 때). */
function whoosh(audio: AudioContext, at: number, gain: number, seconds = 0.32, from = 500, to = 3200) {
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer(audio, seconds);
  const band = audio.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 1.4;
  band.frequency.setValueAtTime(from, at);
  band.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.7);
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + seconds * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  src.connect(band).connect(g).connect(audio.destination);
  src.start(at);
  src.stop(at + seconds);
}

/** 묵직한 '쿵' (그림이 들어올 때). */
function thump(audio: AudioContext, at: number, gain: number, from = 140, to = 45, seconds = 0.35) {
  const osc = audio.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.8);
  const g = audio.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(g).connect(audio.destination);
  osc.start(at);
  osc.stop(at + seconds);
}

/** 도장 찍는 '탁' (글자 하나마다). */
function stamp(audio: AudioContext, at: number, gain: number, pitch = 1) {
  const osc = audio.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(260 * pitch, at);
  osc.frequency.exponentialRampToValueAtTime(120 * pitch, at + 0.05);
  const og = audio.createGain();
  og.gain.setValueAtTime(gain, at);
  og.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
  osc.connect(og).connect(audio.destination);
  osc.start(at);
  osc.stop(at + 0.08);
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer(audio, 0.03);
  const low = audio.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 2400;
  const ng = audio.createGain();
  ng.gain.setValueAtTime(gain * 0.6, at);
  ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
  src.connect(low).connect(ng).connect(audio.destination);
  src.start(at);
}

function stamps(audio: AudioContext, start: number, count: number, step: number, gain: number) {
  for (let i = 0; i < count; i++) stamp(audio, start + i * step, gain * (0.85 + (i % 2) * 0.15), 0.9 + ((i * 7) % 5) * 0.05);
}

const sfx = (name: string) => import.meta.env.BASE_URL + "sfx/" + name;

/** 고유 능력 컷인: 쉬익 → 쿵 → 이름 도장. */
export function playAbilityCutinSfx(letters: number, stampDelayMs: number, stampStepMs: number) {
  const v = level();
  const audio = ctx();
  if (!audio || v <= 0) return;
  const now = audio.currentTime + 0.01;
  whoosh(audio, now, 0.5 * v);
  thump(audio, now + 0.12, 0.55 * v, 120, 50, 0.3);
  stamps(audio, now + stampDelayMs / 1000, letters, stampStepMs / 1000, 0.28 * v);
  audioManager.playImpactOverlay(sfx("summon-bass-champion.wav"), 38, 5);
}

/** 피니셔: 큰 타격 → 쉬익 → 카드 꽂힘 → 이름 도장 → 화면 깨짐. */
export function playFinisherSplashSfx(letters: number, stampDelayMs: number, stampStepMs: number, crackMs: number): () => void {
  const v = level();
  const audio = ctx();
  if (!audio || v <= 0) return () => {};
  const now = audio.currentTime + 0.01;
  audioManager.playImpactOverlay(sfx("impact-finisher.wav"), 60, 7);
  thump(audio, now, 0.8 * v, 90, 32, 0.7);
  whoosh(audio, now + 0.05, 0.45 * v, 0.45, 300, 2400);
  thump(audio, now + 0.3, 0.45 * v, 180, 70, 0.18);
  stamps(audio, now + stampDelayMs / 1000, letters, stampStepMs / 1000, 0.32 * v);
  const timer = window.setTimeout(() => audioManager.playImpactOverlay(sfx("champion-glass-shatter.wav"), 55, 7), crackMs);
  whoosh(audio, now + crackMs / 1000, 0.35 * v, 0.4, 2400, 400);
  return () => window.clearTimeout(timer);
}
