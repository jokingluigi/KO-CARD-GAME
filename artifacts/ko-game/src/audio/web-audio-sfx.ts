/**
 * 타격감 소리 엔진 (Web Audio)
 *
 * 왜 따로 두나: <audio> 태그는 휴대폰에서 '재생' 명령 뒤 실제 소리까지 늦다.
 * 소리 파일을 미리 풀어서(AudioBuffer) 메모리에 두면 누르는 즉시, 여러 겹으로, 높낮이를 바꿔 틀 수 있다.
 *
 * - 준비가 안 됐으면(아직 안 받았거나, 화면을 한 번도 안 눌렀으면) false 를 돌려주고
 *   부르는 쪽이 예전 방식(<audio>)으로 튼다. 그래서 소리가 '안 나는' 경우는 생기지 않는다.
 * - 모든 소리는 한 줄(버스)로 모인다: 소리 → 저역 필터(먹먹함) → 전체 볼륨 → 눌러주기(컴프레서) → 스피커.
 *   눌러주기 덕분에 큰 소리가 여러 개 겹쳐도 찢어지지 않고 한 덩어리로 단단하게 들린다(2026-12-29).
 *   큰 타격 때 필터를 잠깐 내려 '귀가 멍한' 느낌을 주고, 결정타 정적 때 볼륨을 0 으로 내린다.
 * - 울림(잔향)은 파일 없이 코드로 만든 짧은 울림을 쓴다.
 * - 연타 '틱', 처치 '퉁', 큰 공격 직전 '숨 들이마시기'는 소리 파일 없이 코드로 만든다(외부 라이선스 없음).
 */

export type BufferPlayOptions = { level: number; pan?: number; pitch?: number; reverb?: number; delayMs?: number };

/** 겹쳐 울리는 소리 하나. 멈출 때 '뚝' 끊기지 않게 짧게 줄였다가 끈다. */
type Voice = { node: AudioScheduledSourceNode; gain: GainNode | null };
type Bus = { input: GainNode; filter: BiquadFilterNode; master: GainNode; reverb: ConvolverNode | null; reverbSend: GainNode | null; end: AudioNode };

/** 예전 8 → 20: 때릴 때마다 앞 소리의 꼬리가 잘려 '퍽'이 가볍게 들리던 문제 */
const MAX_VOICES = 20;

/**
 * 겹친 소리를 한 덩어리로 눌러 준다: 컴프레서(맞는 첫 순간은 4ms 살려 보냄) → 부드러운 천장(0.92 를 절대 안 넘음 = 찢어지지 않음).
 * 오래된 브라우저에 없는 부품은 건너뛴다.
 */
export function glueTo(ctx: AudioContext): AudioNode {
  if (typeof ctx.createDynamicsCompressor !== 'function') return ctx.destination;
  const comp = ctx.createDynamicsCompressor(), out = ctx.createGain();
  comp.threshold.value = -4; comp.knee.value = 5; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.11;
  out.gain.value = 1.08;
  let end: AudioNode = out;
  if (typeof ctx.createWaveShaper === 'function') {
    const roof = ctx.createWaveShaper(), curve = new Float32Array(4097);
    // 입력 ±2 까지를 받아 0.66 부터 둥글게 눌러 0.92 에 멈춘다(등장 노래와 겹칠 자리를 남긴다)
    for (let i = 0; i < curve.length; i++) {
      const x = (i / 2048 - 1) * 2, m = Math.abs(x);
      curve[i] = Math.sign(x) * (m <= 0.66 ? m : 0.66 + 0.26 * Math.tanh((m - 0.66) / 0.26));
    }
    roof.curve = curve;
    const half = ctx.createGain(); half.gain.value = 0.5;
    out.connect(half).connect(roof); end = roof;
  }
  comp.connect(out);
  end.connect(ctx.destination);
  return comp;
}

export class WebAudioSfx {
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private failed = new Set<string>();
  private bus: Bus | null = null;
  private busContext: AudioContext | null = null;
  private voices: Voice[] = [];
  private leads = new WeakMap<AudioBuffer, number>();
  private noise: AudioBuffer | null = null;

  constructor(private context: () => AudioContext | null) {}

