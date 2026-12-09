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

/** 날아가는 시간(ms). 투사체를 쓰지 않는 경우 0. */
export function missileTravelMs(cue: MissileCue, reduced = false): number {
  if (reduced || cue.quiet || cue.kind !== 'DAMAGE' || cue.combat || cue.selfDamage) return 0;
  if ((cue.value ?? 0) <= 0 || cue.sourceLeft === undefined || cue.sourceTop === undefined) return 0;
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

