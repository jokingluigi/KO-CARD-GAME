import { sql } from "drizzle-orm";

/** 관리 홈의 '오늘 게임' 숫자. 읽기만 하고, 이미 모아 둔 경기 기록(색인 있는 표)만 센다. */
export type OverviewDay = { day: string; matches: number; players: number; online: number; ai: number; draft: number };
export type AdminOverview = {
  today: string;
  days: OverviewDay[];
  users: { total: number; today: number; week: number };
  playingNow: number;
};
type Read = (query: ReturnType<typeof sql>) => Promise<Array<Record<string, unknown>>>;

const seoulDay = (at: Date) => new Date(at.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

/** 경기가 없던 날도 0으로 채워 최근 7일을 이어 준다. */
export function fillDays(rows: ReadonlyArray<Record<string, unknown>>, now: Date, length = 7): OverviewDay[] {
  const found = new Map(rows.map((row) => [String(row.day), row]));
  return Array.from({ length }, (_, i) => {
    const day = seoulDay(new Date(now.getTime() - (length - 1 - i) * 86_400_000)), row = found.get(day) ?? {};
    const n = (key: string) => Number(row[key] ?? 0) || 0;
    return { day, matches: n("matches"), players: n("players"), online: n("online"), ai: n("ai"), draft: n("draft") };
  });
}

export async function readAdminOverview(read: Read, now = new Date()): Promise<AdminOverview> {
  const days = fillDays([], now), first = days[0]!.day, last = days.at(-1)!.day;
  const start = `${first}T00:00:00+09:00`, today = `${last}T00:00:00+09:00`, week = start;
  const [matches, [users], [playing]] = await Promise.all([
    read(sql`SELECT (ended_at AT TIME ZONE 'Asia/Seoul')::date::text AS day,COUNT(DISTINCT source_key)::int AS matches,COUNT(DISTINCT subject_key)::int AS players,COUNT(DISTINCT source_key) FILTER(WHERE source_key LIKE 'ai:%')::int AS ai,COUNT(DISTINCT source_key) FILTER(WHERE source_key LIKE 'draft:%')::int AS draft,COUNT(DISTINCT source_key) FILTER(WHERE source_key NOT LIKE 'ai:%' AND source_key NOT LIKE 'draft:%')::int AS online FROM usage_participations WHERE day>=(${start}::timestamptz AT TIME ZONE 'UTC')::date AND ended_at>=${start}::timestamptz GROUP BY 1`),
    read(sql`SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE created_at>=${today}::timestamptz)::int AS today,COUNT(*) FILTER(WHERE created_at>=${week}::timestamptz)::int AS week FROM users WHERE role='USER'`),
    read(sql`SELECT COUNT(*)::int AS n FROM online_matches WHERE status='ACTIVE' AND updated_at>=${new Date(now.getTime() - 10 * 60_000).toISOString()}::timestamptz`),
  ]);
  return {
    today: last, days: fillDays(matches, now),
    users: { total: Number(users?.total ?? 0), today: Number(users?.today ?? 0), week: Number(users?.week ?? 0) },
    playingNow: Number(playing?.n ?? 0),
  };
}
