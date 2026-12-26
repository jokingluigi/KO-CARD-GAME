import { fxRoot } from '../../lib/fx-root';

/**
 * 그래픽 칩(WebGL)으로 이펙트 그림을 그리는 엔진 (2026-12-26, 화면 표시 전용).
 *
 * 대표님: "기존 이펙트 분위기는 그대로, 거기서 퀄리티만" → 모양·색·크기·박자는 원래 그림 그대로 두고 '그리는 품질'만 올린다.
 * - 화면 배율에 맞춘 해상도(예전엔 1배로 그려 폰에서 흐릿했다)
 * - 플립북 장면 사이를 이어 줌(뚝뚝 끊기던 불·연기가 부드럽게 흐름)
 * - 불·연기 그림은 노이즈로 아주 조금 일렁이고 결이 살아남, 밝은 곳은 살짝 번짐, 연기는 위에서 빛을 받아 입체로 보임
 * - 불티 같은 잔입자를 싸게 많이 그림
 * vfx.ts의 Stage가 매 프레임 넣고 gpuFlush()로 한 번에 그린다. WebGL이 안 되거나 느린 기기는 예전 방식 그대로.
 */
export type Layer = 'over' | 'under' | 'hit';
export type GlKind = 'light';
export type PalName = keyof typeof PALS;

/** [가장자리(짙은 색), 중간, 뜨거운 속] */
export const PALS = {
  ember: [[.55, .07, .01], [1, .38, .05], [1, .86, .5]],
  gold: [[.42, .2, .02], [1, .66, .16], [1, .94, .7]],
  crimson: [[.36, 0, .015], [.68, .015, .035], [.98, .3, .2]],
  blood: [[.13, 0, .008], [.36, .003, .014], [.82, .11, .06]],
  violet: [[.16, .02, .42], [.56, .2, 1], [.92, .78, 1]],
  neon: [[.4, .01, .32], [1, .16, .66], [1, .8, .95]],
  green: [[.02, .22, .04], [.3, .92, .2], [.88, 1, .66]],
  mint: [[.01, .24, .22], [.2, .92, .74], [.82, 1, .95]],
  cyan: [[.01, .14, .4], [.16, .66, 1], [.82, .97, 1]],
  steel: [[.06, .12, .22], [.42, .62, .84], [.92, .97, 1]],
  pale: [[.26, .2, .13], [.92, .84, .7], [1, .99, .94]],
  ice: [[.03, .15, .36], [.42, .78, 1], [.95, 1, 1]],
} as const;

const VERT = `attribute vec2 a;uniform vec4 uBox;uniform vec4 uTf;uniform vec2 uRes;varying vec2 v;
void main(){v=a;vec2 p=a*uBox.zw;float c=cos(uTf.x),s=sin(uTf.x);p=vec2(p.x*c-p.y*s,p.x*s+p.y*c);p.y*=uTf.y;p+=uBox.xy;
gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);}`;

const HEAD = `precision highp float;varying vec2 v;uniform sampler2D uN;uniform float uT,uTime,uSeed,uA,uAsp;uniform vec3 c2,c1,c0;uniform vec4 P;uniform vec4 uHole;
#define TAU 6.2831853
vec4 N(vec2 p){return texture2D(uN,p);}
float sat(float x){return clamp(x,0.,1.);}
vec3 ramp(float h){return c2*smoothstep(0.,.32,h)*.9+c1*smoothstep(.22,.72,h)*1.25+c0*smoothstep(.68,1.25,h)*1.9;}
float glow(float d,float w){return w*w/(d*d+w*w);}
float edge(vec2 p){vec2 q=1.-abs(p);return smoothstep(0.,.12,q.x)*smoothstep(0.,.12,q.y);}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void put(vec3 c,float dark){c=1.-exp(-max(c,0.)*1.35);float m=max(c.r,max(c.g,c.b));
 if(uHole.z>0.){float h=box(v*vec2(1.,uAsp)-uHole.xy,uHole.zw,.03);float k=smoothstep(-.03,.02,h);c*=k;m*=k;dark*=k;}
 gl_FragColor=vec4(c,max(m,dark*(1.-m)+m))*uA;}
`;

const FRAG: Record<GlKind, string> = {
  /** 부드러운 빛 고임 */
  light: `void main(){float r=length(v);float n=N(v*.35+uTime*.04+uSeed).r;float k=pow(sat(1.-r),2.)*(.75+n*.5);put(mix(c1,c0,k*.55)*k*.95,0.);}`,
};

