import {audioStartSeconds} from '../../../../lib/game-engine/src/audio-start';
import {impactAudioPriority} from "./impact-audio-policy";
import {externalSound, pickSound, soundVariants} from './external-assets';
import type { MusicContext } from './music-route';
import { acceptsSound } from '../components/presentation-policy';
import { WebAudioSfx } from './web-audio-sfx';
import { MIX_LOOPS } from './ko-mix-list';

export const AUDIO_STINGER_DURATION = 10;
export const AUDIO_FADE_IN_DURATION = 0.5;
export const AUDIO_FADE_OUT_DURATION = 0.8;
export const LEGENDARY_ENTRANCE_DURATION = 10;
export const LEGENDARY_ENTRANCE_FADE_OUT = 0.8;
export const PACK_REVEAL_MAX_DURATION = 7000;
export const PACK_REVEAL_FADE_IN = 600;
export const PACK_REVEAL_FADE_OUT = 800;

type TemporaryAudioKind = "CARD_ENTRANCE" | "LEGENDARY_ENTRANCE" | "PREVIEW";
type AudioRequest = {
  url: string;
  volume: number;
  kind: TemporaryAudioKind;
};

type MusicScope = "NON_BATTLE" | "BATTLE" | "RESULT";
type MusicAudio = {
  audio: HTMLAudioElement;
  url: string;
  volume: number;
  scope: MusicScope;
  failedToLoad: boolean;
  finished?: boolean;
  fadeTimerId: number | null;
};

function safeVolume(volume: number) {
  return Math.min(1, Math.max(0, volume / 100));
}

function hasBrowserAudio() {
  return typeof window !== "undefined" && typeof Audio !== "undefined";
}

/** 이음매 없이 도는 배경 소리. 준비되면 Web Audio 로, 안 되면 예전처럼 <audio> 로 돈다. */
export type LoopSound = { volume: number; readonly paused: boolean; play: () => void; pause: () => void };
export type SfxOptions = { pan?: number; pitch?: number; reverb?: number };

class AudioManager {
  private attackRevision = 0;
  private stopRevision = 0;
  private attackCleanup: (()=>void)|null=null;
  private soundPriority = 0;
  private soundUntil = 0;
  private overlays = new Set<HTMLAudioElement>();
  private current: {
    audio: HTMLAudioElement;
    request: AudioRequest;
    fadeTimerId: number | null;
    fadeOutTimerId: number | null;
    timeoutId: number;
    awaitingUnlock: boolean;
    retryPlayback: () => void;
  } | null = null;
  private queue: AudioRequest[] = [];
  /**
   * `bgm` is the current persistent base music. It is intentionally kept as
   * this name because the mute and media preview APIs are BGM-compatible even
   * when the base is a completed Champion's music.
   */
  private bgm: MusicAudio | null = null;
  private pendingBaseMusic: {
    url: string;
    volume: number;
    scope: MusicScope;
  } | null = null;
  private baseTransitionId = 0;
  private bgmMuted = false;
  private bgmVolume = 100;
  private sfxVolume = 100;
  private entranceVolume = 100;
  private voiceVolume = 100;
  private needsAudioUnlock = false;
  private musicContext: MusicContext = "NON_BATTLE";
  private attackAudio: HTMLAudioElement | null = null;
  private cachedAttackAudio = new Map<string, HTMLAudioElement>();
  private attackBaseVolume = 100;
  private attackVoice: Exclude<ReturnType<WebAudioSfx['play']>, false> | null = null;
  private impactDuckTimer: number | null = null;
  private impactDuckUntil = 0;
  private packReveal: {
    audio: HTMLAudioElement;
    volume: number;
    timeoutId: number;
    fadeTimerId: number | null;
  } | null = null;
  private packRevealTransitionId = 0;

  private preparedMusic = new Map<string, HTMLAudioElement>();

  /** Warm only imminent music; never download the entire card catalog. */
  preloadMusic(urls: readonly (string | null | undefined)[], replace = false) {
    if (!hasBrowserAudio()) return;
    if (replace) for (const [url, audio] of this.preparedMusic) {
      if (urls.includes(url)) continue;
      this.preparedMusic.delete(url);
      audio.pause();
      audio.removeAttribute?.('src');
      audio.load?.();
    }
    for (const url of urls) {
      if (!url || this.preparedMusic.has(url) || this.bgm?.url === url || this.current?.request.url === url) continue;
      if (this.preparedMusic.size >= 16) break;
      try {
        const audio = new Audio(url);
        audio.preload = this.preparedMusic.size<2 ? 'auto' : 'metadata';
        this.preparedMusic.set(url, audio);
        audio.addEventListener('error', () => {
          if (this.preparedMusic.get(url) === audio) this.preparedMusic.delete(url);
        }, { once: true });
        audio.load?.();
      } catch { /* Playback can still retry normally. */ }
    }
  }

  private musicElement(url: string) {
    const prepared = this.preparedMusic.get(url);
    this.preparedMusic.delete(url);
    const audio = prepared && !prepared.error ? prepared : new Audio(url);
    audio.preload="auto";
    const start = audioStartSeconds(url);
    if (start > 0) {
      const seek = () => {
        const target = Number.isFinite(audio.duration) ? Math.min(start, Math.max(0, audio.duration - .01)) : start;
        try { audio.currentTime = target; } catch { /* The media fragment remains the browser fallback. */ }
      };
      if (audio.readyState >= 1) seek();
      else audio.addEventListener('loadedmetadata', seek, {once:true});
    }
    return audio;
  }

  playCardEntrance(url: string, volume: number) {
    this.enqueue({ url, volume, kind: "CARD_ENTRANCE" });
  }

  playLegendaryEntrance(url: string, volume: number) {
    if (!hasBrowserAudio() || !url) return;
    this.queue = [];
    this.stopTemporary(false);
    this.startTemporary(
      { url, volume: volume * .85, kind: "LEGENDARY_ENTRANCE" },
      {
        durationMs: (LEGENDARY_ENTRANCE_DURATION + LEGENDARY_ENTRANCE_FADE_OUT) * 1000,
        fadeOutMs: LEGENDARY_ENTRANCE_FADE_OUT * 1000,
        pauseBase: true,
      },
    );
  }

  playPackRevealMusic(
    url: string,
    volume: number,
    options: { maxDuration?: number; fadeInMs?: number; fadeOutMs?: number } = {},
  ) {
    if (!hasBrowserAudio() || !url) return;
    const transitionId = ++this.packRevealTransitionId;
    this.stopTemporary(false);
    const previous = this.packReveal;
    const start = () => {
      if (transitionId !== this.packRevealTransitionId) return;
      this.startPackRevealMusic(url, volume, {
        maxDuration: options.maxDuration ?? PACK_REVEAL_MAX_DURATION,
        fadeInMs: options.fadeInMs ?? PACK_REVEAL_FADE_IN,
        fadeOutMs: options.fadeOutMs ?? PACK_REVEAL_FADE_OUT,
      }, transitionId);
    };
    if (!previous) {
      start();
      return;
    }
    this.fadeOutPackReveal(previous, Math.min(options.fadeOutMs ?? PACK_REVEAL_FADE_OUT, 220), start);
  }

