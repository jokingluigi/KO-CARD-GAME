import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./logger";

/**
 * 2026-12-27 대표님 명시 요청("텍스트 너가 고치고 배포해"): '엄청난 현상수배서' 한 장의 효과 글만
 * '덱 맨 위에 올려 놓습니다' → '덱에 섞어 넣습니다'로 바꾼다. 효과는 글을 보고 정해지므로 함께 섞어 넣기로 바뀐다.
 *
 * 딱 한 번만 적용된다: 카드 id · 버전 14 · 옛 글이 모두 같을 때만 바뀌고, 바뀌면 버전이 15가 되어 다시는 맞지 않는다.
 * (버전은 늘기만 하므로, 나중에 관리자가 글을 어떻게 고쳐도 서버가 되돌리지 않는다.)
 */
export const WANTED_NOTICE_FIX = {
  id: "5db68144-fc58-448d-805f-b061af932783",
  version: 14,
  from: "퇴장:상대 필드의 모든 선수 카드에게 '수배'를 걸고, 상대 덱 맨 위에 '스타 킬러'를 올려 놓습니다.",
  to: "퇴장:상대 필드의 모든 선수 카드에게 '수배'를 걸고, 상대 덱에 '스타 킬러'를 섞어 넣습니다.",
} as const;

export async function applyWantedNoticeText(database: Pick<typeof db, "execute"> = db): Promise<void> {
  const fix = WANTED_NOTICE_FIX;
  try {
    const result = await database.execute(sql`UPDATE "cards" SET "text" = ${fix.to}, "version" = "version" + 1, "updated_at" = now() WHERE "id" = ${fix.id} AND "version" = ${fix.version} AND "text" = ${fix.from}`);
    if ((result as { rowCount?: number | null }).rowCount) logger.info({ cardId: fix.id }, "Applied one-time wanted notice text fix");
  } catch (error) {
    // 글 하나 때문에 서버가 못 켜지는 일은 없게 한다
    logger.error({ err: error, cardId: fix.id }, "Wanted notice text fix failed");
  }
}
