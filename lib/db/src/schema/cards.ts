import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const cardsTable = pgTable("cards", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  cardType: text("card_type").notNull(),
  cost: integer("cost").notNull(),
  attack: integer("attack").notNull(),
  health: integer("health").notNull(),
  text: text("text").notNull(),
  lore: text("lore").notNull().default(""),
  rarity: text("rarity").notNull().default("NORMAL"),
  isStarterGrant: boolean("is_starter_grant").notNull().default(false),
  keywords: text("keywords")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),
  tags: text("tags")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),
  isToken: boolean("is_token").notNull().default(false),
  isChampionToken: boolean("is_champion_token").notNull().default(false),
  effectId: text("effect_id"),
  effectConfig: jsonb("effect_config")
    .$type<Record<string, unknown>>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  imageAssetId: text("image_asset_id"),
  imageUrl: text("image_url"),
  imageDisplayMode: text("image_display_mode").notNull().default("COVER"),
  imageScale: real("image_scale").notNull().default(1),
  imagePositionX: real("image_position_x").notNull().default(50),
  imagePositionY: real("image_position_y").notNull().default(50),
  entranceAudioAssetId: text("entrance_audio_asset_id"),
  entranceAudioUrl: text("entrance_audio_url"),
  entranceAudioVolume: integer("entrance_audio_volume").notNull().default(100),
  entranceAudioEnabled: boolean("entrance_audio_enabled").notNull().default(false),
  summonLine: text("summon_line"),
  retireLine: text("retire_line"),
  /** 공격할 때 하는 말 */
  attackLine: text("attack_line"),
  /** 안 씀(2026-12-29 파괴 대사 삭제). 운영 표를 건드리지 않으려고 칸만 남겨 둔다 */
  destroyLine: text("destroy_line"),
  /** 공격 무기(연출 전용). null = 자동 */
  attackWeapon: text("attack_weapon"),
  status: text("status").notNull().default("DRAFT"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type CardRecord = typeof cardsTable.$inferSelect;
export type NewCardRecord = typeof cardsTable.$inferInsert;

export const cardSkinDefinitionsTable = pgTable("card_skin_definitions", {
  id: text("id").primaryKey(),
  cardDefinitionId: text("card_definition_id").notNull().references(() => cardsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  imageAssetId: text("image_asset_id"),
  imageUrl: text("image_url"),
  imageDisplayMode: text("image_display_mode").notNull().default("COVER"),
  imageScale: real("image_scale").notNull().default(1),
  imagePositionX: real("image_position_x").notNull().default(50),
  imagePositionY: real("image_position_y").notNull().default(50),
  status: text("status").notNull().default("DRAFT"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CardSkinDefinitionRecord = typeof cardSkinDefinitionsTable.$inferSelect;
export type NewCardSkinDefinitionRecord = typeof cardSkinDefinitionsTable.$inferInsert;
