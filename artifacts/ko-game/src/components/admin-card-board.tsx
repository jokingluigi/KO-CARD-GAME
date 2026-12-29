import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, LayoutGrid, ListChecks, Table2 } from "lucide-react";
import { CARD_SORTS, changeInOrder, EMPTY_FILTERS, patchNote, type CardFilters, type CardStatus, type ListCard, type Numbers } from "@/lib/admin-card-list";
import { itemSummary, missingOf, MISSING_LABEL, type MissingKind } from "@/lib/admin-items";
import { adminConfirm } from "./admin-confirm";
import { RARITY_KO, STATUS_KO, statusTone, Thumb } from "./admin-kit";

export type CardAudit = Record<string, { status: "missing" | "review" | "aligned" | "none"; reason: string }>;
export type CardView = "grid" | "table";
type Props = {
  cards: ListCard[]; shown: ListCard[]; filters: CardFilters; setFilters: (patch: Partial<CardFilters>) => void;
  view: CardView; setView: (view: CardView) => void; editing: boolean; selectedId: string | null;
  tagLabels: Record<string, string>; audit: CardAudit | null; auditing: boolean; onAudit: () => void;
  onOpen: (id: string) => void; onCreate: (type: "WRESTLER" | "TECHNIQUE") => void;
  /** 한 장의 값 몇 개만 바꿔 저장한다. 실패하면 이유를 돌려준다. */
  onPatch: (id: string, patch: (card: ListCard) => Partial<ListCard>) => Promise<string | null>;
  onStatus: (id: string, status: CardStatus) => Promise<string | null>;
};

const STATUSES: ReadonlyArray<readonly ["ALL" | CardStatus, string]> = [["ALL", "전체"], ["PUBLISHED", "공개"], ["DRAFT", "미공개"], ["DISABLED", "비활성"]];
const nameOf = (cards: ListCard[], id: string) => cards.find((c) => c.id === id)?.name ?? "";

