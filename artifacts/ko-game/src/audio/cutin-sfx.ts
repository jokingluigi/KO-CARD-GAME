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


/** 금속 칼날이 번쩍이는 '스링' (높은 울림 두 개 + 밝은 잡음). */
function shing(audio: AudioContext, at: number, gain: number) {
  for (const [freq, g, len] of [[2350, 1, 0.5], [3720, 0.55, 0.35], [5100, 0.3, 0.22]] as const) {
    const osc = audio.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, at);
    const og = audio.createGain();
    og.gain.setValueAtTime(0.0001, at);
    og.gain.exponentialRampToValueAtTime(gain * g, at + 0.006);
    og.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(og).connect(audio.destination);
    osc.start(at);
    osc.stop(at + len);
  }
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer(audio, 0.12);
  const high = audio.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = 4500;
  const ng = audio.createGain();
  ng.gain.setValueAtTime(gain * 0.9, at);
  ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
  src.connect(high).connect(ng).connect(audio.destination);
  src.start(at);
}

/** 긴장이 차오르는 소리: 낮은 울림 + 점점 높아지는 바람이 갈라지는 순간까지 커진다. */
function riser(audio: AudioContext, at: number, seconds: number, gain: number) {
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer(audio, seconds);
  const band = audio.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 2.2;
  band.frequency.setValueAtTime(350, at);
  band.frequency.exponentialRampToValueAtTime(5200, at + seconds);
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + seconds * 0.97);
  g.gain.linearRampToValueAtTime(0, at + seconds);
  src.connect(band).connect(g).connect(audio.destination);
  src.start(at);
  src.stop(at + seconds);
  const drone = audio.createOscillator();
  drone.type = "sawtooth";
  drone.frequency.setValueAtTime(46, at);
  drone.frequency.exponentialRampToValueAtTime(92, at + seconds);
  const low = audio.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 220;
  const dg = audio.createGain();
  dg.gain.setValueAtTime(0.0001, at);
  dg.gain.exponentialRampToValueAtTime(gain * 0.9, at + seconds * 0.97);
  dg.gain.linearRampToValueAtTime(0, at + seconds);
  drone.connect(low).connect(dg).connect(audio.destination);
  drone.start(at);
  drone.stop(at + seconds);
}

const sfx = (name: string) => import.meta.env.BASE_URL + "sfx/" + name;

/** 고유 능력 컷인: 쉬익 → 쿵. */
export function playAbilityCutinSfx() {
  const v = level();
  const audio = ctx();
  if (!audio || v <= 0) return;
  const now = audio.currentTime + 0.01;
  whoosh(audio, now, 0.5 * v);
  thump(audio, now + 0.12, 0.55 * v, 120, 50, 0.3);
  shing(audio, now + 0.15, 0.12 * v);
  audioManager.playImpactOverlay(sfx("summon-bass-champion.wav"), 38, 5);
}

/**
 * 피니셔: 칼날 번쩍 + 깊은 저음(멈춤) → 그림이 밀고 들어오는 바람 → 카드 꽂힘
 * → 긴장이 차오름 → 화면이 갈라지는 순간 가장 큰 일격 + 유리 깨짐.
 */
export function playFinisherSplashSfx(crackMs: number): () => void {
  const v = level();
  const audio = ctx();
  if (!audio || v <= 0) return () => {};
  const now = audio.currentTime + 0.01;
  const crack = crackMs / 1000;
  shing(audio, now, 0.3 * v);
  audioManager.playImpactOverlay(sfx("summon-bass-massive.wav"), 70, 7);
  thump(audio, now, 0.7 * v, 70, 30, 0.9);
  whoosh(audio, now + 0.08, 0.4 * v, 0.42, 250, 1800);
  const timers = [
    window.setTimeout(() => audioManager.playImpactOverlay(sfx("impact-heavy.wav"), 45, 7), 470),
    window.setTimeout(() => {
      audioManager.playImpactOverlay(sfx("combat-finisher.wav"), 80, 8);
      audioManager.playImpactOverlay(sfx("champion-glass-shatter.wav"), 60, 8);
    }, crackMs),
  ];
  riser(audio, now + 0.6, crack - 0.6, 0.32 * v);
  thump(audio, now + crack, 0.9 * v, 85, 28, 1.1);
  return () => timers.forEach(t => window.clearTimeout(t));
}
