import { useState } from "react";
import { Hammer } from "lucide-react";
import { maxCardCopies } from "@workspace/game-engine/rules";

/** 제작 한도는 기존 등급 규칙을 사용하고, 최종 결제는 확인창에서 진행한다. */
export function CardCraftControls({
  rarity,
  owned,
  unitCost,
  balance,
  unlimited,
  busy,
  onCraft,
}: {
  rarity: string;
  owned: number;
  unitCost: number;
  balance: number;
  unlimited: boolean;
  busy: boolean;
  onCraft: (quantity: number) => void;
}) {
  const [requested, setRequested] = useState(1);
  const limit = maxCardCopies(rarity),
    remaining = Math.max(0, limit - owned);
  const quantity = Math.min(requested, Math.max(1, remaining));
  const totalCost = unitCost * quantity;
  const insufficient = !unlimited && balance < totalCost;
  if (!remaining)
    return (
      <p className="text-sm text-amber-200" role="status">
        제작 한도 도달 · 최대 {limit}장
      </p>
    );
  return (
    <section aria-label="카드 제작" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="craft-quantity" className="font-bold text-neutral-300">
          제작 수량
        </label>
        <select
          id="craft-quantity"
          value={quantity}
          disabled={busy}
          onChange={(e) => setRequested(Number(e.target.value))}
          className="min-h-11 rounded border border-neutral-600 bg-neutral-900 px-3 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {Array.from({ length: remaining }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}장
            </option>
          ))}
        </select>
        <span className="text-xs text-neutral-400">
          제작 후 {owned + quantity}/{limit}장 보유
        </span>
      </div>
      <p aria-live="polite">
        총 제작 비용:{" "}
        <strong className="whitespace-nowrap text-amber-200">
          {totalCost.toLocaleString()} 프리즘
        </strong>
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy || insufficient}
          onClick={() => onCraft(quantity)}
          className="flex min-h-11 items-center justify-center gap-2 rounded bg-amber-400 px-3 py-2.5 font-black text-black disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Hammer className="h-4 w-4" />
          {quantity}장 제작
        </button>
        {remaining > 1 && (
          <button
            type="button"
            disabled={busy || (!unlimited && balance < unitCost * remaining)}
            onClick={() => onCraft(remaining)}
            className="min-h-11 rounded border border-amber-500 px-3 py-2.5 font-black text-amber-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            최대 제작 ({remaining}장)
          </button>
        )}
      </div>
      {insufficient && (
        <p className="text-xs text-red-300" role="status">
          프리즘이 부족합니다. 수량을 줄이거나 프리즘을 더 모아 주세요.
        </p>
      )}
      {!insufficient &&
        !unlimited &&
        balance < unitCost * remaining &&
        remaining > 1 && (
          <p className="text-xs text-neutral-400">
            최대 {remaining}장 제작에는{" "}
            {(unitCost * remaining).toLocaleString()} 프리즘이 필요합니다.
          </p>
        )}
    </section>
  );
}