  stopPackRevealMusic() {
    this.packRevealTransitionId += 1;
    const current = this.packReveal;
    if (!current) {
      this.resumeBaseMusic();
      return;
    }
    if (current.fadeTimerId !== null) window.clearInterval(current.fadeTimerId);
    window.clearTimeout(current.timeoutId);
    current.audio.pause();
    current.audio.currentTime = 0;
    this.packReveal = null;
    this.resumeBaseMusic();
  }

  /** Replaces the persistent base without interrupting a card entrance. */
  playQuestComplete(url: string, volume: number) {
    this.setBaseMusic(url, volume, "BATTLE");
  }

  preview(url: string, volume: number) {
    this.stop();
    this.startTemporary({ url, volume, kind: "PREVIEW" });
  }

  playBgm(url: string, volume: number) {
    this.setBaseMusic(url, volume, "NON_BATTLE");
  }

  /** Plays the match-selected base while the route is in a battle context. */
  playMatchBgm(url: string, volume: number) {
    if (this.bgm?.scope === "RESULT" || this.pendingBaseMusic?.scope === "RESULT") return;
    this.setBaseMusic(url, volume, "BATTLE");
  }

  playResultMusic(url: string, volume: number) {
    this.stopBattleAudio();
    this.setBaseMusic(url, volume, "RESULT");
  }

  stopResultMusic() {
    if (this.pendingBaseMusic?.scope === "RESULT") this.pendingBaseMusic = null;
    if (this.bgm?.scope === "RESULT") this.stopBaseMusic();
  }

  private musicScopeAllowed(scope: MusicScope) {
    return scope === this.musicContext || (scope === "RESULT" && this.musicContext === "BATTLE");
  }

  previewBgm(url: string, volume: number) {
    if (this.musicContext === "SILENT") {
      this.preview(url, volume);
      return;
    }
    this.playBgm(url, volume);
  }

