/**
 * 테스트 서버(격리된 미리보기 서버)를 운영과 똑같이 맞추는 사본 불러오기 (2026-12-19).
 * - 운영 서버의 읽기 전용 창구(GET /api/dev/mirror, 비밀값 필요)에서 게임 내용 표만 받아 테스트 DB에 그대로 덮어쓴다.
 * - 계정·보유 카드·재화·경기 기록은 받지도 쓰지도 않는다(받는 표 목록은 content-mirror.ts).
 * - 테스트 전용 선택: 비활성(DISABLED) 카드·챔피언을 미공개(DRAFT)로 바꿔 개발자 계정이 컬렉션·덱·대전에서 써 볼 수 있게 한다.
 *   운영 데이터는 바뀌지 않는다(테스트 DB 안에서만).
 */
import { readFile } from "node:fs/promises";
import { getTableColumns } from "drizzle-orm";
import { MIRRORED_TABLES, schemaTables } from "../../artifacts/api-server/src/lib/content-mirror";

export type Mirror = { generatedAt: string; revision: string | null; tables: Record<string, Record<string, unknown>[]> };
type Pg = { exec(sql: string): Promise<unknown>; query(sql: string, params?: unknown[]): Promise<{ rows: any[] }> };

export async function loadMirror(env = process.env): Promise<Mirror | null> {
  if (env.KO_PREVIEW_MIRROR_FILE) return JSON.parse(await readFile(env.KO_PREVIEW_MIRROR_FILE, "utf8"));
  if (!env.KO_PREVIEW_MIRROR_URL || !env.KO_PREVIEW_MIRROR_TOKEN) return null;
  const response = await fetch(env.KO_PREVIEW_MIRROR_URL, { headers: { authorization: `Bearer ${env.KO_PREVIEW_MIRROR_TOKEN}` } });
  if (!response.ok) throw new Error(`운영 사본을 못 받음: ${response.status}`);
  return (await response.json()) as Mirror;
}

/** 사본을 테스트 DB에 덮어쓴다. 반환: 표별 행 수 */
export async function applyMirror(pg: Pg, database: any, mirror: Mirror, opts: { unlockHidden: boolean }) {
  const tables = schemaTables();
  const counts: Record<string, number> = {};
  await pg.exec("SET session_replication_role = replica"); // 보유 카드 등이 카드 id를 가리켜도 지우고 다시 넣을 수 있게(외래키 검사 잠시 끔)
  try {
    for (const name of MIRRORED_TABLES) {
      const rows = mirror.tables[name];
      if (!Array.isArray(rows)) continue; // 운영에 아직 없는 표는 그대로 둔다
      const table = tables.get(name)!;
      const columns = getTableColumns(table) as Record<string, { dataType: string }>;
      const values = rows.map((row) => Object.fromEntries(Object.entries(row)
        .filter(([key]) => key in columns)
        .map(([key, value]) => [key, columns[key].dataType === "date" && typeof value === "string" ? new Date(value) : value])));
      await pg.exec(`DELETE FROM "${name}"`);
      for (let i = 0; i < values.length; i += 100) await database.insert(table).values(values.slice(i, i + 100));
      counts[name] = values.length;
    }
    if (opts.unlockHidden) {
      await pg.exec(`UPDATE "cards" SET status='DRAFT' WHERE status='DISABLED'`);
      await pg.exec(`UPDATE "champions" SET status='DRAFT' WHERE status='DISABLED'`);
    }
  } finally {
    await pg.exec("SET session_replication_role = DEFAULT");
  }
  // 일련번호(자동 증가) 칸을 넣은 값 뒤로 맞춰 둔다(테스트 중 새로 저장해도 번호가 겹치지 않게)
  const seqs = await pg.query(`SELECT s.relname AS seq, t.relname AS tab, a.attname AS col FROM pg_class s
    JOIN pg_depend d ON d.objid = s.oid JOIN pg_class t ON d.refobjid = t.oid JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
    WHERE s.relkind = 'S'`);
  for (const { seq, tab, col } of seqs.rows)
    if ((MIRRORED_TABLES as readonly string[]).includes(tab))
      await pg.query(`SELECT setval('"${seq}"', GREATEST(COALESCE((SELECT MAX("${col}") FROM "${tab}"), 0), 1))`);
  return counts;
}
