/**
 * 공격 무기 종류 (화면 연출 전용 — 데미지·규칙과 무관).
 * 관리자 저장 검사(api-server)와 전투 연출(ko-game)이 같은 목록을 쓴다. 새 무기를 만들면 여기에 이름을 더한다.
 */
export const ATTACK_WEAPONS = [
  'blade', 'great', 'scythe', 'dagger', 'moon', 'claw', 'clawRed', 'neon', 'bite', 'chain', 'string',
  'spear', 'arrow', 'gun', 'cannon', 'beam', 'sling',
  'fist', 'smash', 'kick', 'wind', 'hammer', 'forge', 'shield', 'sweep',
  'fire', 'crimson', 'firework', 'ice', 'crystal', 'thunder', 'dark', 'feather', 'plume', 'blood', 'poison', 'nature', 'soul', 'holy', 'ink', 'water',
  'card', 'coin', 'page', 'gear', 'orb', 'tomato', 'star', 'heart', 'glass',
] as const;
export type AttackWeapon = (typeof ATTACK_WEAPONS)[number];
const KNOWN = new Set<string>(ATTACK_WEAPONS);
export const isAttackWeapon = (value: unknown): value is AttackWeapon => typeof value === 'string' && KNOWN.has(value);

/** 태그의 기본 무기. priority: 태그가 여러 개인 카드에서 1 = 먼저, 0 = 보통, -1 = 나중 */
export type TagWeapon = { weapon: AttackWeapon; priority: -1 | 0 | 1 };
export const isWeaponPriority = (value: unknown): value is TagWeapon['priority'] => value === -1 || value === 0 || value === 1;