  playAttack(url: string, volume: number, pitch = 1) {
    if (!hasBrowserAudio() || !url) return;
    const priority = impactAudioPriority(url);
    if (!acceptsSound(this.soundPriority, this.soundUntil, priority, Date.now())) return;
    this.settleAttack();
    const revision=this.attackRevision;
    // 2026-12-29: 예전엔 모든 공격이 0.18초 동안 '덜 중요한 소리'를 막아서, 같이 나야 할 무기 소리(칼·불·얼음…)가
    // 한 번도 들리지 않았다. 이제 막는 건 결정타 하나뿐이고, 나머지는 겹쳐 난다(한 덩어리로 눌러 주는 건 소리 줄이 맡는다).
    if (priority === 9) { this.soundPriority = 9; this.soundUntil = Date.now() + 650; }
    this.duckBgmForImpact(url.includes('combat-finisher') ? 0.28 : 0.66, url.includes('combat-finisher') ? 650 : 270);
    const bufferUrl=pickSound(url,this.isReady);
    const bufferRate=Math.max(0.8, Math.min(1.25, pitch === 1 ? 1 + (Math.random() - .5) * .07 : pitch));
    // 미리 풀어 둔 소리가 있으면 즉시(지연 없이) 튼다. 없으면 예전 방식.
    const voice = this.fxBank.play(bufferUrl, { level: safeVolume(volume * this.sfxVolume / 100), pitch: bufferRate });
    if (voice) { this.attackVoice = voice; this.attackAudio = null; return; }
    try {
      const assetUrl=externalSound(url);
      const audio = this.cachedAttackAudio.get(assetUrl) ?? new Audio(assetUrl);
      audio.currentTime = 0;
      audio.preload = "auto";
      this.attackBaseVolume = volume;
      audio.volume = safeVolume(volume * this.sfxVolume / 100);
      try { (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false; } catch { /* optional */ }
      audio.playbackRate = Math.max(0.8, Math.min(1.25, pitch === 1 ? 1 + (Math.random() - .5) * .07 : pitch));
      this.attackAudio = audio;
      const cleanup=()=>{audio.removeEventListener?.("ended",ended);if(this.attackCleanup===cleanup)this.attackCleanup=null;};
      const ended=()=>{if(this.attackRevision===revision&&this.attackAudio===audio)this.attackAudio=null;cleanup();};
      this.attackCleanup=cleanup;
      audio.addEventListener("ended",ended,{once:true});
      audio.play().catch(()=>{if(this.attackRevision===revision&&this.attackAudio===audio){this.attackAudio=null;cleanup();}});
    } catch {
      this.attackAudio = null;
    }
  }

  preloadAttackSounds(urls: string[]) {
    if (!hasBrowserAudio()) return;
    this.ensureSpatial();
    for (const requestedUrl of urls) {
      const url=externalSound(requestedUrl);
      for (const file of soundVariants(requestedUrl)) void this.fxBank.load(file);
      if (this.cachedAttackAudio.has(url)) continue;
      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.load?.();
      if(this.cachedAttackAudio.size>=32){const first=this.cachedAttackAudio.keys().next().value;if(first){const old=this.cachedAttackAudio.get(first);if(old!==this.attackAudio){old?.pause();old?.removeAttribute?.("src");old?.load?.();}this.cachedAttackAudio.delete(first);}}
      this.cachedAttackAudio.set(url, audio);
    }
  }

  previewAttack(url: string, volume: number) {
    this.playAttack(url, volume);
  }

  /** One-shot layer that does not cut off the ongoing finishing blow. */
  playImpactOverlay(url: string, volume: number, priority = 4, options: SfxOptions = {}) {
    if (!hasBrowserAudio() || !url || !acceptsSound(this.soundPriority, this.soundUntil, priority, Date.now())) return;
    const file = pickSound(url, this.isReady), wanted = Date.now();
    const play = () => {
      const voice = this.fxBank.play(file, { level: safeVolume(volume * this.sfxVolume / 100), pan: options.pan, pitch: this.variationRate(url, options.pitch), reverb: options.reverb });
      // 8.8초짜리 관중 웅성거림을 연출에서 한 번만 쓸 때는 4초 뒤 스르르 사라진다
      if (voice && file.includes('/crowd-murmur')) window.setTimeout(() => this.fxBank.fade(voice, 1.2), 3200);
      return voice;
    };
    if (play()) { if (/very-heavy|slam|hit-finish|boom-|shatter/.test(file)) this.duckEntranceForImpact(); return; }
    // 아직 못 받은 우리 소리: 받는 즉시 튼다. <audio> 로 틀면 눌러 주는 줄을 비껴가 큰 소리끼리 겹칠 때 찢어졌다(2026-12-29).
    if (this.spatial?.state === 'running' && file.includes('vendor/ko-mix/')) {
      const revision = this.stopRevision;
      void this.fxBank.load(file).then((buffer) => { if (buffer && revision === this.stopRevision && Date.now() - wanted < 420) play(); });
      return;
    }
    if (this.overlays.size >= 4) { const oldest = this.overlays.values().next().value; oldest?.pause(); if (oldest) this.overlays.delete(oldest); }
    const audio = new Audio(file);
    this.overlays.add(audio);
    const release = () => this.overlays.delete(audio);
    audio.addEventListener('ended', release, { once: true });
    audio.addEventListener('error', release, { once: true });
    this.applyVariation(audio, url, options.pitch);
    const level = safeVolume(volume * this.sfxVolume / 100);
    if (!this.routePanned(audio, options.pan, level)) audio.volume = level;
    void audio.play().catch(release);
  }

  /** 대사 목소리를 미리 받아 둔다(내 손패·필드에 있는 카드만). */
  prepareVoices(urls: readonly string[]) {
    if (!hasBrowserAudio() || !urls.length) return;
    this.ensureSpatial();
    for (const url of urls) void this.fxBank.load(url);
  }

  /** 목소리 길이(ms). 아직 안 받았으면 0 */
  voiceMs(url: string) { return this.fxBank.lengthMs(url); }

  private speechTurn = 0;
  /** 대사 목소리(더빙) 한 줄. 말하는 동안 음악과 효과음을 살짝 낮춘다. 한 번에 한 사람만 말한다. */
  playVoice(url: string, volume = 100) {
    if (!hasBrowserAudio() || !url || this.voiceVolume <= 0) return;
    const level = Math.min(1.5, Math.max(0, volume) / 100) * this.voiceVolume / 100, turn = ++this.speechTurn, revision = this.stopRevision, wanted = Date.now();
    const speak = () => {
      const ms = this.fxBank.speak(url, level);
      if (ms) this.duckForVoice(ms);
      return ms > 0;
    };
    if (speak()) return;
    if (this.spatial?.state !== 'running') return;
    // 아직 못 받은 목소리: 받는 즉시 말한다. 너무 늦으면(1.2초) 장면과 어긋나므로 이번에는 넘어간다.
    void this.fxBank.load(url).then((buffer) => { if (buffer && turn === this.speechTurn && revision === this.stopRevision && Date.now() - wanted < 1200) speak(); });
  }

  /** 피격음: 맞은 사람이 내는 짧은 소리. 대사와 달리 여러 명이 겹칠 수 있고 음악을 낮추지 않는다. 매번 높낮이를 아주 조금 바꿔 똑같이 들리지 않게 한다. */
  playGrunt(url: string, volume = 100, x?: number) {
    if (!hasBrowserAudio() || !url || this.voiceVolume <= 0) return;
    const level = Math.min(1.5, Math.max(0, volume) / 100) * this.voiceVolume / 100 * .9;
    this.fxBank.play(url, { level, pitch: .97 + Math.random() * .06, ...(x === undefined ? {} : { pan: (x / Math.max(1, window.innerWidth) - .5) * .9 }) });
  }

  /** 하던 말을 부드럽게 멈춘다(소개 화면 건너뛰기) */
  hushVoice() { this.speechTurn++; this.fxBank.hushSpeech(.15); }

  private voiceDuck = 1;
  private voiceDuckTimer: number | null = null;
  private duckForVoice(ms: number) {
    this.duckBgmForImpact(.55, ms);
    if (this.voiceDuckTimer !== null) window.clearTimeout(this.voiceDuckTimer);
    this.voiceDuck = .6;
    this.applyEntranceLevel();
    this.voiceDuckTimer = window.setTimeout(() => { this.voiceDuckTimer = null; this.voiceDuck = 1; this.applyEntranceLevel(); }, ms);
  }
  /** 등장 노래의 지금 알맞은 크기(설정 × 말하는 동안 낮춤) */
  private entranceLevel(request: AudioRequest) {
    return safeVolume(request.volume * (request.kind === 'PREVIEW' ? this.sfxVolume : this.entranceVolume) / 100) * (request.kind === 'PREVIEW' ? 1 : this.voiceDuck);
  }
  private applyEntranceLevel() {
    const song = this.current;
    if (!song || song.request.kind === 'PREVIEW' || song.fadeOutTimerId !== null || song.audio.volume === 0) return;
    song.audio.volume = this.entranceLevel(song.request);
  }

  /** 등장 노래가 나오는 중에 '쾅'이 겹치면 노래만 0.26초 살짝 낮춘다(둘이 더해져 찢어지던 것 방지). */
  private duckEntranceForImpact() {
    const song = this.current;
    if (!song || song.request.kind !== 'LEGENDARY_ENTRANCE' || song.fadeTimerId !== null || song.fadeOutTimerId !== null || song.audio.paused) return;
    const before = song.audio.volume;
    if (before < .2 || this.entranceDucked === song.audio) return;
    this.entranceDucked = song.audio;
    song.audio.volume = before * .55;
    window.setTimeout(() => {
      this.entranceDucked = null;
      if (this.current === song && song.fadeTimerId === null && song.fadeOutTimerId === null) song.audio.volume = this.entranceLevel(song.request);
    }, 260);
  }
  private entranceDucked: HTMLAudioElement | null = null;

  /** Repeated hits never sound identical: impacts get a small random pitch drift. */
  private variationRate(url: string, pitch?: number) {
    const varied = /combat-|impact-|armor|card-destroy|board-knock|combo-hit|coin-tick/.test(url);
    return (pitch ?? 1) * (varied ? 1 + (Math.random() - .5) * .09 : 1);
  }

  private applyVariation(audio: HTMLAudioElement, url: string, pitch?: number) {
    const rate = this.variationRate(url, pitch);
    if (rate === 1) return;
    try { (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false; } catch { /* optional */ }
    audio.playbackRate = Math.max(.7, Math.min(1.6, rate));
  }

  private spatial: AudioContext | null = null;
  private isReady = (file: string) => this.fxBank.has(file);
  /** 타격음을 미리 풀어 두고 즉시 트는 Web Audio 엔진 (web-audio-sfx.ts). */
  private fxBank = new WebAudioSfx(() => this.spatial);

  /** 타격 효과음 파일을 미리 받아 풀어 둔다(대전 시작 때 한 번). */
  preloadImpactBuffers(urls: string[]) {
    if (typeof window === 'undefined') return;
    this.ensureSpatial();
    for (const url of urls) for (const file of soundVariants(url)) void this.fxBank.load(file);
  }

  /** 이음매 없이 도는 배경 소리 하나(관중 웅성거림·긴장 북). <audio> 처럼 volume·play·pause 를 쓴다. */
  loopSound(requested: string): LoopSound {
    const url = externalSound(requested), length = MIX_LOOPS[url.split('/').at(-1)?.replace('.mp3', '') ?? ''];
    let level = 0, playing = false, element: HTMLAudioElement | null = null, ring: ReturnType<WebAudioSfx['loop']> = null;
    const begin = () => {
      if (!playing || ring) return;
      if (length) {
        ring = this.fxBank.loop(url, length);
        if (ring) { element?.pause(); element = null; ring.gain.gain.value = level; return; }
        // 아직 못 받았으면 받는 대로 시작(그동안은 조용히)
        if (this.spatial) {
          void this.fxBank.load(url).then((buffer) => { if (buffer && playing && !ring) { if (this.spatial?.state === 'running') begin(); else window.setTimeout(begin, 600); } });
          return;
        }
      }
      element ??= new Audio(url);
      element.loop = true; element.volume = level;
      void element.play().catch(() => undefined);
    };
    return {
      get volume() { return level; },
      set volume(next: number) {
        level = Math.max(0, Math.min(1, next));
        if (ring) { try { ring.gain.gain.value = level; } catch { /* 끝난 소리 */ } } else if (element) element.volume = level;
      },
      get paused() { return !playing; },
      play: () => { playing = true; begin(); },
      pause: () => { playing = false; ring?.stop(); ring = null; element?.pause(); },
    };
  }

  /**
   * 피니셔 화면 연출 소리도 같은 줄로 모은다. 예전엔 줄이 둘이라 각각은 괜찮아도 합치면 천장을 1.7배 넘어 찢어졌다(2026-12-29).
   */
  sharedOutput(): { context: AudioContext; node: AudioNode } | null {
    this.ensureSpatial();
    const node = this.spatial && this.fxBank.output();
    return this.spatial && node ? { context: this.spatial, node } : null;
  }

  private sfxLevel(level: number) { return safeVolume(level * this.sfxVolume / 100); }

  /** 큰 타격 직후 귀가 멍해졌다 돌아오는 느낌: 효과음은 먹먹하게, 배경음악은 푹 꺼졌다 차오른다. */
  muffle(ms: number, depth = 1) {
    this.fxBank.muffle(ms, depth);
    this.duckBgmForImpact(Math.max(.25, .6 - depth * .3), ms);
  }

  /** 연타·연쇄 '틱' (step 이 클수록 높은 음). 소리 파일 없이 코드로 만든다. */
  comboTick(step: number, level = 70, pan = 0) {
    if (this.sfxVolume <= 0) return;
    // 2026-12-29: '삑' 하는 전자음 대신, 점점 높아지는 진짜 타격 소리
    const base = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/';
    const hit = pickSound(`${base}vendor/ko-mix/combo-hit.mp3`, this.isReady), semis = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16][Math.min(9, Math.max(0, step))]!;
    if (this.fxBank.play(hit, { level: this.sfxLevel(level * .8), pan, pitch: Math.pow(2, semis / 12) * .85 })) return;
    this.fxBank.tick(step, this.sfxLevel(level), pan);
  }

  /** 처치 확인 '퉁' (쇠 소리 없음). */
  killThump(level = 80, pan = 0, heavy = false) {
    if (this.sfxVolume <= 0) return;
    this.fxBank.thump(this.sfxLevel(level), pan, heavy);
  }

  /** 큰 공격 직전 '숨 들이마시기'. ms 뒤에 맞는다. */
  inhale(ms: number, level = 70, pan = 0) {
    if (this.sfxVolume <= 0) return;
    this.fxBank.inhale(ms, this.sfxLevel(level), pan);
  }
  /** Left-side hits come from the left speaker. Only once audio is unlocked; otherwise plays centred. */
  private routePanned(audio: HTMLAudioElement, pan: number | undefined, level: number) {
    if (pan === undefined || !Number.isFinite(pan) || Math.abs(pan) < .04) return false;
    const context = this.spatial;
    if (!context || context.state !== 'running' || typeof context.createStereoPanner !== 'function') return false;
    try {
      const source = context.createMediaElementSource(audio);
      const panner = context.createStereoPanner();
      const gain = context.createGain();
      panner.pan.value = Math.max(-.75, Math.min(.75, pan));
      gain.gain.value = level;
      source.connect(gain).connect(panner).connect(context.destination);
      audio.volume = 1;
      return true;
    } catch { return false; }
  }

  private ensureSpatial() {
    if (typeof window === 'undefined') return;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.spatial ??= new Ctor();
      if (this.spatial.state === 'suspended') void this.spatial.resume().catch(() => undefined);
    } catch { this.spatial = null; }
  }

