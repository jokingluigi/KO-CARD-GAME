/**
 * 효과음 이름표 (2026-12-29 전면 교체).
 *
 * 게임 코드는 예전 이름(/sfx/impact-heavy.wav, vendor/kenney/…, vendor/ko-synth/…)을 그대로 부르고,
 * 여기서 새 녹음 묶음(vendor/ko-mix/*.mp3)으로 바꿔 준다. 관리자가 올린 소리 주소는 건드리지 않는다.
 * 같은 이름에 '-b', '-c' 형제가 있으면 돌아가며 틀어서 똑같은 소리가 연달아 나지 않는다.
 * 소리의 출처·라이선스(전부 CC0)는 public/vendor/ko-mix/manifest.json, 만드는 방법은 docs/audio/ko-mix 에 있다.
 */
import { MIX_VARIANTS } from './ko-mix-list';

/** 예전 이름 → 새 이름. 여기 없으면 같은 이름을 쓴다. */
const ALIAS: Record<string, string> = {
  'combat-hit-1-2': 'hit-1', 'combat-hit-3-5': 'hit-2', 'combat-hit-6-9': 'hit-3', 'combat-hit-10-plus': 'hit-4', 'combat-finisher': 'hit-finish',
  'contact-light': 'hit-1', 'contact-heavy': 'hit-3', 'contact-massive': 'hit-4',
  knife_slice: 'slice', cloth_1: 'cloth', handle_coins: 'coins',
  glass_001: 'glass-tick', click_001: 'ui-click', confirmation_001: 'ui-confirm', error_001: 'ui-error', drop_001: 'board-knock', scratch_001: 'scratch', bong_001: 'low-toll',
  impact_metal_medium_000: 'metal-hit', impact_wood_heavy_000: 'wood-hit', impact_soft_heavy_000: 'soft-hit', impact_glass_heavy_000: 'w-glass',
  impact_punch_heavy_000: 'w-fist', impact_punch_heavy_001: 'w-fist', impact_punch_medium_001: 'w-fist',
  low_frequency_explosion_000: 'boom-deep', explosion_crunch_000: 'boom-crunch', force_field_000: 'field',
};
const OURS = /^(.*?)(?:sfx|vendor\/(?:kenney\/\.\.\/)?(?:hs-mixes|ko-synth|fx-sfx|impact-mixes|ko-mix|kenney\/\w+))\/([\w-]+)\.(?:wav|mp3|ogg)(?:[?#].*)?$/;

/** 이 소리로 틀 수 있는 파일들(형제 포함). 우리 소리가 아니면 받은 주소 그대로. */
export function soundVariants(url: string): string[] {
  const found = OURS.exec(url);
  if (!found || (found[1] && !found[1].endsWith('/'))) return [url];
  const name = ALIAS[found[2]!] ?? found[2]!, count = MIX_VARIANTS[name];
  if (!count) return [url];
  return Array.from({ length: count }, (_, i) => `${found[1]}vendor/ko-mix/${name}${i ? `-${'bcdef'[i - 1]}` : ''}.mp3`);
}
export function externalSound(url: string) { return soundVariants(url)[0]!; }

const last = new Map<string, string>();
/** 형제 가운데 방금 튼 것을 뺀 하나. ready 를 주면 이미 받아 둔 것부터 고른다. */
export function pickSound(url: string, ready?: (file: string) => boolean) {
  const all = soundVariants(url);
  if (all.length === 1) return all[0]!;
  const usable = ready ? all.filter(ready) : all, pool = usable.length ? usable : all;
  const fresh = pool.filter((file) => file !== last.get(all[0]!)), from = fresh.length ? fresh : pool;
  const file = from[Math.floor(Math.random() * from.length)]!;
  last.set(all[0]!, file);
  return file;
}
