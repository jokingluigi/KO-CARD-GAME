import { audioManager } from '../../audio/audio-manager';
import { sprinkleFx, fxDensity, type FxSpec } from '../fx-particles';
import { Stage } from './vfx';
import { fxRoot } from '../../lib/fx-root';

/**
 * 고유 연출 도구 상자 (화면 표시 전용 — 경기 상태를 읽거나 바꾸지 않는다).
 * - 모든 층은 document.body 위에 붙였다가 스스로 지워진다.
 * - 움직이는 건 transform·opacity 뿐 (filter·blend·drop-shadow 금지: 렉 방지).
 */

export type Box = { left: number; top: number; width: number; height: number };
export const center = (b: Box) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

const BASE = () => (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');
export const SFX = (name: string) => `${BASE()}sfx/${name}`;
export const SYN = (name: string) => `${BASE()}vendor/ko-synth/${name}`;
export const VENDOR = (path: string) => `${BASE()}vendor/${path}`;

/** 한 장의 연출이 만든 층·타이머를 모아 두었다가 한꺼번에 치운다(탭해서 넘기기). */
export class Scene {
  private nodes = new Set<HTMLElement>();
  private timers = new Set<number>();
  private anims = new Set<Animation>();
  cleared = false;
  /** 날아오는 카드 연출 층(이 안 맨 아래에 넣으면 '카드 뒤'가 된다) */
  host: HTMLElement | null = null;
  private underNodes = new Set<HTMLElement>();
  private stages = new Map<string, Stage>();
  /** 카드가 내려앉을 칸: 화면을 어둡게 해도 이 둘레는 무대 조명처럼 밝게 남긴다(카드가 새까맣게 묻히던 문제, 2026-12-27) */
  spot: Box | null = null;
  constructor(readonly low: boolean) {}

  /** 이펙트 그리기 판: over = 화면 맨 위(보드 위), under = 날아오는 카드 뒤 */
  vfx(layer: string = 'over', box?: Box): Stage {
    let stage = this.stages.get(layer);
    if (!stage || stage.destroyed) {
      stage = layer === 'under' && this.host?.isConnected ? new Stage({ parent: this.host, low: this.low, box }) : new Stage({ z: layer === 'under' ? 237 : 300, low: this.low, box });
      if (this.cleared) stage.destroy();
      this.stages.set(layer, stage);
    }
    return stage;
  }
  /**
   * 화면 어둠(ko-sig-dim)을 지금 밝기에서 부드럽게 걷어 낸다.
   * 2026-12-23 대표님: 이펙트가 끝난 뒤에도 어둠이 6초 가까이 남아 '검은 화면이 너무 길다' → 효과가 터지면 곧 걷는다.
   */
  liftDim(after = 0, ms = 420) {
    this.later(() => {
      for (const node of this.nodes) {
        if (!node.isConnected || !node.classList.contains('ko-sig-dim') || node.dataset.lifting) continue;
        node.dataset.lifting = '1';
        const from = Number(getComputedStyle(node).opacity) || 0;
        for (const anim of node.getAnimations()) anim.cancel();
        node.style.opacity = String(from);
        if (from <= .01) { node.remove(); continue; }
        const anim = node.animate([{ opacity: from }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
        this.anims.add(anim);
        anim.finished.then(() => node.remove(), () => undefined);
      }
    }, after);
  }
  /** 더 뿌릴 게 없을 때: 남은 입자가 다 사라지면 판을 치운다 */
  closeVfx(after = 0) { window.setTimeout(() => { for (const stage of this.stages.values()) stage.close(); }, after); }

  /** 카드 뒤에 깔 층: 날아오는 카드 연출 층 맨 아래에 넣는다(없으면 보통 층). */
  under(className: string, style: Partial<Record<string, string>> = {}, html = '') {
    const s = this.spot;
    const lit = s && className === 'ko-sig-dim' ? { '--sx': `${s.left + s.width / 2}px`, '--sy': `${s.top + s.height / 2}px`, '--srx': `${s.width * 1.5}px`, '--sry': `${s.height * 1.15}px` } : null;
    const node = this.el(lit ? 'ko-sig-dim ko-sig-dim--spot' : className, lit ? { ...style, ...lit } : style, html, 0);
    if (this.host?.isConnected) { this.host.prepend(node); this.underNodes.add(node); }
    else node.style.zIndex = '236';
    return node;
  }
  /** 카드 연출이 끝나 그 층이 사라지기 직전: 카드 뒤에 깔았던 층을 화면 맨 위로 옮겨 남은 움직임(사라지기)을 마저 보인다. */
  rescue() {
    // 카드 뒤 그림은 착지하면 카드를 가리지 않게 0.3초 만에 걷어 낸다
    const under = this.stages.get('under');
    if (under) { under.moveToBody(237); under.fadeAll(300); }
    for (const node of this.underNodes) if (node.isConnected) { node.style.zIndex = '236'; fxRoot().appendChild(node); }
    this.underNodes.clear();
  }

  /** z: 296(보드 위·날아오는 카드 아래) ~ 306(카드 위) */
  el(className: string, style: Partial<Record<string, string>> = {}, html = '', z = 297) {
    const node = document.createElement('div');
    node.className = `ko-sig ${className}`;
    node.setAttribute('aria-hidden', 'true');
    node.style.zIndex = String(z);
    for (const [key, value] of Object.entries(style)) if (value !== undefined) node.style.setProperty(key.startsWith('--') ? key : key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), value);
    if (html) node.innerHTML = html;
    if (!this.cleared) fxRoot().appendChild(node);
    this.nodes.add(node);
    return node;
  }

  /** 상자 위치에 놓는다(가운데 기준 크기 w×h). */
  at(className: string, x: number, y: number, w: number, h: number, html = '', z = 297, extra: Partial<Record<string, string>> = {}) {
    return this.el(className, { left: `${x - w / 2}px`, top: `${y - h / 2}px`, width: `${w}px`, height: `${h}px`, ...extra }, html, z);
  }

  play(node: HTMLElement, frames: Keyframe[], duration: number, delay = 0, easing = 'linear', remove = true) {
    const own = this.nodes.has(node);
    let animation: Animation | undefined;
    try { animation = node.animate(frames, { duration, delay, easing, fill: 'both' }); } catch { /* 화면 표시 전용 */ }
    if (animation) {
      this.anims.add(animation);
      animation.onfinish = () => {
        this.anims.delete(animation!);
        if (!remove) return;
        // 연출이 만든 층만 지운다. 판 위의 진짜 카드를 흔들었을 때 그 칸을 통째로 지워서,
        // '파괴의 강림'으로 같은 칸에 소환된 마왕 벨모르트(강림)가 필드에서 안 보였다(2026-12-23)
        if (own) { node.remove(); this.nodes.delete(node); } else animation!.cancel();
      };
    } else if (remove && own) this.later(() => node.remove(), duration + delay);
    return node;
  }

  later(fn: () => void, ms: number) {
    if (this.cleared) return;
    const id = window.setTimeout(() => { this.timers.delete(id); if (!this.cleared) fn(); }, Math.max(0, ms));
    this.timers.add(id);
  }

  sound(url: string, volume: number, at = 0, priority = 7, pitch?: number) {
    this.later(() => audioManager.playImpactOverlay(url, volume, priority, pitch ? { pitch } : {}), at);
  }

  particles(list: FxSpec[], at = 0) {
    const k = fxDensity();
    // 품질 낮음이면 입자 수를 줄인다(큰 덩어리는 남기고 잔입자만 덜어 낸다).
    const kept = k >= 1 ? list : list.filter((p, i) => p.size0 >= 60 || i % Math.round(1 / k) === 0);
    this.later(() => sprinkleFx(kept), at);
  }

  clear() {
    if (this.cleared) return;
    this.cleared = true;
    for (const id of this.timers) window.clearTimeout(id);
    for (const a of this.anims) { try { a.cancel(); } catch { /* 이미 끝남 */ } }
    for (const node of this.nodes) node.remove();
    for (const stage of this.stages.values()) stage.destroy();
    this.timers.clear(); this.anims.clear(); this.nodes.clear();
  }
}

/** 숫자 팝(+1, +2 같은 작은 확인 숫자). 게임 자체의 숫자와 겹치지 않게 카드 위쪽에 작게. */
export function popNumber(scene: Scene, x: number, y: number, text: string, at: number, tone: 'gold' | 'violet' | 'down' = 'gold') {
  scene.later(() => {
    const node = scene.at(`ko-sig-pop ko-sig-pop--${tone}`, x, y, 80, 40, text, 306);
    scene.play(node, [
      { transform: 'translateY(6px) scale(.6)', opacity: 0 },
      { transform: 'translateY(-4px) scale(1.15)', opacity: 1, offset: .25 },
      { transform: 'translateY(-14px) scale(1)', opacity: 1, offset: .7 },
      { transform: 'translateY(-24px) scale(.95)', opacity: 0 },
    ], 620, 0, 'cubic-bezier(.2,.8,.2,1)');
  }, at);
}

/** 화면 어둡게(가장자리 쪽이 더 어둡다). */
export function dim(scene: Scene, from: number, hold: number, depth = .55, tint = '0,0,0') {
  // 날아오는 카드 '뒤'에 깐다(카드는 밝게 남는다). 입자 캔버스는 그 위라 연기·불티도 보인다.
  const node = scene.under('ko-sig-dim', { '--tint': tint });
  const total = from + hold + 420;
  scene.play(node, [
    { opacity: 0 },
    { opacity: depth, offset: Math.min(.95, (from + 260) / total) },
    { opacity: depth, offset: Math.min(.97, (from + hold) / total) },
    { opacity: 0 },
  ], total);
  return node;
}

/** 직위 도장("어둠의 기사"처럼) — 대상 카드 위에 쾅 찍히고 사라진다. */
export function rankStamp(scene: Scene, x: number, y: number, text: string, at: number, tone: 'violet' | 'crimson') {
  scene.later(() => {
    const node = scene.at(`ko-sig-rank ko-sig-rank--${tone}`, x, y, 170, 40, `<span>${text}</span>`, 306);
    scene.play(node, [
      { transform: 'scale(1.9)', opacity: 0 },
      { transform: 'scale(.94)', opacity: 1, offset: .14 },
      { transform: 'scale(1)', opacity: 1, offset: .22 },
      { transform: 'scale(1)', opacity: 1, offset: .8 },
      { transform: 'translateY(-10px) scale(1)', opacity: 0 },
    ], 1100, 0, 'cubic-bezier(.3,1.3,.5,1)');
  }, at);
}

/** 화면 전체 번쩍임(한 박자). 투명도만 움직인다. */
export function screenFlash(scene: Scene, at: number, color = '255,246,228', peak = .75, ms = 110) {
  scene.later(() => {
    const node = scene.el('ko-sig-flash', { background: `radial-gradient(ellipse 75% 55% at 50% 48%, rgb(${color}), rgba(${color},.35) 55%, rgba(${color},0) 100%)` }, '', 305);
    scene.play(node, [{ opacity: 0 }, { opacity: peak, offset: .15 }, { opacity: 0 }], ms, 0, 'ease-out');
  }, at);
}

/** 카드 자체를 한 번 '쿵' 눌렀다 튕기게(위치·크기만) */
export function punchCard(scene: Scene, node: Element | null, at: number, power = 1) {
  if (!node) return;
  scene.later(() => {
    try {
      (node as HTMLElement).animate([
        { transform: 'translateY(0) scale(1)' },
        { transform: `translateY(${4 * power}px) scale(${1 + .06 * power}, ${1 - .07 * power})`, offset: .18 },
        { transform: `translateY(${-3 * power}px) scale(${1 - .02 * power}, ${1 + .03 * power})`, offset: .45 },
        { transform: 'translateY(0) scale(1)' },
      ], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
    } catch { /* 화면 표시 전용 */ }
  }, at);
}

/** 여러 상자를 감싸는 상자 + 여유(이펙트 캔버스 크기) */
export function around(boxes: Array<Box | null | undefined>, margin: number): Box {
  const list = boxes.filter((b): b is Box => Boolean(b));
  const l = Math.min(...list.map((b) => b.left)) - margin, t = Math.min(...list.map((b) => b.top)) - margin;
  const r = Math.max(...list.map((b) => b.left + b.width)) + margin, btm = Math.max(...list.map((b) => b.top + b.height)) + margin;
  return { left: l, top: t, width: r - l, height: btm - t };
}
