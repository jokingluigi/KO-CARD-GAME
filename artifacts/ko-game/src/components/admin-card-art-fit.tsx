import { useCallback, useEffect, useState } from "react";
import { CARD_ART_FIT_20261224 as TABLE, type CardArtFit } from "../lib/card-art-fit-20261224";
import { artFitPatch, artFitSurprises, type ArtFitCard } from "../lib/card-art-fit";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");

/**
 * 레전더리·챔피언 등급 카드의 그림 크기·위치를 한 번에 맞추는 칸 (2026-12-24).
 * - 그림 크기·위치가 표의 '맞추기 전' 값과 같은 카드만 바꾼다. 관리자가 그 뒤 직접 조절한 카드는 건드리지 않는다
 * - 카드마다 저장 뒤 그림 크기·위치 말고 다른 값이 바뀌었는지 확인하고, 이상하면 바로 멈춘다
 * - '되돌리기'로 맞추기 전 값으로 언제든 돌아갈 수 있다
 */
export function AdminCardArtFit({ onUnauthorized, onApplied }: { onUnauthorized: () => void; onApplied?: () => void }) {
  const [cards, setCards] = useState<ArtFitCard[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`${base}/api/admin/cards`, { credentials: "include" });
    if (response.status === 401) { onUnauthorized(); return; }
    if (!response.ok) { setLog("카드 목록을 불러오지 못했어요."); return; }
    setCards(((await response.json()) as { cards: ArtFitCard[] }).cards.filter((card) => TABLE[card.id]));
  }, [onUnauthorized]);
  useEffect(() => { void load(); }, [load]);

  if (!cards) return null;
  const jobs = (way: "FIT" | "UNDO") => cards.flatMap((card) => {
    const row = TABLE[card.id]!;
    const patch = way === "FIT" ? artFitPatch(card, row.from, row.to) : artFitPatch(card, row.to, row.from);
    return patch ? [{ card, patch }] : [];
  });
  const pending = jobs("FIT");
  const applied = jobs("UNDO");
  const custom = cards.length - pending.length - applied.length;

  async function run(list: { card: ArtFitCard; patch: CardArtFit }[], doneText: string) {
    setBusy(true);
    let ok = 0;
    try {
      for (const { card, patch } of list) {
        const response = await fetch(`${base}/api/admin/cards/${encodeURIComponent(card.id)}`, {
          method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...card, ...patch }),
        });
        if (response.status === 401) { onUnauthorized(); return; }
        if (!response.ok) { setLog(`${card.name}: 저장에 실패해서 멈췄어요. (${ok}장 완료)`); return; }
        const after = ((await response.json()) as { card: ArtFitCard }).card;
        const surprises = artFitSurprises(card, after, patch);
        if (surprises.length) { setLog(`${card.name}: 그림 크기 말고 다른 값(${surprises.join(", ")})이 달라져서 멈췄어요. (${ok}장 완료)`); return; }
        ok++;
        setLog(`${ok} / ${list.length}장 바꾸는 중…`);
      }
      setLog(`${ok}장${doneText}`);
    } finally {
      setBusy(false);
      await load();
      onApplied?.();
    }
  }

  return (
    <section className="mb-3 rounded border border-neutral-800 bg-neutral-950 p-3 text-xs" data-testid="card-art-fit">
      <div className="text-sm font-black">그림 크기 맞추기 (레전더리·챔피언 등급)</div>
      <p className="mt-1 text-neutral-400">
        그림 크기와 위치만 바뀌고 효과·능력치는 그대로예요. 맞출 카드 {pending.length}장
        {applied.length ? ` · 이미 맞춤 ${applied.length}장` : ""}
        {custom ? ` · 직접 조절한 카드 ${custom}장은 그대로 둬요` : ""}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {pending.length > 0 && <button type="button" disabled={busy} data-testid="button-apply-art-fit"
          onClick={() => void run(pending, "의 그림 크기를 맞췄어요. 효과는 그대로예요.")}
          className="min-h-11 rounded bg-primary px-3 font-black text-black disabled:opacity-50">
          {busy ? "바꾸는 중…" : `${pending.length}장 그림 크기 한 번에 맞추기`}
        </button>}
        {applied.length > 0 && <button type="button" disabled={busy} data-testid="button-undo-art-fit"
          onClick={() => void run(applied, "을 맞추기 전 크기로 되돌렸어요.")}
          className="min-h-11 rounded border border-neutral-600 px-3 font-black text-neutral-200 disabled:opacity-50">
          {applied.length}장 되돌리기
        </button>}
      </div>
      {log && <p className="mt-2 text-neutral-300" role="status">{log}</p>}
    </section>
  );
}
