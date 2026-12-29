/**
 * 테스트 서버를 운영과 똑같이 맞추는 "콘텐츠 사본" 범위 (2026-12-19 대표님: 테스트 서버도 운영서버랑 완전히 똑같이).
 * - MIRRORED: 게임 내용(카드·챔피언·전장·AI 덱·팩·상점·보상 설정·꾸미기 아이템 정의 등). 운영 그대로 복사한다.
 * - EXCLUDED: 사람마다 다른 기록(계정·세션·보유 카드·덱·재화·거래·경기·통계·감사 기록)과 폐기된 Tower. 절대 복사하지 않는다.
 * 새 표가 생기면 아래 둘 중 하나에 넣어야 검사(content-mirror.test.ts)가 통과한다.
 */
import * as schema from "@workspace/db/schema";
import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";

export const MIRRORED_TABLES = [
  "cards", "card_skin_definitions", "card_tags", "line_voices", "voice_requests", "card_frame_definitions",
  "champions", "champion_intro_interactions",
  "ai_decks", "ai_deck_cosmetics", "bosses", "battlefield_settings",
  "cosmetic_items", "game_media", "notices",
  "pack_definitions", "shop_listings", "shop_decks",
  "prism_economy_settings", "champion_prism_economy_settings",
  "reward_settings", "daily_quest_definitions", "attendance_reward_definitions",
  "quest_seasons", "quest_platform_settings", "draft_settings",
] as const;

/** 새로 생긴 표: 운영에 아직 배포되지 않은 동안에는 사본에 없다. 그때만 빈 표로 본다(다른 표가 빠지면 여전히 멈춘다). */
export const NEWLY_ADDED_TABLES: ReadonlySet<string> = new Set(["line_voices", "voice_requests"]);

export const EXCLUDED_TABLES = [
  // 계정·세션·개인 기록
  "users", "sessions", "password_reset_tokens", "player_journals",
  // 보유·덱·꾸미기 장착
  "user_card_collections", "user_champion_collections", "user_card_skin_collections", "user_pack_inventory",
  "user_cosmetics", "user_equipped_cosmetics", "decks",
  // 재화·거래·보상 지급 기록
  "currency_transactions", "prism_transactions", "champion_prism_transactions", "reward_grants",
  "pack_opening_claims", "shop_deck_purchases", "attendance_claims",
  "daily_quest_assignments", "daily_quest_progress_events", "quest_progress_outbox",
  // 경기·진행 기록
  "online_matches", "ai_quest_matches", "draft_sessions", "draft_participants", "boss_clears",
  // 감사·요청·통계
  "cosmetic_audit", "quest_admin_audit", "mechanic_requests",
  "usage_card_daily", "usage_card_matches", "usage_card_users_daily", "usage_champion_daily", "usage_champion_users_daily",
  "usage_collection", "usage_collection_failures", "usage_daily_totals", "usage_excluded_accounts", "usage_participations",
  "usage_processed_sources", "usage_source_rls_baseline",
  // 폐기된 Tower 모드(복원 금지)
  "tower_boss_clears", "tower_boss_receipts", "tower_characters", "tower_metadata", "tower_presets", "tower_relics",
  "tower_runs", "tower_scenes", "tower_seasons", "tower_settings", "tower_starters", "tower_unlocks", "tower_versions",
  // 예전 예제 표
  "posts",
] as const;

/** 표 이름 → drizzle 표 (스키마에 있는 모든 표) */
export function schemaTables(): Map<string, PgTable> {
  const out = new Map<string, PgTable>();
  for (const value of Object.values(schema)) if (is(value, PgTable)) out.set(getTableName(value), value);
  return out;
}

export function mirroredTables(): [string, PgTable][] {
  const all = schemaTables();
  return MIRRORED_TABLES.map((name) => {
    const table = all.get(name);
    if (!table) throw new Error(`콘텐츠 사본 표가 스키마에 없음: ${name}`);
    return [name, table];
  });
}
