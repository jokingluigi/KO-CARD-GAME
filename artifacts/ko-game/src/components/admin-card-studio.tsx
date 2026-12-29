import { HIT_SOUND_SLOTS } from "@workspace/game-engine/line-voice";
import { AdminLineVoice, AdminVoiceRequest, useCardLineVoices } from "./admin-line-voice";
import {prepareAdminCardTextSave,cardDraftStorage,readLocalCardDraft,writeLocalCardDraft,cardDraftMatches,clearLocalCardDraft,type LocalCardDraft} from '../lib/admin-card-autosave';
import { EMPTY_FILTERS, filterCards, type CardFilters, type ListCard } from "../lib/admin-card-list";
import { MISSING_LABEL, missingOf, rememberOpened, type MissingKind } from "../lib/admin-items";
import { AdminCardBoard, type CardAudit, type CardView } from "./admin-card-board";
import { AdminAudioField } from "./admin-audio-field";
import { ImageDisplaySlider } from "./image-display-slider";
import { resolveCardArt, useArtBounds } from "../lib/card-art-view";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AdminCardTextTidy } from "./admin-card-text-tidy";
import { adminConfirm } from "./admin-confirm";
import { MoreMenu, SectionJump, Toggle, useAdminSaveGuards, useMobileEditing } from "./admin-kit";
import { AdminEmbedContext, useEmbeddedEditor } from "./admin-editor-sections";
import { CardRenderer } from "./card-renderer";
import {summarizeCardEffects} from '../lib/card-effect-summary';
import { cardRecordToDefinition, type PublishedCardRecord } from "../game/cards/published-cards";
import { allowedCardRarities, CARD_RARITY_LABELS, DEFAULT_IMAGE_DISPLAY_SETTINGS, isTokenCard, normalizeImageDisplaySettings, type ImageDisplaySettings } from "../game/cards/types";
import { useTagLabels } from "../lib/tag-labels";
import "./admin-card-studio.css";
import { strikeChoice } from "./strike-model";
import { WeaponPicker, weaponReason } from "./weapon-picker";
import { isAttackWeapon } from "@workspace/game-engine/attack-weapon";
import { autoFixedText, SpellingHelper, useSpellingAuto } from "./spelling-helper";
import { checkCardText } from "@/lib/card-text-spelling";
import { saveAdminCardImage } from "@/lib/admin-card-image-save";

/** 카드 글은 먼저 자동 저장하고, 실제 효과 변경은 별도로 확인한다. */

