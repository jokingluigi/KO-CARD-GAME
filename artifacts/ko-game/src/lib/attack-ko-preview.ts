/**
 * 타격감 4차 17: 공격할 선수를 고르면, '이번 공격으로 확실히 쓰러뜨릴 수 있는' 상대 선수에 K.O. 표시를 띄운다.
 * 확실한 경우만: 공격력 ≥ 체력+아머 이고, 회피·무적·방어처럼 결과를 바꿀 수 있는 키워드가 없을 때.
 * (표시용일 뿐 게임 규칙에는 쓰지 않는다. 애매하면 표시하지 않는다.)
 */
export type KoPreviewCard = { instanceId: string; currentAttack: number; currentHealth: number; armor?: number; keywords: readonly string[] };

const UNCERTAIN = new Set(['DODGE', 'IMMUNE', 'DEFENSE', 'ARMOR', 'REGEN']);

export function attackKoIds(attacker: KoPreviewCard | null | undefined, targets: readonly KoPreviewCard[], legal: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  if (!attacker || !Number.isFinite(attacker.currentAttack) || attacker.currentAttack <= 0) return out;
  for (const t of targets) {
    if (!legal.has(t.instanceId)) continue;
    if (t.keywords.some((k) => UNCERTAIN.has(k))) continue;
    if (attacker.currentAttack >= t.currentHealth + Math.max(0, t.armor ?? 0)) out.add(t.instanceId);
  }
  return out;
}
