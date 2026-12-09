import { launchFx } from './fx-particles';
import { audioManager } from '../audio/audio-manager';
import { panAt } from './battle-juice';
import { missilePath, missileSize, missileVariant, type MissileCue } from './effect-missile-model';
export { missileTravelMs } from './effect-missile-model';

/**
 * 효과 투사체 (하스스톤식): 카드·챔피언 효과가 데미지·회복·강화·약화를 줄 때
 * 준 쪽에서 맞는 쪽으로 날아가고, 닿는 순간 터진다. 그림은 Kenney Particle Pack(CC0).
 * 화면 표시 전용 — 경기 결과에는 아무 영향이 없다.
 */
export function spawnEffectMissile(cue: MissileCue, travel: number): void {
  if (travel <= 0 || cue.sourceLeft === undefined || cue.sourceTop === undefined) return;
  const variant = missileVariant(cue.kind) ?? 'DAMAGE';
  const { mid } = missilePath(cue.sourceLeft, cue.sourceTop, cue.left, cue.top);
  const power = variant === 'DAMAGE' ? missileSize(cue.value ?? 1) / 22 : 1;
  launchFx(variant, cue.sourceLeft, cue.sourceTop, cue.left, cue.top, mid.x, mid.y, travel, power);
  playLaunchSound(variant, cue.sourceLeft);
}

// 날아가는 소리: 데미지=불꽃 휘익, 회복·강화=가벼운 마법 바람, 약화=낮은 그림자 바람 (CC0 원본 가공, vendor/fx-sfx)
const LAUNCH: Record<string, { file: string; volume: number }> = {
  DAMAGE: { file: 'fire-launch.mp3', volume: 46 },
  HEAL: { file: 'magic-launch.mp3', volume: 34 },
  BUFF: { file: 'magic-launch.mp3', volume: 30 },
  DEBUFF: { file: 'shadow-launch.mp3', volume: 36 },
};
let lastLaunchSound = 0;
function playLaunchSound(variant: string, x: number) {
  const now = Date.now();
  if (now - lastLaunchSound < 90) return; // 광역에서 소리가 겹쳐 뭉개지지 않게
  lastLaunchSound = now;
  const sound = LAUNCH[variant];
  if (!sound) return;
  try { audioManager.playImpactOverlay(`${import.meta.env.BASE_URL}vendor/fx-sfx/${sound.file}`, sound.volume, 3, { pan: panAt(x) }); } catch { /* sound only */ }
}
