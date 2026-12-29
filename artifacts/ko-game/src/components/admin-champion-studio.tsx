import {compareCreation} from '../lib/admin-creation-sort';
import { rememberOpened } from "../lib/admin-items";
import { AdminAudioField } from "./admin-audio-field";
import { MusicTrackEditor } from "./music-track-editor";
import { ImageDisplaySlider } from "./image-display-slider";
import { DEFAULT_IMAGE_DISPLAY_SETTINGS, type ImageDisplaySettings } from "../game/cards/types";
import {NEW_CHAMPION_PORTRAIT_DISPLAY} from '../lib/champion-portrait-display';
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CHAMPION_USAGE_LABELS, CHAMPION_USAGE_TYPES, championUsageType, type ChampionUsageType } from "@workspace/game-engine";
import { adminConfirm } from "./admin-confirm";
import { championRecordToDefinition, type PublishedChampionRecord } from "../game/champions/published-champions";
import { CardArtwork } from "./card-artwork";
import "./admin-card-studio.css";
import { ChampionDialogueEditor } from "./champion-dialogue-editor";
import { type ChampionPresentationLines } from "../game/champions/types";
import { checkCardText } from "@/lib/card-text-spelling";
import { autoFixedText, SpellingHelper, useSpellingAuto } from "./spelling-helper";
import { AdminEmbedContext, useEmbeddedEditor } from "./admin-editor-sections";
import {
  adminFetch, Chip, errorText, Field, Grid, ImagePick, ListPane, ListRow, matchesSearch, MoreMenu, NumberInput,
  SaveLine, SectionJump, Split, STATUS_KO, statusTone, Toggle, uploadAdminImage, useAdminSaveGuards, useMobileEditing, type SaveState,
} from "./admin-kit";

type Champion = PublishedChampionRecord & { [key: string]: unknown; status: "DRAFT" | "PUBLISHED" | "DISABLED"; version: number; updatedAt?: string };

/** Keys that are only words on screen — everything else in the built champion is "what it does". */
const WORDS = new Set(["name", "description", "rewardText", "introLineOne", "introLineTwo", "presentationLines", "imageUrl", "imageAssetId", "questCompletedPortraitUrl", "questCompletedPortraitAssetId", "version", "status", "imageDisplayMode", "imageScale", "imagePositionX", "imagePositionY", "questCompleteAudioUrl", "questCompleteAudioAssetId", "questCompleteAudioVolume", "questCompleteAudioEnabled", "questCompletedPortraitEnabled"]);
function behaviour(c: Champion) {
  try { return JSON.stringify(championRecordToDefinition(c), (k, v) => (WORDS.has(k) ? undefined : v)); } catch { return "error"; }
}
const TEXT_FIELDS = ["name", "abilityText", "questText", "upgradedAbilityText", "gameStartAbilityText"] as const;

/** 챔피언 편집 — 카드 편집처럼 고치면 바로 저장돼요. 글을 바꿔 능력이 달라지면 먼저 물어봐요. */
const DIALOGUE_TAB = "대사";
/** 피니셔 조건·연결 카드는 복잡해서 자세한 편집기로 고친다(저장 단추). */
const FINISHER_TABS = [["피니셔 준비", "준비 조건"], ["피니셔 연결", "완료하면 받을 피니셔"]] as const;
const PRESENTATION_TAB = "연출 · 스프라이트";
const JUMPS = [["base", "기본"], ["ability", "능력"], ["quest", "피니셔 준비"], ["music", "음악"], ["art", "초상화"]] as const;

