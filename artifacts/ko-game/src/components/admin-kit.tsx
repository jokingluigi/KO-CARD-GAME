import { useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AdminDirtyContext } from "./admin-editor-sections";
import { sizedImage } from "../lib/sized-image";
import "./admin-kit.css";

/**
 * 관리 화면 공통 틀 — every admin screen uses the same pieces so they look and behave the same:
 * a list on the left (on a phone: the list first, then the editor with a "← 목록" button),
 * an editor on the right, plain Korean labels, and one save-status line at the top of the editor.
 */

export const adminApi = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/admin`;

export class AdminApiError extends Error {
  constructor(message: string, readonly status: number, readonly body: Record<string, unknown>) { super(message); }
}

/** fetch + JSON + a Korean error message. 401/403 call onUnauthorized. */
export async function adminFetch<T = unknown>(path: string, init?: RequestInit & { json?: unknown }, onUnauthorized?: () => void): Promise<T> {
  const { json, ...rest } = init ?? {};
  const response = await fetch(path.startsWith("http") || path.startsWith("/api") ? path : adminApi + path, {
    ...rest,
    credentials: "include",
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (response.status === 401) onUnauthorized?.();
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const extra = Array.isArray(body.validationErrors) ? body.validationErrors : Array.isArray(body.referenceErrors) ? body.referenceErrors : Array.isArray(body.errors) ? body.errors : [];
    const message = [typeof body.message === "string" ? body.message : "요청을 처리하지 못했어요.", ...extra.map(String)].join(" ");
    throw new AdminApiError(message, response.status, body);
  }
  return body as T;
}

export function errorText(error: unknown, fallback = "처리하지 못했어요.") {
  return error instanceof Error && error.message ? error.message : fallback;
}

export type SaveState = { kind: "idle" | "dirty" | "saving" | "saved" | "error"; message?: string; /** Offered on errors: try the same save again. */ retry?: () => void };

export function SaveLine({ state, idle = "고치면 바로 저장돼요" }: { state: SaveState; idle?: string }) {
  const text = state.kind === "saving" ? state.message ?? "저장 중…"
    : state.kind === "saved" ? `✓ ${state.message ?? "저장됨"}`
    : state.kind === "error" ? `⚠ ${state.message ?? "저장하지 못했어요"}`
    : state.kind === "dirty" ? state.message ?? "입력 중… (Ctrl+S로 바로 저장)"
    : state.message ?? idle;
  return (
    <div className="ak-save" data-kind={state.kind} role="status" aria-live="polite">
      {text}
      {state.kind === "error" && state.retry && <button type="button" className="ak-save-retry" onClick={state.retry}>다시 저장</button>}
    </div>
  );
}

/**
 * Saves `value` by itself a moment after the last change. `key` identifies the record (changing it
 * resets without saving). Returns the save state plus `flush()` to save right away.
 */
export function useAutosave<T>(key: string | null, value: T | null, save: (value: T) => Promise<string | void>, delay = 900) {
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const last = useRef<string | null>(null);
  const lastKey = useRef<string | null>(null);
  const timer = useRef<number | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  const pending = useRef<T | null>(null);
  /** The value whose save failed, kept so "다시 저장" / Ctrl+S can try it again. */
  const failed = useRef<T | null>(null);
  const serialized = value === null ? null : JSON.stringify(value);
  const latestValue = useRef(serialized);
  latestValue.current = serialized;
  const requestGeneration = useRef(0);

  const run = useCallback(async () => {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    const next = pending.current ?? failed.current;
    if (next === null) return;
    pending.current = null;
    const snapshot = JSON.stringify(next);
    const generation = ++requestGeneration.current;
    const recordKey = lastKey.current;
    setState({ kind: "saving" });
    try {
      const label = await saveRef.current(next);
      if (generation !== requestGeneration.current || recordKey !== lastKey.current) return;
      last.current = snapshot;
      failed.current = null;
      setState(latestValue.current === snapshot
        ? { kind: "saved", message: label || "저장됨" }
        : { kind: "dirty" });
    } catch (error) {
      if (generation !== requestGeneration.current || recordKey !== lastKey.current) return;
      failed.current = next;
      setState({ kind: "error", message: errorText(error, "저장하지 못했어요. 값을 확인해 주세요."), retry: () => void run() });
    }
  }, []);

  useEffect(() => {
    if (key !== lastKey.current) {
      if (timer.current) void run();
      requestGeneration.current++;
      lastKey.current = key; last.current = serialized; pending.current = null; failed.current = null;
      setState({ kind: "idle" });
      return;
    }
    if (serialized === null || serialized === last.current) return;
    if (last.current === null) { last.current = serialized; return; } // first load is the baseline
    pending.current = value;
    failed.current = null;
    setState({ kind: "dirty" });
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void run(), delay);
  }, [key, serialized]);
  useEffect(() => () => { if (timer.current) { window.clearTimeout(timer.current); void run(); } }, [run]);

  // Moving to another admin screen saves what is waiting (above); only a failed save is worth a warning.
  const { register } = useContext(AdminDirtyContext);
  const guardId = useId();
  const failedNow = state.kind === "error" && failed.current !== null;
  useEffect(() => { register(guardId, failedNow); return () => register(guardId, false); }, [failedNow, guardId, register]);
  // Closing the tab cannot wait for a save, so warn while anything is unsaved.
  const unsaved = state.kind === "dirty" || state.kind === "saving" || failedNow;
  useEffect(() => {
    if (!unsaved) return;
    const before = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [unsaved]);
  // Ctrl+S / ⌘S saves right away instead of opening the browser's "save page".
  useEffect(() => {
    if (key === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "s" || e.defaultPrevented) return;
      if (document.querySelector("[data-admin-workbench]")) return; // the full editor handles its own Ctrl+S
      e.preventDefault();
      if (pending.current !== null || failed.current !== null) void run();
      else setState((s) => (s.kind === "idle" || s.kind === "saved" ? { kind: "saved", message: "이미 저장돼 있어요" } : s));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [key, run]);
  return { state, setState, flush: run, markSaved: (v: T) => {
    const snapshot = JSON.stringify(v);
    last.current = snapshot;
    failed.current = null;
    // A successful external save must not dismiss a newer edit waiting to save.
    if (pending.current !== null && JSON.stringify(pending.current) !== snapshot) {
      setState({ kind: "dirty" });
      return;
    }
    requestGeneration.current++;
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    pending.current = null;
    setState({ kind: "saved" });
  } };
}

/**
 * Save guards for editors that run their own save logic: Ctrl+S saves now, a failed save or an
 * unanswered "효과가 달라져요" question warns before leaving the screen, and closing the tab warns
 * while anything is unsaved.
 */
export function useAdminSaveGuards(kind: string, saveNow: () => void, active = true) {
  const { register } = useContext(AdminDirtyContext);
  const id = useId();
  const saveRef = useRef(saveNow); saveRef.current = saveNow;
  const blocking = active && (kind === "error" || kind === "check");
  useEffect(() => { register(id, blocking); return () => register(id, false); }, [blocking, id, register]);
  const unsaved = active && kind !== "idle" && kind !== "saved";
  useEffect(() => {
    if (!unsaved) return;
    const before = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [unsaved]);
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "s" || e.defaultPrevented) return;
      if (document.querySelector("[data-admin-workbench]")) return;
      e.preventDefault(); saveRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

/** List search used by every admin list: ignores spaces and letter case, matches any of the given texts. */
export function matchesSearch(query: string, ...texts: Array<string | null | undefined>) {
  const q = query.replace(/\s+/g, "").toLowerCase();
  if (!q) return true;
  return texts.some((t) => (t ?? "").replace(/\s+/g, "").toLowerCase().includes(q));
}

export function Split({ list, editor, editing, className }: { list: ReactNode; editor: ReactNode; editing: boolean; className?: string }) {
  return <div className={`ak-split ${className ?? ""}`} data-editing={editing || undefined}>{list}{editor}</div>;
}

export function ListPane({ children, actions, search, onSearch, placeholder = "이름으로 찾기", filters, count }: {
  children: ReactNode; actions?: ReactNode; search?: string; onSearch?: (value: string) => void; placeholder?: string; filters?: ReactNode; count?: string;
}) {
  // 편집을 열면 고른 줄이 목록에서 보이는 자리로 옮겨 준다
  const list = useRef<HTMLUListElement>(null);
  const shownRow = useRef<Element | null>(null);
  useEffect(() => {
    const box = list.current, row = box?.querySelector<HTMLElement>("[aria-current]")?.closest("li") ?? null;
    if (row === shownRow.current) return; // 같은 것을 고치는 동안에는 직접 옮긴 자리를 건드리지 않는다
    shownRow.current = row;
    if (!box || !row || box.scrollHeight <= box.clientHeight + 4) return;
    const at = row.offsetTop - box.offsetTop;
    if (at < box.scrollTop || at + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = at - box.clientHeight / 2 + row.offsetHeight / 2;
  });
  return (
    <aside className="ak-list">
      {actions && <div className="ak-list-actions">{actions}</div>}
      {onSearch && <input className="ak-search" value={search ?? ""} placeholder={placeholder} onChange={(e) => onSearch(e.target.value)} />}
      {filters && <div className="ak-chips">{filters}</div>}
      {count && <p className="ak-count">{count}</p>}
      <ul ref={list}>{children}</ul>
    </aside>
  );
}

/** 화면 가까이 온 그림만 받는다. 브라우저의 lazy는 수천 px 앞까지 미리 받아서, 카드 수백 장 목록에서는 서버가 그림을 줄이느라 저장까지 밀렸다. */
const waiting = new WeakMap<Element, () => void>();
let watcher: IntersectionObserver | null = null;
function whenNear(element: Element, show: () => void) {
  if (typeof IntersectionObserver === "undefined") { show(); return () => {}; }
  watcher ??= new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) { waiting.get(entry.target)?.(); waiting.delete(entry.target); watcher?.unobserve(entry.target); }
  }, { rootMargin: "160px" });
  waiting.set(element, show);
  watcher.observe(element);
  return () => { waiting.delete(element); watcher?.unobserve(element); };
}
/** 목록에 쓰는 작은 그림. 작은 크기로 줄인 그림을, 화면에 보일 때만 받는다. */
export function Thumb({ src }: { src?: string | null }) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const picture = useRef<HTMLImageElement>(null);
  useEffect(() => (!near && src && box.current ? whenNear(box.current, () => setNear(true)) : undefined), [near, src]);
  // 목록이 사라지면 아직 받는 중인 그림은 그만 받는다(저장 요청이 그림 뒤에 줄 서지 않게)
  useEffect(() => { const img = picture.current; return () => { if (img && !img.complete) img.src = ""; }; }, [near, src]);
  return <span className="ak-thumb" ref={box}>{near && src && <img ref={picture} src={sizedImage(src, 120)} alt="" decoding="async" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />}</span>;
}

export function ListRow({ selected, onClick, title, sub, badge, tone, thumb }: {
  selected?: boolean; onClick: () => void; title: ReactNode; sub?: ReactNode; badge?: ReactNode; tone?: "on" | "off" | "warn" | "danger"; thumb?: string | null;
}) {
  return (
    <li>
      <button type="button" aria-current={selected || undefined} onClick={onClick}>
        {thumb !== undefined && <Thumb src={thumb} />}
        <span className="ak-row-main"><b>{title}</b>{sub && <small>{sub}</small>}</span>
        {badge && <span className="ak-badge" data-tone={tone}>{badge}</span>}
      </button>
    </li>
  );
}

export function EditorPane({ children, onBack, status, right, empty }: { children?: ReactNode; onBack?: () => void; status?: ReactNode; right?: ReactNode; empty?: ReactNode }) {
  return (
    <section className="ak-edit">
      {children ? <>
        <header className="ak-head">
          {onBack && <button type="button" className="ak-back" onClick={onBack}>← 목록</button>}
          <div className="ak-head-status">{status}</div>
          {right && <div className="ak-head-right">{right}</div>}
        </header>
        <div className="ak-body">{children}</div>
      </> : <div className="ak-empty">{empty ?? "왼쪽 목록에서 고르거나 새로 만들어 보세요."}</div>}
    </section>
  );
}

export function Panel({ title, hint, children, right }: { title?: ReactNode; hint?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="ak-panel">
      {(title || right) && <header><h3>{title}</h3>{right}</header>}
      {hint && <p className="ak-hint">{hint}</p>}
      <div className="ak-panel-body">{children}</div>
    </section>
  );
}

export function Field({ label, hint, children, wide }: { label: ReactNode; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  return <label className="ak-field" data-wide={wide || undefined}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Grid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  return <div className="ak-grid" data-cols={cols}>{children}</div>;
}

export function NumberInput({ value, onChange, min = 0, max = 1_000_000, step = 1, suffix, ariaLabel }: { value: number | null | undefined; onChange: (value: number) => void; min?: number; max?: number; step?: number; suffix?: string; ariaLabel?: string }) {
  const n = Number(value ?? 0);
  const set = (next: number) => onChange(Math.max(min, Math.min(max, Math.round(next / step) * step)));
  return (
    <div className="ak-number">
      <button type="button" aria-label="줄이기" onClick={() => set(n - step)}>−</button>
      <input aria-label={ariaLabel} inputMode="numeric" value={value === null || value === undefined ? "" : String(value)} onChange={(e) => { const raw = e.target.value.replace(/[^\d-]/g, ""); set(raw === "" || raw === "-" ? min : Number(raw)); }} />
      {suffix && <em>{suffix}</em>}
      <button type="button" aria-label="늘리기" onClick={() => set(n + step)}>+</button>
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (value: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <button type="button" className="ak-toggle" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <i aria-hidden="true" /><span>{label}{hint && <small>{hint}</small>}</span>
    </button>
  );
}

export function Chip({ on, onClick, children, tone }: { on?: boolean; onClick: () => void; children: ReactNode; tone?: "danger" }) {
  return <button type="button" className="ak-chip" aria-pressed={on ?? undefined} data-tone={tone} onClick={onClick}>{children}</button>;
}

export function Button({ children, onClick, kind = "default", disabled, type = "button" }: { children: ReactNode; onClick?: () => void; kind?: "primary" | "default" | "danger" | "ghost"; disabled?: boolean; type?: "button" | "submit" }) {
  return <button type={type} className="ak-btn" data-kind={kind} disabled={disabled} onClick={onClick}>{children}</button>;
}

export function Notice({ tone = "info", children }: { tone?: "info" | "ok" | "warn" | "error"; children: ReactNode }) {
  return <div className="ak-notice" data-tone={tone} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (value: T) => void; tabs: readonly (readonly [T, ReactNode])[] }) {
  return (
    <div className="ak-tabs" role="tablist">
      {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)}>{label}</button>)}
    </div>
  );
}

/** 가끔 쓰는 단추(복제·숨기기·지우기)를 모아 둔 "더 보기". */
export function MoreMenu({ children, label = "더 보기" }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="ak-more" ref={root}>
      <button type="button" className="ak-btn" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((v) => !v)}>⋯</button>
      {open && <div role="menu" onClick={(e) => { if ((e.target as HTMLElement).closest("button")) setOpen(false); }}>{children}</div>}
    </div>
  );
}

/** 긴 편집 화면에서 원하는 칸으로 바로 뛰어가는 줄. 지금 보고 있는 칸이 켜진다. */
export function SectionJump({ items, prefix }: { items: ReadonlyArray<readonly [string, string]>; prefix: string }) {
  const [active, setActive] = useState(items[0]?.[0]);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const line = (bar.current?.getBoundingClientRect().bottom ?? 100) + 24;
      let now: string | undefined = items[0]?.[0];
      for (const [id] of items) { const el = document.getElementById(prefix + id); if (el && el.getBoundingClientRect().top <= line) now = id; }
      if (window.scrollY > 40 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) now = items.filter(([id]) => document.getElementById(prefix + id)).at(-1)?.[0];
      if (now) setActive(now);
    };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(look); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); window.cancelAnimationFrame(frame); };
  }, [items, prefix]);
  useEffect(() => { const on = bar.current?.querySelector<HTMLElement>("[aria-current]"); if (on && bar.current) bar.current.scrollTo({ left: on.offsetLeft - 60, behavior: "smooth" }); }, [active]);
  return (
    <nav className="ak-jump" ref={bar} aria-label="바로 가기">
      {items.map(([id, label]) => <button key={id} type="button" aria-current={active === id || undefined} onClick={() => {
        const target = document.getElementById(prefix + id); if (!target || !bar.current) return;
        const top = target.getBoundingClientRect().top + window.scrollY - bar.current.getBoundingClientRect().height - parseFloat(getComputedStyle(bar.current).top || "0") - 10;
        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      }}>{label}</button>)}
    </nav>
  );
}

/** Picks an image file and uploads it through the shared card-image storage; returns the asset. */
export async function uploadAdminImage(file: File, onUnauthorized?: () => void) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("PNG, JPG, WEBP 그림만 올릴 수 있어요.");
  if (file.size > 5 * 1024 * 1024) throw new Error("5MB보다 작은 그림만 올릴 수 있어요.");
  const ask = await adminFetch<{ uploadURL: string; objectPath: string }>("/cards/images/upload-url", { method: "POST", json: { name: file.name, size: file.size, contentType: file.type } }, onUnauthorized);
  const put = await fetch(ask.uploadURL, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
  if (!put.ok) throw new Error("그림을 올리지 못했어요.");
  return adminFetch<{ imageAssetId: string; imageUrl: string; imageUploadToken: string }>("/cards/images/complete", { method: "POST", json: { objectPath: ask.objectPath, contentType: file.type } }, onUnauthorized);
}

export function ImagePick({ label = "그림 올리기", onFile, busy }: { label?: string; onFile: (file: File) => void; busy?: boolean }) {
  return (
    <label className="ak-image-pick" data-busy={busy || undefined}>
      {busy ? "올리는 중…" : label}
      <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
    </label>
  );
}

/**
 * 목록 ↔ 편집 오가기. 편집을 열면 맨 위부터 보이고, "← 목록"이나 폰의 뒤로 단추를 누르면
 * 관리 사이트 밖으로 나가지 않고 보던 목록 자리로 돌아온다. `param`을 주면 주소에 어떤 것을
 * 열었는지 남아서 새로고침해도 그대로 열린다.
 */
export function useMobileEditing(param?: string, onClose?: () => void) {
  const [editing, setEditing] = useState(false);
  const live = useRef({ editing: false, pushed: false, top: 0 });
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const address = (id?: string) => {
    const url = new URL(window.location.href);
    if (param) { if (id) url.searchParams.set(param, id); else url.searchParams.delete(param); }
    return url.pathname + url.search;
  };
  const close = useCallback(() => {
    if (!live.current.editing) return;
    const top = live.current.top;
    live.current = { editing: false, pushed: false, top: 0 };
    setEditing(false);
    closeRef.current?.();
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.scrollTo(0, top)));
  }, []);
  /** fromLink: 다른 화면(홈·찾기)에서 바로 연 것. 이때 뒤로 가기는 원래 있던 화면으로 간다. */
  const open = (id?: string, fromLink = false) => {
    if (!live.current.editing) {
      live.current = { editing: true, pushed: !fromLink, top: window.scrollY };
      if (fromLink) history.replaceState(history.state, "", address(id));
      else history.pushState({ ...history.state, koAdminEditor: true }, "", address(id));
      setEditing(true);
    } else if (param) history.replaceState(history.state, "", address(id));
    window.requestAnimationFrame(() => window.scrollTo(0, 0));
  };
  const back = useCallback(() => {
    if (!live.current.editing) return;
    if (live.current.pushed) history.back();
    else { history.replaceState(history.state, "", address()); close(); }
  }, [close]);
  useEffect(() => {
    const pop = () => { if (live.current.editing && live.current.pushed && !history.state?.koAdminEditor) close(); };
    window.addEventListener("popstate", pop);
    window.addEventListener("ko-admin-home-list", back);
    return () => { window.removeEventListener("popstate", pop); window.removeEventListener("ko-admin-home-list", back); };
  }, [close, back]);
  return { editing, open, back };
}

/** Local datetime-local value ⇄ ISO string. */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function fromLocalInput(value: string) {
  if (!value) return null;
  const d = new Date(value); return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const STATUS_KO: Record<string, string> = { PUBLISHED: "공개", DRAFT: "미공개", DISABLED: "비활성", ARCHIVED: "보관", ACTIVE: "진행 중", SCHEDULED: "예정", ENDED: "끝남" };
export const RARITY_KO: Record<string, string> = { NORMAL: "일반", EPIC: "에픽", LEGENDARY: "레전더리", CHAMPION: "챔피언", TOKEN: "토큰" };
export function statusTone(status: string): "on" | "off" | "warn" | "danger" {
  return status === "PUBLISHED" || status === "ACTIVE" ? "on" : status === "DISABLED" ? "danger" : status === "DRAFT" || status === "SCHEDULED" ? "warn" : "off";
}