/**
 * 그림 한 장(또는 플립북 두 장면 사이). M: x=두 장면 섞기 y=일렁임·결 z=빛 번짐 w=입체 조명, uAdd: 1=빛을 더하는 그림
 */
const SPRITE_FRAG = `precision highp float;varying vec2 v;uniform sampler2D uS,uN;uniform vec4 f0,f1,M;uniform float uA,uTime,uSeed,uAdd,uCel,uFade;uniform vec3 c2,c1,c0;
vec4 S(vec2 q,float b){q=clamp(q,vec2(.006),vec2(.994));return mix(texture2D(uS,f0.xy+q*f0.zw,b),texture2D(uS,f1.xy+q*f1.zw,b),M.x);}
void main(){vec2 q=v*.5+.5;vec4 n=texture2D(uN,q*.42+uSeed+vec2(0.,uTime*.1));float d0=texture2D(uN,q*.8+uSeed*1.7-vec2(0.,uTime*.07)).r;q+=(n.rb-.5)*.045*M.y;
vec4 s=S(q,-.4);vec3 c=s.rgb;float a=s.a;
if(uCel>.5){
 // 카드 그림과 같은 만화풍: 흐린 그림을 '또렷한 면 3단 + 검은 외곽선'으로. 사라질 때는 투명해지지 않고 가장자리부터 깎여 나간다
 if(uCel>3.5){s=S(q,1.7);c=s.rgb;}
 float sh=uAdd>.5?max(c.r,max(c.g,c.b)):s.a;sh=min(1.,sh*M.z);sh+=(d0-.5)*.16*M.y*sh;
 float th=mix(.93,uCel>3.5?.34:uCel>1.5?.16:.24,uFade);float w=.035;
 float body=smoothstep(th-w,th+w,sh);float ink=smoothstep(th*.52-w,th*.52+w,sh)*(uCel>2.5&&uCel<3.5?0.:1.);
 vec3 col;
 if(uAdd>.5){float k=(sh-th)/(1.-th);col=mix(c2,c1,smoothstep(.16,.2,k));col=mix(col,c0,smoothstep(.5,.54,k));col=mix(col,vec3(1.,.99,.95),smoothstep(.8,.84,k));}
 else{vec3 b=c/max(s.a,.01);float bb=uCel>3.5?1.7:0.;float h=S(q-vec2(.03,.045),bb).a-S(q+vec2(.03,.045),bb).a;float l=dot(b,vec3(.3,.59,.11));float k=l*1.6-h*1.1;col=b*.62;col=mix(col,b*1.12+.015,smoothstep(.1,.16,k));col=mix(col,b*1.55+.05,smoothstep(.42,.48,k));}
 float al=max(body,ink*.92);gl_FragColor=vec4(mix(vec3(.035,.022,.03),col,body)*al,al)*uA;return;}
if(M.w>0.){float h=S(q-vec2(.018,.026),0.).a-S(q+vec2(.018,.026),0.).a;c*=1.-h*1.5*M.w;c+=s.a*vec3(1.,.93,.82)*max(-h,0.)*.16*M.w;}
float d=texture2D(uN,q*1.15+uSeed*1.7-vec2(0.,uTime*.07)).b;c*=1.+(d-.5)*.95*M.y;
if(uAdd>.5){vec3 g=S(q,2.6).rgb;c+=g*.5*M.z;float l=max(c.r,max(c.g,c.b));c+=vec3(1.,.95,.86)*pow(min(l,1.),4.)*.22*M.z;a=max(c.r,max(c.g,c.b));}
gl_FragColor=vec4(c,a)*uA;}`;

