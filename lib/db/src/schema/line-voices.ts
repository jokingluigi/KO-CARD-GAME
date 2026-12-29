import { integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
/** 대사 목소리(더빙). 대사 한 줄에 소리 파일 하나. 카드·챔피언 표와 따로 둔다. */
export const lineVoicesTable = pgTable("line_voices", {
  /** CARD (챔피언은 나중에 같은 표를 쓴다) */
  ownerKind: text("owner_kind").notNull(),
  ownerId: text("owner_id").notNull(),
  /** 어느 대사 칸인지 (summonLine, attackLine, retireLine, hitSound·hitSound2·hitSound3=피격음 3개까지) */
  slot: text("slot").notNull(),
  /** 목소리를 정할 때의 대사 글. 나중에 대사를 고치면 옛 목소리가 나오지 않게 비교한다 */
  lineText: text("line_text").notNull(),
  /** 빈 글 = 이 대사는 소리 끄기 */
  audioAssetId: text("audio_asset_id").notNull(),
  volume: integer("volume").notNull().default(100),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.ownerKind, table.ownerId, table.slot] })]);
export type LineVoice = typeof lineVoicesTable.$inferSelect;
/** 목소리 요청사항: 관리자가 "이런 목소리로" 라고 적어 두는 글. 줄이 없으면 요청 없음. 게임에는 보내지 않는다. */
export const voiceRequestsTable = pgTable("voice_requests", {
  ownerKind: text("owner_kind").notNull(),
  ownerId: text("owner_id").notNull(),
  note: text("note").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.ownerKind, table.ownerId] })]);
