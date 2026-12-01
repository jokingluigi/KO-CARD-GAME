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
  comp.threshold.value = -6;
  comp.knee.value = 8;
  comp.ratio.value = 4;
  comp.attack.value = 0.002;
  comp.release.value = 0.25;
  const makeup = audio.createGain();
  makeup.gain.value = 1.0;
  comp.connect(makeup).connect(audio.destination);
  bus = comp;
  return bus;
}

/** 게임에 있는 효과음 파일을 미리 받아 두고, 정확한 시각에 겹쳐 튼다. */
const buffers = new Map<string, Promise<AudioBuffer | null>>();
function loadBuffer(audio: AudioContext, name: string) {
  let p = buffers.get(name);
  if (!p) {
    p = fetch(import.meta.env.BASE_URL + (name.includes("/") ? name : "sfx/" + name)).then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b)).catch(() => null);
    buffers.set(name, p);
  }
  return p;
}
const HS = "vendor/hs-mixes/";
const F = {
  openSlam: HS + "legendary-slam.wav",
  openBass: HS + "summon-bass-massive.wav",
  heroIn: HS + "spell-cast.wav",
  cardHit: HS + "impact-heavy.wav",
  drums: "vendor/ko-synth/tension-drums.wav",
  riser: HS + "champion-riser.wav",
  heart: HS + "heartbeat.wav",
  glass: "sfx/champion-glass-shatter.wav",
  armorShatter: "vendor/ko-synth/armor-shatter.mp3",
  slam: HS + "champion-slam.wav",
  finisher: HS + "combat-finisher.wav",
  impactFin: HS + "impact-finisher.wav",
  boom: "vendor/kenney/scifi/low_frequency_explosion_000.ogg",
  crunch: "vendor/kenney/scifi/explosion_crunch_000.ogg",
  crowd: "vendor/ko-synth/crowd-roar.mp3",
  championBass: "sfx/summon-bass-champion.wav",
};
const FINISHER_FILES = Object.values(F);
export function preloadCutinSfx() {
  const audio = ctx();
  if (audio) FINISHER_FILES.forEach(name => void loadBuffer(audio, name));
}
function sample(audio: AudioContext, name: string, at: number, gain: number, rate = 1, dest?: AudioNode, offset = 0) {
  void loadBuffer(audio, name).then(buffer => {
    if (!buffer) return;
    const src = audio.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = audio.createGain();
    g.gain.value = gain;
    src.connect(g).connect(dest ?? out(audio));
    const late = Math.max(0, audio.currentTime - at);
    src.start(Math.max(audio.currentTime, at), offset + late * rate);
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
  sample(audio, F.championBass, now, 0.38 * v);
}

/** 넓은 공간 울림(리버브): 소리를 경기장 크기로 키운다. */
let hall: ConvolverNode | null = null;
function reverb(audio: AudioContext) {
  if (hall && hall.context === audio) return hall;
  const seconds = 2.8;
  const length = Math.floor(audio.sampleRate * seconds);
  const ir = audio.createBuffer(2, length, audio.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2);
  }
  hall = audio.createConvolver();
  hall.buffer = ir;
  const wet = audio.createGain();
  wet.gain.value = 0.55;
  hall.connect(wet).connect(out(audio));
  return hall;
}
/** 원음 + 울림 둘 다로 보내는 출구 */
function bigBus(audio: AudioContext, send = 0.6) {
  const g = audio.createGain();
  g.connect(out(audio));
  const s = audio.createGain();
  s.gain.value = send;
  g.connect(s).connect(reverb(audio));
  return g;
}

/** 영화 예고편식 '브아아암': 아주 낮은 금관 화음이 거칠게 터진다. */
function braam(audio: AudioContext, at: number, seconds: number, gain: number, dest: AudioNode) {
  const shaper = audio.createWaveShaper();
  const curve = new Float32Array(2048);
  for (let i = 0; i < 2048; i++) { const x = i / 1024 - 1; curve[i] = Math.tanh(x * 3); }
  shaper.curve = curve;
  const low = audio.createBiquadFilter();
  low.type = "lowpass";
  low.Q.value = 3;
  low.frequency.setValueAtTime(140, at);
  low.frequency.exponentialRampToValueAtTime(2200, at + 0.09);
  low.frequency.exponentialRampToValueAtTime(380, at + seconds);
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.03);
  g.gain.setValueAtTime(gain, at + seconds * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  shaper.connect(low).connect(g).connect(dest);
  // D 단조 느낌의 아주 낮은 화음 (D1, D2, A2, D3, F3)
  for (const f of [36.71, 73.42, 110, 146.83, 174.61]) {
    for (const detune of [-9, 7]) {
      const osc = audio.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f * 1.03, at);
      osc.frequency.exponentialRampToValueAtTime(f, at + 0.12);
      osc.detune.value = detune;
      const og = audio.createGain();
      og.gain.value = f < 80 ? 0.32 : 0.18;
      osc.connect(og).connect(shaper);
      osc.start(at);
      osc.stop(at + seconds + 0.05);
    }
  }
}