const SPARK_VERT = `attribute vec2 p;attribute vec2 q;attribute vec4 col;attribute float sh;uniform vec2 uRes;varying vec2 v;varying vec4 vc;varying float vs;
void main(){v=q;vc=col;vs=sh;gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);}`;
/** sh 0 = 불티(길쭉), 1 = 반짝(네 갈래), 2 = 눈송이(부드러운 동그라미), 3 = 여섯 갈래 눈 결정 */
const SPARK_FRAG = `precision mediump float;varying vec2 v;varying vec4 vc;varying float vs;
float g(float d,float w){return w*w/(d*d+w*w);}
void main(){float r=length(v);float k;if(vs<.5){float y=v.y*.5+.5;k=g(v.x,.13)*smoothstep(0.,.75,y)*smoothstep(1.,.86,y)*1.6+g(length(vec2(v.x,(v.y-.55)*1.4)),.16)*.8;}
else if(vs<1.5){k=(g(v.x,.03)*g(v.y,.24)+g(v.y,.03)*g(v.x,.24))*1.4+g(r,.12)*1.5;}
else if(vs<2.5){k=smoothstep(1.,.1,r)*.95;}
else{float a=atan(v.y,v.x);float s=abs(mod(a+.5236,1.0472)-.5236);vec2 q=r*vec2(cos(s),sin(s));float d=q.y;d=min(d,abs(q.y-(q.x-.38)*.8)+step(.62,q.x)+step(q.x,.38));d=min(d,abs(q.y-(q.x-.6)*.8)+step(.78,q.x)+step(q.x,.6));k=smoothstep(.07,.02,d)*step(r,.92)+smoothstep(.9,0.,r)*.22;}
if(vs<1.5){float y=v.y*.5+.5;float e=vs<.5?1.-abs(v.x)/(.42*smoothstep(0.,.7,y)*smoothstep(1.,.82,y)+.001):1.-(sqrt(abs(v.x))+sqrt(abs(v.y)));
 float ik=smoothstep(-.55,-.4,e),bd=smoothstep(-.02,.06,e),ht=smoothstep(.42,.5,e);float al=max(bd,ik*.85);vec3 cc=mix(vec3(.04,.025,.03),mix(vc.rgb*.95,vec3(1.,.98,.9),ht),bd);gl_FragColor=vec4(cc*al,al)*vc.a;return;}
k*=smoothstep(1.,.8,r);vec3 c=vc.rgb*k*1.5+vec3(1.)*pow(min(k,1.4),3.)*.7;c=1.-exp(-c*1.4);float m=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c,m)*vc.a;}`;

type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
const UNIFORMS = ['uBox', 'uTf', 'uRes', 'uN', 'uT', 'uTime', 'uSeed', 'uA', 'uAsp', 'c2', 'c1', 'c0', 'P', 'uHole'];

export type Draw = {
  kind: GlKind; x: number; y: number; w: number; h: number; rot?: number; flat?: number; t: number; alpha: number; pal: PalName;
  seed: number; p?: readonly [number, number, number, number];
};
export type SpriteDraw = {
  image: HTMLImageElement; x: number; y: number; w: number; h: number; rot: number; flat: number; alpha: number; add: boolean; seed: number;
  /** 그림 안의 칸(0~1): 지금 장면 / 다음 장면 */
  a: readonly [number, number, number, number]; b: readonly [number, number, number, number]; mix: number;
  detail: number; glow: number; lit: number;
  /** 0 = 그림 그대로, 1 = 만화풍(면 3단 + 외곽선), 2 = 만화풍이지만 가는 선(번개·베기: 더 얇은 문턱), 3 = 외곽선 없이, 4 = 연기(둥글게 뭉친 구름) */
  cel: 0 | 1 | 2 | 3 | 4; pal: PalName; fade: number;
};
type Spark = { x: number; y: number; w: number; h: number; rot: number; alpha: number; pal: PalName; shape: number };

let noiseData: Uint8Array | null = null;
/** 사방으로 이어지는 노이즈 한 장(256²): r=뭉게 g=세포 경계 b=잔무늬 a=고른 무작위(부드럽게) */
function noise() {
  if (noiseData) return noiseData;
  const S = 256, out = new Uint8Array(S * S * 4);
  let seed = 9187;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const layer = (cells: number) => { const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = rnd(); return g; };
  const sample = (g: Float32Array, n: number, x: number, y: number) => {
    const fx = x / S * n, fy = y / S * n, x0 = Math.floor(fx), y0 = Math.floor(fy); let tx = fx - x0, ty = fy - y0;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = g[(y0 % n) * n + x0 % n], b = g[(y0 % n) * n + (x0 + 1) % n], c = g[((y0 + 1) % n) * n + x0 % n], d = g[((y0 + 1) % n) * n + (x0 + 1) % n];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  const big = [4, 8, 16, 32, 64].map((n) => [layer(n), n] as const), fine = [16, 32, 64, 128].map((n) => [layer(n), n] as const), one = layer(16);
  const C = 9, pts = new Float32Array(C * C * 2); for (let i = 0; i < pts.length; i++) pts[i] = rnd();
  const stretch = (v: number) => Math.max(0, Math.min(1, (v - .5) * 1.75 + .5));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let r = 0, b = 0, w = .5, k = .5;
    for (const [g, n] of big) { r += sample(g, n, x, y) * w; w *= .5; }
    for (const [g, n] of fine) { b += sample(g, n, x, y) * k; k *= .5; }
    const cx = x / S * C, cy = y / S * C, ix = Math.floor(cx), iy = Math.floor(cy);
    let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const m = ((iy + j + C) % C) * C + (ix + i + C) % C, dx = ix + i + pts[m * 2] - cx, dy = iy + j + pts[m * 2 + 1] - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const o = (y * S + x) * 4;
    out[o] = stretch(r / .97) * 255; out[o + 1] = Math.min(1, f2 - f1) * 255; out[o + 2] = stretch(b / .94) * 255; out[o + 3] = sample(one, 16, x, y) * 255;
  }
  return (noiseData = out);
}

