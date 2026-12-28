import {prepareAdminCardTextSave,cardDraftStorage,readLocalCardDraft,writeLocalCardDraft,cardDraftMatches,clearLocalCardDraft,type LocalCardDraft} from '../lib/admin-card-autosave';
import {compareCreation} from '../lib/admin-creation-sort';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AdminCardTextTidy } from "./admin-card-text-tidy";
import { adminConfirm } from "./admin-confirm";
import { EditorSectionTabs, useAdminSaveGuards } from "./admin-kit";
import { AdminEmbedContext, useEmbeddedEditor } from "./admin-editor-sections";
import { CardRenderer } from "./card-renderer";
import {summarizeCardEffects} from '../lib/card-effect-summary';
import { cardRecordToDefinition, type PublishedCardRecord } from "../game/cards/published-cards";
import { allowedCardRarities, CARD_RARITY_LABELS, isTokenCard } from "../game/cards/types";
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
const ADVANCED_KEYWORDS = new Set(["PROGRAM", "CONDITION", "COUNTDOWN", "FUSION"]);
const RARITIES: Array<[string, string]> = [["NORMAL", "일반"], ["EPIC", "에픽"], ["LEGENDARY", "레전더리"]];
const SNIPPETS = ["등장:", "(L)/(R)", "퇴장:", "턴 종료:", "턴 시작:", "업그레이드:", "콤보:", "데미지", "묘지", "+1/+1"];
const STATUS_LABEL: Record<Status, string> = { PUBLISHED: "공개", DRAFT: "미공개", DISABLED: "비활성" };

function definitionOf(card: CardRow) {
  try { return cardRecordToDefinition(card); } catch { return null; }
}

/** Sections of the full card editor, shown as tabs next to "기본". */
const CARD_SECTIONS = ["효과 및 조건", "태그 · 키워드", "이미지", "대사 · 음악"] as const;

