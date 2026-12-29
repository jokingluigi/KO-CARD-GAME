import { lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { adminConfirm } from "./admin-confirm";
import { EditorPane, ListPane, ListRow, Panel, Split, Tabs, useMobileEditing } from "./admin-kit";

const api = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/admin`;

const AdminUsageStatistics = lazy(() => import("./admin-usage-statistics").then((m) => ({ default: m.AdminUsageStatistics })));
const AdminMultiplayerPerformance = lazy(() => import("./admin-multiplayer-performance"));
const AdminShopManager = lazy(() => import("./admin-shop-manager").then((m) => ({ default: m.AdminShopManager })));
const AdminShopDecks = lazy(() => import("./admin-shop-decks").then((m) => ({ default: m.AdminShopDecks })));

/** Simple pill tabs that remember the open tab in the address (?tab=...). */
function AdminTabs<T extends string>({ tabs, initial, children }: { tabs: readonly (readonly [T, string])[]; initial: T; children: (tab: T) => ReactNode }) {
  const [tab, setTab] = useState<T>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    return (tabs.find(([id]) => id === fromUrl)?.[0] ?? initial) as T;
  });
  function choose(next: T) {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    history.replaceState(history.state, "", url.pathname + url.search);
  }
  return (
    <>
      <div className="admin-tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => choose(id)}>{label}</button>
        ))}
      </div>
      <div role="tabpanel">{children(tab)}</div>
    </>
  );
}

export function AdminStatisticsHub({ legacyPath, onUnauthorized }: { legacyPath: string; onUnauthorized: () => void }) {
  const initial = legacyPath.includes("champion-statistics") ? "champions" : legacyPath.includes("multiplayer-performance") ? "performance" : "cards";
  return (
    <AdminTabs tabs={[["cards", "카드"], ["champions", "챔피언"], ["performance", "대전 성능"]] as const} initial={initial}>
      {(tab) => tab === "performance" ? <AdminMultiplayerPerformance /> : <AdminUsageStatistics key={tab} kind={tab} onUnauthorized={onUnauthorized} />}
    </AdminTabs>
  );
}

export function AdminShopHub({ legacyPath, onUnauthorized }: { legacyPath: string; onUnauthorized: () => void }) {
  return (
    <AdminTabs tabs={[["products", "판매 상품"], ["decks", "완성 덱"]] as const} initial={legacyPath.includes("shop-decks") ? "decks" : "products"}>
      {(tab) => tab === "decks" ? <AdminShopDecks /> : <AdminShopManager onUnauthorized={onUnauthorized} />}
    </AdminTabs>
  );
}

type Account = { id: string; nickname: string; email: string; currencyBalance?: number; prismBalance?: number; championPrismBalance?: number };
type Pack = { id: string; name: string; status: string };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(api + path, { ...init, credentials: "include", headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  const body = (await response.json().catch(() => ({}))) as { message?: string };
  if (!response.ok) throw new Error(body.message ?? "요청을 처리하지 못했어요.");
  return body as T;
}

/** Find a player and give or take back credits, card packs and prisms — all in one place. */
export function AdminUserAssets({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [users, setUsers] = useState<Account[]>([]);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get("q") ?? "");
  const [limit, setLimit] = useState(60);
  const [loaded, setLoaded] = useState(false);
  const mobile = useMobileEditing();
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [currencyName, setCurrencyName] = useState("크레딧");
  const [kind, setKind] = useState<"credit" | "pack" | "prism" | "champion-prism" | "revoke">("credit");
  const [amount, setAmount] = useState("");
  const [packId, setPackId] = useState("");
  const [revokeKind, setRevokeKind] = useState<"CARD" | "CHAMPION">("CARD");
  const [reason, setReason] = useState("");
  const requestRef = useRef<{ signature: string; id: string } | null>(null);

  async function load() {
    try {
      const [shop, prism, packList] = await Promise.all([
        call<{ users: Account[]; currencyDisplayName?: string }>("/shop"),
        call<{ users: Account[] }>("/prism"),
        call<{ packs: Pack[] }>("/packs"),
      ]);
      setUsers(shop.users.map((u) => ({ ...u, ...prism.users.find((p) => p.id === u.id) })));
      setPacks(packList.packs);
      if (shop.currencyDisplayName) setCurrencyName(shop.currencyDisplayName);
    } catch (error) {
      if (error instanceof Error && error.message.includes("권한")) onUnauthorized();
      setMessage({ ok: false, text: error instanceof Error ? error.message : "유저 목록을 불러오지 못했어요." });
    } finally { setLoaded(true); }
  }
  useEffect(() => { void load(); }, []);

  const filtered = users.filter((u) => `${u.nickname} ${u.email}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const selected = users.find((u) => u.id === selectedId) ?? null;

  async function submit() {
    if (!selected || busy) return;
    const n = Number(amount);
    if (!Number.isSafeInteger(n) || n < 1 || n > 1_000_000) { setMessage({ ok: false, text: "1 이상의 숫자를 넣어 주세요." }); return; }
    if (kind === "pack" && !packId) { setMessage({ ok: false, text: "줄 카드팩을 골라 주세요." }); return; }
    if (kind === "revoke" && !reason.trim()) { setMessage({ ok: false, text: "회수하는 이유를 적어 주세요." }); return; }
    const what = kind === "credit" ? `${currencyName} ${n.toLocaleString()}`
      : kind === "pack" ? `${packs.find((p) => p.id === packId)?.name ?? "카드팩"} ${n}개`
      : kind === "prism" ? `일반 프리즘 ${n.toLocaleString()}개`
      : kind === "champion-prism" ? `챔피언 프리즘 ${n.toLocaleString()}개`
      : `${revokeKind === "CHAMPION" ? "챔피언 " : "일반 "}프리즘 ${n.toLocaleString()}개`;
    if (!(await adminConfirm(kind === "revoke" ? `${selected.nickname} 님에게서 ${what} 회수할까요?` : `${selected.nickname} 님에게 ${what} 지급할까요?`))) return;
    setBusy(true); setMessage(null);
    try {
      if (kind === "credit") await call("/shop/currency/grant", { method: "POST", body: JSON.stringify({ userId: selected.id, amount: n }) });
      else if (kind === "pack") await call(`/packs/${packId}/grant`, { method: "POST", body: JSON.stringify({ userId: selected.id, quantity: n }) });
      else {
        const prismKind = kind === "revoke" ? revokeKind : kind === "champion-prism" ? "CHAMPION" : "CARD";
        const body = kind === "revoke" ? { userId: selected.id, amount: n, kind: prismKind, reason: reason.trim() } : { userId: selected.id, amount: n, kind: prismKind };
        const signature = JSON.stringify({ action: kind, ...body });
        if (requestRef.current?.signature !== signature) requestRef.current = { signature, id: crypto.randomUUID() };
        await call(kind === "revoke" ? "/prism/revoke" : "/prism/grant", { method: "POST", body: JSON.stringify({ ...body, requestId: requestRef.current.id }) });
        requestRef.current = null;
      }
      setAmount(""); setReason("");
      setMessage({ ok: true, text: kind === "revoke" ? `${selected.nickname} 님에게서 ${what} 회수했어요.` : `${selected.nickname} 님에게 ${what} 지급했어요.` });
      await load();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "처리하지 못했어요." });
    } finally { setBusy(false); }
  }

  const n = Number(amount) || 0;
  const balance = selected ? (kind === "credit" ? selected.currencyBalance : kind === "prism" || (kind === "revoke" && revokeKind === "CARD") ? selected.prismBalance : kind === "champion-prism" || kind === "revoke" ? selected.championPrismBalance : undefined) : undefined;
  const after = balance === undefined ? null : kind === "revoke" ? balance - n : balance + n;
  const quick = kind === "pack" ? [1, 3, 5, 10] : kind === "champion-prism" || (kind === "revoke" && revokeKind === "CHAMPION") ? [1, 2, 5, 10] : [100, 500, 1000, 5000];
  const money = (value: number | undefined) => value?.toLocaleString() ?? "—";

  return (
    <div className="ak-page">
      {!loaded && <p className="ak-hint">유저를 불러오는 중…</p>}
      {message && !mobile.editing && <p role="status" className={message.ok ? "admin-ok" : "admin-error"}>{message.text}</p>}
      <Split editing={mobile.editing && !!selected}
        list={<ListPane search={search} onSearch={(value) => { setSearch(value); setLimit(60); }} placeholder="닉네임이나 이메일로 찾기" count={loaded ? `${filtered.length}명${filtered.length !== users.length ? ` (전체 ${users.length}명)` : ""}` : ""}>
          {filtered.slice(0, limit).map((u) => <ListRow key={u.id} selected={u.id === selectedId && mobile.editing} title={u.nickname} sub={`${u.email} · ${currencyName} ${money(u.currencyBalance)}`} onClick={() => { setSelectedId(u.id); setMessage(null); setAmount(""); mobile.open(); }} />)}
          {filtered.length > limit && <li><button type="button" onClick={() => setLimit((v) => v + 120)}>더 보기 ({filtered.length - limit}명 남음)</button></li>}
        </ListPane>}
        editor={<EditorPane onBack={() => mobile.back()} status={selected && <div className="kst-title"><b>{selected.nickname}</b><small className="ak-user-mail">{selected.email}</small></div>}>
          {selected && <>
            <dl className="ak-balances"><div><dt>{currencyName}</dt><dd>{money(selected.currencyBalance)}</dd></div><div><dt>프리즘</dt><dd>{money(selected.prismBalance)}</dd></div><div><dt>챔피언 프리즘</dt><dd>{money(selected.championPrismBalance)}</dd></div></dl>
            <Panel title="주기 · 회수">
              <Tabs value={kind} onChange={(id) => { setKind(id); setMessage(null); setAmount(""); }} tabs={[["credit", currencyName], ["pack", "카드팩"], ["prism", "프리즘"], ["champion-prism", "챔피언 프리즘"], ["revoke", "프리즘 회수"]] as const} />
              {kind === "pack" && <label className="ak-field"><span>카드팩</span><select value={packId} onChange={(e) => setPackId(e.target.value)}><option value="">카드팩 고르기</option>{packs.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status !== "PUBLISHED" ? " (미공개)" : ""}</option>)}</select></label>}
              {kind === "revoke" && <label className="ak-field"><span>종류</span><select value={revokeKind} onChange={(e) => setRevokeKind(e.target.value as "CARD" | "CHAMPION")}><option value="CARD">일반 프리즘</option><option value="CHAMPION">챔피언 프리즘</option></select></label>}
              <label className="ak-field"><span>{kind === "pack" ? "몇 개" : "얼마"}</span><input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} placeholder="숫자" /></label>
              <div className="ak-chips">{quick.map((value) => <button key={value} type="button" className="ak-chip" onClick={() => setAmount(String((Number(amount) || 0) + value))}>+{value.toLocaleString()}</button>)}{amount && <button type="button" className="ak-chip" onClick={() => setAmount("")}>지우기</button>}</div>
              {kind === "revoke" && <label className="ak-field"><span>이유 (기록에 남아요)</span><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예) 잘못 줘서 회수" /></label>}
              {after !== null && n > 0 && <p className="ak-hint" style={{ margin: 0 }}>{money(balance)} → <b style={{ color: after < 0 ? "var(--a-bad)" : "#ffe08a" }}>{after.toLocaleString()}</b></p>}
              <button type="button" className="ak-btn" data-kind={kind === "revoke" ? "danger" : "primary"} disabled={busy || !n} onClick={() => void submit()}>{busy ? "처리 중…" : kind === "revoke" ? "회수하기" : "주기"}</button>
              {message && <p role="status" className={message.ok ? "admin-ok" : "admin-error"}>{message.text}</p>}
            </Panel>
            <p className="ak-hint">스킨과 이모티콘은 ‘스킨 · 이모티콘’ 화면에서 줄 수 있어요.</p>
          </>}
        </EditorPane>} />
    </div>
  );
}