export function AdminChampionStudio({ onUnauthorized, advancedEditor, presentationEditor, onTestGame }: { onUnauthorized: () => void; /** The full editor, opened on this same screen. */ advancedEditor: (props: { id: string; onDone: (id?: string) => void }) => ReactNode; /** Sprites, entrance pose and finisher presentation for one champion. */ presentationEditor?: (props: { championId: string; onClose: () => void }) => ReactNode; onTestGame: (id: string) => void }) {
  const embedded = useEmbeddedEditor([PRESENTATION_TAB, DIALOGUE_TAB]);
  const advanced = embedded.section;
  const [list, setList] = useState<Champion[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Champion | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [decision, setDecision] = useState(false);
  const [draftHidden, setDraftHidden] = useState<string[] | null>(null);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | Champion["status"]>("ALL");
  const [sort,setSort]=useState<"default"|"created"|"oldest">("default");
  const [uploading, setUploading] = useState(false);
  const saved = useRef<Champion | null>(null);
  const timer = useRef<number | null>(null);
  const saving = useRef<Promise<boolean> | null>(null);
  const sectionRequest = useRef(0);
  const mobile = useMobileEditing("champion", () => { flushNowRef.current(); if (embedded.section) void embedded.go(null); });
  const [spellAuto, setSpellAuto] = useSpellingAuto();
  const [spellUndo, setSpellUndo] = useState<{ field: string; label: string; onUndo: () => void } | null>(null);
  const spellNames = useMemo(() => (list ?? []).map((c) => c.name), [list]);
  useEffect(() => {
    const c = draft;
    if (!c || autoFixOnOpen.current !== c.id || !list) return;
    autoFixOnOpen.current = null;
    if (!spellAuto) return;
    const patch: Partial<Champion> = {};
    for (const field of ["abilityText", "questText", "questRewardText", "upgradedAbilityText", "gameStartAbilityText"] as const) {
      const value = String(c[field] ?? ""); const fixed = value ? autoFixedText(value, spellNames) : null;
      if (fixed !== null) (patch as Record<string, string>)[field] = fixed;
    }
    // 소개 글도 같이(일반 문장 규칙). 이름은 다른 글이 부르는 이름이라 자동으로 바꾸지 않는다.
    const descFixed = c.description ? autoFixedText(String(c.description), spellNames, "prose") : null;
    if (descFixed !== null) patch.description = descFixed;
    const fields = Object.keys(patch) as Array<keyof Champion>;
    if (!fields.length) return;
    const before = Object.fromEntries(fields.map((f) => [f, c[f]])) as Partial<Champion>;
    change(patch, 300);
    setSpellUndo({ field: String(fields[0]), label: "챔피언을 열 때 맞춤법을 자동으로 고쳤어요.", onUndo: () => { setSpellUndo(null); change(before, 300); } });
  }, [draft, list, spellAuto, spellNames]);

  /** Effect-text box with the spelling helper under it (shown only when there is something to fix). */
  function TextBox({ field, label, rows = 3 }: { field: "abilityText" | "questText" | "questRewardText" | "upgradedAbilityText" | "gameStartAbilityText"; label: string; rows?: number }) {
    const value = String(draft?.[field] ?? "");
    const fixes = checkCardText(value, spellNames).length;
    return (
      <>
        <Field label={label}><textarea rows={rows} value={value} onChange={(e) => { setSpellUndo(null); change({ [field]: e.target.value } as Partial<Champion>, 1100); }}
          onBlur={() => { if (!spellAuto) return; const fixed = autoFixedText(value, spellNames); if (fixed === null) return; change({ [field]: fixed } as Partial<Champion>, 300); setSpellUndo({ field, label: "맞춤법을 자동으로 고쳤어요.", onUndo: () => { setSpellUndo(null); change({ [field]: value } as Partial<Champion>, 300); } }); }} /></Field>
        {(fixes > 0 || spellUndo?.field === field) && <SpellingHelper text={value} names={spellNames} onApply={(text) => { setSpellUndo(null); change({ [field]: text } as Partial<Champion>, 300); }} auto={spellAuto} onAutoChange={setSpellAuto} undo={spellUndo?.field === field ? spellUndo : null} />}
      </>
    );
  }

  async function load() {
    try {
      const body = await adminFetch<{ champions: Champion[] }>("/champions", undefined, onUnauthorized);
      setList(body.champions);
      return body.champions;
    } catch (e) { setSave({ kind: "error", message: errorText(e, "챔피언을 불러오지 못했어요.") }); setList([]); return []; }
  }
  useEffect(() => {
    void load().then((all) => {
      const params = new URLSearchParams(window.location.search);
      const wanted = params.get("champion");
      const c = wanted ? all.find((x) => x.id === wanted) : undefined;
      if (wanted || params.has("section")) history.replaceState(history.state, "", window.location.pathname);
      if (c) { select(c, true); if(params.get("section")==="dialogue")void embedded.go(DIALOGUE_TAB); }
    });
    adminFetch<{ excludedChampionIds: string[] }>("/draft/champion-selection", { cache: "no-store" }).then((b) => setDraftHidden(b.excludedChampionIds)).catch(() => setDraftHidden(null));
  }, []);

  function flush() { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } }
  function select(c: Champion, fromLink = false) { flushNow(); saving.current = null; sectionRequest.current++; setSelectedId(c.id); setDraft(c); saved.current = c; setDecision(false); setSave({ kind: "idle" }); mobile.open(c.id, fromLink); rememberOpened('champion', c.id); autoFixOnOpen.current = c.id; }
  /** 챔피언을 열면(자동 고치기 켜짐) 저장된 능력·조건 글의 맞춤법을 고친다. 능력이 달라지면 평소처럼 확인을 묻는다. */
  const autoFixOnOpen = useRef<string | null>(null);

  async function persist(next: Champion, label = "저장됨") {
    setSave({ kind: "saving" });
    try {
      const { status: _s, createdAt: _c, updatedAt: _u, ...body } = next as Champion & { createdAt?: string };
      const task = adminFetch<{ champion: Champion }>(`/champions/${encodeURIComponent(next.id)}`, { method: "PATCH", json: { ...body, version: saved.current?.version ?? next.version } }, onUnauthorized);
      saving.current = task.then(()=>true,()=>false);
      const res = await task;
      if(saved.current?.id===res.champion.id)saved.current = res.champion;
      setList((l) => l?.map((c) => (c.id === res.champion.id ? res.champion : c)) ?? l);
      setDraft((d) => (d && d.id === res.champion.id ? { ...d, version: res.champion.version } : d));
      setSave({ kind: "saved", message: label });
      return true;
    } catch (e) { setSave({ kind: "error", message: errorText(e, "저장하지 못했어요. 값을 확인해 주세요.") }); return false; }
  }
  function check(next: Champion) {
    const before = saved.current;
    if (!before || before.id !== next.id) return;
    const textChanged = TEXT_FIELDS.some((k) => (next[k] ?? "") !== (before[k] ?? ""));
    if (!textChanged || behaviour(next) === behaviour(before)) { void persist(next); return; }
    setDecision(true);
    setSave({ kind: "dirty", message: "능력이 달라져요 — 아래에서 골라 주세요" });
  }
  const pending = useRef<Champion | null>(null);
  function flushNow() { if (timer.current && pending.current) { flush(); check(pending.current); } }
  async function openSection(label: string | null) {
    const request = ++sectionRequest.current;
    let task: Promise<boolean> | null;
    do {
      flushNow(); task = saving.current;
      if (task && !(await task)) return;
      if (request !== sectionRequest.current) return;
    } while (timer.current || task !== saving.current);
    await embedded.go(label);
  }
  const flushNowRef = useRef(flushNow); flushNowRef.current = flushNow;
  const draftRef = useRef(draft); draftRef.current = draft;
  useEffect(() => () => flushNowRef.current(), []);
  useAdminSaveGuards(decision ? "check" : save.kind, () => { if (timer.current) flushNow(); else if (save.kind === "error" && draft) check(draft); }, !!draft);
  function change(patch: Partial<Champion>, delay = 900) {
    setDraft((d) => {
      if (!d) return d;
      const next = { ...d, ...patch } as Champion;
      flush(); setDecision(false); setSave({ kind: "dirty" }); pending.current = next;
      timer.current = window.setTimeout(() => { timer.current = null; check(next); }, delay);
      return next;
    });
  }

  async function setStatus(status: Champion["status"]) {
    if (!draft) return;
    flushNow();
    try {
      const res = await adminFetch<{ champion?: Champion }>(`/champions/${encodeURIComponent(draft.id)}/status`, { method: "POST", json: { status } }, onUnauthorized);
      const updated = res.champion ?? (await load()).find((c) => c.id === draft.id);
      if (updated) { saved.current = updated; setDraft((d) => d && ({ ...d, status: updated.status, version: updated.version })); setList((l) => l?.map((c) => (c.id === updated.id ? updated : c)) ?? l); }
      setSave({ kind: "saved", message: `${STATUS_KO[status]}로 바꿨어요` });
    } catch (e) { setSave({ kind: "error", message: errorText(e, "상태를 바꾸지 못했어요.") }); }
  }
  async function create() {
    try {
      const res = await adminFetch<{ champion: Champion }>("/champions", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, json: { name: "새 챔피언", description: "", maxHealth: 20, abilityName: "고유 능력", abilityCost: 1, abilityText: "", abilityEffects: {}, hasQuest: false, imageDisplayMode: "cover", imageScale: 1, imagePositionX: 50, imagePositionY: 50, isCraftable: true, isStarterGrant: false } }, onUnauthorized);
      await load(); select(res.champion);
      setSave({ kind: "saved", message: "새 챔피언을 비활성으로 만들었어요. 이름부터 바꿔 주세요." });
    } catch (e) { setSave({ kind: "error", message: errorText(e, "챔피언을 만들지 못했어요.") }); }
  }
  async function duplicate() {
    if (!draft) return;
    flushNow();
    try {
      await adminFetch(`/champions/${encodeURIComponent(draft.id)}/duplicate`, { method: "POST" }, onUnauthorized);
      const all = await load();
      const copy = all.filter((c) => c.id !== draft.id && c.name.startsWith(draft.name)).sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")))[0];
      if (copy) select(copy);
      window.setTimeout(() => setSave({ kind: "saved", message: "복제했어요 (비활성)" }), 30);
    } catch (e) { setSave({ kind: "error", message: errorText(e, "복제하지 못했어요.") }); }
  }
  function reloadSelect(id?: string) {
    void load().then((all) => { const c = all.find((x) => x.id === (id ?? draft?.id)); if (c) select(c); });
  }
  async function remove() {
    if (!draft || !(await adminConfirm(`"${draft.name}" 챔피언을 지울까요?\n되살릴 수 없어요. 잠깐 숨기려면 "미공개"나 "비활성"을 쓰세요.`))) return;
    flush();
    try { await adminFetch(`/champions/${encodeURIComponent(draft.id)}`, { method: "DELETE" }, onUnauthorized); setList((l) => l?.filter((c) => c.id !== draft.id) ?? l); setDraft(null); setSelectedId(null); saved.current = null; mobile.back(); setSave({ kind: "saved", message: "지웠어요" }); }
    catch (e) { setSave({ kind: "error", message: errorText(e, "지우지 못했어요.") }); }
  }
  async function toggleDraft() {
    if (!draft || draftHidden === null) return;
    const excluded = !draftHidden.includes(draft.id);
    try { const b = await adminFetch<{ excludedChampionIds: string[] }>(`/draft/champions/${encodeURIComponent(draft.id)}/selection`, { method: "PATCH", json: { excluded } }, onUnauthorized); setDraftHidden(b.excludedChampionIds); setSave({ kind: "saved", message: excluded ? "드래프트에서 숨겼어요" : "드래프트에 다시 보여요" }); }
    catch (e) { setSave({ kind: "error", message: errorText(e) }); }
  }
  async function upload(file: File) {
    if (!draft) return;
    setUploading(true);
    try { const a = await uploadAdminImage(file, onUnauthorized); flush(); const next = { ...draft, ...NEW_CHAMPION_PORTRAIT_DISPLAY, imageAssetId: a.imageAssetId, imageUrl: a.imageUrl, imageUploadToken: a.imageUploadToken } as Champion; setDraft(next); await persist(next, "초상화를 바꿨어요"); }
    catch (e) { setSave({ kind: "error", message: errorText(e, "그림을 올리지 못했어요.") }); }
    finally { setUploading(false); }
  }

  const shown = useMemo(() => (list ?? []).filter((c) => (statusFilter === "ALL" || c.status === statusFilter) && matchesSearch(q, c.name, c.abilityName)).sort((a, b) => sort!=="default"?compareCreation(a,b,sort==="oldest"):(a.status === "PUBLISHED" ? 0 : 1) - (b.status === "PUBLISHED" ? 0 : 1) || a.name.localeCompare(b.name, "ko")), [list, q, sort, statusFilter]);
  const openRow = (c: Champion) => { if (c.id === selectedId && mobile.editing) return; if (advanced) void embedded.go(null, () => select(c)); else select(c); };
  const openRowRef = useRef(openRow); openRowRef.current = openRow;
  useEffect(() => {
    const open = (e: Event) => { const { kind, id } = (e as CustomEvent<{ kind: string; id: string }>).detail; const c = kind === "champion" ? list?.find((x) => x.id === id) : undefined; if (c) openRowRef.current(c); };
    window.addEventListener("ko-admin-open-item", open);
    return () => window.removeEventListener("ko-admin-open-item", open);
  }, [list]);
  const place = shown.findIndex((c) => c.id === selectedId);
  const step = (by: number) => { const c = shown[place + by]; if (c) openRow(c); };
  if (!list) return <p className="text-sm text-neutral-400">불러오는 중…</p>;
  const d = draft;

  const lines = (d?.presentationLines ?? {}) as ChampionPresentationLines;
  const adjust = (patch: Partial<ImageDisplaySettings>) => change(patch as Partial<Champion>, 600);
  const finisher = FINISHER_TABS.some(([id]) => id === advanced);
  const tabs: Array<[string | null, string]> = [[null, "기본 · 능력 · 음악 · 초상화"], [DIALOGUE_TAB, "대사"], [FINISHER_TABS[0][0], "피니셔 설정"], ...(presentationEditor ? [[PRESENTATION_TAB, "대전 그림 · 연출"] as [string, string]] : [])];

  return (
    <div className="ak-page">
      <Split editing={mobile.editing}
        list={<ListPane actions={<button type="button" onClick={() => void create()}>+ 새 챔피언</button>} search={q} onSearch={setQ} placeholder="이름이나 능력으로 찾기" count={`${shown.length}명 · 공개 ${list.filter((c) => c.status === "PUBLISHED").length}명`}
          filters={<>{([["ALL", "전체"], ["PUBLISHED", "공개"], ["DRAFT", "미공개"], ["DISABLED", "비활성"]] as const).map(([id, label]) => <Chip key={id} on={statusFilter === id} onClick={() => setStatusFilter(id)}>{label}</Chip>)}
            <select className="ak-sort" aria-label="챔피언 정렬" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="default">공개 · 이름 순</option><option value="created">최근 추가한 순</option><option value="oldest">먼저 추가한 순</option></select></>}>
          {shown.map((c) => <ListRow key={c.id} thumb={c.imageUrl} selected={c.id === selectedId} onClick={() => openRow(c)} title={c.name} sub={`체력 ${c.maxHealth} · ${c.abilityName}`} badge={STATUS_KO[c.status]} tone={statusTone(c.status)} />)}
        </ListPane>}
        editor={<section className="ak-edit kst-edit">{d && <>
          <header className="ak-head kst-head">
            <button type="button" className="ak-back" onClick={() => { flushNow(); mobile.back(); }}>← 목록</button>
            <div className="kst-step"><button type="button" className="ak-btn" aria-label="앞 챔피언" disabled={place < 1} onClick={() => step(-1)}>▲</button><button type="button" className="ak-btn" aria-label="다음 챔피언" disabled={place < 0 || place >= shown.length - 1} onClick={() => step(1)}>▼</button></div>
            <div className="kst-title"><b>{d.name || "(이름 없음)"}</b><SaveLine state={save} /></div>
            <div className="kst-status-switch" role="group" aria-label="챔피언 상태">{(["PUBLISHED", "DRAFT", "DISABLED"] as const).map((s) => <button key={s} type="button" data-status={s} aria-pressed={d.status === s} onClick={() => { if (d.status !== s) void setStatus(s); }}>{STATUS_KO[s]}</button>)}</div>
            <button type="button" className="ak-btn kst-test" onClick={() => { flushNow(); onTestGame(d.id); }}>테스트</button>
            <MoreMenu>
              <button type="button" onClick={() => { flushNow(); onTestGame(d.id); }}>이 챔피언으로 테스트 게임</button>
              <button type="button" onClick={() => void duplicate()}>복제하기</button>
              {draftHidden !== null && <button type="button" onClick={() => void toggleDraft()}>{draftHidden.includes(d.id) ? "드래프트에 다시 보이기" : "드래프트에서 숨기기"}</button>}
              <button type="button" className="is-danger" onClick={() => void remove()}>챔피언 지우기</button>
            </MoreMenu>
          </header>
          <nav className="ak-section-tabs" aria-label="편집할 내용 고르기">{tabs.map(([id, label]) => { const on = id === advanced || (finisher && id === FINISHER_TABS[0][0]); return <button key={label} type="button" className="ak-section-tab" aria-current={on ? "page" : undefined} onClick={() => { if (!on) void openSection(id); }}><b>{label}</b></button>; })}</nav>
          {finisher && <div className="kst-advanced-bar">{FINISHER_TABS.map(([id, label]) => <Chip key={id} on={advanced === id} onClick={() => { if (advanced !== id) void openSection(id); }}>{label}</Chip>)}<small>여기는 '저장'을 눌러야 반영돼요. 만들다 만 조건이 게임에 나가지 않게요.</small></div>}
          {advanced && <AdminEmbedContext.Provider value={embedded.embed}><div key={`${d.id}:${embedded.key}:${advanced === PRESENTATION_TAB ? "sprite" : advanced === DIALOGUE_TAB ? "dialogue" : "main"}`} className="ak-embedded-editor">
            {advanced === DIALOGUE_TAB
              ? <ChampionDialogueEditor key={d.id} champion={{id:d.id,name:d.name,status:d.status}} champions={(list??[]).map(c=>({id:c.id,name:c.name,status:c.status}))} value={d} onChange={patch=>change(patch as Partial<Champion>)} onUnauthorized={onUnauthorized}/>
              : advanced === PRESENTATION_TAB
              ? presentationEditor?.({ championId: d.id, onClose: () => embedded.done(d.id, reloadSelect, true) })
              : advancedEditor({ id: d.id, onDone: (id) => embedded.done(id, reloadSelect) })}
          </div></AdminEmbedContext.Provider>}
          {!advanced && <div className="kst-body">
            <div className="kst-preview">
              {d.imageUrl ? <CardArtwork src={d.imageUrl} alt="" className="aspect-[3/4] w-full rounded-lg" imageDisplayMode={d.imageDisplayMode} imageScale={d.imageScale} imagePositionX={d.imagePositionX} imagePositionY={d.imagePositionY} /> : <div className="kst-noart">초상화 없음</div>}
              <ImagePick label={d.imageUrl ? "초상화 바꾸기" : "초상화 올리기"} busy={uploading} onFile={(f) => void upload(f)} />
            </div>
            <div className="kst-fields">
              <SectionJump items={JUMPS} prefix="kch-" />
              {decision && saved.current && (
                <div className="kst-decision">
                  <b>이 글로 바꾸면 챔피언 능력이 달라져요</b>
                  <p className="ak-hint" style={{ margin: 0 }}>이 챔피언은 글(또는 이름)을 읽어서 작동하는 능력이 있어요. 글만 바꾸면 게임에서 능력이 바뀌거나 사라질 수 있어요.</p>
                  <div className="kst-decide">
                    <button type="button" onClick={() => { const back = { ...d }; TEXT_FIELDS.forEach((k) => { (back as Record<string, unknown>)[k] = saved.current![k]; }); setDraft(back); setDecision(false); setSave({ kind: "idle", message: "원래 글로 되돌렸어요" }); }}>원래 글로 되돌리기</button>
                    <button type="button" onClick={() => { setDecision(false); void persist(d, "능력도 새 글대로 바꿨어요"); }}>그래도 바꾸기</button>
                  </div>
                </div>
              )}
              <section className="ak-panel" id="kch-base">
                <Grid>
                  <Field label="이름"><input value={d.name} onChange={(e) => change({ name: e.target.value })} /></Field>
                  <Field label="최대 체력"><NumberInput value={d.maxHealth} min={1} max={99} onChange={(maxHealth) => change({ maxHealth }, 500)} /></Field>
                </Grid>
                {checkCardText(d.name, spellNames, "name").length > 0 && <SpellingHelper kind="name" title="이름 맞춤법" text={d.name} names={spellNames} onApply={(name) => change({ name }, 300)}
                  note="이름을 바꾸면, 이 이름을 적어 둔 카드·챔피언 글도 함께 고쳐 주세요." />}
                {/* 2026-12-09: '등장 용도'가 전체 편집 화면에만 있어 찾을 수 없었다(대표님 지적) → 기본 화면에 바로 */}
                <Field label="챔피언 등장 용도">
                  <select aria-label="챔피언 등장 용도" value={championUsageType(d)} onChange={(e) => {
                    const usageType = e.target.value as ChampionUsageType;
                    change(usageType === "STANDARD" ? { usageType } as Partial<Champion> : { usageType, isCraftable: false, isStarterGrant: false } as Partial<Champion>, 0);
                  }}>
                    {CHAMPION_USAGE_TYPES.map((type) => <option key={type} value={type}>{CHAMPION_USAGE_LABELS[type]}</option>)}
                  </select>
                </Field>
                <p className="kst-note">'퀘스트 변신 전용'은 덱을 짤 때 고르는 목록에서 빠지고, 피니셔로 변신할 때만 쓰여요. 'NPC 전용'은 AI 상대용이에요.</p>
                {/* 2026-12-12: 이름·소개 글도 맞춤법 검사(대표님 요청). 이름은 제안만, 소개 글은 효과 글처럼 자동 고치기를 따른다. */}
                <Field label="소개 글"><textarea rows={2} value={d.description} onChange={(e) => { setSpellUndo(null); change({ description: e.target.value }); }}
                  onBlur={() => { if (!spellAuto) return; const before = d.description ?? ""; const fixed = autoFixedText(before, spellNames, "prose"); if (fixed === null) return; change({ description: fixed }, 300); setSpellUndo({ field: "description", label: "소개 글 맞춤법을 자동으로 고쳤어요.", onUndo: () => { setSpellUndo(null); change({ description: before }, 300); } }); }} /></Field>
                {(checkCardText(d.description ?? "", spellNames, "prose").length > 0 || spellUndo?.field === "description") && <SpellingHelper kind="prose" title="소개 글 맞춤법" text={d.description ?? ""} names={spellNames} onApply={(description) => { setSpellUndo(null); change({ description }, 300); }} undo={spellUndo?.field === "description" ? spellUndo : null} />}
                {championUsageType(d) === "STANDARD" && <div className="kst-toggles">
                  <Toggle label="프리즘으로 만들 수 있어요" checked={Boolean(d.isCraftable)} onChange={(isCraftable) => change({ isCraftable } as Partial<Champion>, 0)} />
                  <Toggle label="새 계정에 기본으로 주기" checked={Boolean(d.isStarterGrant)} onChange={(isStarterGrant) => change({ isStarterGrant } as Partial<Champion>, 0)} />
                </div>}
              </section>
              <section className="ak-panel" id="kch-ability">
                <h3>고유 능력</h3>
                <Grid>
                  <Field label="능력 이름"><input value={d.abilityName} onChange={(e) => change({ abilityName: e.target.value })} /></Field>
                  <Field label="비용 (골드)"><NumberInput value={d.abilityCost} min={0} max={20} onChange={(abilityCost) => change({ abilityCost }, 500)} /></Field>
                </Grid>
                {TextBox({ field: "abilityText", label: "능력 글" })}
                <h3>게임 시작 능력</h3>
                <p className="kst-note">첫 손패를 나누기 전에 한 번 저절로 나오는 능력이에요. 없으면 비워 두세요.</p>
                {(d.gameStartAbilityName || d.gameStartAbilityText) && <Field label="이름"><input value={d.gameStartAbilityName ?? ""} onChange={(e) => change({ gameStartAbilityName: e.target.value })} /></Field>}
                {TextBox({ field: "gameStartAbilityText", label: "시작 능력 글", rows: 2 })}
              </section>
              <section className="ak-panel" id="kch-quest">
                <h3>피니셔 준비 (퀘스트)</h3>
                {d.hasQuest ? <>
                  <Field label="이름"><input value={d.questName ?? ""} onChange={(e) => change({ questName: e.target.value })} /></Field>
                  {TextBox({ field: "questText", label: "준비 조건 글", rows: 2 })}
                  {TextBox({ field: "questRewardText", label: "완료하면 받는 것 글", rows: 2 })}
                </> : <p className="kst-note">이 챔피언은 피니셔 준비가 없어요.</p>}
                <button type="button" className="kst-link" onClick={() => void openSection(FINISHER_TABS[0][0])}>준비 조건과 피니셔 연결 고치기 →</button>
              </section>
              <section className="ak-panel" id="kch-music">
                <h3>음악</h3>
                <MusicTrackEditor label="등장 음악 — 경기 중 이 챔피언으로 바뀔 때" value={lines.ENTRANCE_MUSIC as never} onUploadingChange={setUploading}
                  onChange={(track) => { const next = { ...((draftRef.current?.presentationLines ?? {}) as Record<string, unknown>) }; if (track) next.ENTRANCE_MUSIC = track; else delete next.ENTRANCE_MUSIC; change({ presentationLines: next } as unknown as Partial<Champion>, 500); }} />
                {d.hasQuest && <AdminAudioField title="피니셔 준비를 마쳤을 때 음악" autoSave
                  value={{ assetId: d.questCompleteAudioAssetId ?? null, url: d.questCompleteAudioUrl ?? null, volume: Number(d.questCompleteAudioVolume ?? 100), enabled: Boolean(d.questCompleteAudioEnabled), uploadToken: null, fileName: null }}
                  onChange={(v) => change({ questCompleteAudioAssetId: v.assetId, questCompleteAudioUrl: v.url, questCompleteAudioVolume: v.volume, questCompleteAudioEnabled: v.enabled, ...(v.uploadToken ? { questCompleteAudioUploadToken: v.uploadToken } : {}) } as Partial<Champion>, v.assetId !== d.questCompleteAudioAssetId ? 0 : 600)}
                  onError={(message) => { if (message) setSave({ kind: "error", message: `음악 저장 실패: ${message}` }); }} onMessage={() => {}} />}
              </section>
              <section className="ak-panel" id="kch-art">
                <h3>초상화 맞추기</h3>
                {!d.imageUrl ? <p className="kst-note">아직 초상화가 없어요.</p> : <div className="kst-art">
                  <CardArtwork src={d.imageUrl} alt="" className="kst-art-card aspect-[3/4] rounded-lg" imageDisplayMode={d.imageDisplayMode} imageScale={d.imageScale} imagePositionX={d.imagePositionX} imagePositionY={d.imagePositionY} interactive onPositionChange={(position) => adjust(position)} />
                  <div className="kst-art-controls">
                    <div className="kst-chips">{([["COVER", "꽉 채우기"], ["CONTAIN", "전체 보기"], ["CUSTOM", "직접 맞추기"]] as const).map(([mode, label]) => <button key={mode} type="button" aria-pressed={String(d.imageDisplayMode).toUpperCase() === mode} onClick={() => adjust(mode === "CONTAIN" ? { imageDisplayMode: mode, imageScale: 1, imagePositionX: 50, imagePositionY: 50 } : { imageDisplayMode: mode })}>{label}</button>)}</div>
                    <ImageDisplaySlider label="크기" value={Number(d.imageScale ?? 1)} min={0.5} max={2} step={0.01} displayValue={`${Math.round(Number(d.imageScale ?? 1) * 100)}%`} onChange={(imageScale) => adjust({ imageScale })} testId="input-champion-image-scale" />
                    <ImageDisplaySlider label="좌우" value={Number(d.imagePositionX ?? 50)} min={0} max={100} step={0.1} displayValue={`${Math.round(Number(d.imagePositionX ?? 50))}`} onChange={(imagePositionX) => adjust({ imagePositionX })} testId="input-champion-image-position-x" />
                    <ImageDisplaySlider label="위아래" value={Number(d.imagePositionY ?? 50)} min={0} max={100} step={0.1} displayValue={`${Math.round(Number(d.imagePositionY ?? 50))}`} onChange={(imagePositionY) => adjust({ imagePositionY })} testId="input-champion-image-position-y" />
                    <div className="kst-chips"><button type="button" onClick={() => adjust({ ...DEFAULT_IMAGE_DISPLAY_SETTINGS })}>처음 크기로</button></div>
                    <small>그림을 손가락이나 마우스로 끌어서 옮길 수도 있어요. 게임을 시작할 때부터 쓰는 그림이에요.</small>
                  </div>
                </div>}
              </section>
            </div>
          </div>}
        </>}</section>}
      />
    </div>
  );
}
