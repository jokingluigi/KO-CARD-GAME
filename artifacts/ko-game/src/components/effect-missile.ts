import { readCombatPreferences } from './combat-preferences';
import './effect-missile.css';
import { missilePath, missileSize, missileVariant, type MissileCue } from './effect-missile-model';
export { missileTravelMs } from './effect-missile-model';

/**
 * 효과 데미지 투사체 (하스스톤식): 카드·챔피언 효과로 데미지가 들어갈 때,
 * 데미지를 준 쪽에서 맞는 쪽으로 주황빛 불꽃 덩어리가 날아가고, 닿는 순간 기존 타격 연출이 터진다.
 * 화면 표시 전용 — 경기 결과에는 아무 영향이 없다.
 */

export function spawnEffectMissile(cue: MissileCue, travel: number): void {
  if (typeof document === 'undefined' || travel <= 0 || document.hidden) return;
  const prefs = readCombatPreferences();
  if (prefs.reducedMotion) return;
  const sx = cue.sourceLeft!, sy = cue.sourceTop!, tx = cue.left, ty = cue.top;
  const variant = missileVariant(cue.kind) ?? 'DAMAGE';
  const size = variant === 'DAMAGE' ? missileSize(cue.value ?? 1) : variant === 'DEBUFF' ? 14 : 16;
  const { mid } = missilePath(sx, sy, tx, ty);
  const el = document.createElement('div');
  el.className = 'ko-missile';
  el.setAttribute('aria-hidden', 'true');
  el.dataset.quality = prefs.quality;
  el.dataset.variant = variant;
  el.style.setProperty('--missile-size', `${size}px`);
  const core = document.createElement('span');
  core.className = 'ko-missile__core';
  el.appendChild(core);
  document.body.appendChild(el);
  const at = (x: number, y: number, scale: number, rotate: number) =>
    `translate(${x - size / 2}px, ${y - size / 2}px) rotate(${rotate}deg) scale(${scale})`;
  // 곡선을 따라 여러 점으로 나눠 부드럽게 날아가게 한다(진행 방향으로 꼬리가 향함).
  const cx = 2 * mid.x - (sx + tx) / 2, cy = 2 * mid.y - (sy + ty) / 2;
  const point = (t: number) => ({ x: (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * tx, y: (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ty });
  const heading = (t: number) => Math.atan2(2 * (1 - t) * (cy - sy) + 2 * t * (ty - cy), 2 * (1 - t) * (cx - sx) + 2 * t * (tx - cx)) * 180 / Math.PI;
  const steps = [0, 0.08, 0.3, 0.55, 0.8, 1];
  try {
    const animation = el.animate(steps.map((t, i) => {
      const at2 = point(t);
      return { transform: at(at2.x, at2.y, i === 0 ? 0.4 : i === steps.length - 1 ? 0.9 : 1, heading(Math.min(t, 0.99))), opacity: i === 0 ? 0 : 1, offset: t };
    }), { duration: travel, easing: 'cubic-bezier(.45,.05,.75,.6)', fill: 'forwards' });
    animation.onfinish = () => el.remove();
  } catch { /* visual only */ }
  // 꼬리 불티: 낮은 품질에선 생략
  if (prefs.quality !== 'LOW') {
    const sparks = prefs.quality === 'HIGH' ? 7 : 4;
    for (let i = 1; i <= sparks; i++) {
      const t = i / (sparks + 1);
      const { x, y } = point(t); // 투사체가 지나는 곡선 위에 불티
      const ember = document.createElement('i');
      ember.className = 'ko-missile__ember';
      ember.dataset.variant = variant;
      ember.setAttribute('aria-hidden', 'true');
      ember.style.left = `${x}px`;
      ember.style.top = `${y}px`;
      ember.style.animationDelay = `${Math.round(travel * t)}ms`;
      document.body.appendChild(ember);
      window.setTimeout(() => ember.remove(), travel + 700);
    }
  }
  window.setTimeout(() => el.remove(), travel + 400);
}