const base = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/admin`;
type Status = "DRAFT" | "PUBLISHED" | "DISABLED";
type CardRow = PublishedCardRecord & {
  status: Status; version: number; updatedAt: string; tags?: string[];
  imageAssetId: string | null; imageUrl: string | null; [key: string]: unknown;
};
type SaveState = { kind: "idle" | "saving" | "saved" | "error" | "check"; message?: string };

const QUICK_KEYWORDS: Array<[string, string]> = [
  ["TAUNT", "도발"], ["RUSH", "러쉬"], ["SURPRISE", "기습"], ["DODGE", "회피"], ["DEFENSE", "방어"],
  ["LIFESTEAL", "흡혈"], ["REGEN", "치유"], ["IMMUNE", "면역"], ["MULTI_STRIKE", "연타"],
  ["ARMOR", "아머"], ["WANTED", "수배"], ["CANNOT_ATTACK", "공격불가"],
];


const SNIPPETS = ["등장:", "(L)/(R)", "퇴장:", "턴 종료:", "턴 시작:", "업그레이드:", "콤보:", "데미지", "묘지", "+1/+1"];
const STATUS_LABEL: Record<Status, string> = { PUBLISHED: "공개", DRAFT: "미공개", DISABLED: "비활성" };

function definitionOf(card: CardRow) {
  try { return cardRecordToDefinition(card); } catch { return null; }
}

/** Sections of the full card editor, shown as tabs next to "기본". */
const ADVANCED_SECTIONS = [["효과 및 조건", "사용 조건 · 효과 설정"], ["태그 · 키워드", "특수 키워드"]] as const;
/** 편집 화면 안에서 바로 뛰어갈 자리 */
const JUMPS = [["base", "기본"], ["text", "효과 글"], ["words", "키워드 · 태그"], ["lines", "대사 · 음악"], ["art", "그림"], ["weapon", "무기 · 소개"]] as const;
const ADVANCED_LABEL: Record<string, string> = { PROGRAM: "업그레이드", CONDITION: "조건", COUNTDOWN: "카운트다운", FUSION: "합체" };
/** 숫자가 함께 필요한 키워드 */
const KEYWORD_NUMBER: Record<string, { key: string; label: string; min: number }> = {
  ARMOR: { key: "armor", label: "아머 (피해 감소)", min: 0 },
  DODGE: { key: "dodgeCharges", label: "회피 횟수", min: 1 },
  COUNTDOWN: { key: "countdownTurns", label: "카운트다운 턴", min: 1 },
};

export function AdminCardStudio({ onUnauthorized, advancedEditor, onTestGame }: { onUnauthorized: () => void; /** The full editor, opened on this same screen. */ advancedEditor?: (props: { id: string; onDone: (id?: string) => void }) => ReactNode; onTestGame?: (id: string) => void }) {
  const embedded = useEmbeddedEditor();
  const advanced = embedded.section;
  const [cards, setCards] = useState<CardRow[] | null>(null);
  const voices = useCardLineVoices(onUnauthorized);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CardRow | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [filters, setFilterState] = useState<CardFilters>(() => {
    let sort = EMPTY_FILTERS.sort;
    try { const value = localStorage.getItem('ko-admin-card-sort'); if (['updated','name','cost','created','oldest'].includes(value ?? '')) sort = value as CardFilters['sort']; } catch { /* 기본 순서 */ }
    const missing = new URLSearchParams(window.location.search).get("missing") ?? "";
    return { ...EMPTY_FILTERS, sort, ...(missing in MISSING_LABEL ? { missing: missing as MissingKind, status: "PUBLISHED" as const } : {}) };
  });
  const setFilters = useCallback((patch: Partial<CardFilters>) => setFilterState((old) => ({ ...old, ...patch })), []);
  useEffect(()=>{try{localStorage.setItem('ko-admin-card-sort',filters.sort);}catch{}},[filters.sort]);
  const [view, setViewState] = useState<CardView>(() => {
    if (new URLSearchParams(window.location.search).get("view") === "table") return "table";
    try { return localStorage.getItem("ko-admin-card-view") === "table" ? "table" : "grid"; } catch { return "grid"; }
  });
  const setView = (next: CardView) => { setViewState(next); try { localStorage.setItem("ko-admin-card-view", next); } catch { /* 기억만 못 할 뿐 */ } };
  const [spellAuto, setSpellAuto] = useSpellingAuto();
  const [spellUndo, setSpellUndo] = useState<{ label: string; onUndo: () => void } | null>(null);
  const [draftHidden, setDraftHidden] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<{ before: string[]; after: string[]; text: string } | null>(null);
  const tagLabels = useTagLabels();
  const timer = useRef<number | null>(null);
  const saved = useRef<CardRow | null>(null);
  const activeId = useRef<string|null>(null);
  const draftRef = useRef<CardRow|null>(null); draftRef.current=draft;
  const saveTail = useRef<Promise<boolean>>(Promise.resolve(true));
  const imageUpload = useRef<Promise<boolean> | null>(null);
  const [isUploadingImage,setIsUploadingImage]=useState(false);
  const [imagePreview, setImagePreview] = useState<{cardId: string; url: string} | null>(null);
  useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview.url); }, [imagePreview]);
  const confirmed = useRef(new Map<string,CardRow>());
  const [recovery,setRecovery]=useState<LocalCardDraft|null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    const response = await fetch(`${base}/cards`, { credentials: "include" });
    if (response.status === 401) { onUnauthorized(); return; }
    if (!response.ok) { setSave({ kind: "error", message: "카드 목록을 불러오지 못했어요." }); return; }
    const list = ((await response.json()) as { cards: CardRow[] }).cards;
    setCards(list);
    for(const card of list)confirmed.current.set(card.id,card);
    return list;
  }, [onUnauthorized]);
  useEffect(() => {
    void load().then((list) => {
      // Back from "자세히 편집" (or a shared link): reopen that card.
      const params = new URLSearchParams(window.location.search);
      const wanted = params.get("card"), make = params.get("new");
      const card = wanted ? list?.find((c) => c.id === wanted) : undefined;
      if (wanted || make || params.has("missing") || params.has("view")) history.replaceState(history.state, "", window.location.pathname);
      if (card) void select(card, true);
      else if (make === "WRESTLER" || make === "TECHNIQUE") void createCard(make);
    });
    void fetch(`${base}/draft/card-selection`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { excludedCardIds?: string[] } | null) => setDraftHidden(body?.excludedCardIds ?? null))
      .catch(() => setDraftHidden(null));
  }, [load]);

  /** 편집을 닫고 목록으로. 저장하지 못한 글은 이 브라우저에 남아 있어 다시 열면 이어서 고칠 수 있다. */
  const mobile = useMobileEditing("card", () => { void flushNowRef.current(); activeId.current = null; setSelectedId(null); setDraft(null); draftRef.current = null; setDecision(null); setRecovery(null); setSave({ kind: "idle" }); if (embedded.section) void embedded.go(null); });
  const select = async (card: CardRow, fromLink = false) => {
    if(!(await flushNow()))return;
    activeId.current=card.id;
    const latest=confirmed.current.get(card.id)??card;
    const local=readLocalCardDraft(cardDraftStorage(),card.id);
    const restore=local&&!cardDraftMatches(local,latest)&&local.baseVersion===latest.version;
    if(local&&cardDraftMatches(local,latest))clearLocalCardDraft(cardDraftStorage(),card.id,local.editId);
    const next=restore?{...latest,...local.values} as CardRow:latest;
    setImagePreview(null);
    setSelectedId(card.id);setDraft(next);draftRef.current=next;saved.current=latest;setDecision(null);
    setRecovery(local&&!restore&&!cardDraftMatches(local,latest)?local:null);
    setSave(restore?{kind:'error',message:'저장하지 못했던 입력을 복구했어요. 다시 저장해 주세요.'}:{kind:'idle'});mobile.open(card.id,fromLink);rememberOpened('card',card.id);
    autoFixOnOpen.current=local?null:card.id;
  };
  /** 카드를 열면(자동 고치기 켜짐) 저장된 글의 맞춤법을 고쳐 '글만 바꾸기(효과 그대로)'로 저장한다. */
  const autoFixOnOpen = useRef<string | null>(null);

  /** 같은 화면의 저장 요청을 순서대로 보내 늦은 응답이 최신 입력을 덮지 않게 한다. */
  const lastProblem = useRef('');
  const persist = useCallback((given: CardRow, label = "저장됨", patch?: (card: CardRow) => Partial<CardRow>) => {
    let next=given;
    const local=readLocalCardDraft(cardDraftStorage(),next.id);
    const editId=local&&cardDraftMatches(local,next)?local.editId:undefined;
    const task=saveTail.current.catch(()=>false).then(async()=>{
      // 표에서 숫자만 바꿀 때는 보내기 직전의 최신 카드에 그 값만 얹는다(앞서 바꾼 다른 값이 되돌아가지 않게).
      if(patch){const now=confirmed.current.get(given.id)??given;next={...now,...patch(now)};}
      if(activeId.current===next.id)setSave({kind:'saving'});
      try {
        // 그림은 별도 저장한다. 늦게 끝난 글 저장이 새 그림이나 업로드 영수증을 덮어쓰지 않는다.
        const {status:_s,version:_v,updatedAt:_u,createdAt:_c,imageAssetId:_asset,imageUrl:_image,imageUploadToken:_token,...body}=next as CardRow&{createdAt?:string};
        const response=await fetch(`${base}/cards/${encodeURIComponent(next.id)}`,{method:'PATCH',credentials:'include',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        if(response.status===401){onUnauthorized();throw Error('로그인이 만료됐어요. 다시 로그인한 뒤 저장해 주세요.');}
        if(!response.ok){const b=await response.json().catch(()=>({}));throw Error(b.message??'저장하지 못했어요. 값을 확인해 주세요.');}
        const card=((await response.json())as{card:CardRow}).card;
        confirmed.current.set(card.id,card);
        if(saved.current?.id===card.id)saved.current=card;
        setCards(list=>list?.map(c=>c.id===card.id?card:c)??list);
        setDraft(d=>d&&d.id===card.id?{...card,...pendingChanges(d,next)}:d);
        if(editId)clearLocalCardDraft(cardDraftStorage(),card.id,editId);
        if(activeId.current===card.id)setSave(readLocalCardDraft(cardDraftStorage(),card.id)?{kind:'idle',message:'추가 입력 저장 대기 중…'}:{kind:'saved',message:label});
        return true;
      }catch(error){lastProblem.current=error instanceof Error?error.message:'저장하지 못했어요. 다시 저장해 주세요.';if(activeId.current===next.id)setSave({kind:'error',message:lastProblem.current});return false;}
    });
    saveTail.current=patch?task.catch(()=>true).then(()=>true):task; // 표에서 실패한 한 장이 다른 카드의 저장을 막지 않게
    return task;
  },[onUnauthorized]);

  /** Fields typed while a save was in flight stay in the draft. */
  function pendingChanges(current: CardRow, sent: CardRow) {
    const out: Partial<CardRow> = {};
    for (const key of Object.keys(current)) if (!['id','version','updatedAt','createdAt','imageAssetId','imageUrl','imageUploadToken'].includes(key) && JSON.stringify(current[key]) !== JSON.stringify(sent[key])) (out as Record<string, unknown>)[key] = current[key];
    return out;
  }

  const check = useCallback((next: CardRow) => {
    const before=confirmed.current.get(next.id)??saved.current;
    if(!before||before.id!==next.id)return Promise.resolve(false);
    const prepared=prepareAdminCardTextSave(before,next);
    if(activeId.current===next.id){setDecision(prepared.decision);setDraft(d=>d?.id===next.id&&d.text===next.text?{...d,effectConfig:prepared.card.effectConfig}:d);}
    return persist(prepared.card,prepared.decision?'글을 저장했어요 (기존 효과 기준 유지)':'저장됨');
  },[persist]);

  function flush() { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } }
  /** The draft waiting for the autosave timer. */
  const pending = useRef<CardRow | null>(null);
  /** Save the waiting draft right away (switching cards, leaving the screen, Ctrl+S). */
  function flushNow():Promise<boolean> {
    const textSave=timer.current&&pending.current?(()=>{const next=pending.current!;flush();pending.current=null;return check(next);})():saveTail.current;
    return imageUpload.current?Promise.all([textSave,imageUpload.current]).then(results=>results.every(Boolean)):textSave;
  }
  async function openSection(label:string|null){if(await flushNow())await embedded.go(label);}
  function restoreLocalDraft(){if(!draft||!recovery)return;const next={...draft,...recovery.values}as CardRow;setRecovery(null);setDraft(next);draftRef.current=next;writeLocalCardDraft(cardDraftStorage(),next,saved.current??draft);void check(next);}
  const flushNowRef = useRef(flushNow); flushNowRef.current = flushNow;
  useEffect(() => {
    const leaving=()=>{void flushNowRef.current();};
    window.addEventListener('pagehide',leaving);
    return ()=>{window.removeEventListener('pagehide',leaving);leaving();};
  }, []);
  useAdminSaveGuards(save.kind === "idle" && save.message ? "dirty" : save.kind, () => { if (timer.current) void flushNow(); else if (save.kind === "error" && draft) void check(draft); }, !!draft);
  function change(patch: Partial<CardRow>, delay = 800) {
    setDraft((d) => {
      if (!d) return d;
      const next = { ...d, ...patch } as CardRow;
      writeLocalCardDraft(cardDraftStorage(),next,saved.current??d);draftRef.current=next;
      flush(); setDecision(null); setSave({ kind: "idle", message: "입력 중… (Ctrl+S로 바로 저장)" }); pending.current = next;
      timer.current = window.setTimeout(() => { timer.current = null; pending.current = null; check(next); }, delay);
      return next;
    });
  }

  /** 이름으로 무기가 정해져 있던 카드는, 이름을 바꿔도 쓰던 무기가 그대로 남게 함께 적어 둔다. */
  function rename(name: string, delay?: number) {
    const before = saved.current, was = before ? strikeChoice(before) : null;
    const keep = draft && !draft.attackWeapon && was?.from === "name" && strikeChoice({ ...draft, name }).kind !== was.kind;
    change({ name, ...(keep ? { attackWeapon: was.kind } : {}) }, delay);
  }

  async function decide(mode: "follow" | "keep") {
    if (!draft || !(await flushNow()) || activeId.current!==draft.id) return;
    if(mode==='keep'){setDecision(null);return;}
    const current=draftRef.current??draft;
    const config={...current.effectConfig};delete config.effectText;
    const next={...current,effectConfig:config}as CardRow;
    writeLocalCardDraft(cardDraftStorage(),next,saved.current??current);
    const ok=await persist(next,'효과도 새 글대로 바꿨어요');
    if (ok) setDecision(null);
  }
  function reviewEffects(){
    if(!draft)return;
    const {effectText:_old,...config}=draft.effectConfig;
    const current=definitionOf(draft),proposed=definitionOf({...draft,effectConfig:config});
    setDecision({before:current?summarizeCardEffects(current):[],after:proposed?summarizeCardEffects(proposed):['효과를 읽지 못했어요'],text:draft.text});
  }

  /** 상태 바꾸기. 안 되면 이유를 돌려준다. */
  async function changeStatus(id: string, status: Status): Promise<string | null> {
    const response = await fetch(`${base}/cards/${encodeURIComponent(id)}/status`, {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    });
    if (response.status === 401) { onUnauthorized(); return "로그인이 만료됐어요."; }
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { message?: string; referenceErrors?: string[]; dependents?: string[] };
      return [body.message ?? "상태를 바꾸지 못했어요.", ...(body.referenceErrors ?? []), ...(body.dependents ?? [])].join(" ");
    }
    const known = confirmed.current.get(id), card = ((await response.json()) as { card?: CardRow }).card ?? { ...known!, status };
    const patch = { status: card.status, version: card.version, updatedAt: card.updatedAt ?? known?.updatedAt };
    if (saved.current?.id === id) saved.current = { ...saved.current, ...patch } as CardRow;
    if (known) confirmed.current.set(id, { ...known, ...patch } as CardRow);
    setDraft((d) => (d?.id === id ? { ...d, ...patch } as CardRow : d));
    setCards((list) => list?.map((c) => (c.id === id ? { ...c, ...patch } as CardRow : c)) ?? list);
    return null;
  }
  async function setStatus(status: Status) {
    if (!draft || draft.status === status || !(await flushNow())) return;
    setSave({ kind: "saving" });
    const problem = await changeStatus(draft.id, status);
    setSave(problem ? { kind: "error", message: problem } : { kind: "saved", message: `${STATUS_LABEL[status]}로 바꿨어요` });
  }
  /** 표·여러 장 고치기에서 한 장의 값만 저장한다. */
  async function patchCard(id: string, patch: (card: ListCard) => Partial<ListCard>): Promise<string | null> {
    const card = confirmed.current.get(id);
    if (!card) return "카드를 찾지 못했어요.";
    return (await persist(card, "저장됨", (now) => patch(now as unknown as ListCard) as Partial<CardRow>)) ? null : lastProblem.current;
  }
  async function removeImage() {
    if (!draft || busy || !(await adminConfirm(`"${draft.name}" 카드의 그림을 뺄까요?`)) || !(await flushNow())) return;
    const id = draft.id;
    setBusy(true); setSave({ kind: "saving" });
    try {
      const { status: _s, version: _v, updatedAt: _u, imageUploadToken: _t, ...body } = confirmed.current.get(id)!;
      const response = await fetch(`${base}/cards/${encodeURIComponent(id)}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, imageAssetId: null, imageUrl: null }) });
      if (response.status === 401) { onUnauthorized(); return; }
      if (!response.ok) throw new Error();
      const card = ((await response.json()) as { card: CardRow }).card;
      confirmed.current.set(id, card); if (saved.current?.id === id) saved.current = card;
      setImagePreview(null); setCards((list) => list?.map((c) => (c.id === id ? card : c)) ?? list); setDraft((d) => (d?.id === id ? card : d));
      setSave({ kind: "saved", message: "그림을 뺐어요" });
    } catch { setSave({ kind: "error", message: "그림을 빼지 못했어요." }); }
    finally { setBusy(false); }
  }

  async function createCard(cardType: "WRESTLER" | "TECHNIQUE") {
    if(!(await flushNow()))return;
    const response = await fetch(`${base}/cards`, {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: cardType === "WRESTLER" ? "새 선수" : "새 기술", cardType, rarity: "NORMAL", cost: 1, attack: cardType === "WRESTLER" ? 1 : 0, health: cardType === "WRESTLER" ? 1 : 0, text: "", lore: "", keywords: [], tags: [], isToken: false, isChampionToken: false, effectId: null, effectConfig: {}, imageAssetId: null, imageUrl: null, entranceAudioAssetId: null, entranceAudioUrl: null, entranceAudioVolume: 100, entranceAudioEnabled: false }),
    });
    if (response.status === 401) { onUnauthorized(); return; }
    if (!response.ok) { setSave({ kind: "error", message: "새 카드를 만들지 못했어요." }); return; }
    const card = ((await response.json()) as { card: CardRow }).card;
    setCards((list) => [card, ...(list ?? [])]);
    select(card);
    setSave({ kind: "saved", message: "새 카드를 비활성으로 만들었어요. 이름부터 바꿔 주세요." });
  }

  async function uploadImage(file: File) {
    if (!draft || imageUpload.current) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { setSave({ kind: "error", message: "PNG, JPG, WEBP 그림만 올릴 수 있어요." }); return; }
    const cardId=draft.id;
    const beforeUpload=flushNow();
    setImagePreview({cardId,url:URL.createObjectURL(file)});
    setIsUploadingImage(true);
    setSave({ kind: "saving", message: "그림 올리는 중…" });
    const task=(async()=>{
    try {
      if(!await beforeUpload) throw new Error('먼저 저장하지 못한 입력을 다시 저장해 주세요.');
      const ask = await fetch(`${base}/cards/images/upload-url`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }) });
      if (ask.status === 401) { onUnauthorized(); throw new Error('다시 로그인한 뒤 그림을 올려 주세요.'); }
      if (!ask.ok) throw new Error((await ask.json().catch(()=>({}))).message ?? '업로드를 시작하지 못했어요.');
      const upload = (await ask.json()) as { uploadURL: string; objectPath: string };
      const put = await fetch(upload.uploadURL, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!put.ok) throw new Error('그림 파일을 업로드하지 못했어요.');
      const done = await fetch(`${base}/cards/images/complete`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ objectPath: upload.objectPath, contentType: file.type }) });
      if (!done.ok) throw new Error((await done.json().catch(()=>({}))).message ?? '그림 업로드를 완료하지 못했어요.');
      const asset = (await done.json()) as { imageAssetId: string; imageUrl: string; imageUploadToken: string };
      // 글 저장과 같은 줄에 세워 최신 버전으로 그림만 저장한다.
      const saveImage=saveTail.current.catch(()=>false).then(async()=>{
        const before=confirmed.current.get(cardId)??saved.current;
        if(!before||before.id!==cardId)throw new Error('카드를 다시 연 뒤 그림을 올려 주세요.');
        const card=await saveAdminCardImage<CardRow>(cardId,before.version,asset.imageAssetId,asset.imageUploadToken,onUnauthorized);
        confirmed.current.set(card.id,card);
        if(saved.current?.id===card.id)saved.current=card;
        setCards(list=>list?.map(c=>c.id===card.id?card:c)??list);
        setDraft(d=>d?.id===card.id?{...card,...pendingChanges(d,before)}:d);
        if(activeId.current===card.id)setSave({kind:'saved',message:'그림을 자동 저장했어요'});
        return true;
      });
      // 그림 저장 실패는 표시하고 재시도할 수 있게 하되, 저장된 카드로의 이동까지 계속 막지 않는다.
      saveTail.current=saveImage.catch(()=>true);
      return await saveImage;
    } catch(error) {
      if(activeId.current===cardId)setSave({ kind: "error", message: '그림 저장 실패: '+(error instanceof Error?error.message:'그림을 올리지 못했어요.')+' 그림 파일을 다시 선택해 주세요.' });
      return false;
    }
    })();
    imageUpload.current=task;
    await task;
    if(imageUpload.current===task)imageUpload.current=null;
    setIsUploadingImage(false);
  }

  async function duplicateCard() {
    if (!draft || busy) return;
    if(!(await flushNow()))return;setBusy(true); setSave({ kind: "saving", message: "복제하는 중…" });
    try {
      const response = await fetch(`${base}/cards/${encodeURIComponent(draft.id)}/duplicate`, { method: "POST", credentials: "include" });
      if (response.status === 401) { onUnauthorized(); return; }
      if (!response.ok) throw new Error();
      const body = (await response.json().catch(() => ({}))) as { card?: CardRow };
      const list = await load();
      const copy = body.card ? list?.find((c) => c.id === body.card!.id) : list?.filter((c) => c.name.startsWith(draft.name) && c.id !== draft.id).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
      if (copy) select(copy);
      setSave({ kind: "saved", message: "복제했어요. 복사본은 비활성 상태예요." });
    } catch { setSave({ kind: "error", message: "복제하지 못했어요." }); }
    finally { setBusy(false); }
  }

  async function toggleDraftHidden() {
    if (!draft || draftHidden === null || busy) return;
    const excluded = !draftHidden.includes(draft.id);
    setBusy(true);
    try {
      const response = await fetch(`${base}/draft/cards/${encodeURIComponent(draft.id)}/selection`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ excluded }) });
      if (response.status === 401) { onUnauthorized(); return; }
      if (!response.ok) throw new Error();
      setDraftHidden(((await response.json()) as { excludedCardIds: string[] }).excludedCardIds);
      setSave({ kind: "saved", message: excluded ? "드래프트 카드 고르기에서 숨겼어요" : "드래프트 카드 고르기에 다시 보여요" });
    } catch { setSave({ kind: "error", message: "드래프트 설정을 바꾸지 못했어요." }); }
    finally { setBusy(false); }
  }

  async function deleteCard() {
    if (!draft || busy) return;
    if(!(await flushNow()))return;
    if (!(await adminConfirm(`"${draft.name}" 카드를 지울까요?\n지운 카드는 되살릴 수 없어요. 잠깐 숨기려면 "미공개"나 "비활성"을 쓰세요.`))) return;
    flush(); setBusy(true);await saveTail.current;
    try {
      const response = await fetch(`${base}/cards/${encodeURIComponent(draft.id)}`, { method: "DELETE", credentials: "include" });
      if (response.status === 401) { onUnauthorized(); return; }
      if (!response.ok) {
        const message = await response.json().then((b: { message?: string }) => b.message).catch(() => undefined);
        throw new Error(message);
      }
      const goneId = draft.id;
      clearLocalCardDraft(cardDraftStorage(),goneId);confirmed.current.delete(goneId);activeId.current=null;
      setCards((list) => list?.filter((c) => c.id !== goneId) ?? list);
      setDraft(null); setSelectedId(null); saved.current = null; mobile.back();
      setSave({ kind: "saved", message: "카드를 지웠어요" });
    } catch (error) { setSave({ kind: "error", message: error instanceof Error && error.message ? error.message : "카드를 지우지 못했어요." }); }
    finally { setBusy(false); }
  }

  const names = useMemo(() => new Set((cards ?? []).map((c) => c.name)), [cards]);
  const [audit, setAudit] = useState<CardAudit | null>(null);
  const [auditing, setAuditing] = useState(false);
  async function runAudit() {
    setAuditing(true);
    try {
      const response = await fetch(`${base}/cards/effect-audit`, { credentials: "include" });
      if (response.status === 401) { onUnauthorized(); return; }
      if (!response.ok) throw new Error();
      const body = (await response.json()) as { results: Array<{ id: string; status: "missing" | "review" | "aligned" | "none"; reason: string }> };
      setAudit(Object.fromEntries(body.results.map((r) => [r.id, r])));
    } catch { setSave({ kind: "error", message: "효과 점검을 하지 못했어요." }); }
    finally { setAuditing(false); }
  }
  const filtered = useMemo(() => filterCards((cards ?? []) as unknown as ListCard[], filters, tagLabels, audit), [cards, filters, tagLabels, audit]);
  /** 목록에서 바로 앞·뒤 카드 */
  const place = filtered.findIndex((c) => c.id === selectedId);
  const step = (by: number) => { const next = filtered[place + by]; const card = next && cards?.find((c) => c.id === next.id); if (card) openCard(card); };
  const openCard = (card: CardRow) => { if (card.id === selectedId) return; if (advanced) void embedded.go(null, () => void select(card)); else void select(card); };
  const openCardRef = useRef(openCard); openCardRef.current = openCard;
  useEffect(() => {
    // 찾기 창에서 다른 카드를 골랐을 때 화면을 새로 열지 않고 그 자리에서 바꾼다
    const open = (e: Event) => { const { kind, id } = (e as CustomEvent<{ kind: string; id: string }>).detail; const card = kind === "card" ? confirmed.current.get(id) : undefined; if (card) openCardRef.current(card); };
    window.addEventListener("ko-admin-open-item", open);
    return () => window.removeEventListener("ko-admin-open-item", open);
  }, []);
  useArtBounds(draft?.imageUrl);
  const art = draft ? resolveCardArt(draft.imageUrl, normalizeImageDisplaySettings(draft as never)) : DEFAULT_IMAGE_DISPLAY_SETTINGS;
  const adjustArt = (patch: Partial<ImageDisplaySettings>) => change({ ...art, ...patch } as Partial<CardRow>, 600);

  const spellNames = useMemo(() => [...names, ...Object.values(tagLabels)], [names, tagLabels]);
  const [loreUndo, setLoreUndo] = useState<{ label: string; onUndo: () => void } | null>(null);
  useEffect(() => {
    const card = draft;
    if (!card || autoFixOnOpen.current !== card.id || !cards) return;
    autoFixOnOpen.current = null;
    if (!spellAuto || saved.current?.id !== card.id) return;
    const before = card.text ?? "", fixed = autoFixedText(before, spellNames);
    // 카드 소개 글도 같이 고친다(효과와 상관없는 글). 이름은 다른 카드가 부르는 이름이라 자동으로 바꾸지 않는다.
    const loreBefore = String(card.lore ?? ""), loreFixed = autoFixedText(loreBefore, spellNames, "prose");
    if (fixed === null && loreFixed === null) return;
    const config = { ...(card.effectConfig ?? {}) } as Record<string, unknown>;
    if (fixed !== null && !(typeof config.effectText === "string" && config.effectText)) config.effectText = before;
    const next = { ...card, text: fixed ?? before, lore: loreFixed ?? loreBefore, effectConfig: config } as CardRow;
    const restored = { ...next, text: before, lore: loreBefore, effectConfig: card.effectConfig } as CardRow;
    setDraft(next);
    void persist(next, "맞춤법을 자동으로 고쳤어요 (효과 그대로)").then((ok) => {
      if (ok) setSpellUndo({ label: `카드를 열 때 ${fixed !== null && loreFixed !== null ? "효과 글·카드 소개" : fixed !== null ? "효과 글" : "카드 소개"} 맞춤법을 자동으로 고쳤어요. 효과는 그대로예요.`, onUndo: () => { setSpellUndo(null); void persist(restored, "되돌렸어요"); setDraft(restored); } });
    });
  }, [draft, cards, spellAuto, spellNames, persist]);
  const unknownRefs = draft
    ? [...(draft.text ?? "").matchAll(/['‘]([^'’\n]{2,24})['’]/g)].map((m) => m[1]!.trim())
      .filter((x) => !names.has(x) && !Object.values(tagLabels).includes(x) && !Object.keys(tagLabels).includes(x) && !QUICK_KEYWORDS.some(([, l]) => l === x) && !/^(어둠|파괴|지식)의 (사자|기사)$|^무적$|^회피\(\d+\)$|^아머\(\d+\)$/.test(x))
    : [];
  const effectSource = draft && typeof (draft.effectConfig as Record<string, unknown> | undefined)?.effectText === "string" ? String((draft.effectConfig as Record<string, unknown>).effectText) : null;

  function insert(snippet: string) {
    const area = textRef.current; if (!draft) return;
    const text = draft.text ?? "";
    const at = area ? area.selectionStart ?? text.length : text.length;
    const next = text.slice(0, at) + snippet + text.slice(area?.selectionEnd ?? at);
    change({ text: next });
    window.requestAnimationFrame(() => { area?.focus(); area?.setSelectionRange(at + snippet.length, at + snippet.length); });
  }

  if (!cards) return <p className="text-sm text-neutral-400">카드를 불러오는 중…</p>;

  const missing = draft && draft.status !== "DISABLED" ? missingOf(draft as unknown as ListCard) : [];
  const config = (draft?.effectConfig ?? {}) as Record<string, unknown>;
  const saveText = isUploadingImage && save.kind !== "error" ? "그림 올리는 중…" : save.kind === "saving" ? (save.message ?? "저장 중…") : save.kind === "saved" ? `✓ ${save.message ?? "저장됨"}` : save.kind === "error" ? `⚠ ${save.message}` : save.kind === "check" ? `● ${save.message}` : (save.message ?? "고치면 바로 저장돼요");
  const line = (key: "summonLine" | "attackLine" | "retireLine", label: string, hint: string) => (
    <div>
      <label className="ak-field"><span>{label}</span><input maxLength={140} value={String(draft![key] ?? "")} placeholder={hint} onChange={(e) => change({ [key]: e.target.value || null } as Partial<CardRow>, 1000)} /></label>
      {draft!.cardType === "WRESTLER" && <AdminLineVoice key={`${draft!.id}:${key}`} cardId={draft!.id} slot={key} line={String(draft![key] ?? "")} label={label} data={voices.data} onVoices={voices.update} onUnauthorized={onUnauthorized} />}
    </div>
  );

  return (
    <div className="kst" data-editing={mobile.editing || undefined}>
      <aside className="kst-list">
        {!mobile.editing && <AdminCardTextTidy onUnauthorized={onUnauthorized} onApplied={() => void load()} />}
        <AdminCardBoard cards={cards as unknown as ListCard[]} shown={filtered} filters={filters} setFilters={setFilters} view={view} setView={setView} editing={mobile.editing} selectedId={selectedId}
          tagLabels={tagLabels} audit={audit} auditing={auditing} onAudit={() => void runAudit()} onCreate={(type) => void createCard(type)}
          onOpen={(id) => { const card = cards.find((c) => c.id === id); if (card) openCard(card); }} onPatch={patchCard} onStatus={changeStatus} />
        {!mobile.editing && save.kind === "error" && <p className="kst-hint" data-tone="warn" role="alert">{save.message}</p>}
      </aside>

      {mobile.editing && draft && <section className="ak-edit kst-edit">
        <header className="ak-head kst-head">
          <button type="button" className="ak-back" onClick={async () => { if (await flushNow()) mobile.back(); }}>← 목록</button>
          <div className="kst-step"><button type="button" className="ak-btn" aria-label="앞 카드" title="목록에서 앞 카드" disabled={place < 1} onClick={() => step(-1)}>▲</button><button type="button" className="ak-btn" aria-label="다음 카드" title="목록에서 다음 카드" disabled={place < 0 || place >= filtered.length - 1} onClick={() => step(1)}>▼</button></div>
          <div className="kst-title"><b>{draft.name || "(이름 없음)"}</b>
            <div className="kst-save ak-save" data-kind={isUploadingImage && save.kind !== "error" ? "saving" : save.kind} role="status" aria-live="polite">{saveText}{save.kind === "error" && !/그림|이미지/.test(save.message ?? "") && <button type="button" className="ak-save-retry" onClick={() => check(draft)}>다시 저장</button>}</div>
          </div>
          <div className="kst-status-switch" role="group" aria-label="카드 상태">
            {(["PUBLISHED", "DRAFT", "DISABLED"] as const).map((s) => <button key={s} type="button" aria-pressed={draft.status === s} data-status={s} title={s === "DRAFT" ? "게이머에게 안 보여요" : s === "PUBLISHED" ? "게임에 나와요" : "게임에서 아예 못 써요"} onClick={() => void setStatus(s)}>{STATUS_LABEL[s]}</button>)}
          </div>
          {onTestGame && <button type="button" className="ak-btn kst-test" onClick={async () => { if (await flushNow()) onTestGame(draft.id); }}>테스트</button>}
          <MoreMenu>
            {onTestGame && <button type="button" onClick={async () => { if (await flushNow()) onTestGame(draft.id); }}>이 카드로 테스트 게임</button>}
            <button type="button" disabled={busy} onClick={() => void duplicateCard()}>복제하기</button>
            {draftHidden !== null && <button type="button" disabled={busy} onClick={() => void toggleDraftHidden()}>{draftHidden.includes(draft.id) ? "드래프트에 다시 보이기" : "드래프트에서 숨기기"}</button>}
            {advancedEditor && <button type="button" onClick={() => void openSection(ADVANCED_SECTIONS[0][0])}>고급 효과 설정</button>}
            <button type="button" className="is-danger" disabled={busy} onClick={() => void deleteCard()}>카드 지우기</button>
          </MoreMenu>
        </header>
        {recovery&&<div className="kst-hint" role="status"><span>이 브라우저에 저장하지 못한 입력이 있어요. 다른 곳에서 저장된 내용과 확인한 뒤 불러오세요.</span><button type="button" onClick={restoreLocalDraft}>보관한 입력 불러오기</button><button type="button" onClick={()=>{clearLocalCardDraft(cardDraftStorage(),draft.id);setRecovery(null);}}>보관한 입력 지우기</button></div>}

        {advancedEditor && advanced && <>
          <div className="kst-advanced-bar">
            <button type="button" className="ak-btn" onClick={() => void openSection(null)}>← 카드로 돌아가기</button>
            {ADVANCED_SECTIONS.map(([id, label]) => <button key={id} type="button" className="ak-chip" aria-pressed={advanced === id} onClick={() => { if (advanced !== id) void openSection(id); }}>{label}</button>)}
            <small>여기만 '저장'을 눌러야 반영돼요. 만들다 만 효과가 게임에 나가지 않게요.</small>
          </div>
          <AdminEmbedContext.Provider value={embedded.embed}><div key={`${draft.id}:${embedded.key}`} className="ak-embedded-editor">{advancedEditor({ id: draft.id, onDone: (id) => embedded.done(id, (target) => { void load().then((list) => { const c = list?.find((x) => x.id === (target ?? draft.id)); if (c) select(c); }); }) })}</div></AdminEmbedContext.Provider>
        </>}

        {!advanced && <div className="kst-body">
          <div className="kst-preview">
            <CardRenderer name={draft.name || "카드 이름"} cardType={draft.cardType} cost={draft.cost} attack={draft.attack} health={draft.health}
              rulesText={draft.text || "효과 없음"} imageUrl={imagePreview?.cardId===draft.id?imagePreview.url:draft.imageUrl} rarity={draft.rarity as never} size="detail" className="w-full" imageDisplaySettings={draft as never} />
            <label className="kst-image">{isUploadingImage?'그림 저장 중…':draft.imageUrl?'그림 바꾸기':'그림 올리기'}<input type="file" disabled={isUploadingImage} accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadImage(f); e.target.value = ""; }} /></label>
            {missing.length > 0 && <p className="kst-missing">{missing.map((m) => MISSING_LABEL[m]).join(" · ")}</p>}
          </div>

          <div className="kst-fields">
            <SectionJump items={JUMPS} prefix="kst-" />
            <section className="ak-panel" id="kst-base">
              <label className="ak-field"><span>이름</span><input value={draft.name} onChange={(e) => rename(e.target.value)} /></label>
              {/* 2026-12-12: 이름·카드 소개도 맞춤법 검사(대표님 요청). 이름은 다른 카드 글이 부르는 이름이라 자동으로 바꾸지 않고 제안만 한다. */}
              {checkCardText(draft.name, spellNames, "name").length > 0 && <SpellingHelper kind="name" title="이름 맞춤법" text={draft.name} names={spellNames} onApply={(name) => rename(name, 300)}
                note="이름을 바꾸면, 이 이름을 적어 둔 다른 카드·챔피언 글도 함께 고쳐 주세요(그 글이 이 카드를 찾지 못할 수 있어요)." />}
              <div className="kst-numbers">
                {(draft.cardType === "WRESTLER" ? (["cost", "attack", "health"] as const) : (["cost"] as const)).map((key) => (
                  <div key={key} className="kst-stepper">
                    <span>{key === "cost" ? "비용" : key === "attack" ? "공격력" : "체력"}</span>
                    <div>
                      <button type="button" aria-label="줄이기" onClick={() => change({ [key]: Math.max(0, Number(draft[key]) - 1) } as Partial<CardRow>, 500)}>−</button>
                      <input inputMode="numeric" aria-label={key === "cost" ? "비용" : key === "attack" ? "공격력" : "체력"} value={String(draft[key])} onFocus={(e) => e.currentTarget.select()} onChange={(e) => change({ [key]: Math.max(0, Math.min(999, Number(e.target.value.replace(/\D/g, "")) || 0)) } as Partial<CardRow>)} />
                      <button type="button" aria-label="늘리기" onClick={() => change({ [key]: Math.min(999, Number(draft[key]) + 1) } as Partial<CardRow>, 500)}>+</button>
                    </div>
                  </div>
                ))}
                <label className="ak-field"><span>종류</span><select value={draft.cardType} onChange={(e) => change({ cardType: e.target.value as CardRow["cardType"] }, 0)}><option value="WRESTLER">선수</option><option value="TECHNIQUE">기술</option></select></label>
                <label className="ak-field"><span>등급</span><select value={String(draft.rarity ?? "NORMAL")} onChange={(e) => change({ rarity: e.target.value as never }, 0)}>{allowedCardRarities(draft.cardType).map((rarity) => <option key={rarity} value={rarity}>{CARD_RARITY_LABELS[rarity]}</option>)}</select></label>
              </div>
              <div className="kst-toggles">
                <Toggle label="토큰 카드" checked={isTokenCard(draft)} onChange={(isToken) => change({ isToken, isChampionToken: isToken && draft.isChampionToken,
                  ...(!isToken && draft.rarity === "TOKEN" ? { rarity: draft.cardType === "TECHNIQUE" ? "EPIC" : "NORMAL" } : {}) } as Partial<CardRow>, 0)} />
                <Toggle label="챔피언 토큰" checked={Boolean(draft.isChampionToken)} onChange={(on) => change({ isChampionToken: on, isToken: on || draft.isToken }, 0)} />
                <Toggle label="새 계정에 기본으로 주기" checked={Boolean(draft.isStarterGrant)} onChange={(isStarterGrant) => change({ isStarterGrant } as Partial<CardRow>, 0)} />
              </div>
                {draft.rarity === "TOKEN" && <small className="kst-note">토큰 등급에서 토큰 설정을 끄면 {draft.cardType === "TECHNIQUE" ? "에픽" : "일반"} 등급으로 바뀌어요.</small>}
            </section>

            <section className="ak-panel" id="kst-text">
              {audit?.[draft.id] && audit[draft.id]!.status !== "none" && <p className="kst-audit-line" data-audit={audit[draft.id]!.status}>효과 점검: {audit[draft.id]!.status === "missing" ? "⚠ 설정이 빠진 듯해요" : audit[draft.id]!.status === "review" ? "? 직접 확인이 필요해요" : "✓ 글과 설정이 맞아요 (실제 경기 확인 권장)"} · {audit[draft.id]!.reason}</p>}
              <label className="ak-field"><span>효과 글</span>
                <textarea ref={textRef} rows={5} value={draft.text ?? ""} onChange={(e) => { setSpellUndo(null); change({ text: e.target.value }, 1100); }} onBlur={() => {
                  if (!spellAuto) return;
                  const before = draft.text ?? "", fixed = autoFixedText(before, spellNames);
                  if (fixed === null) return;
                  change({ text: fixed }, 300);
                  setSpellUndo({ label: "맞춤법을 자동으로 고쳤어요.", onUndo: () => { setSpellUndo(null); change({ text: before }, 300); } });
                }} placeholder="예) 등장:상대 선수 하나에게 2 데미지를 줍니다." />
              </label>
              <div className="kst-snippets">{SNIPPETS.map((s) => <button key={s} type="button" onClick={() => insert(s)}>{s}</button>)}</div>
              <SpellingHelper text={draft.text ?? ""} names={spellNames} onApply={(text) => { setSpellUndo(null); change({ text }, 300); }} auto={spellAuto} onAutoChange={setSpellAuto} undo={spellUndo} />
              {unknownRefs.length > 0 && <div className="kst-hint" data-tone="warn"><span>이런 이름의 카드나 태그가 없어요: {unknownRefs.map((r) => `'${r}'`).join(", ")}</span></div>}
              {effectSource && <div className="kst-hint" data-tone="info"><span>이 카드는 글만 바꾼 상태예요. 효과는 예전 글 기준으로 작동해요.</span><button type="button" onClick={reviewEffects}>지금 글 기준으로 효과 맞추기</button></div>}

              {decision && <div className="kst-decision">
                <b>글은 자동 저장됩니다. 실제 효과 변경은 따로 선택해 주세요.</b>
                <div className="kst-diff">
                  <div><small>지금 효과</small>{decision.before.length ? decision.before.map((l, i) => <p key={i}>{l}</p>) : <p>효과 없음</p>}</div>
                  <div><small>새 글대로 하면</small>{decision.after.length ? decision.after.map((l, i) => <p key={i}>{l}</p>) : <p>효과 없음</p>}</div>
                </div>
                <div className="kst-decide">
                  <button type="button" onClick={() => void decide("keep")}>기존 효과 유지</button>
                  <button type="button" onClick={() => void decide("follow")}>효과도 새 글대로</button>
                </div>
                <p className="kst-note">이 화면을 나가도 입력한 글은 저장됩니다. 새 글의 효과 구현이 필요하면 개발 작업으로 반영해 주세요.</p>
              </div>}

              {advancedEditor && <button type="button" className="kst-link" onClick={() => void openSection(ADVANCED_SECTIONS[0][0])}>고급 효과 설정 (사용 조건 · 효과 ID) 열기 →</button>}
            </section>

            <section className="ak-panel" id="kst-words">
              <div className="ak-field"><span>키워드</span>
                <div className="kst-chips">{[...QUICK_KEYWORDS, ...Object.entries(ADVANCED_LABEL).filter(([k]) => draft.keywords.includes(k as never))].map(([k, l]) => { const on = draft.keywords.includes(k as never); return <button key={k} type="button" aria-pressed={on} onClick={() => {
                  const keywords = on ? draft.keywords.filter((x) => x !== k) : [...draft.keywords, k];
                  const next = { ...config }, number = KEYWORD_NUMBER[k];
                  if (number) { if (on) delete next[number.key]; else next[number.key] = next[number.key] ?? 1; }
                  change({ keywords: keywords as never, effectConfig: next }, 300);
                }}>{l}</button>; })}</div>
                {Object.entries(KEYWORD_NUMBER).some(([k]) => draft.keywords.includes(k as never)) && <div className="kst-keynumbers">{Object.entries(KEYWORD_NUMBER).filter(([k]) => draft.keywords.includes(k as never)).map(([k, number]) => (
                  <label key={k} className="kst-inline">{number.label} <input inputMode="numeric" value={String(config[number.key] ?? 1)} onChange={(e) => change({ effectConfig: { ...config, [number.key]: Math.max(number.min, Math.min(999, Number(e.target.value.replace(/\D/g, "")) || 0)) } })} /></label>))}</div>}
                {advancedEditor && <small>업그레이드·조건·카운트다운·합체를 새로 붙이려면 <button type="button" className="kst-link" onClick={() => void openSection(ADVANCED_SECTIONS[1][0])}>특수 키워드 열기 →</button></small>}
              </div>
              <div className="ak-field"><span>태그</span>
                <div className="kst-chips">{Object.entries(tagLabels).map(([id, label]) => { const on = (draft.tags ?? []).some((t) => t === id || t === label); return <button key={id} type="button" aria-pressed={on} onClick={() => change({ tags: on ? (draft.tags ?? []).filter((t) => t !== id && t !== label) : [...(draft.tags ?? []), id] }, 300)}>{label}</button>; })}</div>
              </div>
            </section>

            <section className="ak-panel" id="kst-lines">
              {draft.cardType === "WRESTLER" && <>
                <h3>대사</h3>
                {line("summonLine", "등장할 때", "손에서 내거나 효과로 필드에 나올 때 하는 말")}
                <div className="kst-row">{line("attackLine", "공격할 때", "공격할 때마다 하는 말. 비워 두면 말없이 공격해요")}{line("retireLine", "쓰러질 때", "리타이어하거나 파괴될 때 하는 말")}</div>
                <div className="kst-hit"><b>피격음</b><small>맞는 순간 내는 “윽!” “크헉!” 같은 짧은 신음. 3개까지 넣으면 맞을 때마다 바꿔 가며 나와요</small>
                  {HIT_SOUND_SLOTS.map((slot, index) => {
                    // 앞 칸을 채우면 다음 칸이 나온다(빈 칸 3개가 늘 떠 있지 않게)
                    const has = (name: string | undefined) => !!voices.data?.voices.some((voice) => voice.cardId === draft.id && voice.slot === name);
                    return index === 0 || has(slot) || has(HIT_SOUND_SLOTS[index - 1])
                      ? <AdminLineVoice key={`${draft.id}:${slot}`} cardId={draft.id} slot={slot} line="" label={`피격음 ${index + 1}`} data={voices.data} onVoices={voices.update} onUnauthorized={onUnauthorized} /> : null;
                  })}</div>
                {voices.data && <AdminVoiceRequest key={draft.id} cardId={draft.id} data={voices.data} onRequests={voices.updateRequests} onUnauthorized={onUnauthorized} />}
              </>}
              <AdminAudioField title="등장 음악" autoSave
                value={{ assetId: (draft.entranceAudioAssetId as string | null) ?? null, url: (draft.entranceAudioUrl as string | null) ?? null, volume: Number(draft.entranceAudioVolume ?? 100), enabled: Boolean(draft.entranceAudioEnabled), uploadToken: null, fileName: null }}
                onChange={(v) => change({ entranceAudioAssetId: v.assetId, entranceAudioUrl: v.url, entranceAudioVolume: v.volume, entranceAudioEnabled: v.enabled, ...(v.uploadToken ? { entranceAudioUploadToken: v.uploadToken } : {}) } as Partial<CardRow>, v.assetId !== draft.entranceAudioAssetId ? 0 : 600)}
                onError={(message) => { if (message) setSave({ kind: "error", message: `음악 저장 실패: ${message}` }); }} onMessage={() => {}} />
            </section>

            <section className="ak-panel" id="kst-art">
              <h3>그림 맞추기</h3>
              {!draft.imageUrl ? <p className="kst-note">아직 그림이 없어요. 카드 아래 '그림 올리기'로 넣어 주세요.</p> : <div className="kst-art">
                <CardRenderer name={draft.name} cardType={draft.cardType} cost={draft.cost} attack={draft.attack} health={draft.health} rulesText={draft.text || "효과 없음"} imageUrl={imagePreview?.cardId===draft.id?imagePreview.url:draft.imageUrl} rarity={draft.rarity as never} size="admin" className="kst-art-card"
                  imageDisplaySettings={art as never} interactiveArtwork onImagePositionChange={(position) => adjustArt(position)} />
                <div className="kst-art-controls">
                  <div className="kst-chips">{([["COVER", "꽉 채우기"], ["CONTAIN", "전체 보기"], ["CUSTOM", "직접 맞추기"]] as const).map(([mode, label]) => <button key={mode} type="button" aria-pressed={art.imageDisplayMode === mode} onClick={() => adjustArt(mode === "CONTAIN" ? { imageDisplayMode: mode, imageScale: 1, imagePositionX: 50, imagePositionY: 50 } : { imageDisplayMode: mode })}>{label}</button>)}</div>
                  <ImageDisplaySlider label="크기" value={art.imageScale} min={0.5} max={2} step={0.01} displayValue={`${Math.round(art.imageScale * 100)}%`} onChange={(imageScale) => adjustArt({ imageScale })} testId="input-image-scale" />
                  <ImageDisplaySlider label="좌우" value={art.imagePositionX} min={0} max={100} step={1} displayValue={`${Math.round(art.imagePositionX)}`} onChange={(imagePositionX) => adjustArt({ imagePositionX })} testId="input-image-position-x" />
                  <ImageDisplaySlider label="위아래" value={art.imagePositionY} min={0} max={100} step={1} displayValue={`${Math.round(art.imagePositionY)}`} onChange={(imagePositionY) => adjustArt({ imagePositionY })} testId="input-image-position-y" />
                  <div className="kst-chips"><button type="button" onClick={() => change({ ...DEFAULT_IMAGE_DISPLAY_SETTINGS } as Partial<CardRow>, 300)}>자동으로 맞추기</button><button type="button" className="is-danger" disabled={busy} onClick={() => void removeImage()}>그림 빼기</button></div>
                  <small>그림을 손가락이나 마우스로 끌어서 옮길 수도 있어요.</small>
                </div>
              </div>}
            </section>

            <section className="ak-panel" id="kst-weapon">
              {draft.cardType === "WRESTLER" && (() => {
                const auto = strikeChoice({ ...draft, attackWeapon: null });
                return <div className="ak-field"><span>공격 무기 (공격할 때 나오는 이펙트)</span>
                  <WeaponPicker value={isAttackWeapon(draft.attackWeapon) ? draft.attackWeapon : null} auto={auto.kind} pickedNote="이름이나 태그를 바꿔도 이 무기를 계속 써요" autoReason={weaponReason(auto, (tag) => tagLabels[tag] ?? tag)}
                    onChange={(attackWeapon) => change({ attackWeapon }, 200)} />
                  <small className="kst-note">보이는 모습만 바뀌어요. 공격력과 효과는 그대로예요. 카드 고유 이펙트가 있는 레전더리는 등장 연출은 그대로이고 공격 모습만 바뀌어요.</small>
                </div>;
              })()}

              <label className="ak-field"><span>카드 소개 (선택)</span><textarea rows={3} value={String(draft.lore ?? "")} onChange={(e) => { setLoreUndo(null); change({ lore: e.target.value } as Partial<CardRow>, 1100); }} onBlur={() => {
                if (!spellAuto) return;
                const before = String(draft.lore ?? ""), fixed = autoFixedText(before, spellNames, "prose");
                if (fixed === null) return;
                change({ lore: fixed } as Partial<CardRow>, 300);
                setLoreUndo({ label: "카드 소개 맞춤법을 자동으로 고쳤어요.", onUndo: () => { setLoreUndo(null); change({ lore: before } as Partial<CardRow>, 300); } });
              }} /></label>
              {(checkCardText(String(draft.lore ?? ""), spellNames, "prose").length > 0 || loreUndo) && <SpellingHelper kind="prose" title="카드 소개 맞춤법" text={String(draft.lore ?? "")} names={spellNames} onApply={(lore) => { setLoreUndo(null); change({ lore } as Partial<CardRow>, 300); }} undo={loreUndo} />}
            </section>
          </div>
        </div>}
      </section>}
    </div>
  );
}
