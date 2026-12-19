import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./src/schema";

/** 운영 연결 문자열을 개발용으로 실수로 넘겨도 사용하지 않는다. 오류에 비밀값을 넣지 않는다. */
export function localPreviewDatabaseUrl(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("테스트 PostgreSQL 주소 형식을 확인해 주세요."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      !/^\/ko_preview_[a-z0-9_]+$/.test(url.pathname) || url.search || url.hash)
    throw new Error("테스트 DB는 로컬 주소와 ko_preview_로 시작하는 별도 DB만 허용합니다.");
  return value;
}

/** 로컬 개발은 운영과 같은 node-postgres 드라이버와 PostgreSQL을 사용한다. */
export async function openPreviewPostgres(value: string) {
  const pool = new Pool({ connectionString: localPreviewDatabaseUrl(value), connectionTimeoutMillis: 10_000 });
  try {
    const client = await pool.connect();
    try {
      const exists = (await client.query("SELECT to_regclass('public.ko_preview_metadata') AS marker, to_regclass('public.cards') AS cards")).rows[0];
      if (!exists.marker) {
        if (exists.cards) throw new Error("테스트 전용 표식이 없는 기존 DB는 덮어쓰지 않습니다.");
        await client.query("BEGIN");
        try {
          await client.query("CREATE TABLE ko_preview_metadata (key text PRIMARY KEY, value jsonb NOT NULL)");
          await client.query(await readFile(resolve("scripts/sprite-preview/schema.sql"), "utf8"));
          for (const file of ["0053_cosmetics.sql", "0033_server_maintenance.sql"])
            await client.query(await readFile(resolve("lib/db/migrations", file), "utf8"));
          await client.query("COMMIT");
        } catch (error) { await client.query("ROLLBACK"); throw error; }
      }
    } finally { client.release(); }
    return {
      database: drizzle(pool, { schema }),
      pg: {
        exec: async (query: string) => pool.query(query),
        query: async (query: string, params?: unknown[]) => pool.query(query, params),
        close: () => pool.end(),
      },
    };
  } catch (error) { await pool.end(); throw error; }
}
