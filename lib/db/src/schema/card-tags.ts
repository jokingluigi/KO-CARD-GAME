import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
export const cardTagsTable = pgTable("card_tags", {
  name: text("name").primaryKey(),
  displayName: text("display_name"),
  /** 이 태그 카드의 기본 공격 무기(연출 전용). null = 정하지 않음 */
  attackWeapon: text("attack_weapon"),
  /** 태그가 여러 개일 때: 1 먼저, 0 보통, -1 나중 */
  weaponPriority: integer("weapon_priority").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
