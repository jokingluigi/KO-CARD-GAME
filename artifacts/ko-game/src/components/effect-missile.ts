import { launchFx } from './fx-particles';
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
}
