import { BELMORT } from './belmort';
import { LEGENDS } from './legends';
import { LEGENDS2 } from './legends2';
import type { StashedEffects } from './gate';
import type { Box, Scene } from './kit';
import type { StyleName } from './styles';

/**
 * 레전더리 고유 연출 (2026-12-18 시작, docs/fx/signature-fx-plan.md). 카드별 내용은 belmort.ts·legends.ts.
 * 원칙(대표님): 연출의 '쾅' 순간 = 카드 효과가 실제로 터지는 순간.
 * 각 함수는 '착지 후 몇 ms 뒤에 효과가 터지는지'를 돌려준다. 그때까지 게임 자체의 파괴·숫자 연출은 기다린다.
 */

export type SigCtx = {
  scene: Scene;
  instanceId: string;
  /** 칸에 내려앉은 카드 상자 */
  slot: Box;
  /** 착지 직전 떠 있는 카드 상자(폰에서는 크게 가운데) */
  hover: Box;
  /** 지금부터 착지까지 ms */
  landing: number;
  /** 지금부터 공중에 멈춰 뜨기 시작할 때까지 ms */
  hangStart: number;
  /** 화면 아래쪽(내) 카드인지 */
  mine: boolean;
  /** 효과로 소환된 카드 → 짧은 판 */
  short: boolean;
  /** 카드가 이미 자리 잡은 뒤 결과가 와서 효과 부분만 따로 트는 중(소환 연출 시간을 기다리지 않는다) */
  late?: boolean;
  /** 등장이 아닌 때(턴 종료·콤보 등)의 효과 연출 */
  trigger?: boolean;
  effects: () => StashedEffects | null;
  rectOf: (instanceId: string) => Box | null;
  /** 이 카드 주인의 상대 필드에 있는 카드들 */
  enemyCards: () => Box[];
  goldBox: () => Box | null;
  deckBox: () => Box | null;
  /** 이 카드 주인의 손패·묘지·챔피언 */
  handBox: () => Box | null;
  graveBox: () => Box | null;
  championBox: () => Box | null;
  enemyChampionBox: () => Box | null;
  /** 상대편 손패·덱(양쪽에 닿는 효과) */
  enemyHandBox: () => Box | null;
  enemyDeckBox: () => Box | null;
  shake: (amplitude: number, x: number, y: number, at: number) => void;
};
export type SigEntrance = (ctx: SigCtx) => number;
export type SigPre = (ctx: SigCtx) => void;
export type Signature = { pre?: SigPre;
  /** 카드를 내는 순간 한 번(떠 있는 기운과 별개) */
  start?: SigPre; land?: SigPre; post: SigEntrance;
  /** 효과로 소환돼 짧은 판일 때도 떠 있는 동안(pre)을 그린다(스타킬러: 그동안 카드를 숨기고 어둠을 깐다) */
  preShort?: boolean;
  /** 등장이 아닌 때 이 카드의 효과가 터질 때(턴 종료·콤보·변신·퇴장 등). 돌려주는 값 = '쾅' 시각(ms) */
  trigger?: SigEntrance;
  /** 카드 성질(looks.ts): 떠 있을 때 기운·칸에 모이는 힘·자리 잡은 뒤 빛을 공통으로 깐다. own = '쾅'을 직접 짠 카드라 재질도 여기서 얹어야 함 */
  look?: { style: StyleName; settle: (ctx: SigCtx) => number; own?: boolean; noHover?: boolean } };

/** 카드 이름 → 고유 연출 */
export const SIGNATURES: Record<string, Signature> = {
  '마왕 벨모르트': BELMORT,
  ...LEGENDS,
  ...LEGENDS2,
};
