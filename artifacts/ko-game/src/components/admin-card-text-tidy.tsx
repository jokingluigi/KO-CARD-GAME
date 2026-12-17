import { useCallback, useEffect, useState } from "react";
import { CARD_TEXT_REVISIONS_20261217 as TEXTS, CARD_LINE_REVISIONS_20261217 as LINES, CARD_TEXT_REVISION_SET } from "../game/cards/card-text-revisions-20261217";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
type AnyCard = Record<string, unknown> & { id: string; name: string; text: string };
type Row = { id: string; name: string; state: "PENDING" | "DONE" | "CHANGED" | "MISSING" };
const IGNORED = new Set(["text", "version", "updatedAt"]);

/**
 * 카드 글 통일(말투·용어·띄어쓰기, 2026-12-17: 오타·용어·'~의 기사' + 대사 말줄임표)을 관리자가 한 번에 적용하는 칸.
 * - 게임 서버가 이 정리표를 안다고 알려 줄 때(/api/healthz)만 누를 수 있다 → 코드보다 글이 먼저 바뀌어 효과가 흔들리는 일 방지
 * - DB 글이 정리 전 글과 정확히 같은 카드만 바꾼다. 관리자가 이미 다르게 고친 카드는 건드리지 않는다
 * - 카드마다 저장 뒤 글 말고 다른 값이 바뀌었는지 확인하고, 이상하면 바로 멈춘다
 */
/** 이 카드에서 바꿀 값: 글이 정리 전 글과 같을 때만 글, 대사·설명도 정리 전과 같을 때만. */
function patchFor(card: AnyCard): Record<string, string> {
  const patch: Record<string, string> = {};
  const text = TEXTS[card.id];
  if (text && card.text === text.from) patch.text = text.to;
  for (const [field, rev] of Object.entries(LINES[card.id]?.fields ?? {})) if (card[field] === rev.from) patch[field] = rev.to;
  return patch;
}
function rowState(card: AnyCard): Row["state"] {
  if (Object.keys(patchFor(card)).length) return "PENDING";
  const text = TEXTS[card.id];
  const linesDone = Object.entries(LINES[card.id]?.fields ?? {}).every(([field, rev]) => card[field] === rev.to);
  return (!text || card.text === text.to || Boolean(text.also?.includes(String(card.text)))) && linesDone ? "DONE" : "CHANGED";
}

export function AdminCardTextTidy({ onUnauthorized, onApplied }: { onUnauthorized: () => void; onApplied?: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cards, setCards] = useState<Record<string, AnyCard>>({});
  const [serverReady, setServerReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState("");

  const load = useCallback(async () => {
    const health = await fetch(`${base}/api/healthz`, { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
    setServerReady(health?.cardTextRevisions === CARD_TEXT_REVISION_SET);
    const response = await fetch(`${base}/api/admin/cards`, { credentials: "include" });
    if (response.status === 401) { onUnauthorized(); return; }
    if (!response.ok) { setLog("카드 목록을 불러오지 못했어요."); return; }
    const list = ((await response.json()) as { cards: AnyCard[] }).cards;
    const byId = Object.fromEntries(list.map((c) => [c.id, c]));
    setCards(byId);
    setRows([...new Set([...Object.keys(TEXTS), ...Object.keys(LINES)])].map((id) => {
      const card = byId[id];
      const name = TEXTS[id]?.name ?? LINES[id]?.name ?? id;
      if (!card) return { id, name, state: "MISSING" };
      return { id, name: card.name, state: rowState(card) };
    }));
  }, [onUnauthorized]);
  useEffect(() => { void load(); }, [load]);

  if (!rows) return null;
  const pending = rows.filter((r) => r.state === "PENDING");
  const done = rows.filter((r) => r.state === "DONE").length;
  const changed = rows.filter((r) => r.state === "CHANGED" || r.state === "MISSING").length;
  if (!pending.length && !log) return null;

  async function apply() {
    setBusy(true);
    let ok = 0;
    try {
      for (const row of pending) {
        const before = cards[row.id]!;
        const patch = patchFor(before);
        const response = await fetch(`${base}/api/admin/cards/${encodeURIComponent(row.id)}`, {
          method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...before, ...patch }),
        });
        if (response.status === 401) { onUnauthorized(); return; }
        if (!response.ok) { setLog(`${row.name}: 저장에 실패해서 멈췄어요. (${ok}장 완료)`); return; }
        const after = ((await response.json()) as { card: AnyCard }).card;
        const surprise = Object.keys({ ...before, ...after }).filter((k) => !IGNORED.has(k) && !(k in patch) && JSON.stringify(before[k]) !== JSON.stringify(after[k]));
        const missed = Object.entries(patch).filter(([k, v]) => after[k] !== v).map(([k]) => k);
        if (missed.length || surprise.length) { setLog(`${row.name}: 바꾸려던 글 말고 다른 값(${[...surprise, ...missed].join(", ")})이 달라져서 멈췄어요. (${ok}장 완료)`); return; }
        ok++;
        setLog(`${ok} / ${pending.length}장 바꾸는 중…`);
      }
      setLog(`${ok}장의 글을 통일했어요. 효과는 그대로예요.`);
    } finally {
      setBusy(false);
      await load();
      onApplied?.();
    }
  }

  return (
    <section className="mb-3 rounded border border-neutral-800 bg-neutral-950 p-3 text-xs" data-testid="card-text-tidy">
      <div className="text-sm font-black">카드 글 통일 (오타·용어·'~의 기사'·대사 말줄임표)</div>
      <p className="mt-1 text-neutral-400">
        효과는 그대로이고 글만 바뀌어요. 바꿀 카드 {pending.length}장{done ? ` · 이미 바뀜 ${done}장` : ""}
        {changed ? ` · 직접 다르게 고친 카드 ${changed}장은 그대로 둬요` : ""}
      </p>
      {pending.length > 0 && (serverReady
        ? <button type="button" disabled={busy} onClick={() => void apply()} data-testid="button-apply-text-tidy"
            className="mt-2 min-h-9 rounded bg-primary px-3 font-black text-black disabled:opacity-50">
            {busy ? "바꾸는 중…" : `${pending.length}장 글 통일 적용`}
          </button>
        : <p className="mt-2 text-amber-300">게임 서버가 아직 새 버전이 아니에요. 배포가 끝나면 이 버튼이 켜져요.</p>)}
      {log && <p className="mt-2 text-neutral-300">{log}</p>}
    </section>
  );
}
