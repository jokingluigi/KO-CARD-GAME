/**
 * 게임 밖 화면(메뉴·상점·컬렉션 등) 버튼 효과음. 파일 없이 짧게 합성한다.
 * 금속성 '띵' 울림 없이, 가죽·나무를 누르는 듯한 낮고 짧은 '톡' 소리.
 * 효과음 볼륨 설정을 따르고, 대전 화면·관리자 화면·입력칸에서는 울리지 않는다.
 */
import { readStoredSfxVolume } from "./audio-settings";

type Kind = "press" | "tab" | "hover";
let context: AudioContext | null = null;
let lastHover = 0;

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

export function playMenuSfx(kind: Kind) {
  const volume = Math.max(0, Math.min(1, readStoredSfxVolume() / 100));
  if (volume <= 0) return;
  const audio = ctx();
  if (!audio) return;
  const now = audio.currentTime;
  const level = volume * (kind === "hover" ? 0.05 : kind === "tab" ? 0.16 : 0.22);
  const out = audio.createGain();
  out.gain.value = level;
  out.connect(audio.destination);
  // 몸통: 낮게 떨어지는 짧은 음
  const body = audio.createOscillator();
  const bodyGain = audio.createGain();
  body.type = "triangle";
  const [from, to] = kind === "hover" ? [520, 420] : kind === "tab" ? [300, 180] : [220, 110];
  body.frequency.setValueAtTime(from, now);
  body.frequency.exponentialRampToValueAtTime(to, now + 0.06);
  bodyGain.gain.setValueAtTime(1, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, now + (kind === "hover" ? 0.03 : 0.08));
  body.connect(bodyGain).connect(out);
  body.start(now);
  body.stop(now + 0.1);
  if (kind === "hover") return;
  // 표면: 아주 짧은 잡음(누르는 질감)
  const length = Math.floor(audio.sampleRate * 0.025);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1800;
  const noiseGain = audio.createGain();
  noiseGain.gain.value = 0.5;
  noise.connect(filter).connect(noiseGain).connect(out);
  noise.start(now);
}

const SKIP = 'input, textarea, select, [contenteditable="true"], [data-no-menu-sfx]';
function inMenuScreen(target: Element) {
  if (target.closest(SKIP)) return false;
  if (document.querySelector(".ko-game-shell")) return false; // 대전 화면은 자체 효과음
  return !window.location.pathname.includes("/admin");
}

let started = false;
export function startMenuSfx() {
  if (started || typeof window === "undefined") return;
  started = true;
  document.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof Element ? event.target.closest('button, a[href], [role="button"], [role="tab"]') : null;
    if (!target || (target as HTMLButtonElement).disabled || target.getAttribute("aria-disabled") === "true" || !inMenuScreen(target)) return;
    const isTab = target.getAttribute("role") === "tab" || target.hasAttribute("aria-pressed") || Boolean(target.closest(".ko-surface-tabs, [role='tablist']"));
    playMenuSfx(isTab ? "tab" : "press");
  }, { capture: true, passive: true });
  // PC 마우스를 올렸을 때 아주 작은 소리(너무 잦지 않게)
  document.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse") return;
    const target = event.target instanceof Element ? event.target.closest(".kplay-main, .kplay-tile, .kts-btn, .ko-game-navigation a, .ko-market-item button, .kmm-dock a, .kmm-dock button") : null;
    if (!target || (event.relatedTarget instanceof Node && target.contains(event.relatedTarget)) || !inMenuScreen(target)) return;
    const now = performance.now();
    if (now - lastHover < 70) return;
    lastHover = now;
    playMenuSfx("hover");
  }, { passive: true });
}