const now = () => performance.now();
/** 느린 기기에서는 스스로 낮춘다(두 층이 함께 쓴다) */
let quality = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4 ? .75 : 1;
let slow = 0, fast = 0;

/** 그래픽 칩 없이 CPU로 흉내 내는 환경인가(이러면 오히려 느리다) */
function softwareGl(g: WebGLRenderingContext) {
  if ((window as { __koGpuAny?: boolean }).__koGpuAny) return false;
  const info = g.getExtension('WEBGL_debug_renderer_info');
  const name = String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER) ?? '');
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

class Painter {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private progs = new Map<GlKind, Prog | null>();
  private sparkProg: Prog | null = null;
  private quad: WebGLBuffer | null = null;
  private sbuf: WebGLBuffer | null = null;
  private sdata = new Float32Array(0);
  private draws: Array<Draw | SpriteDraw> = [];
  private spriteProg: Prog | null = null;
  private tex = new Map<HTMLImageElement, { t: WebGLTexture; used: number }>();
  private noiseTex: WebGLTexture | null = null;
  private sparks: Spark[] = [];
  private box = { l: 0, t: 0, w: 0, h: 0 };
  private shown = false;
  private last = 0;
  lost = false;

  constructor(z: number) {
    const c = document.createElement('canvas');
    c.className = 'ko-sig-gpu'; c.setAttribute('aria-hidden', 'true');
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', pointerEvents: 'none', zIndex: String(z), display: 'none' });
    this.canvas = c;
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; c.style.display = 'none'; });
    c.addEventListener('webglcontextrestored', () => { this.lost = false; this.progs.clear(); this.sparkProg = null; this.spriteProg = null; this.tex.clear(); this.setup(); });
    try { this.gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
      // 그래픽 칩이 없어 CPU로 흉내 내는 기기에서는 쓰지 않는다(예전 그림 방식으로)
      failIfMajorPerformanceCaveat: !(window as { __koGpuAny?: boolean }).__koGpuAny }); } catch { this.gl = null; }
    if (this.gl && softwareGl(this.gl)) this.gl = null;
    if (this.gl) this.setup(); else this.lost = true;
  }
  get ok() { return Boolean(this.gl) && !this.lost; }
  private setup() {
    const g = this.gl!;
    this.quad = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.quad);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    this.sbuf = g.createBuffer();
    const t = this.noiseTex = g.createTexture(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 256, 256, 0, g.RGBA, g.UNSIGNED_BYTE, noise());
    for (const [k, v] of [[g.TEXTURE_WRAP_S, g.REPEAT], [g.TEXTURE_WRAP_T, g.REPEAT], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.clearColor(0, 0, 0, 0);
  }
  private build(vs: string, fs: string, names: string[]): Prog | null {
    const g = this.gl!;
    const make = (type: number, src: string) => { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); return s; };
    const p = g.createProgram()!; const a = make(g.VERTEX_SHADER, vs), b = make(g.FRAGMENT_SHADER, fs);
    g.attachShader(p, a); g.attachShader(p, b); g.bindAttribLocation(p, 0, vs === SPARK_VERT ? 'p' : 'a'); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) {
      if (import.meta.env?.DEV && !g.isContextLost()) console.error('[ko-gpu]', g.getShaderInfoLog(a), g.getShaderInfoLog(b), g.getProgramInfoLog(p));
      return null;
    }
    const u: Prog['u'] = {}; for (const n of names) u[n] = g.getUniformLocation(p, n);
    return { p, u };
  }
  prog(kind: GlKind) {
    if (!this.progs.has(kind)) this.progs.set(kind, this.build(VERT, HEAD + FRAG[kind], UNIFORMS));
    return this.progs.get(kind)!;
  }
  spriteProgram() { return (this.spriteProg ??= this.build(VERT, SPRITE_FRAG, ['uBox', 'uTf', 'uRes', 'uS', 'uN', 'f0', 'f1', 'M', 'uA', 'uTime', 'uSeed', 'uAdd', 'uCel', 'uFade', 'c2', 'c1', 'c0'])); }
  /** 그림을 그래픽 메모리에 올린다. 오래 안 쓴 것부터 버려 26장을 넘기지 않는다 */
  upload(image: HTMLImageElement) {
    const g = this.gl; if (!g || this.lost || !image.complete || !image.naturalWidth) return null;
    let e = this.tex.get(image);
    if (!e) {
      if (this.tex.size >= 26) { let old: HTMLImageElement | null = null, at = Infinity; for (const [k, v] of this.tex) if (v.used < at) { at = v.used; old = k; } if (old) { g.deleteTexture(this.tex.get(old)!.t); this.tex.delete(old); } }
      const t = g.createTexture()!, w = image.naturalWidth, h = image.naturalHeight, pot = (w & (w - 1)) === 0 && (h & (h - 1)) === 0;
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, t);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, image);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (pot) g.generateMipmap(g.TEXTURE_2D);
      for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, pot ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
      e = { t, used: 0 }; this.tex.set(image, e);
    }
    e.used = now();
    return e.t;
  }
  sparkProgram() { return (this.sparkProg ??= this.build(SPARK_VERT, SPARK_FRAG, ['uRes'])); }

  sprite(d: SpriteDraw) { if (d.alpha > .004) this.draws.push(d); }
  draw(d: Draw) { if (d.alpha > .004) this.draws.push(d); }
  spark(s: Spark) { if (s.alpha > .004) this.sparks.push(s); }

  /** 이번 프레임에 모인 것을 그린다. 없으면 숨긴다. */
  flush() {
    const g = this.gl;
    if (!g || this.lost) { this.draws = []; this.sparks = []; return; }
    if (!this.draws.length && !this.sparks.length) {
      if (this.shown) { this.canvas.style.display = 'none'; this.shown = false; this.box = { l: 0, t: 0, w: 0, h: 0 }; }
      this.last = 0; return;
    }
    // 느리면 해상도를 낮춘다(한 번 낮아지면 그 판 동안 유지)
    const n0 = now();
    if (this.last && !(window as { __koGpuFixed?: boolean }).__koGpuFixed) {
      const dt = n0 - this.last;
      if (dt > 26 && dt < 1000) { fast = 0; slow += dt > 60 ? 3 : 1; if (slow >= 9) { slow = 0; if (quality <= .43) failed = true; quality = Math.max(.42, quality * .78); } } else if (++fast > 20) { fast = 0; slow = 0; }
    }
    this.last = n0;
    const vw = window.innerWidth, vh = window.innerHeight;
    let l = vw, t = vh, r = 0, b = 0;
    for (const d of this.draws) { const m = d.rot ? Math.hypot(d.w, d.h) : 0, ex = m || d.w, ey = (m || d.h) * (d.flat ?? 1); l = Math.min(l, d.x - ex); r = Math.max(r, d.x + ex); t = Math.min(t, d.y - ey); b = Math.max(b, d.y + ey); }
    for (const s of this.sparks) { const e = Math.max(s.w, s.h); l = Math.min(l, s.x - e); r = Math.max(r, s.x + e); t = Math.min(t, s.y - e); b = Math.max(b, s.y + e); }
    l = Math.max(0, Math.floor(l)); t = Math.max(0, Math.floor(t)); r = Math.min(vw, Math.ceil(r)); b = Math.min(vh, Math.ceil(b));
    if (r <= l || b <= t) { this.draws = []; this.sparks = []; return; }
    const B = this.box;
    if (!this.shown || l < B.l || t < B.t || r > B.l + B.w || b > B.t + B.h) {
      // 매번 크기를 바꾸면 끊기므로 64px 단위로, 줄이지는 않는다
      const L = Math.min(this.shown ? B.l : vw, Math.max(0, Math.floor(l / 64) * 64)), T = Math.min(this.shown ? B.t : vh, Math.max(0, Math.floor(t / 64) * 64));
      const R = Math.max(this.shown ? B.l + B.w : 0, Math.min(vw, Math.ceil(r / 64) * 64)), M = Math.max(this.shown ? B.t + B.h : 0, Math.min(vh, Math.ceil(b / 64) * 64));
      this.box = { l: L, t: T, w: R - L, h: M - T };
      Object.assign(this.canvas.style, { left: `${L}px`, top: `${T}px`, width: `${R - L}px`, height: `${M - T}px` });
    }
    const bx = this.box;
    const scale = Math.min(Math.min(2, window.devicePixelRatio || 1) * quality, Math.sqrt(1_300_000 * quality / (bx.w * bx.h)));
    const cw = Math.max(1, Math.round(bx.w * scale)), ch = Math.max(1, Math.round(bx.h * scale));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    if (!this.shown) { this.canvas.style.display = 'block'; this.shown = true; }
    g.viewport(0, 0, cw, ch); g.clear(g.COLOR_BUFFER_BIT);
    const time = (n0 / 1000) % 600;
    g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.disableVertexAttribArray(3);
    g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    let cur: GlKind | 'sprite' | null = null, P: Prog | null = null, adding = false;
    for (const d of this.draws) {
      const kind = 'image' in d ? 'sprite' : d.kind;
      if (kind !== cur) {
        cur = kind; P = kind === 'sprite' ? this.spriteProgram() : this.prog(kind);
        if (P) { g.useProgram(P.p); g.uniform2f(P.u.uRes, bx.w, bx.h); g.uniform1i(P.u.uN, 0); g.uniform1f(P.u.uTime, time); if (P.u.uS) g.uniform1i(P.u.uS, 1); }
      }
      if (!P) continue;
      const u = P.u, add = 'image' in d && d.add && !d.cel;
      if (add !== adding) { adding = add; g.blendFunc(g.ONE, add ? g.ONE : g.ONE_MINUS_SRC_ALPHA); }
      g.uniform4f(u.uBox, d.x - bx.l, d.y - bx.t, d.w, d.h); g.uniform4f(u.uTf, d.rot ?? 0, d.flat ?? 1, 0, 0); g.uniform1f(u.uSeed, d.seed); g.uniform1f(u.uA, Math.min(1, d.alpha));
      if ('image' in d) {
        const t = this.upload(d.image); if (!t) continue;
        g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, t);
        g.uniform4f(u.f0, ...d.a); g.uniform4f(u.f1, ...d.b); g.uniform4f(u.M, d.mix, d.detail, d.glow, d.lit); g.uniform1f(u.uAdd, d.add ? 1 : 0); g.uniform1f(u.uCel, d.cel); g.uniform1f(u.uFade, d.fade);
        const c = PALS[d.pal]; g.uniform3fv(u.c2, c[0]); g.uniform3fv(u.c1, c[1]); g.uniform3fv(u.c0, c[2]);
      } else {
        const c = PALS[d.pal], p = d.p ?? [1, 1, 1, 1];
        g.uniform1f(u.uT, Math.min(1, Math.max(0, d.t))); g.uniform1f(u.uAsp, d.h / d.w);
        g.uniform3fv(u.c2, c[0]); g.uniform3fv(u.c1, c[1]); g.uniform3fv(u.c0, c[2]); g.uniform4f(u.P, p[0], p[1], p[2], p[3]);
        g.uniform4f(u.uHole, 0, 0, 0, 0);
      }
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
    if (adding) g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    const sp = this.sparks.length ? this.sparkProgram() : null;
    if (sp) {
      const F = 9, need = this.sparks.length * 6 * F;
      if (this.sdata.length < need) this.sdata = new Float32Array(need * 2);
      const D = this.sdata; let o = 0;
      for (const s of this.sparks) {
        const cs = Math.cos(s.rot), sn = Math.sin(s.rot), c = PALS[s.pal], col = c[1], hot = c[2];
        for (const [qx, qy] of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]] as const) {
          const px = qx * s.w, py = qy * s.h;
          D[o++] = s.x - bx.l + px * cs - py * sn; D[o++] = s.y - bx.t + px * sn + py * cs; D[o++] = qx; D[o++] = qy;
          D[o++] = col[0] * .65 + hot[0] * .35; D[o++] = col[1] * .65 + hot[1] * .35; D[o++] = col[2] * .65 + hot[2] * .35; D[o++] = Math.min(1, s.alpha); D[o++] = s.shape;
        }
      }
      g.useProgram(sp.p); g.uniform2f(sp.u.uRes, bx.w, bx.h);
      g.bindBuffer(g.ARRAY_BUFFER, this.sbuf); g.bufferData(g.ARRAY_BUFFER, D.subarray(0, o), g.DYNAMIC_DRAW);
      const at = (name: string) => g.getAttribLocation(sp.p, name), st = F * 4;
      for (const [name, size, off] of [['p', 2, 0], ['q', 2, 8], ['col', 4, 16], ['sh', 1, 32]] as const) { const i = at(name); g.enableVertexAttribArray(i); g.vertexAttribPointer(i, size, g.FLOAT, false, st, off); }
      g.drawArrays(g.TRIANGLES, 0, this.sparks.length * 6);
    }
    this.draws = []; this.sparks = [];
  }
}

