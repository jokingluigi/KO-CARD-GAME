import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminConfirm } from "./admin-confirm";
import { tagLabel, updateTagLabels } from "@/lib/tag-labels";
import { defaultTagWeapon, setTagWeapons, strikeChoice } from "./strike-model";
import { WeaponPicker } from "./weapon-picker";
import type { AttackWeapon, TagWeapon } from "@workspace/game-engine/attack-weapon";
import { adminFetch, Button, Chip, EditorPane, errorText, Field, ListPane, ListRow, Notice, Panel, RARITY_KO, SaveLine, Split, STATUS_KO, useAutosave, useMobileEditing } from "./admin-kit";

type Card = { id: string; name: string; cardType: "WRESTLER" | "TECHNIQUE"; tags: string[]; status: string; rarity: string; cost: number; attack: number; health: number; imageUrl?: string | null; keywords?: string[]; attackWeapon?: string | null };
type TagData = { tags: string[]; cards: Card[]; labels?: Record<string, string>; weapons?: Record<string, TagWeapon> };

/** 태그 — 태그 이름을 고치고, 카드 여러 장에 한 번에 붙이거나 떼요. */
export function AdminTagManager({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [data, setData] = useState<TagData | null>(null);
  const [selected, setSelected] = useState("");
  const [tagSearch, setTagSearch] = useState("");
  const [cardSearch, setCardSearch] = useState("");
  const [show, setShow] = useState<"ALL" | "ON" | "OFF">("ALL");
  const [rarity, setRarity] = useState("");
  const [status, setStatus] = useState("");
  const [cost, setCost] = useState("");
  const [cardType, setCardType] = useState<"" | "WRESTLER" | "TECHNIQUE">("");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [rename, setRename] = useState<{ tag: string; name: string } | null>(null);
  const busy = useRef(false);
  const mobile = useMobileEditing();

  const load = useCallback(async () => {
    const body = await adminFetch<TagData>("/tags", { cache: "no-store" }, onUnauthorized);
    setTagWeapons(body.weapons); setData(body); updateTagLabels(body.labels ?? {});
    return body;
  }, [onUnauthorized]);
  useEffect(() => { void load().then((b) => setSelected((s) => s || b.tags[0] || "")).catch((e) => setNotice({ tone: "error", text: errorText(e, "태그를 불러오지 못했어요.") })); }, [load]);

  const label = useCallback((key: string) => tagLabel(key, data?.labels ?? {}), [data]);
  useEffect(() => { setChecked(new Set()); setRename(selected ? { tag: selected, name: label(selected) } : null); }, [selected]);

  const renameSave = useAutosave(rename?.tag ?? null, rename, async (next) => {
    if (!next.name.trim()) throw new Error("태그 이름을 써 주세요.");
    await adminFetch(`/tags/${encodeURIComponent(next.tag)}`, { method: "PATCH", json: { displayName: next.name.trim() } }, onUnauthorized);
    await load();
    return "이름 저장됨";
  });

  async function run(task: () => Promise<unknown>, ok: string) {
    if (busy.current) return false;
    busy.current = true; setNotice(null);
    try { const result = await task(); await load(); setNotice({ tone: "ok", text: ok + (result && typeof result === "object" && "affectedCards" in result ? ` (${(result as { affectedCards: number }).affectedCards}장 바뀜)` : "") }); return true; }
    catch (e) { setNotice({ tone: "error", text: errorText(e) }); return false; }
    finally { busy.current = false; }
  }
  async function saveWeapon(weapon: AttackWeapon | null, priority: TagWeapon["priority"]) {
    await run(() => adminFetch(`/tags/${encodeURIComponent(selected)}/weapon`, { method: "PATCH", json: { weapon, priority } }, onUnauthorized), weapon ? "기본 무기를 저장했어요." : "기본 무기를 비웠어요.");
  }
  async function addTag() {
    const name = window.prompt("새 태그 이름을 써 주세요.");
    if (!name?.trim()) return;
    if (await run(() => adminFetch("/tags", { method: "POST", json: { name: name.trim() } }, onUnauthorized), `'${name.trim()}' 태그를 만들었어요.`)) { setSelected(name.trim()); mobile.open(); }
  }
  async function removeTag() {
    const count = data?.cards.filter((c) => c.tags.includes(selected)).length ?? 0;
    if (!(await adminConfirm(`'${label(selected)}' 태그를 지울까요?${count ? `\n붙어 있는 카드 ${count}장에서도 떨어져요.` : ""}\n이 태그를 쓰는 카드 효과가 있다면 작동하지 않게 돼요.`))) return;
    if (await run(() => adminFetch(`/tags/${encodeURIComponent(selected)}`, { method: "DELETE" }, onUnauthorized), "태그를 지웠어요.")) { setSelected(data?.tags.find((t) => t !== selected) ?? ""); mobile.back(); }
  }
  async function bulk(attached: boolean) {
    const ids = [...checked]; if (!ids.length) return;
    if (await run(() => adminFetch(`/tags/${encodeURIComponent(selected)}/cards`, { method: "PATCH", json: { cardIds: ids, attached } }, onUnauthorized), `${ids.length}장에 '${label(selected)}' 태그를 ${attached ? "붙였어요" : "뗐어요"}.`)) setChecked(new Set());
  }
  async function toggleOne(card: Card) {
    const attached = !card.tags.includes(selected);
    await run(() => adminFetch(`/tags/${encodeURIComponent(selected)}/cards/${encodeURIComponent(card.id)}`, { method: "PATCH", json: { attached } }, onUnauthorized), `${card.name}에 태그를 ${attached ? "붙였어요" : "뗐어요"}.`);
  }

  const cards = useMemo(() => (data?.cards ?? [])
    .filter((c) => cardSearch.trim().split(/\s+/).filter(Boolean).every((w) => c.name.includes(w) || c.tags.some((t) => label(t).includes(w))))
    .filter((c) => !cardType || c.cardType === cardType)
    .filter((c) => (!status || c.status === status) && (cost === "" || c.cost === Number(cost)))
    .filter((c) => show === "ALL" || (show === "ON") === c.tags.includes(selected))
    .filter((c) => !rarity || c.rarity === rarity)
    .sort((a, b) => Number(b.tags.includes(selected)) - Number(a.tags.includes(selected)) || a.name.localeCompare(b.name, "ko")), [data, cardSearch, show, rarity, status, cost, cardType, selected, label]);

  if (!data) return notice ? <Notice tone="error">{notice.text}</Notice> : <p className="text-sm text-neutral-400">불러오는 중…</p>;
  const tags = data.tags.filter((t) => !tagSearch.trim() || label(t).includes(tagSearch.trim()));
  const countOf = (t: string) => data.cards.filter((c) => c.tags.includes(t)).length;
  const allShownChecked = cards.length > 0 && cards.every((c) => checked.has(c.id));

  return (
    <div className="ak-page">
      <Split editing={mobile.editing}
        list={<ListPane actions={<button type="button" onClick={() => void addTag()}>+ 새 태그</button>} search={tagSearch} onSearch={setTagSearch} placeholder="태그 찾기" count={`태그 ${data.tags.length}개`}>
          {tags.map((t) => <ListRow key={t} selected={t === selected} onClick={() => { void renameSave.flush(); setSelected(t); mobile.open(); }} title={label(t)} badge={`${countOf(t)}장`} tone={countOf(t) ? "on" : "off"} />)}
        </ListPane>}
        editor={<EditorPane onBack={() => { void renameSave.flush(); mobile.back(); }} status={<SaveLine state={renameSave.state} idle={`카드 ${countOf(selected)}장에 붙어 있어요`} />} right={selected && <Button kind="danger" onClick={() => void removeTag()}>태그 지우기</Button>}>
          {selected && rename && <>
            <Panel>
              <Field label="태그 이름" hint="이름만 바뀌어요. 붙어 있는 카드와 카드 효과는 그대로 작동해요."><input value={rename.name} maxLength={30} onChange={(e) => setRename({ ...rename, name: e.target.value })} /></Field>
            </Panel>
            {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
            {(() => {
              const mine = data.weapons?.[selected] ?? null, basic = defaultTagWeapon(selected);
              const wrestlers = data.cards.filter((c) => c.cardType === "WRESTLER" && c.tags.includes(selected));
              const using = wrestlers.filter((c) => { const choice = strikeChoice(c); return choice.from === "tag" && choice.hint === selected; }).length;
              return <Panel title="이 태그의 기본 무기" hint="무기를 따로 정하지 않은 선수가 공격할 때 쓰는 이펙트예요. 보이는 모습만 바뀌고 공격력·효과는 그대로예요.">
                <WeaponPicker value={mine?.weapon ?? null} auto={basic} pickedNote="이 태그가 붙은 새 카드는 자동으로 이 무기를 써요" emptyLabel="정하지 않음" autoReason={basic ? "처음부터 정해져 있는 무기예요" : "무기를 정해 두면 새 카드가 자동으로 따라 써요"} onChange={(weapon) => void saveWeapon(weapon, mine?.priority ?? 0)} />
                {mine && <Field label="한 카드에 태그가 여러 개일 때"><select value={mine.priority} onChange={(e) => void saveWeapon(mine.weapon, Number(e.target.value) as TagWeapon["priority"])}><option value={1}>이 태그 무기를 먼저 써요</option><option value={0}>보통</option><option value={-1}>다른 태그 무기에 양보해요</option></select></Field>}
                <p className="ak-hint">이 태그 선수 {wrestlers.length}장 중 {using}장이 이 무기를 쓰고 있어요.{wrestlers.length > using ? " 나머지는 카드 그림에 맞춰 이미 정해진 무기를 써요. 바꾸려면 카드 화면에서 골라 주세요." : ""}</p>
              </Panel>;
            })()}
            <Panel title="카드에 붙이기 · 떼기" hint="카드를 하나씩 눌러 바로 붙이거나 떼요. 여러 장은 체크한 뒤 아래 버튼을 누르세요.">
              <div className="ak-row-actions">
                <input className="ak-search" style={{ flex: 1, minWidth: 160 }} placeholder="카드 이름·태그 찾기 (여러 단어 가능)" value={cardSearch} onChange={(e) => setCardSearch(e.target.value)} />
                <select aria-label="카드 종류" className="ak-search" value={cardType} onChange={(e) => setCardType(e.target.value as typeof cardType)}><option value="">선수·주문 전체</option><option value="WRESTLER">선수</option><option value="TECHNIQUE">주문</option></select>
                <select aria-label="카드 등급" className="ak-search" value={rarity} onChange={(e) => setRarity(e.target.value)}><option value="">모든 등급</option>{["NORMAL", "EPIC", "LEGENDARY", "CHAMPION"].map((r) => <option key={r} value={r}>{RARITY_KO[r]}</option>)}</select>
                <select aria-label="공개 상태" className="ak-search" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">모든 상태</option><option value="PUBLISHED">공개</option><option value="DRAFT">미공개</option><option value="DISABLED">비활성</option></select>
                <select aria-label="카드 비용" className="ak-search" value={cost} onChange={(e) => setCost(e.target.value)}><option value="">모든 비용</option>{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}골드</option>)}</select>
              </div>
              <div className="ak-chips">
                {([["ALL", "전체"], ["ON", "붙은 카드"], ["OFF", "안 붙은 카드"]] as const).map(([v, l]) => <Chip key={v} on={show === v} onClick={() => setShow(v)}>{l}</Chip>)}
              </div>
              <div className="ak-row-actions" style={{ alignItems: "center" }}>
                <Button kind="ghost" onClick={() => setChecked(allShownChecked ? new Set() : new Set(cards.map((c) => c.id)))}>{allShownChecked ? "체크 모두 풀기" : `보이는 ${cards.length}장 모두 체크`}</Button>
                <Button kind="primary" disabled={!checked.size} onClick={() => void bulk(true)}>체크한 {checked.size}장에 붙이기</Button>
                <Button disabled={!checked.size} onClick={() => void bulk(false)}>체크한 {checked.size}장에서 떼기</Button>
              </div>
              <ul className="ak-checklist">
                {cards.map((c) => {
                  const on = c.tags.includes(selected);
                  return (
                    <li key={c.id} data-on={on || undefined}>
                      <input type="checkbox" aria-label={`${c.name} 체크`} checked={checked.has(c.id)} onChange={() => setChecked((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} />
                      <span className="ak-thumb" style={c.imageUrl ? { backgroundImage: `url(${c.imageUrl})`, width: 30, height: 38 } : { width: 30, height: 38 }} />
                      <span className="ak-row-main"><b>{c.name}</b><small>{c.cardType === "TECHNIQUE" ? "주문" : "선수"} · {c.cost}골드{c.cardType === "TECHNIQUE" ? "" : ` · ${c.attack}/${c.health}`} · {RARITY_KO[c.rarity] ?? c.rarity}{c.status !== "PUBLISHED" ? ` · ${STATUS_KO[c.status] ?? c.status}` : ""} · {c.tags.map(label).join(", ") || "태그 없음"}</small></span>
                      <Chip on={on} onClick={() => void toggleOne(c)}>{on ? "붙어 있음" : "붙이기"}</Chip>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </>}
        </EditorPane>}
      />
    </div>
  );
}
