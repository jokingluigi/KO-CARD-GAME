/**
 * 타격감 소리 엔진 (Web Audio)
 *
 * 왜 따로 두나: <audio> 태그는 휴대폰에서 '재생' 명령 뒤 실제 소리까지 늦다.
 * 소리 파일을 미리 풀어서(AudioBuffer) 메모리에 두면 누르는 즉시, 여러 겹으로, 높낮이를 바꿔 틀 수 있다.
 *
 * - 준비가 안 됐으면(아직 안 받았거나, 화면을 한 번도 안 눌렀으면) false 를 돌려주고
 *   부르는 쪽이 예전 방식(<audio>)으로 튼다. 그래서 소리가 '안 나는' 경우는 생기지 않는다.
 * - 모든 소리는 한 줄(버스)로 모인다: 소리 → 저역 필터(먹먹함) → 전체 볼륨 → 스피커.
 *   큰 타격 때 필터를 잠깐 내려 '귀가 멍한' 느낌을 주고, 결정타 정적 때 볼륨을 0 으로 내린다.
 * - 울림(잔향)은 파일 없이 코드로 만든 짧은 울림을 쓴다.
 * - 연타 '틱', 처치 '퉁', 큰 공격 직전 '숨 들이마시기'는 소리 파일 없이 코드로 만든다(외부 라이선스 없음).
 */

export type BufferPlayOptions = { level: number; pan?: number; pitch?: number; reverb?: number; delayMs?: number };

type Bus = { input: GainNode; filter: BiquadFilterNode; master: GainNode; reverb: ConvolverNode | null; reverbSend: GainNode | null };

const MAX_VOICES = 8;

export class WebAudioSfx {
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private failed = new Set<string>();
  private bus: Bus | null = null;
  private busContext: AudioContext | null = null;
  private voices: AudioScheduledSourceNode[] = [];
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
    input.connect(filter).connect(master).connect(ctx.destination);
    let reverb: ConvolverNode | null = null;
    let reverbSend: GainNode | null = null;
    try {
      reverb = ctx.createConvolver();
      reverb.buffer = this.impulse(ctx, 0.7);
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 1;
      reverbSend.connect(reverb).connect(master);
    } catch { reverb = null; reverbSend = null; }
    this.bus = { input, filter, master, reverb, reverbSend };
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

  private track(node: AudioScheduledSourceNode) {
    this.voices.push(node);
    if (this.voices.length > MAX_VOICES) { try { this.voices.shift()?.stop(); } catch { /* 이미 끝남 */ } }
    node.onended = () => { this.voices = this.voices.filter((v) => v !== node); };
  }

  /** 미리 풀어 둔 소리를 즉시 튼다. 준비가 안 됐으면 false. */
  play(url: string, options: BufferPlayOptions): boolean {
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
      source.start(ctx.currentTime + Math.max(0, (options.delayMs ?? 0) / 1000));
      this.track(source);
      return true;
    } catch { return false; }
  }

  stopAll() {
    for (const v of this.voices) { try { v.stop(); } catch { /* 이미 끝남 */ } }
    this.voices = [];
  }

  /** 큰 타격 직후 귀가 멍해졌다가 돌아오는 느낌. 효과음 줄 전체에 저역 필터를 잠깐 건다. */
  muffle(ms: number, depth = 1) {
    const ctx = this.context();
    if (!ctx || ctx.state !== 'running') return;
    const { filter } = this.ensureBus(ctx);
    const now = ctx.currentTime;
    const low = 900 + (1 - Math.max(0, Math.min(1, depth))) * 2500;
    try {
      filter.frequency.cancelScheduledValues(now);
      filter.frequency.setValueAtTime(filter.frequency.value, now);
      filter.frequency.exponentialRampToValueAtTime(low, now + 0.03);
      filter.frequency.setValueAtTime(low, now + Math.max(0.04, ms / 1000 * 0.45));
      filter.frequency.exponentialRampToValueAtTime(20000, now + ms / 1000);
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