const painters: Partial<Record<Layer, Painter>> = {};
let failed = false;
function painter(layer: Layer): Painter | null {
  // 가장 낮춰도 느리면 이 경기 동안은 예전 그림 방식으로 되돌린다
  if (failed || typeof document === 'undefined') return null;
  let p = painters[layer];
  if (!p) {
    p = painters[layer] = new Painter(layer === 'under' ? 237 : layer === 'hit' ? 240 : 301);
    if (!p.ok) { failed = true; return null; }
  }
  if (!p.canvas.isConnected) fxRoot().appendChild(p.canvas);
  return p.ok ? p : null;
}
/** 이 기기에서 새 방식으로 그릴 수 있는가 */
export const gpuReady = () => Boolean(painter('over'));
export const gpuDraw = (layer: Layer, d: Draw) => painter(layer)?.draw(d);
export const gpuSprite = (layer: Layer, d: SpriteDraw) => painter(layer)?.sprite(d);
/** 미리 그래픽 메모리에 올려 둔다(첫 등장 때 멈칫하지 않게) */
export const gpuUpload = (image: HTMLImageElement) => { if (painters.over?.ok) painters.over.upload(image); };
export const gpuSpark = (layer: Layer, s: Spark) => painter(layer)?.spark(s);
export const gpuFlush = () => {
   painters.under?.flush(); painters.hit?.flush(); painters.over?.flush(); };
