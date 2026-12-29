/**
 * 테스트 서버(격리된 미리보기 서버)를 운영과 똑같이 맞추는 사본 불러오기 (2026-12-19).
 * - 운영 서버의 읽기 전용 창구(GET /api/dev/mirror, 비밀값 필요)에서 게임 내용 표만 받아 테스트 DB에 그대로 덮어쓴다.
 * - 계정·보유 카드·재화·경기 기록은 받지도 쓰지도 않는다(받는 표 목록은 content-mirror.ts).
 * - 테스트 전용 선택: 비활성(DISABLED) 카드·챔피언을 미공개(DRAFT)로 바꿔 개발자 계정이 컬렉션·덱·대전에서 써 볼 수 있게 한다.
 *   운영 데이터는 바뀌지 않는다(테스트 DB 안에서만).
 */
import { readFile } from "node:fs/promises";
import { getTableColumns, sql } from "drizzle-orm";
import { MIRRORED_TABLES, NEWLY_ADDED_TABLES, schemaTables } from "../../artifacts/api-server/src/lib/content-mirror";

export type Mirror = { generatedAt: string; revision: string | null; tables: Record<string, Record<string, unknown>[]> };
type Pg = { exec(sql: string): Promise<unknown>; query(sql: string, params?: unknown[]): Promise<{ rows: any[] }> };

/** 불완전한 사본으로 예전 자료와 새 자료를 섞지 않는다. 검증은 지우기 전에 끝낸다. */
export function validateMirror(value: unknown): Mirror {
  if (!value || typeof value !== "object") throw new Error("운영 사본 형식이 올바르지 않습니다.");
  const mirror = value as Mirror;
  if (typeof mirror.generatedAt !== "string" || !Number.isFinite(Date.parse(mirror.generatedAt)) ||
      !(mirror.revision === null || typeof mirror.revision === "string") ||
      !mirror.tables || typeof mirror.tables !== "object")
    throw new Error("운영 사본의 시각·버전·표 정보를 확인할 수 없습니다.");
  for (const name of MIRRORED_TABLES) {
    if (mirror.tables[name] === undefined && NEWLY_ADDED_TABLES.has(name)) mirror.tables[name] = [];
    const rows = mirror.tables[name];
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== "object" || Array.isArray(row)))
      throw new Error(`운영 사본에 필요한 표가 없거나 올바르지 않습니다: ${name}`);
  }
  if (!mirror.tables.cards.length || !mirror.tables.champions.length)
    throw new Error("카드·챔피언이 비어 있는 사본은 테스트 환경에 적용하지 않습니다.");
  return mirror;
}

export async function loadMirror(env = process.env): Promise<Mirror | null> {
  if (env.KO_PREVIEW_MIRROR_FILE) return validateMirror(JSON.parse(await readFile(env.KO_PREVIEW_MIRROR_FILE, "utf8")));
  if (!env.KO_PREVIEW_MIRROR_URL && !env.KO_PREVIEW_MIRROR_TOKEN) return null;
  if (!env.KO_PREVIEW_MIRROR_URL || !env.KO_PREVIEW_MIRROR_TOKEN) throw new Error("운영 사본 주소와 읽기 열쇠를 함께 설정해야 합니다.");
  const response = await fetch(env.KO_PREVIEW_MIRROR_URL, { headers: { authorization: `Bearer ${env.KO_PREVIEW_MIRROR_TOKEN}` }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`운영 사본을 못 받음: ${response.status}`);
  return validateMirror(await response.json());
}

/** 사본을 테스트 DB에 덮어쓴다. 반환: 표별 행 수 */
export async function applyMirror(_pg: Pg, database: any, input: Mirror, opts: { unlockHidden: boolean }) {
  const mirror = validateMirror(input);
  const tables = schemaTables();
  const counts: Record<string, number> = {};
  // 삭제·삽입·테스트용 해제·일련번호까지 같은 연결의 한 트랜잭션으로 처리한다.
  // 중간 오류는 전부 되돌리고, 외래키 설정도 자동으로 복원된다.
  await database.transaction(async (tx: any) => {
    await tx.execute(sql`SET LOCAL session_replication_role = replica`);
    for (const name of MIRRORED_TABLES) {
      const rows = mirror.tables[name];
      const table = tables.get(name)!;
      const columns = getTableColumns(table) as Record<string, { dataType: string }>;
      const values = rows.map((row) => Object.fromEntries(Object.entries(row)
        .filter(([key]) => key in columns)
        .map(([key, value]) => [key, columns[key].dataType === "date" && typeof value === "string" ? new Date(value) : value])));
      await tx.delete(table);
      for (let i = 0; i < values.length; i += 100) await tx.insert(table).values(values.slice(i, i + 100));
      counts[name] = values.length;
    }
    if (opts.unlockHidden) {
      await tx.execute(sql`UPDATE "cards" SET status='DRAFT' WHERE status='DISABLED'`);
      await tx.execute(sql`UPDATE "champions" SET status='DRAFT' WHERE status='DISABLED'`);
    }
    // 일련번호를 넣은 값 뒤로 맞춰 테스트 중 새로 저장해도 번호가 겹치지 않게 한다.
    const seqs = await tx.execute(sql`SELECT s.relname AS seq, t.relname AS tab, a.attname AS col FROM pg_class s
      JOIN pg_depend d ON d.objid = s.oid JOIN pg_class t ON d.refobjid = t.oid JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
      WHERE s.relkind = 'S'`);
    for (const { seq, tab, col } of seqs.rows)
      if ((MIRRORED_TABLES as readonly string[]).includes(tab))
        await tx.execute(sql`SELECT setval(${JSON.stringify(seq)}::regclass, GREATEST(COALESCE((SELECT MAX(${sql.identifier(col)}) FROM ${sql.identifier(tab)}), 0), 1))`);
  });
  return counts;
}
