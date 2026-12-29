import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { ADMIN_GROUPS, searchAdminPages, type AdminPageId } from "@/lib/admin-navigation";
import { itemSummary, loadAdminItems, openAdminItem, rankItems, readOpened, type AdminItem } from "@/lib/admin-items";
import { STATUS_KO, statusTone, Thumb } from "./admin-kit";

type Row = { key: string; group: string; title: string; sub: string; thumb?: string | null; status?: string; run: () => void };

/** 찾기 창: 카드·챔피언 이름, 화면 이름, 유저를 한 칸에서 찾아 바로 연다. Ctrl+K 로도 열린다. */
export function AdminFinder({ page, onClose, go, goPath }: { page: AdminPageId | undefined; onClose: () => void; go: (id: AdminPageId) => void; goPath: (path: string) => void }) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<AdminItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const returnTo = useRef(document.activeElement as HTMLElement | null);
  useEffect(() => {
    let alive = true;
    loadAdminItems().then((all) => { if (alive) setItems(all); }).catch(() => { if (alive) setFailed(true); });
    input.current?.focus();
    const back = returnTo.current;
    return () => { alive = false; back?.focus?.({ preventScroll: true }); };
  }, []);

  const rows = useMemo<Row[]>(() => {
    const done = (work: () => void) => () => { onClose(); work(); };
    const ofItem = (item: AdminItem, group: string): Row => ({
      key: item.kind + item.id, group, title: item.name || "(이름 없음)", sub: itemSummary(item), thumb: item.imageUrl, status: item.status,
      run: done(() => openAdminItem(item.kind, item.id, page, goPath)),
    });
    const q = query.trim();
    if (!q) {
      const opened = readOpened().map((x) => items?.find((i) => i.kind === x.kind && i.id === x.id)).filter((x): x is AdminItem => !!x).slice(0, 6);
      return [
        ...opened.map((item) => ofItem(item, "최근에 연 것")),
        ...([["새 선수 카드 만들기", "비활성으로 만들어져서 게임에는 안 보여요", "/admin/cards?new=WRESTLER"], ["새 기술 카드 만들기", "비활성으로 만들어져서 게임에는 안 보여요", "/admin/cards?new=TECHNIQUE"], ["공지 쓰기", "메인 화면 공지", "/admin/notices"], ["유저에게 크레딧·카드팩 주기", "유저 · 지급", "/admin/users"], ["서버 점검 켜고 끄기", "서버 점검 · 관리자", "/admin/system"]] as const)
          .map(([title, sub, path]) => ({ key: path, group: "자주 하는 일", title, sub, run: done(() => goPath(path)) })),
      ];
    }
    const cards = rankItems((items ?? []).filter((i) => i.kind === "card"), q, 9);
    const champions = rankItems((items ?? []).filter((i) => i.kind === "champion"), q, 4);
    const named = [...champions, ...cards].filter((x) => x.by === "name"), written = [...champions, ...cards].filter((x) => x.by === "text");
    return [
      ...named.map((x) => ofItem(x.item, "카드 · 챔피언")),
      ...searchAdminPages(q).slice(0, 6).map((p) => ({ key: p.id, group: "화면", title: p.label, sub: ADMIN_GROUPS.find((g) => g.id === p.group)?.label ?? "", run: done(() => go(p.id)) })),
      ...written.slice(0, 5).map((x) => ofItem(x.item, "글에 이 말이 들어 있는 것")),
      { key: "user", group: "유저", title: `"${q}" 유저 찾기`, sub: "닉네임이나 이메일", run: done(() => goPath(`/admin/users?q=${encodeURIComponent(q)}`)) },
    ];
  }, [query, items, page, go, goPath, onClose]);
  useEffect(() => { setAt(0); }, [query]);
  useEffect(() => { list.current?.querySelector<HTMLElement>("[data-at]")?.scrollIntoView({ block: "nearest" }); }, [at, rows]);

  let lastGroup = "";
  return (
    <div className="as-finder" role="dialog" aria-modal="true" aria-label="찾기" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); }
        else if (e.key === "ArrowDown") { e.preventDefault(); setAt((n) => Math.min(rows.length - 1, n + 1)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setAt((n) => Math.max(0, n - 1)); }
        else if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); rows[at]?.run(); }
        else if (e.key === "Tab") { e.preventDefault(); input.current?.focus(); }
      }}>
      <div className="as-finder__box">
        <div className="as-finder__bar">
          <Search size={18} aria-hidden="true" />
          <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="카드 · 챔피언 · 화면 · 유저 이름" aria-label="찾기" autoComplete="off" enterKeyHint="go" />
          <button type="button" onClick={onClose} aria-label="닫기"><X size={18} /></button>
        </div>
        <div className="as-finder__list" ref={list}>
          {rows.map((row, i) => {
            const head = row.group !== lastGroup ? row.group : null; lastGroup = row.group;
            return (
              <div key={row.group + row.key}>
                {head && <p>{head}</p>}
                <button type="button" tabIndex={-1} data-at={i === at || undefined} onMouseMove={() => setAt(i)} onClick={row.run}>
                  {row.thumb !== undefined && <Thumb src={row.thumb} />}
                  <span><b>{row.title}</b><small>{row.sub}</small></span>
                  {row.status && <em className="ak-badge" data-tone={statusTone(row.status)}>{STATUS_KO[row.status] ?? row.status}</em>}
                  {i === at && <CornerDownLeft size={15} aria-hidden="true" />}
                </button>
              </div>
            );
          })}
          {!items && !failed && <p>카드를 불러오는 중…</p>}
          {failed && <p>카드 목록을 불러오지 못했어요. 화면 이름은 찾을 수 있어요.</p>}
        </div>
      </div>
    </div>
  );
}