/** 카드 뒤 층: 날아오는 카드 연출 층 맨 아래에 끼운다 / 화면 층으로 되돌린다 */
export function gpuUnderTo(parent: HTMLElement | null) {
  const p = painter('under'); if (!p) return;
  const root = parent?.isConnected ? parent : fxRoot();
  if (p.canvas.parentElement === root) return;
  if (root === parent) root.prepend(p.canvas); else root.appendChild(p.canvas);
}

let warmed = false;
/** 경기가 시작될 때 틈틈이 준비해 둔다(첫 연출에서 멈칫하지 않게) */
export function warmGpu() {
  if (warmed || typeof window === 'undefined') return;
  warmed = true;
  const jobs: Array<() => void> = [() => noise(), () => { painter('hit'); }];
  // 일반 공격 타격이 가장 자주 쓰이므로 먼저, 고유 연출은 그 카드가 손·판에 보일 때(warmGpu(true))
  jobs.push(() => { painter('hit')?.sparkProgram(); });
  for (const k of ['light'] as const) jobs.push(() => { painter('hit')?.prog(k); });
  run(jobs);
}
let warmedAll = false;
export function warmSignatureGpu() {
  if (warmedAll || typeof window === 'undefined') return;
  warmedAll = true;
  const jobs: Array<() => void> = [() => noise(), () => { painter('over'); }, () => { painter('under'); }];
  for (const layer of ['over', 'under'] as const) {
    jobs.push(() => { painter(layer)?.sparkProgram(); });
    jobs.push(() => { painter(layer)?.spriteProgram(); }, () => { painter(layer)?.prog('light'); });
  }
  run(jobs);
}
function run(jobs: Array<() => void>) {
  const idle = (fn: () => void) => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 900 }); else window.setTimeout(fn, 60);
  };
  const next = () => { const job = jobs.shift(); if (!job) return; job(); idle(next); };
  idle(next);
}
