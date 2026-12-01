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

/** 모든 컷인 소리가 지나가는 출구: 크게 때려도 찢어지지 않게 눌러 준다. */
let bus: AudioNode | null = null;
function out(audio: AudioContext) {
  if (bus && bus.context === audio) return bus;
  const comp = audio.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 8;
  comp.ratio.value = 8;
  comp.attack.value = 0.002;
  comp.release.value = 0.25;
  const makeup = audio.createGain();
  makeup.gain.value = 1.5;
  comp.connect(makeup).connect(audio.destination);
  bus = comp;
  return bus;
}

/** 게임에 있는 효과음 파일을 미리 받아 두고, 정확한 시각에 겹쳐 튼다. */
const buffers = new Map<string, Promise<AudioBuffer | null>>();
function loadBuffer(audio: AudioContext, name: string) {
  let p = buffers.get(name);
  if (!p) {
    p = fetch(import.meta.env.BASE_URL + "sfx/" + name).then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b)).catch(() => null);
    buffers.set(name, p);
  }
  return p;
}
const FINISHER_FILES = ["summon-bass-massive.wav", "impact-very-heavy.wav", "impact-heavy.wav", "combat-finisher.wav", "impact-finisher.wav", "champion-glass-shatter.wav", "summon-bass-champion.wav"];
export function preloadCutinSfx() {
  const audio = ctx();
  if (audio) FINISHER_FILES.forEach(name => void loadBuffer(audio, name));
}
function sample(audio: AudioContext, name: string, at: number, gain: number, rate = 1) {
  void loadBuffer(audio, name).then(buffer => {
    if (!buffer) return;
    const src = audio.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = audio.createGain();
    g.gain.value = gain;
    src.connect(g).connect(out(audio));
    src.start(Math.max(audio.currentTime, at));
  });
}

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
  src.connect(band).connect(g).connect(out(audio));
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
  osc.connect(g).connect(out(audio));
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
    osc.connect(og).connect(out(audio));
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
  src.connect(high).connect(ng).connect(out(audio));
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
  src.connect(band).connect(g).connect(out(audio));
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
  drone.connect(low).connect(dg).connect(out(audio));
  drone.start(at);
  drone.stop(at + seconds);
}

/** 땅이 울리는 긴 저음 꼬리 + 잔해가 흩어지는 잡음. */
function rumble(audio: AudioContext, at: number, seconds: number, gain: number) {
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer(audio, seconds);
  const low = audio.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.setValueAtTime(900, at);
  low.frequency.exponentialRampToValueAtTime(90, at + seconds);
  const g = audio.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  src.connect(low).connect(g).connect(out(audio));
  src.start(at);
}

/** 찌그러뜨린 폭발음: 짧은 잡음 덩어리를 일부러 거칠게. */
function blast(audio: AudioContext, at: number, gain: number) {
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer(audio, 0.5);
  const shaper = audio.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 6); }
  shaper.curve = curve;
  const low = audio.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.setValueAtTime(5000, at);
  low.frequency.exponentialRampToValueAtTime(300, at + 0.45);
  const g = audio.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
  src.connect(shaper).connect(low).connect(g).connect(out(audio));
  src.start(at);
}

/** 고유 능력 컷인: 쉬익 → 쿵 → 스링. */
export function playAbilityCutinSfx() {
  const v = level();
  const audio = ctx();
  if (!audio || v <= 0) return;
  const now = audio.currentTime + 0.01;
  whoosh(audio, now, 0.5 * v);
  thump(audio, now + 0.12, 0.55 * v, 120, 50, 0.3);
  shing(audio, now + 0.15, 0.12 * v);
  sample(audio, "summon-bass-champion.wav", now, 0.38 * v);
}

/**
 * 피니셔(최강의 일격):
 * 번쩍(칼날 + 거대한 저음) → 그림 돌진 → 카드 꽂힘 → 심장박동이 빨라지며 차오름
 * → 금 가는 순간 숨 멈춤 → 화면이 산산조각 나며 모든 타격음이 한꺼번에 폭발 → 긴 울림.
 */
export function playFinisherSplashSfx(crackMs: number, burstMs: number): () => void {
  const v = level();
  const audio = ctx();
  if (!audio || v <= 0) return () => {};
  preloadCutinSfx();
  audioManager.duckForPresentation(0.25, 3200);
  const now = audio.currentTime + 0.02;
  const crack = crackMs / 1000, burst = burstMs / 1000;
  // 1. 번쩍
  shing(audio, now, 0.35 * v);
  sample(audio, "summon-bass-massive.wav", now, 0.9 * v);
  sample(audio, "impact-very-heavy.wav", now, 0.6 * v, 0.85);
  thump(audio, now, 0.8 * v, 75, 28, 1.0);
  // 2. 그림 돌진 · 카드 꽂힘
  whoosh(audio, now + 0.08, 0.45 * v, 0.42, 250, 1800);
  sample(audio, "impact-heavy.wav", now + 0.47, 0.55 * v);
  // 3. 차오름: 빨라지는 심장박동 + 높아지는 바람
  riser(audio, now + 0.55, crack - 0.55, 0.38 * v);
  [0.75, 1.05, 1.28, 1.44, 1.56, 1.64].filter(t => t < crack - 0.03).forEach((t, i) => thump(audio, now + t, (0.45 + i * 0.07) * v, 95, 40, 0.22));
  // 4. 금 가는 순간: 날카로운 균열음
  shing(audio, now + crack, 0.25 * v);
  sample(audio, "champion-glass-shatter.wav", now + crack, 0.35 * v, 1.4);
  // 5. 산산조각: 모든 것을 한꺼번에
  sample(audio, "combat-finisher.wav", now + burst, 1.0 * v);
  sample(audio, "impact-finisher.wav", now + burst, 0.9 * v, 0.9);
  sample(audio, "impact-very-heavy.wav", now + burst, 0.9 * v, 0.75);
  sample(audio, "summon-bass-massive.wav", now + burst, 1.0 * v, 0.8);
  sample(audio, "champion-glass-shatter.wav", now + burst + 0.02, 0.9 * v);
  sample(audio, "champion-glass-shatter.wav", now + burst + 0.12, 0.55 * v, 0.8);
  blast(audio, now + burst, 0.9 * v);
  thump(audio, now + burst, 1.0 * v, 70, 22, 1.8);
  whoosh(audio, now + burst + 0.02, 0.5 * v, 0.6, 3000, 300);
  rumble(audio, now + burst + 0.05, 1.6, 0.35 * v);
  return () => {};
}
