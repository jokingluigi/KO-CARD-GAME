/** 효과 데미지 투사체의 계산(시간·크기·경로). 화면 표시 전용. */
export type MissileCue = {
  kind: string;
  combat?: boolean;
  selfDamage?: boolean;
  quiet?: boolean;
  value?: number;
  left: number;
  top: number;
  sourceLeft?: number;
  sourceTop?: number;
};

/** 날아가는 것의 종류: 데미지=주황 불꽃, 회복=연한 빛, 강화=호박색 구슬, 약화·상태=보랏빛 줄기 */
export type MissileVariant = 'DAMAGE' | 'HEAL' | 'BUFF' | 'DEBUFF';
export function missileVariant(kind: string): MissileVariant | null {
  if (kind === 'DAMAGE') return 'DAMAGE';
  if (kind === 'HEAL') return 'HEAL';
  if (kind === 'BUFF' || kind === 'MAX_HEALTH') return 'BUFF';
  if (kind === 'DEBUFF' || kind === 'SILENCE') return 'DEBUFF';
  return null;
}

/** 날아가는 시간(ms). 투사체를 쓰지 않는 경우 0. */
export function missileTravelMs(cue: MissileCue, reduced = false): number {
  const variant = missileVariant(cue.kind);
  if (reduced || cue.quiet || !variant || cue.combat || cue.selfDamage) return 0;
  if (variant === 'DAMAGE' && (cue.value ?? 0) <= 0) return 0;
  if (cue.sourceLeft === undefined || cue.sourceTop === undefined) return 0;
  const distance = Math.hypot(cue.left - cue.sourceLeft, cue.top - cue.sourceTop);
  if (!Number.isFinite(distance) || distance < 48) return 0;
  return Math.round(Math.max(220, Math.min(460, 150 + distance * 0.42)));
}

/** 데미지가 클수록 불꽃이 조금 더 크다 (1 → 18px, 10+ → 34px). */
export function missileSize(damage: number): number {
  return Math.round(Math.max(18, Math.min(34, 16 + damage * 1.8)));
}

/** 살짝 휘어 날아가는 경로: 출발 → (가운데에서 옆으로 비킨 점) → 도착. */
export function missilePath(sx: number, sy: number, tx: number, ty: number, bend = 0.18) {
  const dx = tx - sx, dy = ty - sy;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length, ny = dx / length;
  const lift = Math.min(90, length * bend) * (dx >= 0 ? -1 : 1);
  return { mid: { x: sx + dx / 2 + nx * lift, y: sy + dy / 2 + ny * lift }, angle: Math.atan2(dy, dx) * 180 / Math.PI };
}


/**
 * 광역 물결: 같은 출처에서 같은 순간 여러 장을 맞히면, 출처에서 가까운 카드부터 조금씩 늦게(장당 0.07초, 최대 0.35초).
 * 반환값은 cue id → 늦출 시간(ms).
 */
export function waveDelays(cues: Array<MissileCue & { id: string; group?: string; sourceCardInstanceId?: string }>): Map<string, number> {
  const delays = new Map<string, number>();
  const groups = new Map<string, typeof cues>();
  for (const cue of cues) {
    if (!missileVariant(cue.kind) || cue.combat || !cue.sourceCardInstanceId || cue.sourceLeft === undefined) continue;
    const key = `${cue.group ?? ''}|${cue.sourceCardInstanceId}|${cue.kind}`;
    groups.set(key, [...(groups.get(key) ?? []), cue]);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) =>
      Math.hypot(a.left - a.sourceLeft!, a.top - a.sourceTop!) - Math.hypot(b.left - b.sourceLeft!, b.top - b.sourceTop!) || a.left - b.left);
    sorted.forEach((cue, index) => delays.set(cue.id, Math.min(350, index * 70)));
  }
  return delays;
}