/** 카드 목록: 그림으로 훑기 · 능력치 표로 한꺼번에 고치기 · 여러 장 골라 공개/비활성·태그 바꾸기. 편집 중에는 왼쪽 좁은 목록이 된다. */
export function AdminCardBoard({ cards, shown, filters, setFilters, view, setView, editing, selectedId, tagLabels, audit, auditing, onAudit, onOpen, onCreate, onPatch, onStatus }: Props) {
  const [more, setMore] = useState(Boolean(filters.missing || filters.rarity || filters.tag));
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [bulk, setBulk] = useState<{ text: string; tone?: "error" | "ok" } | null>(null);
  const [working, setWorking] = useState(false);
  const [before, setBefore] = useState<Record<string, Numbers>>({});
  const [copied, setCopied] = useState(false);
  const mode = editing ? "side" : view;
  const count = useMemo(() => {
    const out: Record<string, number> = { ALL: cards.length };
    for (const c of cards) out[c.status] = (out[c.status] ?? 0) + 1;
    return out;
  }, [cards]);
  // 편집을 열면 왼쪽 목록에서 그 카드가 보이는 자리로 옮겨 준다
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const box = list.current, row = editing ? box?.querySelector<HTMLElement>("[aria-current]")?.closest("li") : null;
    if (!box || !row) return;
    const at = row.offsetTop - box.offsetTop;
    if (at < box.scrollTop + 40 || at + row.offsetHeight > box.scrollTop + box.clientHeight - 40) box.scrollTop = at - box.clientHeight / 2 + row.offsetHeight / 2;
  }, [editing, selectedId]);
  const auditCount = (status: string) => Object.values(audit ?? {}).filter((r) => r.status === status).length;
  const extra = [filters.rarity, filters.tag, filters.missing, filters.audit].filter(Boolean).length;
  const note = patchNote(before, cards);
  const toggle = (id: string) => setPicked((old) => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const chosen = [...picked].filter((id) => cards.some((c) => c.id === id));

  async function run(what: string, ask: string, change: (id: string) => Promise<string | null>) {
    if (!chosen.length || working) return;
    const names = chosen.slice(0, 3).map((id) => `"${nameOf(cards, id)}"`).join(", ") + (chosen.length > 3 ? ` 외 ${chosen.length - 3}장` : "");
    if (!(await adminConfirm(`${names}\n${ask}`))) return;
    setWorking(true); setBulk({ text: `${chosen.length}장 바꾸는 중…` });
    const result = await changeInOrder(chosen, change, (done) => setBulk({ text: `${done} / ${chosen.length}장 바꾸는 중…` }));
    setWorking(false);
    setPicked(new Set(result.failed.map((f) => f.id)));
    setBulk(result.failed.length
      ? { tone: "error", text: `${result.done}장 ${what}. ${result.failed.length}장은 못 바꿨어요 — ${result.failed.slice(0, 3).map((f) => `${nameOf(cards, f.id)}: ${f.message}`).join(" / ")}` }
      : { tone: "ok", text: `${result.done}장 ${what}.` });
  }

  async function saveNumber(card: ListCard, key: keyof Numbers, value: number) {
    if (card[key] === value) return null;
    setBefore((old) => (old[card.id] ? old : { ...old, [card.id]: { cost: card.cost, attack: card.attack, health: card.health } }));
    return onPatch(card.id, () => ({ [key]: value }));
  }
  async function undoAll() {
    if (!(await adminConfirm(`${Object.keys(before).length}장의 숫자를 표를 열기 전으로 되돌릴까요?`))) return;
    setWorking(true);
    const left: Record<string, Numbers> = {};
    for (const [id, old] of Object.entries(before)) if ((await onPatch(id, () => old)) !== null) left[id] = old;
    setWorking(false); setBefore(left);
  }

  const badges = (c: ListCard) => {
    const missing = c.status === "DISABLED" ? [] : missingOf(c), checked = audit?.[c.id];
    return <>
      {checked && (checked.status === "missing" || checked.status === "review") && <span className="kcb-flag" data-tone={checked.status} title={checked.reason}>{checked.status === "missing" ? "효과 빠짐?" : "효과 확인"}</span>}
      {missing.map((m) => <span key={m} className="kcb-flag">{MISSING_LABEL[m]}</span>)}
    </>;
  };
  const tags = (c: ListCard) => (c.tags ?? []).map((t) => tagLabels[t] ?? t).join(" · ");

  return (
    <section className="kcb" data-mode={mode} data-picking={picking || undefined}>
      <div className="kcb-bar">
        <input className="ak-search" type="search" placeholder="이름이나 효과 글로 찾기" aria-label="카드 찾기" value={filters.query} onChange={(e) => setFilters({ query: e.target.value })} />
        <div className="kcb-new">
          <button type="button" className="ak-btn" data-kind="primary" onClick={() => onCreate("WRESTLER")}>+ 새 선수</button>
          <button type="button" className="ak-btn" data-kind="primary" onClick={() => onCreate("TECHNIQUE")}>+ 새 기술</button>
        </div>
        {!editing && <div className="kcb-views" role="group" aria-label="보는 방법">
          <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")}><LayoutGrid size={15} />그림</button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}><Table2 size={15} />능력치 표</button>
          <button type="button" aria-pressed={picking} onClick={() => { setPicking((v) => !v); setPicked(new Set()); setBulk(null); }}><ListChecks size={15} />여러 장 고르기</button>
        </div>}
      </div>
      <div className="kcb-filters">
        {STATUSES.map(([id, label]) => <button key={id} type="button" className="ak-chip" aria-pressed={filters.status === id} onClick={() => setFilters({ status: id })}>{label}<i>{count[id] ?? 0}</i></button>)}
        <span className="kcb-gap" />
        {(["WRESTLER", "TECHNIQUE"] as const).map((t) => <button key={t} type="button" className="ak-chip" aria-pressed={filters.type === t} onClick={() => setFilters({ type: filters.type === t ? "ALL" : t })}>{t === "WRESTLER" ? "선수" : "기술"}</button>)}
        <button type="button" className="ak-chip" aria-expanded={more} aria-pressed={extra > 0} onClick={() => setMore((v) => !v)}>더 거르기{extra ? <i>{extra}</i> : null}<ChevronDown size={13} style={{ transform: more ? "rotate(180deg)" : undefined }} /></button>
      </div>
      {more && <div className="kcb-more">
        <label>등급<select value={filters.rarity} onChange={(e) => setFilters({ rarity: e.target.value })}><option value="">전체</option>{["NORMAL", "EPIC", "LEGENDARY", "CHAMPION"].map((v) => <option key={v} value={v}>{RARITY_KO[v]}</option>)}<option value="TOKEN">토큰만</option></select></label>
        <label>태그<select value={filters.tag} onChange={(e) => setFilters({ tag: e.target.value })}><option value="">전체</option>{Object.entries(tagLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>빠진 것<select value={filters.missing} onChange={(e) => setFilters({ missing: e.target.value as "" | MissingKind })}><option value="">상관없음</option>{(Object.keys(MISSING_LABEL) as MissingKind[]).map((k) => <option key={k} value={k}>{MISSING_LABEL[k]}</option>)}</select></label>
        <label>순서<select aria-label="카드 정렬" value={filters.sort} onChange={(e) => setFilters({ sort: e.target.value as CardFilters["sort"] })}>{CARD_SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        {audit ? <label>효과 점검<select value={filters.audit} onChange={(e) => setFilters({ audit: e.target.value })}><option value="">전체</option><option value="missing">설정이 빠진 듯 ({auditCount("missing")})</option><option value="review">직접 확인 필요 ({auditCount("review")})</option><option value="aligned">글과 설정 맞음 ({auditCount("aligned")})</option></select></label>
          : <button type="button" className="ak-btn" disabled={auditing} onClick={onAudit} title="카드 글과 실제 효과 설정이 맞는지 모두 살펴봐요">{auditing ? "점검 중…" : "모든 카드 효과 점검"}</button>}
        {extra > 0 && <button type="button" className="ak-btn" onClick={() => setFilters({ rarity: "", tag: "", missing: "", audit: "", sort: EMPTY_FILTERS.sort })}>처음으로</button>}
      </div>}
      <p className="kcb-count">{shown.length}장{shown.length !== cards.length ? ` (전체 ${cards.length}장)` : ""}
        {picking && !editing && <button type="button" onClick={() => setPicked(new Set(shown.map((c) => c.id)))}>보이는 {shown.length}장 모두 고르기</button>}
        {mode === "table" && <small>숫자를 고치고 Enter를 누르면 저장하고 아래 카드로 내려가요.</small>}
      </p>

      {mode === "table" ? (
        <div className="kcb-table" role="table" aria-label="능력치 표">
          <div className="kcb-tr kcb-th" role="row"><span /><span>카드</span><span>비용</span><span>공격력</span><span>체력</span><span>상태</span><span>태그</span></div>
          {shown.map((c, row) => <StatRow key={c.id} card={c} row={row} original={before[c.id]} picked={picking ? picked.has(c.id) : null} onPick={() => toggle(c.id)} onOpen={() => onOpen(c.id)} tags={tags(c)}
            onNumber={(key, value) => saveNumber(c, key, value)} onStatus={(status) => onStatus(c.id, status)} />)}
        </div>
      ) : (
        <ul className="kcb-list" ref={list}>
          {shown.map((c) => (
            <li key={c.id}>
              <button type="button" aria-current={editing && c.id === selectedId || undefined} aria-pressed={picking && !editing ? picked.has(c.id) : undefined} onClick={() => (picking && !editing ? toggle(c.id) : onOpen(c.id))}>
                {picking && !editing && <i className="kcb-check" aria-hidden="true" />}
                <Thumb src={c.imageUrl} />
                <span className="ak-row-main"><b>{c.name}</b><small>{itemSummary({ kind: "card", ...c, rarity: c.rarity ?? undefined })}</small>{mode === "grid" && <small className="kcb-tags">{tags(c)}</small>}{mode === "grid" && <span className="kcb-flags">{badges(c)}</span>}</span>
                <span className="ak-badge" data-tone={statusTone(c.status)}>{STATUS_KO[c.status]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!shown.length && <p className="kcb-none">맞는 카드가 없어요. <button type="button" className="ak-btn" onClick={() => setFilters(EMPTY_FILTERS)}>모두 보기</button></p>}

      {!editing && mode === "table" && note && <div className="kcb-float">
        <b>숫자 바꾼 카드 {note.split("\n").length}장</b>
        <button type="button" className="ak-btn" data-kind="primary" onClick={() => { void navigator.clipboard?.writeText(note).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }).catch(() => window.prompt("이 글을 복사해 주세요", note)); }}>{copied ? "복사했어요" : "패치노트 글 복사"}</button>
        <button type="button" className="ak-btn" disabled={working} onClick={() => void undoAll()}>모두 되돌리기</button>
      </div>}
      {!editing && picking && <div className="kcb-float" role="region" aria-label="고른 카드 한꺼번에 바꾸기">
        <b>{chosen.length}장 골랐어요</b>
        {(["PUBLISHED", "DRAFT", "DISABLED"] as const).map((s) => <button key={s} type="button" className="ak-btn" disabled={!chosen.length || working} onClick={() => void run(`${STATUS_KO[s]}로 바꿨어요`, s === "PUBLISHED" ? "모두 공개할까요? 바로 게임에 나와요." : s === "DRAFT" ? "모두 미공개로 바꿀까요? 게이머에게 안 보여요." : "모두 비활성으로 바꿀까요? 게임에서 못 쓰게 돼요.", (id) => onStatus(id, s))}>{STATUS_KO[s]}</button>)}
        <TagMenu label="태그 붙이기" labels={tagLabels} disabled={!chosen.length || working} onPick={(id, label) => void run(`'${label}' 태그를 붙였어요`, `'${label}' 태그를 붙일까요?`, (cardId) => onPatch(cardId, (c) => ({ tags: (c.tags ?? []).some((t) => t === id || t === label) ? c.tags : [...(c.tags ?? []), id] })))} />
        <TagMenu label="태그 떼기" labels={tagLabels} disabled={!chosen.length || working} onPick={(id, label) => void run(`'${label}' 태그를 뗐어요`, `'${label}' 태그를 뗄까요?`, (cardId) => onPatch(cardId, (c) => ({ tags: (c.tags ?? []).filter((t) => t !== id && t !== label) })))} />
        <button type="button" className="ak-btn" data-kind="ghost" disabled={working} onClick={() => { setPicking(false); setPicked(new Set()); setBulk(null); }}>그만</button>
        {bulk && <p data-tone={bulk.tone} role="status">{bulk.text}</p>}
      </div>}
    </section>
  );
}

function TagMenu({ label, labels, disabled, onPick }: { label: string; labels: Record<string, string>; disabled: boolean; onPick: (id: string, label: string) => void }) {
  return <select className="kcb-tagmenu" aria-label={label} disabled={disabled} value="" onChange={(e) => { const id = e.target.value; if (id) onPick(id, labels[id] ?? id); }}><option value="">{label}</option>{Object.entries(labels).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>;
}

/** 표 한 줄. 숫자는 손을 떼면(또는 Enter) 저장한다. */
function StatRow({ card, row, original, picked, onPick, onOpen, tags, onNumber, onStatus }: {
  card: ListCard; row: number; original?: Numbers; picked: boolean | null; onPick: () => void; onOpen: () => void; tags: string;
  onNumber: (key: keyof Numbers, value: number) => Promise<string | null>; onStatus: (status: CardStatus) => Promise<string | null>;
}) {
  const [typed, setTyped] = useState<Partial<Record<keyof Numbers, string>>>({});
  const [state, setState] = useState<{ kind: "saving" | "saved" | "error"; text?: string } | null>(null);
  const latest = useRef(0);
  async function track(work: Promise<string | null>) {
    const turn = ++latest.current;
    setState({ kind: "saving" });
    const problem = await work;
    if (turn === latest.current) setState(problem === null ? { kind: "saved" } : { kind: "error", text: problem });
  }
  const sent = useRef<Partial<Record<keyof Numbers, string>>>({});
  function commit(key: keyof Numbers) {
    const raw = typed[key];
    if (raw === undefined || sent.current[key] === raw) return;
    const forget = () => { sent.current[key] = undefined; setTyped((old) => (old[key] === raw ? { ...old, [key]: undefined } : old)); };
    const value = Math.min(999, Number(raw));
    if (raw === "" || value === card[key]) { forget(); return; }
    sent.current[key] = raw; // 저장이 끝날 때까지 친 숫자를 그대로 보여 준다
    void track(onNumber(key, value).then((problem) => { forget(); return problem; }));
  }
  const cell = (key: keyof Numbers, label: string) => {
    if (key !== "cost" && card.cardType !== "WRESTLER") return <span className="kcb-num" data-off>–</span>;
    const now = typed[key] ?? String(card[key]), changed = original && original[key] !== card[key];
    return (
      <label className="kcb-num" data-changed={changed || undefined} title={changed ? `원래 ${original![key]}` : undefined}>
        <small>{label === "공격력" ? "공격" : label}</small>
        <input inputMode="numeric" aria-label={`${card.name} ${label}`} data-cell={`${row}-${key}`} value={now}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setTyped((old) => ({ ...old, [key]: e.target.value.replace(/\D/g, "").slice(0, 3) }))}
          onBlur={() => commit(key)}
          onKeyDown={(e) => {
            if (e.key === "Escape") { setTyped((old) => ({ ...old, [key]: undefined })); return; }
            const move = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
            if (!move || e.nativeEvent.isComposing) return;
            e.preventDefault();
            commit(key);
            for (let next = row + move, tries = 0; tries < 12; next += move, tries++) { // 숫자가 없는 기술 카드는 건너뛴다
              const target = document.querySelector<HTMLInputElement>(`[data-cell="${next}-${key}"]`);
              if (target) { target.focus(); target.scrollIntoView({ block: "nearest" }); break; }
            }
          }} />
      </label>
    );
  };
  return (
    <div className="kcb-tr" role="row" data-picked={picked || undefined}>
      {picked === null ? <Thumb src={card.imageUrl} /> : <button type="button" className="kcb-pick" aria-pressed={picked} aria-label={`${card.name} 고르기`} onClick={onPick}><i className="kcb-check" /></button>}
      <button type="button" className="kcb-name" onClick={onOpen}><b>{card.name}</b><small>{state?.kind === "saving" ? "저장 중…" : state?.kind === "saved" ? "✓ 저장됨" : state?.kind === "error" ? `⚠ ${state.text}` : itemSummary({ kind: "card", cardType: card.cardType, cost: card.cost, attack: card.attack, health: card.health, rarity: card.rarity ?? undefined, isToken: card.isToken }).split(" · ").slice(card.cardType === "WRESTLER" ? 2 : 1).join(" · ")}</small></button>
      {cell("cost", "비용")}{cell("attack", "공격력")}{cell("health", "체력")}
      <select className="kcb-status" data-tone={statusTone(card.status)} aria-label={`${card.name} 상태`} value={card.status} onChange={(e) => void track(onStatus(e.target.value as CardStatus))}>{(["PUBLISHED", "DRAFT", "DISABLED"] as const).map((s) => <option key={s} value={s}>{STATUS_KO[s]}</option>)}</select>
      <span className="kcb-tagline">{tags}</span>
    </div>
  );
}