/** 거꾸로 빨려 들어가는 소리: 일격 직전 공기를 빨아들이는 느낌. */
function suck(audio: AudioContext, at: number, seconds: number, gain: number, dest: AudioNode) {
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer(audio, seconds);
  const band = audio.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 0.8;
  band.frequency.setValueAtTime(600, at);
  band.frequency.exponentialRampToValueAtTime(7000, at + seconds);
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + seconds * 0.98);
  g.gain.linearRampToValueAtTime(0, at + seconds);
  src.connect(band).connect(g).connect(dest);
  src.start(at);
  src.stop(at + seconds);
}

/**
 * 피니셔(역대 최강의 일격):
 * 1) 쾅 — 거대한 등장 타격 + 저음
 * 2) 그림 돌진 · 카드 꽂힘
 * 3) 북소리 + 심장박동 + 상승음으로 긴장이 끝까지 차오르고, 마지막엔 공기를 빨아들임
 * 4) 금 가는 순간: 모든 소리가 끊기고 '쨍' 한 번 (숨 멈춤)
 * 5) 터짐: 예고편식 브아아암 + 초대형 타격 6겹 + 폭발 + 유리 + 긴 경기장 울림 → 관중 함성
 */
export function playFinisherSplashSfx(crackMs: number, burstMs: number): () => void {
  const v = level();
  const audio = ctx();
  if (!audio || v <= 0) return () => {};
  preloadCutinSfx();
  audioManager.duckForPresentation(0.15, 4200);
  const now = audio.currentTime + 0.02;
  const crack = crackMs / 1000, burst = burstMs / 1000;
  // 차오르는 소리는 금 가는 순간 뚝 끊기도록 한 출구로 모은다
  const build = audio.createGain();
  build.connect(out(audio));
  build.gain.setValueAtTime(1, now);
  build.gain.setValueAtTime(1, now + crack - 0.01);
  build.gain.linearRampToValueAtTime(0, now + crack + 0.015);
  const big = bigBus(audio, 0.7);
  // 1) 등장
  sample(audio, F.openSlam, now, 0.45 * v, 1, big);
  sample(audio, F.openBass, now, 0.45 * v);
  braam(audio, now, 0.7, 0.22 * v, big);
  // 2) 그림 돌진 · 카드
  sample(audio, F.heroIn, now + 0.06, 0.35 * v);
  sample(audio, F.cardHit, now + 0.47, 0.4 * v, 1, big);
  // 3) 긴장
  // 북소리는 끝부분(가장 몰아치는 곳)이 금 가는 순간에 닿도록 앞을 잘라 시작
  sample(audio, F.drums, now + 0.15, 0.4 * v, 1, build, Math.max(0, 2.4 - (crack - 0.15) - 0.05));
  sample(audio, F.riser, now + crack - 1.19, 0.45 * v, 1, build);
  [0.62, 0.95, 1.2, 1.38, 1.52].filter(t => t < crack - 0.1).forEach((t, i) => sample(audio, F.heart, now + t, (0.28 + i * 0.07) * v, 1, build));
  suck(audio, now + crack - 0.5, 0.5, 0.3 * v, build);
  // 4) 금 가는 순간
  shing(audio, now + crack, 0.3 * v);
  sample(audio, F.glass, now + crack, 0.3 * v, 1.5);
  // 5) 터짐
  const b = now + burst;
  braam(audio, b, 2.2, 0.75 * v, big);
  sample(audio, F.slam, b, 1.0 * v, 1, big);
  sample(audio, F.finisher, b, 1.0 * v, 0.92, big);
  sample(audio, F.impactFin, b, 0.9 * v, 0.8);
  sample(audio, F.boom, b, 1.0 * v, 0.85, big);
  sample(audio, F.crunch, b, 0.7 * v, 0.8);
  sample(audio, F.armorShatter, b + 0.01, 0.8 * v);
  sample(audio, F.glass, b + 0.02, 0.9 * v);
  sample(audio, F.glass, b + 0.14, 0.5 * v, 0.75, big);
  thump(audio, b, 1.0 * v, 60, 20, 2.2);
  blast(audio, b, 0.6 * v);
  rumble(audio, b + 0.05, 2.4, 0.3 * v);
  sample(audio, F.crowd, b + 0.35, 0.75 * v);
  return () => {};
}