export function AdminCardStudio({ onUnauthorized, advancedEditor, onTestGame }: { onUnauthorized: () => void; /** The full editor, opened on this same screen. */ advancedEditor?: (props: { id: string; onDone: (id?: string) => void }) => ReactNode; onTestGame?: (id: string) => void }) {
  const embedded = useEmbeddedEditor();
  const advanced = embedded.section;
  const [cards, setCards] = useState<CardRow[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CardRow | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "WRESTLER" | "TECHNIQUE">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | Status>("ALL");
  const [rarityFilter, setRarityFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [sort, setSort] = useState<"updated" | "name" | "cost" | "created" | "oldest">(()=>{try{const value=localStorage.getItem('ko-admin-card-sort');return ['updated','name','cost','created','oldest'].includes(value??'')?value as 'updated'|'name'|'cost'|'created'|'oldest':'updated';}catch{return 'updated';}});
  useEffect(()=>{try{localStorage.setItem('ko-admin-card-sort',sort);}catch{}},[sort]);
  const [moreFilters, setMoreFilters] = useState(false);
  const [spellAuto, setSpellAuto] = useSpellingAuto();
  const [spellUndo, setSpellUndo] = useState<{ label: string; onUndo: () => void } | null>(null);
  const [draftHidden, setDraftHidden] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<{ before: string[]; after: string[]; text: string } | null>(null);
  const [mobileEditing, setMobileEditing] = useState(false);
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
      const wanted = new URLSearchParams(window.location.search).get("card");
      const card = wanted ? list?.find((c) => c.id === wanted) : undefined;
      if (card) { select(card); history.replaceState(history.state, "", window.location.pathname); }
    });
    void fetch(`${base}/draft/card-selection`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { excludedCardIds?: string[] } | null) => setDraftHidden(body?.excludedCardIds ?? null))
      .catch(() => setDraftHidden(null));
  }, [load]);

  const select = async (card: CardRow) => {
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
    setSave(restore?{kind:'error',message:'저장하지 못했던 입력을 복구했어요. 다시 저장해 주세요.'}:{kind:'idle'});setMobileEditing(true);
    autoFixOnOpen.current=local?null:card.id;
  };
  /** 카드를 열면(자동 고치기 켜짐) 저장된 글의 맞춤법을 고쳐 '글만 바꾸기(효과 그대로)'로 저장한다. */
  const autoFixOnOpen = useRef<string | null>(null);

  /** 같은 화면의 저장 요청을 순서대로 보내 늦은 응답이 최신 입력을 덮지 않게 한다. */
  const persist = useCallback((next: CardRow, label = "저장됨") => {
    const local=readLocalCardDraft(cardDraftStorage(),next.id);
    const editId=local&&cardDraftMatches(local,next)?local.editId:undefined;
    const task=saveTail.current.catch(()=>false).then(async()=>{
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
      }catch(error){if(activeId.current===next.id)setSave({kind:'error',message:error instanceof Error?error.message:'저장하지 못했어요. 다시 저장해 주세요.'});return false;}
    });
    saveTail.current=task;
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

  async function setStatus(status: Status) {
    if (!draft || !(await flushNow())) return;
    setSave({ kind: "saving" });
    const response = await fetch(`${base}/cards/${encodeURIComponent(draft.id)}/status`, {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    });
    if (response.status === 401) { onUnauthorized(); return; }
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { message?: string; referenceErrors?: string[] };
      setSave({ kind: "error", message: [body.message ?? "상태를 바꾸지 못했어요.", ...(body.referenceErrors ?? [])].join(" ") });
      return;
    }
    const card = ((await response.json()) as { card?: CardRow }).card ?? { ...draft, status };
    saved.current = { ...saved.current!, status: card.status, version: card.version };
    confirmed.current.set(card.id,{...(confirmed.current.get(card.id)??draft),status:card.status,version:card.version});
    setDraft((d) => (d ? { ...d, status: card.status, version: card.version } : d));
    setCards((list) => list?.map((c) => (c.id === card.id ? { ...c, status: card.status, version: card.version } : c)) ?? list);
    setSave({ kind: "saved", message: `${STATUS_LABEL[card.status]}로 바꿨어요` });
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
      setDraft(null); setSelectedId(null); saved.current = null; setMobileEditing(false);
      setSave({ kind: "saved", message: "카드를 지웠어요" });
    } catch (error) { setSave({ kind: "error", message: error instanceof Error && error.message ? error.message : "카드를 지우지 못했어요." }); }
    finally { setBusy(false); }
  }

  const names = useMemo(() => new Set((cards ?? []).map((c) => c.name)), [cards]);
  const [audit, setAudit] = useState<Record<string, { status: "missing" | "review" | "aligned" | "none"; reason: string }> | null>(null);
  const [auditFilter, setAuditFilter] = useState("");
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
  const filtered = useMemo(() => (cards ?? [])
    .filter((c) => (typeFilter === "ALL" || c.cardType === typeFilter) && (statusFilter === "ALL" || c.status === statusFilter))
    .filter((c) => !rarityFilter || (rarityFilter === "TOKEN" ? Boolean(c.isToken) : c.rarity === rarityFilter))
    .filter((c) => !tagFilter || (c.tags ?? []).some((t) => t === tagFilter || tagLabels[t] === tagFilter || t === tagLabels[tagFilter]))
    .filter((c) => !auditFilter || audit?.[c.id]?.status === auditFilter)
    .filter((c) => !query.trim() || c.name.includes(query.trim()) || (c.text ?? "").includes(query.trim()))
    .sort((a, b) => sort === "created" || sort === "oldest" ? compareCreation(a,b,sort==="oldest") : sort === "name" ? a.name.localeCompare(b.name, "ko") : sort === "cost" ? Number(a.cost) - Number(b.cost) || a.name.localeCompare(b.name, "ko") : String(b.updatedAt).localeCompare(String(a.updatedAt))),
    [cards, query, typeFilter, statusFilter, rarityFilter, tagFilter, sort, tagLabels, audit, auditFilter]);
  const extraFilters = (rarityFilter ? 1 : 0) + (tagFilter ? 1 : 0) + (auditFilter ? 1 : 0);
  const auditCount = (status: string) => Object.values(audit ?? {}).filter((r) => r.status === status).length;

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

  return (
    <div className="kst" data-mobile-editing={mobileEditing || undefined}>
      <aside className="kst-list">
        <AdminCardTextTidy onUnauthorized={onUnauthorized} onApplied={() => void load()} />
        <div className="kst-new">
          <button type="button" onClick={() => void createCard("WRESTLER")}>+ 새 선수</button>
          <button type="button" onClick={() => void createCard("TECHNIQUE")}>+ 새 기술</button>
        </div>
        <input className="kst-search" placeholder="이름이나 효과 글로 찾기" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="kst-filters">
          {(["ALL", "WRESTLER", "TECHNIQUE"] as const).map((t) => <button key={t} type="button" aria-pressed={typeFilter === t} onClick={() => setTypeFilter(t)}>{t === "ALL" ? "전체" : t === "WRESTLER" ? "선수" : "기술"}</button>)}
          <span />
          {(["ALL", "PUBLISHED", "DRAFT", "DISABLED"] as const).map((t) => <button key={t} type="button" aria-pressed={statusFilter === t} onClick={() => setStatusFilter(t)}>{t === "ALL" ? "모든 상태" : STATUS_LABEL[t]}</button>)}
          <button type="button" className="kst-more" aria-expanded={moreFilters} onClick={() => setMoreFilters((v) => !v)}>{moreFilters ? "필터 접기" : `필터 더보기${extraFilters ? ` (${extraFilters})` : ""}`}</button>
        </div>
          <label className="kst-sort">정렬<select aria-label="카드 정렬" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="updated">최근 고친 순</option><option value="created">최근 추가한 순</option><option value="oldest">먼저 추가한 순</option><option value="name">이름 순</option><option value="cost">비용 순</option></select></label>
        {moreFilters && <div className="kst-more-filters">
          <label>등급<select value={rarityFilter} onChange={(e) => setRarityFilter(e.target.value)}><option value="">전체</option>{RARITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="CHAMPION">챔피언</option><option value="TOKEN">토큰만</option></select></label>
          <label>태그<select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}><option value="">전체</option>{Object.entries(tagLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          {audit ? <label>효과 점검<select value={auditFilter} onChange={(e) => setAuditFilter(e.target.value)}><option value="">전체</option><option value="missing">⚠ 설정이 빠진 듯 ({auditCount("missing")})</option><option value="review">? 직접 확인 필요 ({auditCount("review")})</option><option value="aligned">✓ 글과 설정 맞음 ({auditCount("aligned")})</option></select></label>
            : <button type="button" className="kst-audit-run" disabled={auditing} onClick={() => void runAudit()}>{auditing ? "점검 중…" : "모든 카드 효과 점검하기"}</button>}
          {extraFilters > 0 && <button type="button" onClick={() => { setRarityFilter(""); setTagFilter(""); setSort("updated"); setAuditFilter(""); }}>초기화</button>}
        </div>}
        <p className="kst-count">{filtered.length}장</p>
        <ul>
          {filtered.map((c) => (
            <li key={c.id}>
              <button type="button" aria-current={c.id === selectedId || undefined} onClick={() => { if (c.id === selectedId) { setMobileEditing(true); return; } if (advanced) void embedded.go(null, () => select(c)); else void select(c); }}>
                <span className="kst-thumb" style={c.imageUrl ? { backgroundImage: `url(${c.imageUrl})` } : undefined} />
                <span className="kst-row-main"><b>{c.name}</b><small>{c.cardType === "WRESTLER" ? `${c.cost} · ${c.attack}/${c.health}` : `기술 · ${c.cost}`}{c.isToken ? " · 토큰" : ""}</small></span>
                {audit?.[c.id] && (audit[c.id]!.status === "missing" || audit[c.id]!.status === "review") && <span className="kst-audit" data-audit={audit[c.id]!.status} title={audit[c.id]!.reason}>{audit[c.id]!.status === "missing" ? "⚠" : "?"}</span>}
                <span className="kst-status" data-status={c.status}>{STATUS_LABEL[c.status]}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="kst-edit">
        {!draft ? <div className="kst-empty">왼쪽에서 카드를 고르거나 "+ 새 선수"로 만들어 보세요. 고친 내용은 손을 멈추면 바로 저장돼요.</div> : <>
          <header className="kst-head">
            <button type="button" className="kst-back" onClick={async()=>{if(await flushNow())setMobileEditing(false);}}>← 목록</button>
            <div className="kst-save ak-save" data-kind={save.kind} role="status" aria-live="polite">{save.kind === "saving" ? (save.message ?? "저장 중…") : save.kind === "saved" ? `✓ ${save.message ?? "저장됨"}` : save.kind === "error" ? `⚠ ${save.message}` : save.kind === "check" ? `● ${save.message}` : (save.message ?? "고치면 바로 저장돼요")}{save.kind === "error" && draft && !/그림|이미지/.test(save.message ?? "") && <button type="button" className="ak-save-retry" onClick={() => check(draft)}>다시 저장</button>}</div>
            <div className="kst-status-switch">
              {(["DRAFT", "PUBLISHED", "DISABLED"] as const).map((s) => <button key={s} type="button" aria-pressed={draft.status === s} title={s === "DRAFT" ? "게이머에게 안 보여요" : s === "PUBLISHED" ? "게임에 나와요" : "게임에서 아예 못 써요"} onClick={() => void setStatus(s)}>{STATUS_LABEL[s]}</button>)}
            </div>
          </header>
          {recovery&&<div className="kst-hint" role="status"><span>이 브라우저에 저장하지 못한 입력이 있어요. 다른 곳에서 저장된 내용과 확인한 뒤 불러오세요.</span><button type="button" onClick={restoreLocalDraft}>보관한 입력 불러오기</button><button type="button" onClick={()=>{clearLocalCardDraft(cardDraftStorage(),draft.id);setRecovery(null);}}>보관한 입력 지우기</button></div>}
          {advancedEditor && <EditorSectionTabs sections={CARD_SECTIONS} sectionHints={{이미지:'그림 파일 자동 저장'}} active={advanced} onOpen={(label) => { void openSection(label); }} />}
          {advancedEditor && advanced && <AdminEmbedContext.Provider value={embedded.embed}><div key={`${draft.id}:${embedded.key}`} className="ak-embedded-editor">{advancedEditor({ id: draft.id, onDone: (id) => embedded.done(id, (target) => { void load().then((list) => { const c = list?.find((x) => x.id === (target ?? draft.id)); if (c) select(c); }); }) })}</div></AdminEmbedContext.Provider>}
          {!advanced && audit?.[draft.id] && audit[draft.id]!.status !== "none" && <p className="kst-audit-line" data-audit={audit[draft.id]!.status}>효과 점검: {audit[draft.id]!.status === "missing" ? "⚠ 설정이 빠진 듯해요" : audit[draft.id]!.status === "review" ? "? 직접 확인이 필요해요" : "✓ 글과 설정이 맞아요 (실제 경기 확인 권장)"} · {audit[draft.id]!.reason}</p>}
          {!advanced && <div className="kst-body">
            <div className="kst-preview">
              <CardRenderer name={draft.name || "카드 이름"} cardType={draft.cardType} cost={draft.cost} attack={draft.attack} health={draft.health}
                rulesText={draft.text || "효과 없음"} imageUrl={imagePreview?.cardId===draft.id?imagePreview.url:draft.imageUrl} rarity={draft.rarity as never} size="detail" className="w-full" imageDisplaySettings={draft as never} />
              <label className="kst-image">{isUploadingImage?'그림 저장 중…':'그림 바꾸기'}<input type="file" disabled={isUploadingImage} accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadImage(f); e.target.value = ""; }} /></label>
              <div className="kst-tools">
                {onTestGame && <button type="button" onClick={async()=>{if(await flushNow())onTestGame(draft.id);}}>테스트 게임</button>}
                <button type="button" disabled={busy} onClick={() => void duplicateCard()}>복제</button>
                {draftHidden !== null && <button type="button" disabled={busy} aria-pressed={draftHidden.includes(draft.id)} onClick={() => void toggleDraftHidden()}>{draftHidden.includes(draft.id) ? "드래프트에 다시 보이기" : "드래프트에서 숨기기"}</button>}
                <button type="button" className="is-danger" disabled={busy} onClick={() => void deleteCard()}>지우기</button>
              </div>
            </div>

            <div className="kst-fields">
              <label className="kst-field"><span>이름</span><input value={draft.name} onChange={(e) => rename(e.target.value)} /></label>
              {/* 2026-12-12: 이름·카드 소개도 맞춤법 검사(대표님 요청). 이름은 다른 카드 글이 부르는 이름이라 자동으로 바꾸지 않고 제안만 한다. */}
              {checkCardText(draft.name, spellNames, "name").length > 0 && <SpellingHelper kind="name" title="이름 맞춤법" text={draft.name} names={spellNames} onApply={(name) => rename(name, 300)}
                note="이름을 바꾸면, 이 이름을 적어 둔 다른 카드·챔피언 글도 함께 고쳐 주세요(그 글이 이 카드를 찾지 못할 수 있어요)." />}
              <div className="kst-row">
                <label className="kst-field"><span>종류</span><select value={draft.cardType} onChange={(e) => change({ cardType: e.target.value as CardRow["cardType"] }, 0)}><option value="WRESTLER">선수</option><option value="TECHNIQUE">기술</option></select></label>
                <label className="kst-field"><span>등급</span><select value={String(draft.rarity ?? "NORMAL")} onChange={(e) => change({ rarity: e.target.value as never }, 0)}>{allowedCardRarities(draft.cardType).map((rarity) => <option key={rarity} value={rarity}>{CARD_RARITY_LABELS[rarity]}</option>)}</select></label>
              </div>
              <fieldset className="kst-field kst-token-settings">
                <legend>토큰 설정</legend>
                <div className="kst-row">
                  <label className="kst-inline"><input type="checkbox" checked={isTokenCard(draft)} onChange={(e) => {
                    const isToken = e.target.checked;
                    change({ isToken, isChampionToken: isToken && draft.isChampionToken,
                      ...(!isToken && draft.rarity === "TOKEN" ? { rarity: draft.cardType === "TECHNIQUE" ? "EPIC" : "NORMAL" } : {}),
                    }, 0);
                  }} />토큰 카드</label>
                  <label className="kst-inline"><input type="checkbox" checked={Boolean(draft.isChampionToken)} onChange={(e) => change({ isChampionToken: e.target.checked, isToken: e.target.checked || draft.isToken }, 0)} />챔피언 토큰</label>
                </div>
                <small className="kst-note">선수·주문 모두 설정할 수 있어요. 챔피언 토큰을 켜면 토큰 카드도 함께 켜져요.</small>
                {draft.rarity === "TOKEN" && <small className="kst-note">토큰 등급에서 토큰 설정을 끄면 {draft.cardType === "TECHNIQUE" ? "에픽" : "일반"} 등급으로 바뀌어요.</small>}
              </fieldset>
              <div className="kst-row kst-stats">
                {(draft.cardType === "WRESTLER" ? (["cost", "attack", "health"] as const) : (["cost"] as const)).map((key) => (
                  <div key={key} className="kst-stepper">
                    <span>{key === "cost" ? "비용" : key === "attack" ? "공격력" : "체력"}</span>
                    <div>
                      <button type="button" onClick={() => change({ [key]: Math.max(0, Number(draft[key]) - 1) } as Partial<CardRow>, 500)}>−</button>
                      <input inputMode="numeric" value={String(draft[key])} onChange={(e) => change({ [key]: Math.max(0, Math.min(999, Number(e.target.value.replace(/\D/g, "")) || 0)) } as Partial<CardRow>)} />
                      <button type="button" onClick={() => change({ [key]: Math.min(999, Number(draft[key]) + 1) } as Partial<CardRow>, 500)}>+</button>
                    </div>
                  </div>
                ))}
              </div>

              <label className="kst-field"><span>효과 글</span>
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

              <div className="kst-field"><span>키워드</span>
                <div className="kst-chips">{QUICK_KEYWORDS.map(([k, l]) => { const on = draft.keywords.includes(k as never); return <button key={k} type="button" aria-pressed={on} onClick={() => {
                  const keywords = on ? draft.keywords.filter((x) => x !== k) : [...draft.keywords, k];
                  const config = { ...(draft.effectConfig ?? {}) } as Record<string, unknown>;
                  if (k === "ARMOR") { if (on) delete config.armor; else config.armor = config.armor ?? 1; }
                  change({ keywords: keywords as never, effectConfig: config }, 300);
                }}>{l}</button>; })}</div>
                {draft.keywords.includes("ARMOR" as never) && <label className="kst-inline">아머 수치 <input inputMode="numeric" value={String((draft.effectConfig as Record<string, unknown>)?.armor ?? 1)} onChange={(e) => change({ effectConfig: { ...(draft.effectConfig ?? {}), armor: Math.max(0, Math.min(999, Number(e.target.value.replace(/\D/g, "")) || 0)) } })} /></label>}
                {draft.keywords.some((k) => ADVANCED_KEYWORDS.has(k)) && <small className="kst-note">업그레이드·조건·카운트다운·합체는 위 "효과 및 조건" 탭에서 바꿀 수 있어요.</small>}
              </div>

              <div className="kst-field"><span>태그</span>
                <div className="kst-chips">{Object.entries(tagLabels).map(([id, label]) => { const on = (draft.tags ?? []).some((t) => t === id || t === label); return <button key={id} type="button" aria-pressed={on} onClick={() => change({ tags: on ? (draft.tags ?? []).filter((t) => t !== id && t !== label) : [...(draft.tags ?? []), id] }, 300)}>{label}</button>; })}</div>
              </div>

              {draft.cardType === "WRESTLER" && (() => {
                const auto = strikeChoice({ ...draft, attackWeapon: null });
                return <div className="kst-field"><span>공격 무기 (공격할 때 나오는 이펙트)</span>
                  <WeaponPicker value={isAttackWeapon(draft.attackWeapon) ? draft.attackWeapon : null} auto={auto.kind} pickedNote="이름이나 태그를 바꿔도 이 무기를 계속 써요" autoReason={weaponReason(auto, (tag) => tagLabels[tag] ?? tag)}
                    onChange={(attackWeapon) => change({ attackWeapon }, 200)} />
                  <small className="kst-note">보이는 모습만 바뀌어요. 공격력과 효과는 그대로예요. 카드 고유 이펙트가 있는 레전더리는 등장 연출은 그대로이고 공격 모습만 바뀌어요.</small>
                </div>;
              })()}

              <label className="kst-field"><span>카드 소개 (선택)</span><textarea rows={3} value={String(draft.lore ?? "")} onChange={(e) => { setLoreUndo(null); change({ lore: e.target.value } as Partial<CardRow>, 1100); }} onBlur={() => {
                if (!spellAuto) return;
                const before = String(draft.lore ?? ""), fixed = autoFixedText(before, spellNames, "prose");
                if (fixed === null) return;
                change({ lore: fixed } as Partial<CardRow>, 300);
                setLoreUndo({ label: "카드 소개 맞춤법을 자동으로 고쳤어요.", onUndo: () => { setLoreUndo(null); change({ lore: before } as Partial<CardRow>, 300); } });
              }} /></label>
              {(checkCardText(String(draft.lore ?? ""), spellNames, "prose").length > 0 || loreUndo) && <SpellingHelper kind="prose" title="카드 소개 맞춤법" text={String(draft.lore ?? "")} names={spellNames} onApply={(lore) => { setLoreUndo(null); change({ lore } as Partial<CardRow>, 300); }} undo={loreUndo} />}
            </div>
          </div>}
        </>}
      </section>
    </div>
  );
}