  private layer: { audio: LoopSound; url: string; level: number; fade: number | null } | null = null;
  /** A looping music layer (tension drums) that sits on top of the battle music. */
  setMusicLayer(url: string | null, level = .5) {
    if (!hasBrowserAudio()) return;
    const target = url && !this.bgmMuted && this.musicContext !== 'SILENT' ? safeVolume(level * this.bgmVolume / 100) : 0;
    if (url && (!this.layer || this.layer.url !== url)) {
      this.layer?.audio.pause();
      const audio = this.loopSound(url);
      this.layer = { audio, url, level, fade: null };
      audio.play();
    }
    const layer = this.layer;
    if (!layer) return;
    layer.level = level;
    if (layer.fade) window.clearInterval(layer.fade);
    layer.fade = window.setInterval(() => {
      const next = layer.audio.volume + Math.sign(target - layer.audio.volume) * .03;
      if (Math.abs(target - layer.audio.volume) <= .03) {
        layer.audio.volume = target;
        if (layer.fade) window.clearInterval(layer.fade);
        layer.fade = null;
        if (target === 0) { layer.audio.pause(); if (this.layer === layer) this.layer = null; }
        return;
      }
      layer.audio.volume = safeVolume(next);
    }, 60);
  }

  duckForPresentation(factor: number, durationMs: number) {
    this.duckBgmForImpact(Math.max(.2, Math.min(1, factor)), Math.max(80, Math.min(1500, durationMs)));
  }

  /** 새 공격 소리를 틀기 전: 앞 공격 소리만 부드럽게 줄인다. 다른 소리의 여운(부서짐·울림·함성)은 끝까지 살린다. */
  private settleAttack() {
    this.attackRevision++; this.attackCleanup?.(); this.attackCleanup = null;
    if (this.attackVoice) { this.fxBank.fade(this.attackVoice, .16); this.attackVoice = null; }
    if (!this.attackAudio) return;
    this.attackAudio.pause(); this.attackAudio.currentTime = 0; this.attackAudio = null;
  }

  stopAttack() {
    this.attackRevision++;this.stopRevision++;this.attackCleanup?.();this.attackCleanup=null;
    this.soundPriority = 0; this.soundUntil = 0;
    for (const audio of this.overlays) audio.pause(); this.overlays.clear();
    this.fxBank.stopAll(); this.attackVoice = null;
    if (!this.attackAudio) return;
    this.attackAudio.pause();
    this.attackAudio.currentTime = 0;
    this.attackAudio = null;
  }

