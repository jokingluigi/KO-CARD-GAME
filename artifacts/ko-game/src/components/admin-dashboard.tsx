import { useEffect, useMemo, useState } from "react";
import { type AdminPageId } from "@/lib/admin-navigation";
import { agoText, itemPath, itemSummary, loadAdminItems, missingOf, MISSING_LABEL, readOpened, type AdminItem, type MissingKind } from "@/lib/admin-items";
import { adminFetch, STATUS_KO, statusTone, Thumb } from "./admin-kit";
import "./admin-dashboard.css";

type Day = { day: string; matches: number; players: number; online: number; ai: number; draft: number };
type Overview = { today: string; days: Day[]; users: { total: number; today: number; week: number }; playingNow: number };

const n = (value: number) => value.toLocaleString("ko-KR");
const weekday = (day: string) => "일월화수목금토"[new Date(`${day}T00:00:00+09:00`).getDay()] ?? "";

/** 관리 홈: 오늘 게임이 어떤지, 무엇을 손봐야 하는지, 바로 하던 일을 이어서 하기. */
export function AdminDashboard({ go, goPath }: { go: (id: AdminPageId) => void; goPath: (path: string) => void }) {
  const [items, setItems] = useState<AdminItem[] | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [server, setServer] = useState<{ enabled?: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"recent" | "drafts">("recent");
  useEffect(() => {
    let alive = true;
    loadAdminItems(true).then((all) => { if (alive) setItems(all); }).catch(() => { if (alive) setFailed(true); });
    adminFetch<Overview>("/usage-statistics/overview").then((v) => { if (alive && Array.isArray(v.days)) setOverview(v); }).catch(() => {});
    adminFetch<{ enabled?: boolean }>("/server-maintenance").then((v) => { if (alive) setServer(v); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const open = (item: Pick<AdminItem, "kind" | "id">) => goPath(itemPath(item.kind, item.id));
  const newest = (a: AdminItem, b: AdminItem) => Date.parse(b.updatedAt ?? "") - Date.parse(a.updatedAt ?? "");
  const recent = useMemo(() => (items ?? []).filter((i) => i.updatedAt).sort(newest).slice(0, 12), [items]);
  const drafts = useMemo(() => (items ?? []).filter((i) => i.status === "DRAFT").sort(newest), [items]);
  const opened = useMemo(() => readOpened().map((x) => items?.find((i) => i.kind === x.kind && i.id === x.id)).filter((x): x is AdminItem => !!x).slice(0, 4), [items]);
  /** 게임에 나오고 있는데 무언가 빠진 것만 알린다. */
  const missing = useMemo(() => {
    const groups = new Map<MissingKind, AdminItem[]>();
    for (const item of items ?? []) if (item.kind === "card" && item.status === "PUBLISHED") for (const kind of missingOf(item)) groups.set(kind, [...(groups.get(kind) ?? []), item]);
    for (const item of items ?? []) if (item.kind === "champion" && item.status === "PUBLISHED" && !item.imageUrl) groups.set("image", [...(groups.get("image") ?? []), item]);
    return [...groups.entries()];
  }, [items]);
  const today = overview?.days.at(-1), yesterday = overview?.days.at(-2);
  const most = Math.max(1, ...(overview?.days.map((d) => d.matches) ?? []));
  const count = (kind: "card" | "champion", status: string) => (items ?? []).filter((i) => i.kind === kind && i.status === status).length;
  const shown = tab === "recent" ? recent : drafts;

  const tile = (item: AdminItem) => (
    <button key={item.kind + item.id} type="button" className="ad-item" onClick={() => open(item)}>
      <Thumb src={item.imageUrl} />
      <span><b>{item.name || "(이름 없음)"}</b><small>{itemSummary(item)}</small><small className="ad-ago">{agoText(item.updatedAt)}</small></span>
      <em className="ak-badge" data-tone={statusTone(item.status)}>{STATUS_KO[item.status] ?? item.status}</em>
    </button>
  );

  return (
    <div className="ad">
      {server?.enabled && <button type="button" className="ad-alert" onClick={() => go("system")}>지금 서버 점검 중이에요. 게이머는 게임을 할 수 없어요. <b>점검 끄러 가기 →</b></button>}

      <section className="ad-quick" aria-label="바로 하기">
        <button type="button" onClick={() => goPath("/admin/cards?new=WRESTLER")}><b>+ 새 선수</b><small>카드 만들기</small></button>
        <button type="button" onClick={() => goPath("/admin/cards?new=TECHNIQUE")}><b>+ 새 기술</b><small>카드 만들기</small></button>
        <button type="button" onClick={() => goPath("/admin/cards?view=table")}><b>능력치 표</b><small>여러 장 한 번에 고치기</small></button>
        <button type="button" onClick={() => go("notices")}><b>공지 쓰기</b><small>메인 화면 공지</small></button>
        <button type="button" onClick={() => go("users")}><b>유저에게 주기</b><small>크레딧 · 카드팩</small></button>
        <button type="button" data-testid="button-admin-battlefield" onClick={() => goPath("/ai-match?mode=battlefield")}><b>전장 테스트</b><small>AI와 한 판</small></button>
      </section>

      <div className="ad-columns">
        <section className="ad-box" aria-label="오늘 게임">
          <header><h2>오늘 게임</h2><button type="button" onClick={() => go("statistics")}>통계 자세히 →</button></header>
          <div className="ad-numbers">
            <div><small>경기</small><b>{today ? n(today.matches) : "—"}</b><small>{yesterday ? `어제 ${n(yesterday.matches)}` : " "}</small></div>
            <div><small>플레이한 사람</small><b>{today ? n(today.players) : "—"}</b><small>{yesterday ? `어제 ${n(yesterday.players)}` : " "}</small></div>
            <div><small>새로 가입</small><b>{overview ? n(overview.users.today) : "—"}</b><small>{overview ? `7일 ${n(overview.users.week)} · 전체 ${n(overview.users.total)}` : " "}</small></div>
            <div><small>지금 온라인 대전</small><b>{overview ? n(overview.playingNow) : "—"}</b><small>진행 중인 판</small></div>
          </div>
          {overview && <div className="ad-bars" role="img" aria-label={`최근 7일 경기 수: ${overview.days.map((d) => `${d.day} ${d.matches}판`).join(", ")}`}>
            {overview.days.map((d) => <div key={d.day} data-today={d.day === overview.today || undefined} title={`${d.day} · ${n(d.matches)}판 (온라인 ${d.online} · AI ${d.ai} · 드래프트 ${d.draft})`}><small>{n(d.matches)}</small><i style={{ height: `${Math.max(3, Math.round(d.matches / most * 100))}%` }} /><span>{weekday(d.day)}</span></div>)}
          </div>}
        </section>

        <section className="ad-box" aria-label="손봐야 할 것">
          <header><h2>손봐야 할 것</h2></header>
          {!items && !failed && <p className="ad-empty">살펴보는 중…</p>}
          {failed && <p className="ad-empty">카드 목록을 불러오지 못했어요. 새로고침해 주세요.</p>}
          {items && !missing.length && <p className="ad-empty">공개된 카드와 챔피언에 빠진 것이 없어요.</p>}
          {missing.map(([kind, list]) => (
            <div key={kind} className="ad-todo">
              <p><b>{MISSING_LABEL[kind]}</b> {list.length}개 <small>게임에 나오고 있어요</small></p>
              <div>{list.slice(0, 8).map((item) => <button key={item.kind + item.id} type="button" onClick={() => open(item)}>{item.name || "(이름 없음)"}</button>)}{list.length > 8 && <button type="button" onClick={() => goPath(`/admin/cards?missing=${kind}`)}>모두 보기 ({list.length})</button>}</div>
            </div>
          ))}
          <dl className="ad-counts">
            <div><dt>카드</dt><dd>공개 {count("card", "PUBLISHED")} · 미공개 {count("card", "DRAFT")} · 비활성 {count("card", "DISABLED")}</dd></div>
            <div><dt>챔피언</dt><dd>공개 {count("champion", "PUBLISHED")} · 미공개 {count("champion", "DRAFT")} · 비활성 {count("champion", "DISABLED")}</dd></div>
          </dl>
        </section>
      </div>

      {opened.length > 0 && <section aria-label="하던 것 이어서"><div className="ad-head"><h2>하던 것 이어서</h2></div><div className="ad-items">{opened.map(tile)}</div></section>}

      <section aria-label="카드와 챔피언">
        <div className="ad-head">
          <div className="ak-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "recent"} onClick={() => setTab("recent")}>최근에 고친 것</button>
            <button type="button" role="tab" aria-selected={tab === "drafts"} onClick={() => setTab("drafts")}>아직 미공개 {items ? drafts.length : ""}</button>
          </div>
        </div>
        <div className="ad-items">{shown.map(tile)}</div>
        {items && !shown.length && <p className="ad-empty">없어요.</p>}
      </section>
    </div>
  );
}
