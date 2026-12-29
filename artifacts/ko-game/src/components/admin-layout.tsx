import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "wouter";
import {
  Coins,
  FlaskConical,
  Image,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Shield,
  Star,
  Swords,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  ADMIN_GROUPS,
  ADMIN_PAGES,
  ADMIN_MENU_PAGES,
  adminPageForPath,
  validAdminPageIds,
  type AdminPageId,
} from "@/lib/admin-navigation";
import {
  AdminDirtyContext,
  confirmDiscardAdminDraft,
} from "./admin-editor-sections";
import { AdminConfirmHost } from "./admin-confirm";
import { installAdminFileDrop } from "./admin-file-drop";
import { AdminFinder } from "./admin-finder";
import "./admin-kit.css";
import "./admin-shell.css";

const icons = { LayoutDashboard, Layers, Swords, Coins, Image, Users };
/** 폰 아래쪽 메뉴: 가장 자주 쓰는 네 화면. 나머지는 '전체'에서 고른다. */
const BOTTOM: ReadonlyArray<readonly [AdminPageId, string, typeof Layers]> = [
  ["dashboard", "홈", LayoutDashboard],
  ["cards", "카드", Layers],
  ["champions", "챔피언", Shield],
  ["users", "유저", UserRound],
];
function stored(key: string) {
  try {
    return validAdminPageIds(JSON.parse(localStorage.getItem(key) || "[]"));
  } catch {
    return [];
  }
}
export function AdminLayout({
  children,
  onLogout,
}: {
  children: (
    go: (id: AdminPageId) => void,
    page: ReturnType<typeof adminPageForPath>,
    displayPath: string,
    goPath: (path:string)=>void,
  ) => ReactNode;
  onLogout: () => void;
}) {
  const [location, navigate] = useLocation();
  const [displayLocation, setDisplayLocation] = useState(location);
  const current = adminPageForPath(displayLocation);
  const [menuOpen, setMenuOpen] = useState(false),
    [finding, setFinding] = useState(false),
    [favorites, setFavorites] = useState(() => stored("ko-admin-favorites"));
  const [maintenance, setMaintenance] = useState<boolean | null>(null),
    [statusFailed, setStatusFailed] = useState(false);
  const [dirty, setDirty] = useState<Record<string, boolean>>({}),
    dirtyRef = useRef(false),
    lastPath = useRef(location),
    historyIndex = useRef(history.state?.koAdminIndex ?? 0);
  dirtyRef.current = Object.values(dirty).some(Boolean);
  const register = useCallback(
    (id: string, value: boolean) =>
      setDirty((old) => (old[id] === value ? old : { ...old, [id]: value })),
    [],
  );
  useEffect(() => {
    if (!dirtyRef.current) setDisplayLocation(location);
  }, [location, dirty]);
  const goPath = useCallback(
    async (path:string) => {
      if (path === location) return;
      if (!(await confirmDiscardAdminDraft(dirtyRef.current))) return;
      setDirty({});
      setMenuOpen(false);
      setFinding(false);
      historyIndex.current++;
      navigate(path, { state: { koAdminIndex: historyIndex.current } });
    },
    [location, navigate],
  );
  const go = useCallback((id:AdminPageId)=>{const page=ADMIN_PAGES.find(p=>p.id===id);if(page)goPath(page.path);},[goPath]);
  useEffect(() => { const before = document.title; return () => { document.title = before; }; }, []);
  useEffect(() => {
    if (!current) return;
    lastPath.current = displayLocation;
    document.title = current.id === "dashboard" ? "KO 게임 관리" : `${current.label} · KO 게임 관리`;
    window.scrollTo(0, 0);
  }, [displayLocation, current?.id]);
  // Drag a file onto any upload field in the admin screens (and over open editors) to upload it.
  useEffect(() => installAdminFileDrop(document.body), []);
  useEffect(() => {
    history.replaceState(
      { ...history.state, koAdminIndex: history.state?.koAdminIndex ?? 0 },
      "",
    );
    const before = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const pop = (e: PopStateEvent) => {
      const next = e.state?.koAdminIndex;
      // Guard before the router unmounts the editor; restoring history keeps its draft.
      if (dirtyRef.current && next === historyIndex.current) return;
      if (dirtyRef.current) {
        // The browser has already moved; put it back first, then ask with the shared dialog.
        e.stopImmediatePropagation();
        const target = typeof next === "number" ? next : null;
        if (target !== null) history.go(historyIndex.current - target);
        else
          history.replaceState(
            { ...history.state, koAdminIndex: historyIndex.current },
            "",
            lastPath.current,
          );
        void confirmDiscardAdminDraft(true).then((ok) => {
          if (!ok) return;
          setDirty({});
          dirtyRef.current = false;
          if (target !== null) history.go(target - historyIndex.current);
          else history.back();
        });
        return;
      }
      setDirty({});
      if (typeof next === "number") historyIndex.current = next;
      setMenuOpen(false);
    };
    window.addEventListener("beforeunload", before);
    window.addEventListener("popstate", pop, true);
    return () => {
      window.removeEventListener("beforeunload", before);
      window.removeEventListener("popstate", pop, true);
    };
  }, [navigate]);
  useEffect(() => {
    if (!menuOpen) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = overflow; };
  }, [menuOpen]);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      fetch(
        `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/admin/server-maintenance`,
        { credentials: "include" },
      )
        .then(async (r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .then((s) => {
          if (alive) {
            setMaintenance(Boolean(s.enabled));
            setStatusFailed(false);
          }
        })
        .catch(() => {
          if (alive) setStatusFailed(true);
        });
    };
    refresh();
    window.addEventListener("ko-admin-maintenance-changed", refresh);
    return () => {
      alive = false;
      window.removeEventListener("ko-admin-maintenance-changed", refresh);
    };
  }, []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setMenuOpen(false);
      setFinding((v) => !v);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const closeFinder = useCallback(() => setFinding(false), []);
  function favorite(id: AdminPageId) {
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id].slice(-10);
    setFavorites(next);
    try { localStorage.setItem("ko-admin-favorites", JSON.stringify(next)); } catch {}
  }
  const serverText = statusFailed ? "서버 확인 실패" : maintenance === null ? "서버 확인 중" : maintenance ? "점검 중" : "서버 정상";
  const serverTone = statusFailed ? "bad" : maintenance === null ? "wait" : maintenance ? "warn" : "ok";
  const pageLink = (p: (typeof ADMIN_MENU_PAGES)[number], extra?: ReactNode) => (
    <a
      href={p.path}
      key={p.id}
      aria-current={current?.id === p.id ? "page" : undefined}
      onClick={(e) => {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (current?.id === p.id) { setMenuOpen(false); return; }
        go(p.id);
      }}
    >
      {p.label}{extra}
    </a>
  );
  const testGame = async () => { if (await confirmDiscardAdminDraft(dirtyRef.current)) navigate("/?source=admin"); };
  const leave = async () => { if (await confirmDiscardAdminDraft(dirtyRef.current)) onLogout(); };
  const favoritePages = favorites.map((id) => ADMIN_MENU_PAGES.find((p) => p.id === id)).filter((p): p is (typeof ADMIN_MENU_PAGES)[number] => !!p);
  return (
    <AdminDirtyContext.Provider value={{ register }}>
      <AdminConfirmHost />
      <div className="ko-admin">
        <a className="as-skip" href="#admin-content">본문으로 이동</a>
        <aside className="as-side" aria-label="관리 메뉴">
          <button type="button" className="as-brand" onClick={() => go("dashboard")}><b>KO</b><span>게임 관리</span></button>
          <nav>
            {favoritePages.length > 0 && <section><h2>즐겨찾기</h2>{favoritePages.map((p) => pageLink(p))}</section>}
            {ADMIN_GROUPS.map((g) => {
              const Icon = icons[g.icon], pages = ADMIN_MENU_PAGES.filter((p) => p.group === g.id);
              return (
                <section key={g.id} data-single={pages.length === 1 || undefined}>
                  {pages.length > 1 && <h2><Icon size={13} aria-hidden="true" />{g.label}</h2>}
                  {pages.map((p) => pageLink(p))}
                </section>
              );
            })}
          </nav>
        </aside>
        <div className="as-main">
          <header className="as-top">
            <div className="as-title">
              <h1>{current?.label ?? "없는 화면이에요"}</h1>
              {current && !("hidden" in current && current.hidden) && (
                <button type="button" className="as-star" aria-label="즐겨찾기" aria-pressed={favorites.includes(current.id)} title="왼쪽 메뉴 맨 위에 두기" onClick={() => favorite(current.id)}>
                  <Star size={15} fill={favorites.includes(current.id) ? "currentColor" : "none"} />
                </button>
              )}
              <p>{current?.description ?? "메뉴에서 화면을 골라 주세요."}</p>
            </div>
            {dirtyRef.current && <span className="as-dirty" role="status">저장 안 된 내용이 있어요</span>}
            <button type="button" className="as-find" onClick={() => setFinding(true)} aria-label="카드·챔피언·화면 찾기">
              <Search size={16} /><span>카드 · 챔피언 · 화면 찾기</span><kbd aria-hidden="true">Ctrl K</kbd>
            </button>
            <button type="button" className="as-top-btn" onClick={() => void testGame()} title="관리자 테스트 게임을 열어요" aria-label="테스트 게임">
              <FlaskConical size={16} /><span>테스트 게임</span>
            </button>
            <button type="button" className="as-server" data-tone={serverTone} onClick={() => go("system")} title="서버 점검 화면으로" aria-label={serverText}>
              <i /><span>{serverText}</span>
            </button>
            <button type="button" className="as-top-btn as-logout" onClick={() => void leave()} title="로그아웃" aria-label="로그아웃"><LogOut size={16} /></button>
          </header>
          <main id="admin-content" className="admin-content" data-page={current?.id}>
            {children(go, current, displayLocation, goPath)}
          </main>
        </div>
        <nav className="as-bottom" aria-label="자주 쓰는 화면">
          {BOTTOM.map(([id, label, Icon]) => (
            <button type="button" key={id} aria-current={!menuOpen && current?.id === id ? "page" : undefined} onClick={() => { setMenuOpen(false); if (current?.id !== id) go(id); else window.dispatchEvent(new CustomEvent("ko-admin-home-list")); }}>
              <Icon size={20} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
          <button type="button" aria-expanded={menuOpen} aria-current={menuOpen || !BOTTOM.some(([id]) => id === current?.id) ? "page" : undefined} onClick={() => setMenuOpen((v) => !v)}>
            {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}<span>전체</span>
          </button>
        </nav>
        {menuOpen && (
          <div className="as-sheet" role="dialog" aria-modal="true" aria-label="전체 메뉴">
            <button type="button" className="as-sheet__find" onClick={() => { setMenuOpen(false); setFinding(true); }}><Search size={17} />카드 · 챔피언 · 화면 · 유저 찾기</button>
            {ADMIN_GROUPS.filter((g) => g.id !== "home").map((g) => {
              const Icon = icons[g.icon];
              return (
                <section key={g.id}>
                  <h2><Icon size={15} aria-hidden="true" />{g.label}</h2>
                  <div>{ADMIN_MENU_PAGES.filter((p) => p.group === g.id).map((p) => pageLink(p, <small>{p.description}</small>))}</div>
                </section>
              );
            })}
            <div className="as-sheet__end">
              <button type="button" onClick={() => void testGame()}><FlaskConical size={17} />테스트 게임</button>
              <button type="button" onClick={() => void leave()}><LogOut size={17} />로그아웃</button>
            </div>
          </div>
        )}
        {finding && <AdminFinder page={current?.id} onClose={closeFinder} go={go} goPath={goPath} />}
      </div>
    </AdminDirtyContext.Provider>
  );
}