  setBgmVolume(volume: number) {
    this.bgmVolume = Math.min(100, Math.max(0, Number.isFinite(volume) ? volume : 100));
    if (!this.bgm || this.baseMuted) return;
    this.bgm.audio.volume = safeVolume(this.bgm.volume * this.bgmVolume / 100) * (this.impactDuckTimer ? this.impactDuckFactor : 1);
  }

  private impactDuckFactor = 1;
  private duckBgmForImpact(factor: number, durationMs: number) {
    if (!this.bgm || this.baseMuted || this.bgm.audio.paused) return;
    if (this.impactDuckTimer) window.clearTimeout(this.impactDuckTimer);
    this.impactDuckFactor = Math.min(this.impactDuckFactor, factor);
    this.bgm.audio.volume = safeVolume(this.bgm.volume * this.bgmVolume / 100) * this.impactDuckFactor;
    this.impactDuckUntil = Math.max(this.impactDuckUntil, Date.now() + durationMs);
    this.impactDuckTimer = window.setTimeout(() => {
      this.impactDuckTimer = null;
      this.impactDuckFactor = 1;
      if (this.bgm && !this.baseMuted && !this.bgm.audio.paused) this.setBgmVolume(this.bgmVolume);
    }, this.impactDuckUntil - Date.now());
  }

  setSfxVolume(volume: number) {
    this.sfxVolume = Math.min(100, Math.max(0, Number.isFinite(volume) ? volume : 100));
    if (this.attackAudio) this.attackAudio.volume = safeVolume(this.attackBaseVolume * this.sfxVolume / 100);
    if (this.current && this.current.request.kind === 'PREVIEW') this.current.audio.volume = safeVolume(this.current.request.volume * this.sfxVolume / 100);
    if (this.packReveal) this.packReveal.audio.volume = safeVolume(this.packReveal.volume * this.sfxVolume / 100);
  }

  getSfxVolume() { return this.sfxVolume; }

  /** 3차 7. 결정타 직후 정적: 배경음악·효과음을 잠깐 완전히 끊었다가 되돌린다. delay 뒤 시작, ms 동안. */
  hushAll(ms: number, delay = 0) {
    if (typeof window === 'undefined') return;
    this.fxBank.hush(ms, delay);
    window.setTimeout(() => {
      this.duckBgmForImpact(0.001, ms);
      const muted: Array<[Pick<HTMLAudioElement, 'volume' | 'paused'>, number]> = [];
      for (const audio of this.overlays) { muted.push([audio, audio.volume]); audio.volume = 0; }
      if (this.attackAudio) { muted.push([this.attackAudio, this.attackAudio.volume]); this.attackAudio.volume = 0; }
      if (this.layer) { muted.push([this.layer.audio, this.layer.audio.volume]); this.layer.audio.volume = 0; }
      window.setTimeout(() => { for (const [audio, volume] of muted) { try { if (!audio.paused) audio.volume = volume; } catch { /* 끝난 소리 */ } } }, ms);
    }, delay);
  }