  /** 미리 받아서 풀어 둔다. 실패하면 조용히 넘어간다(예전 방식으로 재생). */
  load(url: string): Promise<AudioBuffer | null> {
    const ready = this.buffers.get(url);
    if (ready) return Promise.resolve(ready);
    if (this.failed.has(url)) return Promise.resolve(null);
    const pending = this.loading.get(url);
    if (pending) return pending;
    const ctx = this.context();
    if (!ctx || typeof fetch !== 'function') return Promise.resolve(null);
    const job = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => new Promise<AudioBuffer>((resolve, reject) => {
        // 옛 사파리는 콜백 방식만 된다.
        const p = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
        p?.then?.(resolve, reject);
      }))
      .then((buffer) => { this.buffers.set(url, buffer); return buffer; })
      .catch(() => { this.failed.add(url); return null; })
      .finally(() => this.loading.delete(url));
    this.loading.set(url, job);
    return job;
  }

  ready(url: string) {
    const ctx = this.context();
    return Boolean(ctx && ctx.state === 'running' && this.buffers.has(url));
  }

  private ensureBus(ctx: AudioContext): Bus {
    if (this.bus && this.busContext === ctx) return this.bus;
    const input = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 20000;
    filter.Q.value = 0.7;
    const master = ctx.createGain();
    const end = glueTo(ctx);
    input.connect(filter).connect(master).connect(end);
    let reverb: ConvolverNode | null = null;
    let reverbSend: GainNode | null = null;
    try {
      reverb = ctx.createConvolver();
      reverb.buffer = this.impulse(ctx, 0.7);
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 1;
      reverbSend.connect(reverb).connect(master);
    } catch { reverb = null; reverbSend = null; }
    this.bus = { input, filter, master, reverb, reverbSend, end };
    this.busContext = ctx;
    return this.bus;
  }

  /** 넓은 경기장 같은 짧은 울림. 소음을 점점 줄여 만든다. */
  private impulse(ctx: AudioContext, seconds: number) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2);
    }
    return buffer;
  }

  private noiseBuffer(ctx: AudioContext) {
    if (this.noise && this.noise.sampleRate === ctx.sampleRate) return this.noise;
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
    return buffer;
  }

  private track(node: AudioScheduledSourceNode, gain: GainNode | null = null) {
    const voice: Voice = { node, gain };
    this.voices.push(voice);
    if (this.voices.length > MAX_VOICES) this.release(this.voices.shift()!, 0.05);
    node.onended = () => { this.voices = this.voices.filter((v) => v !== voice); };
    return voice;
  }

  private release(voice: Voice, seconds: number) {
    const ctx = this.context();
    try {
      if (!voice.gain || !ctx) { voice.node.stop(); return; }
      const now = ctx.currentTime, g = voice.gain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0, now + seconds);
      voice.node.stop(now + seconds + 0.01);
    } catch { /* 이미 끝남 */ }
  }

  /** MP3 앞에 붙는 아주 짧은 빈칸(기기마다 0~50ms)을 재서 건너뛴다 → 맞는 순간과 소리가 딱 붙는다. */
  private lead(buffer: AudioBuffer) {
    const known = this.leads.get(buffer);
    if (known !== undefined) return known;
    let start = 0;
    try {
      const data = buffer.getChannelData(0), end = Math.min(data.length, Math.floor(buffer.sampleRate * 0.06));
      while (start < end && Math.abs(data[start]!) < 0.004) start++;
      start = start >= end ? 0 : Math.max(0, start - Math.floor(buffer.sampleRate * 0.001));
    } catch { start = 0; }
    const seconds = start / buffer.sampleRate;
    this.leads.set(buffer, seconds);
    return seconds;
  }

  /** 다른 곳(피니셔 화면 연출)에서 만든 소리도 같은 '눌러 주는 줄'로 모으는 입구 */
  output(): AudioNode | null { const ctx = this.context(); return ctx ? this.ensureBus(ctx).end : null; }

  has(url: string) { return this.buffers.has(url); }

  /** 이음매 없이 도는 배경 소리(웅성거림·북). length = 원래 한 바퀴 길이(초). 준비가 안 됐으면 null. */
  loop(url: string, length: number): { gain: GainNode; stop: () => void } | null {
    const ctx = this.context(), buffer = this.buffers.get(url);
    if (!ctx || ctx.state !== 'running' || !buffer) return null;
    try {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer; source.loop = true;
      // MP3 앞뒤 빈칸을 안 떼어 주는 기기(아이폰 등): 앞 1105칸이 빈칸이다
      const padded = buffer.duration > length + 0.012, from = padded ? 1105 / 44100 : 0;
      source.loopStart = from; source.loopEnd = Math.min(buffer.duration, from + length);
      gain.gain.value = 0;
      source.connect(gain).connect(ctx.destination);
      source.start(ctx.currentTime, from);
      return { gain, stop: () => { try { source.stop(); } catch { /* 이미 끝남 */ } } };
    } catch { return null; }
  }

  /** 미리 풀어 둔 소리를 즉시 튼다. 준비가 안 됐으면 false. */
  play(url: string, options: BufferPlayOptions): Voice | false {
    const ctx = this.context();
    const buffer = this.buffers.get(url);
    if (!ctx || ctx.state !== 'running' || !buffer) { void this.load(url); return false; }
    try {
      const bus = this.ensureBus(ctx);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = Math.max(0.6, Math.min(1.8, options.pitch ?? 1));
      const gain = ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1.5, options.level));
      source.connect(gain);
      let out: AudioNode = gain;
      if (options.pan !== undefined && Math.abs(options.pan) >= 0.04 && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-0.75, Math.min(0.75, options.pan));
        gain.connect(panner);
        out = panner;
      }
      out.connect(bus.input);
      if (options.reverb && bus.reverbSend) {
        const send = ctx.createGain();
        send.gain.value = Math.min(0.6, options.reverb);
        out.connect(send).connect(bus.reverbSend);
      }
      source.start(ctx.currentTime + Math.max(0, (options.delayMs ?? 0) / 1000), this.lead(buffer));
      return this.track(source, gain);
    } catch { return false; }
  }

  private speech: Voice | null = null;
  /** 받아 둔 목소리의 길이(ms). 아직이면 0 */
  lengthMs(url: string) { return Math.round((this.buffers.get(url)?.duration ?? 0) * 1000); }

  /**
   * 대사 목소리 한 줄. 효과음과 다른 길로 튼다: 먹먹해지는 필터를 거치지 않고, 효과음이 많이 겹쳐도 잘리지 않는다.
   * 말하는 동안 효과음 줄만 살짝 낮춘다. 앞 사람 말은 부드럽게 끊는다. 돌려주는 값 = 길이(ms), 못 틀면 0.
   */
  speak(url: string, level: number): number {
    const ctx = this.context(), buffer = this.buffers.get(url);
    if (!ctx || ctx.state !== 'running' || !buffer) { void this.load(url); return 0; }
    try {
      const bus = this.ensureBus(ctx), source = ctx.createBufferSource(), gain = ctx.createGain();
      this.hushSpeech(0.12);
      source.buffer = buffer;
      gain.gain.value = Math.max(0, Math.min(1.5, level));
      source.connect(gain).connect(bus.end);
      const voice: Voice = { node: source, gain }, now = ctx.currentTime, end = now + buffer.duration;
      source.onended = () => { if (this.speech === voice) this.speech = null; };
      source.start(now);
      this.speech = voice;
      const under = bus.input.gain;
      under.cancelScheduledValues(now);
      under.setValueAtTime(under.value, now);
      under.linearRampToValueAtTime(0.66, now + 0.08);
      under.setValueAtTime(0.66, Math.max(now + 0.09, end - 0.12));
      under.linearRampToValueAtTime(1, end + 0.12);
      return Math.round(buffer.duration * 1000);
    } catch { return 0; }
  }

  hushSpeech(seconds = 0.08) {
    const voice = this.speech, ctx = this.context();
    this.speech = null;
    if (!voice) return;
    this.release(voice, seconds);
    if (!ctx || !this.bus) return;
    const under = this.bus.input.gain, now = ctx.currentTime;
    try { under.cancelScheduledValues(now); under.setValueAtTime(under.value, now); under.linearRampToValueAtTime(1, now + 0.12); } catch { /* 지원 안 하면 생략 */ }
  }

  stopAll() {
    this.hushSpeech();
    for (const v of this.voices) this.release(v, 0.04);
    this.voices = [];
  }

  /** 소리 하나만 부드럽게 줄인다(다음 공격 소리가 묻히지 않게). */
  fade(voice: Voice, seconds: number) { if (this.voices.includes(voice)) this.release(voice, seconds); }

  /** 큰 타격 직후 귀가 멍해졌다가 돌아오는 느낌. 효과음 줄 전체에 저역 필터를 잠깐 건다. */
  muffle(ms: number, depth = 1) {
    const ctx = this.context();
    if (!ctx || ctx.state !== 'running') return;
    const { filter } = this.ensureBus(ctx);
    const now = ctx.currentTime;
    const low = 1700 + (1 - Math.max(0, Math.min(1, depth))) * 2500;
    // 맞는 첫 0.1초는 또렷하게 두고, 그 뒤 여운만 먹먹하게(2026-12-29: 새 타격음의 '딱'이 같이 묻혔다)
    const from = now + 0.1;
    try {
      filter.frequency.cancelScheduledValues(now);
      filter.frequency.setValueAtTime(filter.frequency.value, now);
      filter.frequency.setValueAtTime(20000, from);
      filter.frequency.exponentialRampToValueAtTime(low, from + 0.05);
      filter.frequency.setValueAtTime(low, from + Math.max(0.06, ms / 1000 * 0.45));
      filter.frequency.exponentialRampToValueAtTime(20000, from + ms / 1000);
    } catch { /* 지원 안 하면 생략 */ }
  }

  /** 결정타 정적: 효과음 줄 전체를 잠깐 0 으로. */
  hush(ms: number, delayMs = 0) {
    const ctx = this.context();
    if (!ctx || ctx.state !== 'running') return;
    const { master } = this.ensureBus(ctx);
    const start = ctx.currentTime + delayMs / 1000;
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(1, start);
      master.gain.linearRampToValueAtTime(0.0001, start + 0.03);
      master.gain.setValueAtTime(0.0001, start + ms / 1000);
      master.gain.linearRampToValueAtTime(1, start + ms / 1000 + 0.12);
    } catch { /* 지원 안 하면 생략 */ }
  }

  /** 연타 '틱': step 이 커질수록 반음씩 높아진다 (도, 레, 미…). */
  tick(step: number, level: number, pan = 0) {
    const ctx = this.context();
    if (!ctx || ctx.state !== 'running') return false;
    try {
      const bus = this.ensureBus(ctx);
      const now = ctx.currentTime;
      const scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
      const semis = scale[Math.min(scale.length - 1, Math.max(0, step))]!;
      const freq = 520 * Math.pow(2, semis / 12);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 1.5, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.025);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, level * 0.32), now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      let out: AudioNode = gain;
      if (Math.abs(pan) >= 0.04 && typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); gain.connect(p); out = p;
      }
      out.connect(bus.input);
      osc.start(now);
      osc.stop(now + 0.18);
      this.track(osc);
      return true;
    } catch { return false; }
  }

  /** 처치 확인 '퉁': 낮고 짧은 북소리. 쇠 소리 없이 둥근 소리만. */
  thump(level: number, pan = 0, heavy = false) {
    const ctx = this.context();
    if (!ctx || ctx.state !== 'running') return false;
    try {
      const bus = this.ensureBus(ctx);
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(heavy ? 120 : 150, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 38 : 52, now + (heavy ? 0.32 : 0.2));
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, level * (heavy ? 0.95 : 0.7)), now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.42 : 0.26));
      osc.connect(gain);
      // 둔탁한 '퍽' 질감: 짧은 소음을 낮은 주파수만 남겨 얹는다.
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer(ctx);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = heavy ? 380 : 520;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(level * 0.5, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      noise.connect(lp).connect(ng);
      const merge = ctx.createGain();
      gain.connect(merge); ng.connect(merge);
      let out: AudioNode = merge;
      if (Math.abs(pan) >= 0.04 && typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); merge.connect(p); out = p;
      }
      out.connect(bus.input);
      if (heavy && bus.reverbSend) { const s = ctx.createGain(); s.gain.value = 0.25; out.connect(s).connect(bus.reverbSend); }
      osc.start(now); osc.stop(now + 0.45);
      noise.start(now); noise.stop(now + 0.1);
      this.track(osc);
      return true;
    } catch { return false; }
  }

  /** 큰 공격 직전 '숨 들이마시기': 바람 소리가 점점 커지고 높아지다 맞는 순간 끊긴다. */
  inhale(ms: number, level: number, pan = 0) {
    const ctx = this.context();
    if (!ctx || ctx.state !== 'running') return false;
    try {
      const bus = this.ensureBus(ctx);
      const now = ctx.currentTime;
      const dur = Math.max(0.15, Math.min(0.6, ms / 1000));
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(400, now);
      bp.frequency.exponentialRampToValueAtTime(2600, now + dur);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, level * 0.45), now + dur * 0.92);
      gain.gain.linearRampToValueAtTime(0.0001, now + dur);
      src.connect(bp).connect(gain);
      let out: AudioNode = gain;
      if (Math.abs(pan) >= 0.04 && typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); gain.connect(p); out = p;
      }
      out.connect(bus.input);
      src.start(now); src.stop(now + dur + 0.02);
      this.track(src);
      return true;
    } catch { return false; }
  }
}
