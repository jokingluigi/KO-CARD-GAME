import type { PalName } from './gpu';
import { rand, type Scene } from './kit';
import { Stage, type SheetKey } from './vfx';

/**
 * 원래 연출에 얹는 아주 가벼운 마감(2026-12-26). 모양·색은 그 카드 그림에서 그대로 따온다 — 새 모양을 더하지 않는다.
 *  ① 터지는 순간 그 색 빛이 판에 은은히 번짐  ② 가는 불티가 조금 더 튐
 */
const TONES: Record<string, PalName> = { blood: 'blood', crimson: 'crimson', ember: 'ember', gold: 'gold', green: 'green', mint: 'mint', neon: 'neon', pale: 'pale', steel: 'steel', violet: 'violet', cyan: 'cyan', ice: 'ice', rainbow: 'gold' };
/** 그 카드가 쓰는 그림들에서 대표 색을 고른다(불티 → 번쩍임 → 나머지 순) */
export function toneOf(sheets: readonly SheetKey[]): PalName {
  const pick = (heads: string[]) => sheets.find((s) => heads.some((h) => s.startsWith(h)) && TONES[s.slice(s.lastIndexOf('-') + 1)]);
  const s = pick(['spark-', 'twinkle-']) ?? pick(['flare-', 'swing-', 'fire-', 'ring-', 'orb-']) ?? sheets.find((k) => TONES[k.slice(k.lastIndexOf('-') + 1)]);
  return s ? TONES[s.slice(s.lastIndexOf('-') + 1)] : 'pale';
}
export function finish(stage: Stage, scene: Scene, tone: PalName, x: number, y: number, V: number, k: number, quiet = false) {
  stage.spawn({ gl: 'light', pal: tone, x, y, size: V * 3 * k, life: 520, alpha: quiet ? .2 : .34, fadeIn: .03, fadeOut: .2 });
  // 큰 한 방에는 만화 집중선이 아주 잠깐(0.2초) 꽂힌다. 가운데(카드)는 비워 가리지 않는다
  if (!quiet && k >= 1) { const R = Math.hypot(window.innerWidth, window.innerHeight) * 1.05; stage.spawn({ gl: 'focus', pal: tone, x, y, size: R, gh: 1, life: 230, p: [V * .95 / (R / 2), .92, 0, 0], fadeIn: .001, fadeOut: .55 }); }
  const n = Math.round((quiet ? 7 : 18) * (scene.low ? .4 : 1));
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.283), v = rand(.2, .85) * V / 100;
    stage.spawn({ dot: 0, pal: tone, x, y, size: rand(5, 10), vx: Math.cos(a) * v, vy: Math.sin(a) * v - .06, ay: .001, drag: .003, stretch: 2.2, life: rand(380, 800), alpha: .9, fadeIn: .01, fadeOut: .5 });
  }
}

/** 일반 공격 타격: 원래의 별 번쩍임·고리는 그대로 두고(impact-burst.css) 주황 빛 번짐과 가는 불티만 더한다 */
export function combatFinish(x: number, y: number, travel: number, size: number, power: 1 | 2 | 3 | 4, low: boolean) {
  const stage = new Stage({ layer: 'hit', z: 226, box: { left: x, top: y, width: 1, height: 1 } });
  stage.spawn({ gl: 'light', pal: 'ember', x, y, size: size * (.9 + power * .15), life: 260 + power * 40, alpha: .4, fadeIn: .01, fadeOut: .15 });
  const n = Math.round((5 + power * 5) * (low ? .4 : 1));
  for (let i = 0; i < n; i++) {
    const a = Math.random() < .7 ? travel + rand(-1.1, 1.1) : rand(0, 6.283), v = rand(.25, 1) * (.6 + power * .12) * size / 220;
    stage.spawn({ dot: 0, pal: i % 3 ? 'ember' : 'gold', x, y, size: rand(6, 11), vx: Math.cos(a) * v, vy: Math.sin(a) * v - .05, ay: .0013, drag: .003, stretch: 2.4, life: rand(240, 480), alpha: .95, fadeIn: .01, fadeOut: .5 });
  }
  stage.close();
  return () => stage.destroy();
}