  /**
   * 1. 소리 지연 보정: 휴대폰은 소리가 화면보다 늦게 나온다.
   * 그만큼 소리를 먼저 틀 수 있도록 '얼마나 먼저'(ms)를 알려준다. 0~140ms.
   * 기기가 알려주는 출력 지연 + 효과음 재생 시작에 드는 시간(대략값).
   */
  soundLeadMs() {
    if (typeof window === 'undefined') return 0;
    const ctx = this.spatial as (AudioContext & { outputLatency?: number }) | null;
    const device = ctx ? ((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000 : 0;
    const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
    const start = /Android/i.test(ua) ? 45 : /iPhone|iPad|iPod/i.test(ua) ? 25 : 12;
    const fallback = /Android/i.test(ua) ? 60 : 0;
    const total = (device > 0 ? device : fallback) + start;
    return Math.round(Math.max(0, Math.min(140, total)));
  }

  setEntranceVolume(volume: number) {
    this.entranceVolume = Math.min(100, Math.max(0, Number.isFinite(volume) ? volume : 100));
    if (this.current && this.current.request.kind !== 'PREVIEW') {
      this.current.audio.volume = this.entranceLevel(this.current.request);
    }
  }

  /** 캐릭터 목소리(더빙) 크기 */
  setVoiceVolume(volume: number) {
    this.voiceVolume = Math.min(100, Math.max(0, Number.isFinite(volume) ? volume : 100));
    if (this.voiceVolume === 0) this.fxBank.hushSpeech();
  }

  /** 배경음악 음소거는 승리·패배 음악(RESULT)에는 적용하지 않는다 (사용자 요청 2026-11-26) */
  private mutedFor(scope: MusicScope) {
    return this.bgmMuted && scope !== "RESULT";
  }
  private get baseMuted() {
    return this.bgm ? this.mutedFor(this.bgm.scope) : this.bgmMuted;
  }

  setBgmMuted(muted: boolean) {
    this.bgmMuted = muted;
    if (muted && this.layer) this.setMusicLayer(null);
    if (this.bgm) {
      const off = this.baseMuted;
      this.bgm.audio.muted = off;
      this.bgm.audio.volume = off
        ? 0
        : safeVolume(this.bgm.volume * this.bgmVolume / 100);
      if (!off) this.reconcileBgmPlayback();
    }
  }

  isBgmMuted() {
    return this.bgmMuted;
  }

  getBgmVolume() {
    return this.bgmVolume;
  }

  setMusicContext(context: MusicContext) {
    this.musicContext = context;
    if (context === "SILENT") {
      this.stopGameAudio();
      return;
    }
    if (this.bgm && !this.musicScopeAllowed(this.bgm.scope)) {
      this.bgm?.audio.pause();
      return;
    }
    this.reconcileBgmPlayback();
  }

  unlockAudio() {
    this.ensureSpatial();
    if (this.current?.awaitingUnlock) this.current.retryPlayback();
    // 배경음을 음소거해도 승리·패배 음악 같은 미리 받아둔 음악은 지금(터치한 순간) 재생 권한을 받아 둔다
    this.primePreparedMusic();
    if (this.baseMuted) return;
    this.reconcileBgmPlayback();
  }

  private primedMusic = new WeakSet<HTMLAudioElement>();
  /** 터치할 때 권한을 미리 받아 둘 음악(승리·패배 결과 음악만). */
  private primeUrls = new Set<string>();
  /**
   * 2026-12-23 대표님 신고: 멀리건 때 손패에 있던 '블랙 마카롱(로마니 마피아)'의 테마가 흘러나옴.
   * 원인: 화면을 터치할 때 미리 받아 둔 음악 '전부'(손패 레전더리 등장 노래 포함)를 소리 없이 한 번 틀었다 멈췄는데,
   * 일부 기기에서는 이 '소리 없이'가 지켜지지 않아 노래가 새어 나왔다.
   * → 권한이 꼭 필요한 결과 음악만 고르고(setPrimeMusic), 틀 때는 음소거 + 음량 0, 어떤 결과든 바로 멈춘다.
   */
  setPrimeMusic(urls: readonly (string | null | undefined)[]) {
    this.primeUrls = new Set(urls.filter((url): url is string => Boolean(url)));
  }
  /**
   * 휴대폰 브라우저는 화면을 터치한 순간에만 새 소리를 틀 수 있게 막는다.
   * 배경음을 음소거하면 경기 중에 아무 소리도 안 틀어서 권한이 안 열리고,
   * 경기가 끝난 뒤 결과 음악이 막혔다 (2026-11-26 대표 신고).
   * → 터치할 때 미리 받아둔 결과 음악을 소리 없이 한 번 틀었다 바로 멈춰 권한만 받아 둔다.
   */
  private primePreparedMusic() {
    for (const [url, audio] of this.preparedMusic) {
      if (!this.primeUrls.has(url) || this.primedMusic.has(audio)) continue;
      this.primedMusic.add(audio);
      const wasMuted = audio.muted, wasVolume = audio.volume;
      audio.muted = true;
      try { audio.volume = 0; } catch { /* 음량을 못 바꾸는 기기(iOS)는 음소거만 */ }
      const silence = () => { try { audio.pause(); audio.currentTime = 0; } catch { /* 아직 준비 안 됨 */ } };
      const restore = () => {
        // 그 사이 실제로 재생에 쓰이기 시작했으면 건드리지 않는다
        if (this.bgm?.audio === audio) { audio.muted = false; return; }
        silence();
        audio.muted = wasMuted;
        try { audio.volume = wasVolume; } catch { /* 위와 같음 */ }
      };
      try {
        const played = audio.play();
        if (played && typeof played.then === "function") played.then(restore).catch(() => { restore(); this.primedMusic.delete(audio); });
        else restore();
      } catch {
        restore();
        this.primedMusic.delete(audio);
      }
    }
  }

  isAudioUnlockPending() {
    return this.needsAudioUnlock || Boolean(this.current?.awaitingUnlock);
  }

  /** Stops both the persistent base and any temporary entrance music. */
  stopBgm() {
    this.stopPackRevealMusic();
    this.stopTemporary(false);
    this.queue = [];
    this.stopBaseMusic();
  }

  /** Clears every game-owned music/effect handle when leaving a match route. */
  stopGameAudio() {
    this.setMusicLayer(null);
    this.stopBgm();
    this.stopAttack();
  }

  /**
   * 경기 배경음악(바탕 음악)만 끈다. 레전더리 등장 음악 같은 잠깐 나오는 음악은 그대로 둔다(2026-12-20).
   * 예전엔 배경음악이 없는 경기에서 카드를 낼 때마다 stopBgm()이 불려 등장 음악이 1초 만에 끊겼다.
   */
  stopMatchBgm() {
    this.stopBaseMusic();
  }

  /** Match preparation must never discard the menu track or its autoplay retry. */
  stopBattleAudio() {
    this.setMusicLayer(null);
    this.stopTemporary(false);
    this.queue = [];
    if (this.pendingBaseMusic?.scope === "BATTLE") this.pendingBaseMusic = null;
    if (this.bgm?.scope === "BATTLE") this.stopBaseMusic();
    this.stopAttack();
  }

  stop() {
    this.stopTemporary(false);
    this.queue = [];
  }

  private setBaseMusic(
    url: string,
    volume: number,
    scope: MusicScope,
  ) {
    if (this.musicContext === "SILENT" || !hasBrowserAudio() || !url) return;
    if (this.bgm?.url === url) {
      if (this.bgm.scope !== scope) this.bgm.finished = false;
      this.bgm.audio.loop = scope !== "RESULT" && audioStartSeconds(url) === 0;
      this.bgm.volume = volume;
      this.bgm.scope = scope;
      if (!this.musicScopeAllowed(scope)) {
        this.bgm.audio.pause();
        return;
      }
      if (this.mutedFor(scope)) {
        this.bgm.audio.volume = 0;
        return;
      }
      if (!this.current) {
        this.bgm.audio.volume = safeVolume(volume * this.bgmVolume / 100);
        this.reconcileBgmPlayback();
      }
      return;
    }

    // Frequent battle snapshots must not restart the same crossfade indefinitely.
    if (this.pendingBaseMusic?.url === url && this.pendingBaseMusic.scope === scope) {
      this.pendingBaseMusic.volume = volume;
      return;
    }
    this.preloadMusic([url]);
    const previous = this.bgm;
    this.pendingBaseMusic = { url, volume, scope };
    const transitionId = ++this.baseTransitionId;
    if (!previous) {
      this.commitPendingBaseMusic(transitionId);
      return;
    }

    if (previous.fadeTimerId !== null) window.clearInterval(previous.fadeTimerId);
    if (this.bgmMuted || previous.audio.paused || previous.audio.volume <= 0) {
      previous.audio.pause();
      previous.audio.currentTime = 0;
      this.bgm = null;
      this.commitPendingBaseMusic(transitionId);
      return;
    }

    const startedAt = Date.now();
    const startVolume = previous.audio.volume;
    previous.fadeTimerId = window.setInterval(() => {
      if (this.bgm !== previous || transitionId !== this.baseTransitionId) {
        window.clearInterval(previous.fadeTimerId!);
        return;
      }
      const progress = Math.min(1, (Date.now() - startedAt) / (AUDIO_FADE_OUT_DURATION * 1000));
      previous.audio.volume = startVolume * (1 - progress);
      if (progress >= 1) {
        window.clearInterval(previous.fadeTimerId!);
        previous.fadeTimerId = null;
        previous.audio.pause();
        previous.audio.currentTime = 0;
        this.bgm = null;
        this.commitPendingBaseMusic(transitionId);
      }
    }, 40);
  }

  private commitPendingBaseMusic(transitionId: number) {
    if (transitionId !== this.baseTransitionId || !this.pendingBaseMusic) return;
    const request = this.pendingBaseMusic;
    this.pendingBaseMusic = null;
    try {
      const audio = this.musicElement(request.url);
      audio.preload = "auto";
      audio.loop = request.scope !== "RESULT" && audioStartSeconds(request.url) === 0;
      audio.muted = this.mutedFor(request.scope);
      audio.volume = 0;
      const music: MusicAudio = {
        audio,
        url: request.url,
        volume: request.volume,
        scope: request.scope,
        failedToLoad: false,
        fadeTimerId: null,
      };
      audio.addEventListener("ended", () => {
        if (music.scope === "RESULT") { music.finished = true; return; }
        if (this.bgm !== music || audioStartSeconds(music.url) === 0) return;
        audio.currentTime = Math.min(audioStartSeconds(music.url), Math.max(0, audio.duration - .01));
        this.reconcileBgmPlayback();
      });
      this.bgm = music;
      audio.addEventListener("error", () => {
        if (this.bgm?.audio !== audio) return;
        music.failedToLoad = true;
        this.needsAudioUnlock = false;
        console.warn("BGM 파일을 불러오지 못했습니다.", {
          scope: music.scope,
          mediaErrorCode: audio.error?.code ?? null,
        });
      }, { once: true });
      audio.addEventListener("canplay", () => {
        if (this.bgm?.audio === audio) this.reconcileBgmPlayback();
      }, { once: true });
      if (!this.current) {
        this.startMusicFadeIn(this.bgm);
      }
    } catch {
      this.stopBaseMusic();
    }
  }

  private enqueue(request: AudioRequest) {
    if (!hasBrowserAudio() || !request.url) return;
    if (this.current?.request.url === request.url) return;
    // Do not replay historical entrances ten seconds after the card appeared.
    // Legendary music retains priority over ordinary entrances.
    if (this.current?.request.kind === "LEGENDARY_ENTRANCE") return;
    this.queue = [];
    this.startTemporary(request);
  }

  private startTemporary(
    request: AudioRequest,
    options: {
      durationMs?: number;
      fadeOutMs?: number;
      pauseBase?: boolean;
    } = {},
  ) {
    this.stopPackRevealMusic();
    this.stopTemporary(false);
    if (options.pauseBase) {
      this.pauseBaseMusic();
    } else {
      this.fadeBaseOut();
    }
    try {
      const audio = this.musicElement(request.url);
      audio.preload = "auto";
      audio.loop = request.kind === "LEGENDARY_ENTRANCE" && audioStartSeconds(request.url) === 0;
      audio.volume = 0;
      const current = {
        audio,
        request,
        fadeTimerId: null as number | null,
        fadeOutTimerId: null as number | null,
        timeoutId: 0,
        awaitingUnlock: false,
        retryPlayback: () => {},
      };
      this.current = current;
      if (options.pauseBase) {
        this.commitPendingBaseMusic(this.baseTransitionId);
      }
      const durationMs = options.durationMs ?? AUDIO_STINGER_DURATION * 1000 + 100;
      const fadeOutMs = options.fadeOutMs ?? 0;
      const finish = () => this.fadeOutTemporary(audio, fadeOutMs, true);
      // Loading and autoplay permission must not consume the audible duration.
      // A separate deadline releases the base if media never becomes playable.
      current.timeoutId = window.setTimeout(() => this.finishTemporaryFor(audio, true), 30_000);
      let started = false;
      let playPending = false;
      const startPlaybackClock = () => {
        if (this.current !== current || started) return;
        started = true;
        current.awaitingUnlock = false;
        window.clearTimeout(current.timeoutId);
        current.timeoutId = window.setTimeout(finish, Math.max(0, durationMs - fadeOutMs));
        this.startFade(audio, () => this.entranceLevel(request), (timerId) => {
          if (this.current === current) current.fadeTimerId = timerId;
        });
      };
      audio.addEventListener("playing", startPlaybackClock, { once: true });
      audio.addEventListener("error", () => this.finishTemporaryFor(audio, true), { once: true });
      audio.addEventListener("ended", () => {
        if (this.current !== current) return;
        if (request.kind === "LEGENDARY_ENTRANCE" && audioStartSeconds(request.url) > 0) {
          audio.currentTime = Math.min(audioStartSeconds(request.url), Math.max(0, audio.duration - .01));
          void audio.play().catch(() => this.finishTemporaryFor(audio, true));
        } else finish();
      });
      current.retryPlayback = () => {
        if (this.current !== current || playPending || started) return;
        playPending = true;
        current.awaitingUnlock = false;
        audio.play().then(startPlaybackClock).catch((error: unknown) => {
          if (this.current !== current) return;
          if (error instanceof DOMException && error.name === "NotAllowedError") {
            current.awaitingUnlock = true;
          } else {
            this.finishTemporaryFor(audio, true);
          }
        }).finally(() => { playPending = false; });
      };
      current.retryPlayback();
    } catch {
      this.finishTemporaryFor(undefined, false);
    }
  }

  private fadeOutTemporary(audio: HTMLAudioElement, durationMs: number, playNext: boolean) {
    const current = this.current;
    if (!current || current.audio !== audio) return;
    if (durationMs <= 0) {
      this.finishTemporaryFor(audio, playNext);
      return;
    }
    if (current.fadeOutTimerId !== null) window.clearInterval(current.fadeOutTimerId);
    const startVolume = audio.volume;
    const startedAt = Date.now();
    const timerId = window.setInterval(() => {
      if (this.current?.audio !== audio) {
        window.clearInterval(timerId);
        return;
      }
      const progress = Math.min(1, (Date.now() - startedAt) / durationMs);
      audio.volume = startVolume * (1 - progress);
      if (progress >= 1) {
        window.clearInterval(timerId);
        if (this.current?.audio === audio) {
          this.current.fadeOutTimerId = null;
          this.finishTemporaryFor(audio, playNext);
        }
      }
    }, 40);
    current.fadeOutTimerId = timerId;
  }

  private finishTemporaryFor(audio: HTMLAudioElement | undefined, playNext: boolean) {
    const current = this.current;
    if (!current) return;
    if (audio && current.audio !== audio) return;
    this.current = null;
    if (current.fadeTimerId !== null) window.clearInterval(current.fadeTimerId);
    if (current.fadeOutTimerId !== null) window.clearInterval(current.fadeOutTimerId);
    window.clearTimeout(current.timeoutId);
    current.audio.pause();
    current.audio.currentTime = 0;

    if (playNext) {
      const next = this.queue.shift();
      if (next) {
        this.startTemporary(next);
        return;
      }
    }
    this.resumeBaseMusic();
  }

  private stopTemporary(resumeBase: boolean) {
    const current = this.current;
    if (!current) {
      if (resumeBase) this.resumeBaseMusic();
      return;
    }
    this.current = null;
    if (current.fadeTimerId !== null) window.clearInterval(current.fadeTimerId);
    if (current.fadeOutTimerId !== null) window.clearInterval(current.fadeOutTimerId);
    window.clearTimeout(current.timeoutId);
    current.audio.pause();
    current.audio.currentTime = 0;
    if (resumeBase) this.resumeBaseMusic();
  }

  private stopBaseMusic() {
    if (this.impactDuckTimer) window.clearTimeout(this.impactDuckTimer);
    this.impactDuckTimer = null;
    this.impactDuckUntil = 0;
    this.impactDuckFactor = 1;
    this.baseTransitionId += 1;
    this.pendingBaseMusic = null;
    this.needsAudioUnlock = false;
    if (!this.bgm) return;
    if (this.bgm.fadeTimerId !== null) window.clearInterval(this.bgm.fadeTimerId);
    this.bgm.audio.pause();
    this.bgm.audio.currentTime = 0;
    this.bgm = null;
  }

  private fadeBaseOut() {
    if (!this.bgm || this.baseMuted) {
      this.bgm?.audio.pause();
      return;
    }
    if (this.bgm.fadeTimerId !== null) window.clearInterval(this.bgm.fadeTimerId);
    const audio = this.bgm.audio;
    const start = audio.volume;
    const startedAt = Date.now();
    const timerId = window.setInterval(() => {
      if (!this.bgm || this.bgm.audio !== audio) {
        window.clearInterval(timerId);
        return;
      }
      const progress = Math.min(1, (Date.now() - startedAt) / (AUDIO_FADE_OUT_DURATION * 1000));
      audio.volume = start * (1 - progress);
      if (progress >= 1) {
        if (this.bgm?.audio === audio) {
          window.clearInterval(timerId);
          this.bgm.fadeTimerId = null;
          audio.pause();
        }
      }
    }, 40);
    this.bgm.fadeTimerId = timerId;
  }

  private pauseBaseMusic() {
    if (!this.bgm) return;
    if (this.bgm.fadeTimerId !== null) window.clearInterval(this.bgm.fadeTimerId);
    this.bgm.fadeTimerId = null;
    this.bgm.audio.pause();
    if (this.pendingBaseMusic) {
      this.bgm.audio.currentTime = 0;
      this.bgm = null;
    }
  }

  private resumeBaseMusic() {
    this.reconcileBgmPlayback();
  }

  private reconcileBgmPlayback() {
    if (
      !this.bgm ||
      this.baseMuted ||
      !this.musicScopeAllowed(this.bgm.scope) ||
      this.bgm.failedToLoad || this.bgm.finished ||
      Boolean(this.bgm.audio.error) ||
      this.current
    ) return;
    if (!this.bgm.audio.paused && !this.needsAudioUnlock) return;
    this.startMusicFadeIn(this.bgm);
  }

  private startMusicFadeIn(music: MusicAudio) {
    if (
      !this.bgm ||
      this.bgm.audio !== music.audio || music.finished ||
      this.baseMuted ||
      !this.musicScopeAllowed(music.scope) ||
      this.current
    ) return;
    if (music.fadeTimerId !== null) window.clearInterval(music.fadeTimerId);
    music.audio.volume = 0;
    music.audio.play().then(() => {
      if (this.bgm?.audio !== music.audio) return;
      this.needsAudioUnlock = false;
      this.startFade(music.audio, safeVolume(music.volume * this.bgmVolume / 100), (timerId) => {
        if (this.bgm?.audio === music.audio) music.fadeTimerId = timerId;
      });
    }).catch((error: unknown) => {
      if (this.bgm?.audio !== music.audio) return;
      const errorName =
        error && typeof error === "object" && "name" in error
          ? String(error.name)
          : "UnknownError";
      if (music.failedToLoad || music.audio.error) {
        if (!music.failedToLoad) {
          music.failedToLoad = true;
          console.warn("BGM 파일을 불러오지 못했습니다.", {
            scope: music.scope,
            mediaErrorCode: music.audio.error?.code ?? null,
          });
        }
        this.needsAudioUnlock = false;
      } else if (errorName === "NotAllowedError") {
        this.needsAudioUnlock = true;
      } else {
        this.needsAudioUnlock = false;
        console.warn("BGM 재생을 시작하지 못했습니다.", {
          scope: music.scope,
          errorName,
        });
      }
    });
  }

  private startFade(
    audio: HTMLAudioElement,
    targetVolume: number | (() => number),
    onTimer: (timerId: number) => void,
  ) {
    const startedAt = Date.now();
    const timerId = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - startedAt) / (AUDIO_FADE_IN_DURATION * 1000));
      audio.volume = (typeof targetVolume === "function" ? targetVolume() : targetVolume) * progress;
      if (progress >= 1) {
        window.clearInterval(timerId);
      }
    }, 40);
    onTimer(timerId);
  }

  private startPackRevealMusic(
    url: string,
    volume: number,
    options: { maxDuration: number; fadeInMs: number; fadeOutMs: number },
    transitionId: number,
  ) {
    try {
      const audio = this.musicElement(url);
      audio.preload = "auto";
      audio.volume = 0;
      const reveal = { audio, volume, timeoutId: 0, fadeTimerId: null as number | null };
      this.packReveal = reveal;
      this.fadeBaseOut();
      reveal.timeoutId = window.setTimeout(
        () => this.fadeOutPackReveal(reveal, options.fadeOutMs, () => {
          if (transitionId === this.packRevealTransitionId) this.resumeBaseMusic();
        }),
        Math.max(0, options.maxDuration - options.fadeOutMs),
      );
      audio.addEventListener("ended", () => {
        if (this.packReveal === reveal) {
          this.fadeOutPackReveal(reveal, options.fadeOutMs, () => this.resumeBaseMusic());
        }
      }, { once: true });
      audio.play().catch(() => {
        if (this.packReveal === reveal) this.stopPackRevealMusic();
      });
      const startedAt = Date.now();
      reveal.fadeTimerId = window.setInterval(() => {
        if (this.packReveal !== reveal) {
          if (reveal.fadeTimerId !== null) window.clearInterval(reveal.fadeTimerId);
          return;
        }
        const progress = Math.min(1, (Date.now() - startedAt) / Math.max(1, options.fadeInMs));
        audio.volume = safeVolume(volume * this.sfxVolume / 100) * progress;
        if (progress >= 1 && reveal.fadeTimerId !== null) {
          window.clearInterval(reveal.fadeTimerId);
          reveal.fadeTimerId = null;
        }
      }, 40);
    } catch {
      if (transitionId === this.packRevealTransitionId) this.packReveal = null;
    }
  }

  private fadeOutPackReveal(
    reveal: { audio: HTMLAudioElement; timeoutId: number; fadeTimerId: number | null },
    duration: number,
    onComplete: () => void,
  ) {
    if (this.packReveal !== reveal) {
      onComplete();
      return;
    }
    if (reveal.fadeTimerId !== null) window.clearInterval(reveal.fadeTimerId);
    window.clearTimeout(reveal.timeoutId);
    const startVolume = reveal.audio.volume;
    const startedAt = Date.now();
    reveal.fadeTimerId = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - startedAt) / Math.max(1, duration));
      reveal.audio.volume = startVolume * (1 - progress);
      if (progress >= 1) {
        if (reveal.fadeTimerId !== null) window.clearInterval(reveal.fadeTimerId);
        reveal.fadeTimerId = null;
        reveal.audio.pause();
        reveal.audio.currentTime = 0;
        if (this.packReveal === reveal) this.packReveal = null;
        onComplete();
      }
    }, 40);
  }
}

export const audioManager = new AudioManager();
