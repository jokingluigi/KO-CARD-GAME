import {NEW_CHAMPION_PORTRAIT_DISPLAY} from '../lib/champion-portrait-display';
import {ChampionUsageSelect} from './champion-usage-select';
import { adminConfirm } from "./admin-confirm";
import {championUsageType,CHAMPION_USAGE_LABELS,type ChampionUsageType} from '@workspace/game-engine';
import {requestChampionSave} from '@/lib/champion-save-client';
import {FinisherPublicationDialog,type FinisherPublicationCard} from './finisher-publication-dialog';
import {FinisherLinkEditor} from "./finisher-link-editor";
import {ChampionPreparationEditor} from './champion-preparation-editor';
import {AdminEditorWorkspace} from './admin-editor-workspace';
import {AdminEditorSections,useAdminDraftGuard,confirmDiscardAdminDraft} from './admin-editor-sections';
import { AWAKENING_CARD_IDS } from '@/game/champions/awakening-definitions';
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useLocation } from "wouter";
import { Ban, CheckCircle2, Copy, FilePenLine, ImagePlus, Maximize2, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { AdminAudioField } from "./admin-audio-field";
import { MusicTrackEditor } from "./music-track-editor";
import { CardArtwork } from "./card-artwork";
import { useToast } from "../hooks/use-toast";
import {
  DEFAULT_IMAGE_DISPLAY_SETTINGS,
  type ImageDisplayMode,
  type ImageDisplaySettings,
} from "../game/cards/types";
import { ROUTES } from "@/lib/routes";
import { CHAMPION_EMOTES, CHAMPION_EMOTE_LABELS, type ChampionPresentationLines, type ChampionVoiceLines } from "../game/champions/types";

const adminApiBase = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/admin`;
type Status = "DRAFT" | "PUBLISHED" | "DISABLED";
const STATUS_LABELS: Record<Status, string> = { DRAFT: "미공개", PUBLISHED: "공개", DISABLED: "비활성화" };
type TokenCard = {
  id: string;
  name: string;
  cardType: "WRESTLER" | "TECHNIQUE";
  cost: number;
  attack: number;
  health: number;
  text: string;
  imageUrl: string | null;
  status: Status;
  isChampionToken: boolean;
  rarity?: string;
   isCraftable?: boolean;
   isStarterGrant?: boolean;
};
type Champion = {
  usageType: ChampionUsageType;
  id: string; name: string; description: string; imageUrl: string | null; imageAssetId: string | null;
  imageUploadToken: string | null;
  imageFileName: string | null;
  imageDisplayMode: ImageDisplayMode; imageScale: number; imagePositionX: number; imagePositionY: number;
  questCompletedPortraitEnabled: boolean;
  questCompletedPortraitAssetId: string | null; questCompletedPortraitUrl: string | null;
  questCompletedPortraitUploadToken: string | null;
  questCompletedPortraitFileName: string | null;
  maxHealth: number; abilityName: string; abilityCost: number; abilityText: string;
  gameStartAbilityName: string | null; gameStartAbilityText: string | null; gameStartAbilityEffects: Record<string, unknown> | null;
  abilityEffects: Record<string, unknown>; hasQuest: boolean; questName: string | null;
  questText: string | null; questCondition: Record<string, unknown> | null;
  questProgressRequired: number | null; questRewardText: string | null;
  questRewardEffects: Record<string, unknown> | null; upgradedAbilityName: string | null;
  upgradedAbilityCost: number | null; upgradedAbilityText: string | null;
  upgradedAbilityEffects: Record<string, unknown> | null; championTokenDefinitionId: string | null;
   isCraftable: boolean;
   isStarterGrant: boolean;
  abilityAudioAssetId: string | null; abilityAudioUrl: string | null; abilityAudioVolume: number;
  questCompleteAudioAssetId: string | null; questCompleteAudioUrl: string | null;
  questCompleteAudioVolume: number; questCompleteAudioEnabled: boolean;
  introLineOne: string | null; introLineTwo: string | null;
  presentationLines: ChampionPresentationLines;
  questCompleteAudioUploadToken: string | null;
  questCompleteAudioFileName: string | null;
  status: Status; version: number;
};
type Form = Omit<Champion, "id" | "status" | "version">;
const empty: Form = {
  usageType: "STANDARD",
  name: "", description: "", imageUrl: null, imageAssetId: null, imageUploadToken: null, imageFileName: null,
  ...DEFAULT_IMAGE_DISPLAY_SETTINGS, maxHealth: 20,
  questCompletedPortraitEnabled: false, questCompletedPortraitAssetId: null, questCompletedPortraitUrl: null,
  questCompletedPortraitUploadToken: null, questCompletedPortraitFileName: null,
  gameStartAbilityName: null, gameStartAbilityText: null, gameStartAbilityEffects: null,
  abilityName: "고유 능력", abilityCost: 0, abilityText: "", abilityEffects: {},
  hasQuest: false, questName: null, questText: null, questCondition: null,
  questProgressRequired: null, questRewardText: null, questRewardEffects: null,
  upgradedAbilityName: null, upgradedAbilityCost: null, upgradedAbilityText: null,
  upgradedAbilityEffects: null, championTokenDefinitionId: null,
   isCraftable: true,
   isStarterGrant: false,
  abilityAudioAssetId: null, abilityAudioUrl: null, abilityAudioVolume: 100,
  questCompleteAudioAssetId: null, questCompleteAudioUrl: null,
  questCompleteAudioVolume: 100, questCompleteAudioEnabled: false,
  introLineOne: null, introLineTwo: null, presentationLines: {},
  questCompleteAudioUploadToken: null,
  questCompleteAudioFileName: null,
};

async function message(response: Response) {
  try { return ((await response.json()) as { message?: string }).message ?? "요청을 처리하지 못했습니다."; }
  catch { return "요청을 처리하지 못했습니다."; }
}
async function classifiedMessage(response: Response) {
  try {
    const body = await response.json() as { message?: string; field?: string };
    const detail = body.field ? ` [${body.field}]` : "";
    return `${body.message ?? "요청을 처리하지 못했습니다."}${detail}`;
  } catch {
    return "요청을 처리하지 못했습니다.";
  }
}

export function AdminChampionManager({ onUnauthorized, editOnly = false, editId, onDone }: { onUnauthorized: () => void; /** Opened from 챔피언 편집 (section tabs): only the full editor for `editId` (or ?edit=<id>). */ editOnly?: boolean; editId?: string; onDone?: (championId?: string) => void }) {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [champions, setChampions] = useState<Champion[]>([]);
  const [excludedDraftChampionIds, setExcludedDraftChampionIds] = useState<string[] | null>(null);
  const [draftSelectionBusy, setDraftSelectionBusy] = useState(false);
  const [listPage,setListPage]=useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<Champion | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [open, setOpen] = useState(false);
  const editOnlyOpened = useRef(false);
  const editorRef = useRef<((champion?: Champion) => void) | null>(null);
  const [error, setError] = useState("");
  const [messageText, setMessageText] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<Form>(empty);
  const pendingUploadsRef = useRef<Set<Promise<void>>>(new Set());
  const saveInFlightRef = useRef(false);
  const creationIdRef = useRef(crypto.randomUUID());
  const [publicationCards,setPublicationCards]=useState<FinisherPublicationCard[]|null>(null);
  const [tokenCards, setTokenCards] = useState<TokenCard[]>([]);
  const basicPortraitInputRef = useRef<HTMLInputElement>(null);
  const portraitInputRef = useRef<HTMLInputElement>(null);
  const [basicPortraitLocalUrl, setBasicPortraitLocalUrl] = useState<string | null>(null);
  const [portraitLocalUrl, setPortraitLocalUrl] = useState<string | null>(null);
  const [basicPortraitUploading, setBasicPortraitUploading] = useState(false);
  const [portraitUploading, setPortraitUploading] = useState(false);
  const basicPortraitDisplay = basicPortraitUploading ? NEW_CHAMPION_PORTRAIT_DISPLAY : form;
  const [entranceMusicUploading, setEntranceMusicUploading] = useState(false);
  type IntroReference = { name: string | null; status: Status | null; state: "MISSING" | Status };
  type IntroInteraction = {
    id: string;
    championOneId: string;
    championTwoId: string;
    lineOne: string | null;
    lineTwo: string | null;
    firstSpeaker: "ONE" | "TWO";
    status: Status;
    championOneReference: IntroReference;
    championTwoReference: IntroReference;
  };
  const [introInteractions, setIntroInteractions] = useState<IntroInteraction[]>([]);
  const [introDraft, setIntroDraft] = useState<Partial<IntroInteraction> | null>(null);
  const [introBusy, setIntroBusy] = useState(false);
  const [introError, setIntroError] = useState("");
  const [rivalChampionId, setRivalChampionId] = useState('');
  const loadIntroInteractions = useCallback(async () => {
    const response = await fetch(`${adminApiBase}/champion-intro-interactions`, { credentials: "include" });
    if (response.status === 401) { onUnauthorized(); return; }
    if (!response.ok) { setIntroError(await message(response)); return; }
    setIntroInteractions(((await response.json()) as { interactions: IntroInteraction[] }).interactions);
  }, [onUnauthorized]);
  useEffect(() => { void loadIntroInteractions(); }, [loadIntroInteractions]);
  async function saveIntroInteraction() {
    if (!introDraft?.championOneId || !introDraft.championTwoId || introDraft.championOneId === introDraft.championTwoId) {
      setIntroError("서로 다른 챔피언 두 명을 선택해 주세요."); return;
    }
    setIntroBusy(true); setIntroError("");
    try {
      const editingInteraction = introDraft.id;
      const response = await fetch(`${adminApiBase}/champion-intro-interactions${editingInteraction ? `/${editingInteraction}` : ""}`, {
        method: editingInteraction ? "PATCH" : "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(introDraft),
      });
      if (!response.ok) throw new Error(await message(response));
      setIntroDraft(null); setMessageText(editingInteraction ? "특수 대사를 수정했습니다." : "특수 대사를 등록했습니다.");
      await loadIntroInteractions();
    } catch (reason) { setIntroError(reason instanceof Error ? reason.message : "특수 대사를 저장하지 못했습니다."); }
    finally { setIntroBusy(false); }
  }
  async function deleteIntroInteraction(id: string) {
    if (!(await adminConfirm("특수 대사를 삭제하시겠습니까?"))) return;
    setIntroBusy(true); setIntroError("");
    try {
      const response = await fetch(`${adminApiBase}/champion-intro-interactions/${id}`, { method: "DELETE", credentials: "include" });
      if (!response.ok) throw new Error(await message(response));
      setMessageText("특수 대사를 삭제했습니다."); await loadIntroInteractions();
    } catch (reason) { setIntroError(reason instanceof Error ? reason.message : "특수 대사를 삭제하지 못했습니다."); }
    finally { setIntroBusy(false); }
  }
  const load = useCallback(async () => {
    const query = new URLSearchParams();
    if (search.trim()) query.set("search", search.trim());
    if (status) query.set("status", status);
    const response = await fetch(`${adminApiBase}/champions?${query}`, { credentials: "include" });
    if (response.status === 401) { onUnauthorized(); return; }
    if (!response.ok) { setError(await message(response)); return; }
    const loaded = ((await response.json()) as { champions: Champion[] }).champions;
    setChampions(loaded);
    if (editOnly && !editOnlyOpened.current) {
      editOnlyOpened.current = true;
      const target = loaded.find((c) => c.id === (editId ?? new URLSearchParams(window.location.search).get("edit")));
      if (target) window.setTimeout(() => editorRef.current?.(target), 0); else onDone?.();
    }
    const selection = await fetch(adminApiBase + "/draft/champion-selection", { credentials: "include", cache: "no-store" });
    if (selection.status === 401) { onUnauthorized(); return; }
    if (!selection.ok) { setError(await message(selection)); return; }
    setExcludedDraftChampionIds((await selection.json()).excludedChampionIds);
  }, [onUnauthorized, search, status]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 200); return () => clearTimeout(timer); }, [load]);
  const loadTokenCards = useCallback(async () => {
    const response = await fetch(`${adminApiBase}/cards?tokenKind=CHAMPION_TOKEN`, { credentials: "include" });
    if (response.status === 401) { onUnauthorized(); return; }
    if (!response.ok) { setError(await message(response)); return; }
    setTokenCards(((await response.json()) as { cards: TokenCard[] }).cards.filter(card => !Object.values(AWAKENING_CARD_IDS).some(id => id === card.id)));
  }, [onUnauthorized]);
  useEffect(() => { void loadTokenCards(); }, [loadTokenCards]);

  const update = <K extends keyof Form>(key: K, value: Form[K]) => {
    const next = { ...formRef.current, [key]: value };
    formRef.current = next;
    setForm(next);
  };
  const replaceForm = (next: Form) => {
    formRef.current = next;
    setForm(next);
  };
  async function save(publishFinisherCards?:Array<{id:string;version:number}>) {
    if (saveInFlightRef.current || busy) return;
    saveInFlightRef.current = true;
    setBusy(true);
    setError("");
    try {
      if (pendingUploadsRef.current.size) {
        await Promise.all([...pendingUploadsRef.current]);
      }
    } catch (reason) {
      saveInFlightRef.current = false;
      setBusy(false);
      setError(reason instanceof Error ? reason.message : "업로드가 완료되지 않아 저장하지 못했습니다.");
      return;
    }
    const currentForm = {...formRef.current, upgradedAbilityName:null, upgradedAbilityCost:null, upgradedAbilityText:null, upgradedAbilityEffects:null};
    const imageAssetId = currentForm.imageAssetId?.trim() || null;
    const imageUrl = currentForm.imageUrl?.trim() || null;
    const completedPortraitAssetId = currentForm.questCompletedPortraitAssetId?.trim() || null;
    const completedPortraitUrl = currentForm.questCompletedPortraitUrl?.trim() || null;
    const questCompleteAudioAssetId = currentForm.questCompleteAudioAssetId?.trim() || null;
    const questCompleteAudioUrl = currentForm.questCompleteAudioUrl?.trim() || null;
    const questProgressRequired = currentForm.hasQuest
      ? currentForm.questProgressRequired ?? (typeof currentForm.questCondition?.required === "number" ? currentForm.questCondition.required : 1)
      : null;
    const questCondition = currentForm.hasQuest && currentForm.questCondition
      ? { ...currentForm.questCondition, required: questProgressRequired }
      : currentForm.hasQuest ? currentForm.questCondition : null;
    const saveForm: Form = {
      ...currentForm,
      questName: currentForm.hasQuest ? currentForm.questName?.trim() || "피니셔 준비" : currentForm.questName,
      imageAssetId,
      imageUrl,
      questCompletedPortraitAssetId: completedPortraitAssetId,
      questCompletedPortraitUrl: completedPortraitUrl,
      questCompleteAudioAssetId,
      questCompleteAudioUrl,
      questProgressRequired,
      questCondition,
    };
    try {
      const response=await requestChampionSave({base:adminApiBase,id:editing?.id,creationId:creationIdRef.current,version:editing?.version,payload:editing?{...saveForm,version:editing.version,...(publishFinisherCards?{publishFinisherCards}:{})}:saveForm});
      if(response.status===422){
        const detail=await response.clone().json() as {code?:string;cards?:FinisherPublicationCard[]};
        if(detail.code==='FINISHER_PUBLICATION_REQUIRED'&&detail.cards?.length){setPublicationCards(detail.cards);return;}
      }
      if (response.status === 401) { onUnauthorized(); return; }
      if (response.status === 403) throw new Error("관리자 권한이 필요합니다.");
      if (response.status === 409) throw new Error(`충돌: ${await classifiedMessage(response)}`);
      if (response.status >= 500) throw new Error("서버 오류로 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      if (!response.ok) throw new Error(await classifiedMessage(response));
      const {champion:saved}=await response.json() as {champion:Champion};
      setChampions(current=>[...current.filter(c=>c.id!==saved.id),saved].sort((a,b)=>a.name.localeCompare(b.name)));
      setEditing(saved);
      setIntroInteractions(current=>current.map(row=>({...row,...(row.championOneId===saved.id?{championOneReference:{...row.championOneReference,name:saved.name,status:saved.status,state:saved.status}}:{}),...(row.championTwoId===saved.id?{championTwoReference:{...row.championTwoReference,name:saved.name,status:saved.status,state:saved.status}}:{})})));
      if(publishFinisherCards)setTokenCards(current=>current.map(c=>publishFinisherCards.some(p=>p.id===c.id)?{...c,status:'PUBLISHED'}:c));
      setMessageText(editing ? "챔피언을 수정했습니다." : "새 챔피언을 비활성으로 저장했습니다.");
      setOpen(false);
      setPublicationCards(null);
      if (editOnly) window.setTimeout(() => onDone?.(saved.id), 60);

    } catch (reason) {
      setError(reason instanceof TypeError
        ? "네트워크 오류로 저장하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요."
        : reason instanceof Error ? reason.message : "챔피언을 저장하지 못했습니다.");
    }
    finally { saveInFlightRef.current = false; setBusy(false); }
  }
  async function toggleDraftSelection(champion: Champion) {
    if (excludedDraftChampionIds === null || draftSelectionBusy) return;
    const excluded = !excludedDraftChampionIds.includes(champion.id);
    setDraftSelectionBusy(true); setError("");
    try {
      const response = await fetch(adminApiBase + "/draft/champions/" + encodeURIComponent(champion.id) + "/selection", {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ excluded }),
      });
      if (response.status === 401) { onUnauthorized(); return; }
      if (!response.ok) throw new Error(await message(response));
      setExcludedDraftChampionIds((await response.json()).excludedChampionIds);
      setMessageText(excluded ? "새 드래프트의 챔피언 선택에서만 숨겼습니다." : "새 드래프트의 챔피언 선택에 다시 표시합니다.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "드래프트 선택 설정을 변경하지 못했습니다."); }
    finally { setDraftSelectionBusy(false); }
  }
  async function mutate(id: string, action: "duplicate" | "status", body?: object) {
    const response = await fetch(`${adminApiBase}/champions/${id}/${action}`, {
      method: "POST", credentials: "include", headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 401) { onUnauthorized(); return; }
    if (!response.ok) { setError(await message(response)); return; }
    await load();
    await loadIntroInteractions();
  }
  async function deleteChampion(champion: Champion) {
    if (!(await adminConfirm(`"${champion.name}" 챔피언을 삭제하시겠습니까?\n삭제한 챔피언은 복구할 수 없습니다.`))) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${adminApiBase}/champions/${champion.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (response.status === 401) { onUnauthorized(); return; }
      if (!response.ok) throw new Error(await message(response));
      setMessageText(`"${champion.name}" 챔피언을 삭제했습니다.`);
      if (editing?.id === champion.id) setOpen(false);
      await load();
      await loadIntroInteractions();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "챔피언을 삭제하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }
   editorRef.current = (champion?: Champion) => editor(champion);
   function editor(champion?: Champion) {
       creationIdRef.current=crypto.randomUUID();
       setEditing(champion ?? null);  setBasicPortraitLocalUrl(null); setPortraitLocalUrl(null); formRef.current = champion ? {
       name: champion.name, description: champion.description, imageUrl: champion.imageUrl,
       imageAssetId: champion.imageAssetId, imageUploadToken: null, imageFileName: null,
       imageDisplayMode: champion.imageDisplayMode ?? DEFAULT_IMAGE_DISPLAY_SETTINGS.imageDisplayMode,
       imageScale: champion.imageScale ?? DEFAULT_IMAGE_DISPLAY_SETTINGS.imageScale,
       imagePositionX: champion.imagePositionX ?? DEFAULT_IMAGE_DISPLAY_SETTINGS.imagePositionX,
       imagePositionY: champion.imagePositionY ?? DEFAULT_IMAGE_DISPLAY_SETTINGS.imagePositionY,
       maxHealth: champion.maxHealth, abilityName: champion.abilityName,
       questCompletedPortraitEnabled: champion.questCompletedPortraitEnabled ?? false,
       questCompletedPortraitAssetId: champion.questCompletedPortraitAssetId ?? null,
       questCompletedPortraitUrl: champion.questCompletedPortraitUrl ?? null,
       questCompletedPortraitUploadToken: null,
       questCompletedPortraitFileName: null,
      gameStartAbilityName: champion.gameStartAbilityName ?? null, gameStartAbilityText: champion.gameStartAbilityText ?? null, gameStartAbilityEffects: champion.gameStartAbilityEffects ?? null,
      abilityCost: champion.abilityCost, abilityText: champion.abilityText, abilityEffects: champion.abilityEffects,
      hasQuest: champion.hasQuest, questName: champion.questName, questText: champion.questText,
        introLineOne: champion.introLineOne ?? null, introLineTwo: champion.introLineTwo ?? null,
        presentationLines: champion.presentationLines ?? {},
      questCondition: champion.questCondition, questProgressRequired: champion.questProgressRequired,
      questRewardText: champion.questRewardText, questRewardEffects: champion.questRewardEffects,
      upgradedAbilityName: null, upgradedAbilityCost: null,
      upgradedAbilityText: null, upgradedAbilityEffects: null,
       championTokenDefinitionId: champion.championTokenDefinitionId,
        usageType: championUsageType(champion),
        isCraftable: champion.isCraftable !== false,
        isStarterGrant: champion.isStarterGrant ?? false,
       abilityAudioAssetId: champion.abilityAudioAssetId,
      abilityAudioUrl: champion.abilityAudioUrl, abilityAudioVolume: champion.abilityAudioVolume,
      questCompleteAudioAssetId: champion.questCompleteAudioAssetId,
      questCompleteAudioUrl: champion.questCompleteAudioUrl,
      questCompleteAudioVolume: champion.questCompleteAudioVolume ?? 100,
      questCompleteAudioEnabled: champion.questCompleteAudioEnabled ?? false,
      questCompleteAudioUploadToken: null,
      questCompleteAudioFileName: null,
     } : empty; setForm(formRef.current); setOpen(true); setError("");
  }

    async function discardPendingImage(imageAssetId: string | null, imageUploadToken: string | null) {
      if (!imageAssetId || !imageUploadToken) return;
     await fetch(`${adminApiBase}/cards/images/discard`, {
       method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
       body: JSON.stringify({
          imageAssetId,
          imageUploadToken,
       }),
     });
   }

    async function discardPendingBasicPortrait() {
      await discardPendingImage(form.imageAssetId, form.imageUploadToken);
    }

    async function discardPendingCompletedPortrait() {
      await discardPendingImage(form.questCompletedPortraitAssetId, form.questCompletedPortraitUploadToken);
    }

    function clearLocalUrl(setter: Dispatch<SetStateAction<string | null>>) {
      setter((current) => {
        if (current?.startsWith("blob:")) URL.revokeObjectURL(current);
        return null;
      });
    }

    function clearPortraitLocalUrl() {
      clearLocalUrl(setPortraitLocalUrl);
    }

    function clearBasicPortraitLocalUrl() {
      clearLocalUrl(setBasicPortraitLocalUrl);
    }

    function removeBasicPortrait() {
      void discardPendingBasicPortrait();
      clearBasicPortraitLocalUrl();
      update("imageAssetId", null);
      update("imageUrl", null);
      update("imageUploadToken", null);
      update("imageFileName", null);
      if (basicPortraitInputRef.current) basicPortraitInputRef.current.value = "";
    }

    function removePortrait() {
      void discardPendingCompletedPortrait();
      clearPortraitLocalUrl();
      update("questCompletedPortraitAssetId", null);
      update("questCompletedPortraitUrl", null);
      update("questCompletedPortraitUploadToken", null);
      update("questCompletedPortraitFileName", null);
      if (portraitInputRef.current) portraitInputRef.current.value = "";
    }

    async function uploadPortrait(file: File, kind: "basic" | "completed") {
      if (saveInFlightRef.current) return;
      const extension = file.name.toLowerCase().split(".").pop() ?? "";
      const allowed = (file.type === "image/png" && extension === "png") ||
        (file.type === "image/jpeg" && ["jpg", "jpeg"].includes(extension)) ||
        (file.type === "image/webp" && extension === "webp");
      if (!allowed) {
        setError("PNG, JPG, JPEG, WEBP 이미지 파일만 선택할 수 있습니다.");
        return;
      }
      const operation = (async () => {
      const setLocalUrl = kind === "basic" ? setBasicPortraitLocalUrl : setPortraitLocalUrl;
      const setUploading = kind === "basic" ? setBasicPortraitUploading : setPortraitUploading;
      const discardPending = kind === "basic" ? discardPendingBasicPortrait : discardPendingCompletedPortrait;
      await discardPending();
      clearLocalUrl(setLocalUrl);
      const localUrl = URL.createObjectURL(file);
      setLocalUrl(localUrl);
      setUploading(true);
      setError("");
      try {
        const requestResponse = await fetch(`${adminApiBase}/cards/images/upload-url`, {
          method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
        });
        if (requestResponse.status === 401) { onUnauthorized(); return; }
        if (!requestResponse.ok) throw new Error(await message(requestResponse));
        const upload = await requestResponse.json() as { uploadURL: string; objectPath: string };
        const uploadResponse = await fetch(upload.uploadURL, {
          method: "PUT", headers: { "Content-Type": file.type }, body: file,
        });
        if (!uploadResponse.ok) throw new Error("초상화 파일 업로드에 실패했습니다.");
        const completeResponse = await fetch(`${adminApiBase}/cards/images/complete`, {
          method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ objectPath: upload.objectPath, contentType: file.type }),
        });
        if (completeResponse.status === 401) { onUnauthorized(); return; }
        if (!completeResponse.ok) throw new Error(await message(completeResponse));
        const asset = await completeResponse.json() as {
          imageAssetId: string; imageUrl: string; imageUploadToken: string;
        };
        if (kind === "basic") {
          replaceForm({ ...formRef.current, ...NEW_CHAMPION_PORTRAIT_DISPLAY,
            imageAssetId: asset.imageAssetId, imageUrl: asset.imageUrl,
            imageUploadToken: asset.imageUploadToken, imageFileName: file.name });
          setMessageText("기본 초상화를 업로드했습니다. 저장하면 적용됩니다.");
        } else {
          update("questCompletedPortraitAssetId", asset.imageAssetId);
          update("questCompletedPortraitUrl", asset.imageUrl);
          update("questCompletedPortraitUploadToken", asset.imageUploadToken);
          update("questCompletedPortraitFileName", file.name);
          update("questCompletedPortraitEnabled", true);
          setMessageText("피니셔 준비 완료 초상화를 업로드했습니다. 저장하면 적용됩니다.");
        }
      } catch (reason) {
        clearLocalUrl(setLocalUrl);
        setError(reason instanceof Error ? reason.message : "초상화를 업로드하지 못했습니다.");
      } finally {
        setUploading(false);
      }
      })();
      pendingUploadsRef.current.add(operation);
      try {
        await operation;
      } finally {
        pendingUploadsRef.current.delete(operation);
      }
    }

    async function closeEditor() {
      if(!(await confirmDiscardAdminDraft(adminDraftDirty)))return;
      void discardPendingBasicPortrait();
      void discardPendingCompletedPortrait();
      clearBasicPortraitLocalUrl();
      clearPortraitLocalUrl();
      setOpen(false);
      if (editOnly) { const doneId = editing?.id; window.setTimeout(() => onDone?.(doneId), 60); }
    }

  const hasBrokenIntroReference = (interaction: IntroInteraction) =>
    [interaction.championOneReference, interaction.championTwoReference]
      .some((reference) => reference.state === "MISSING" || reference.state === "DISABLED");
  const hasMissingIntroReference = (interaction: IntroInteraction) =>
    [interaction.championOneReference, interaction.championTwoReference]
      .some((reference) => reference.state === "MISSING");
  const introReferenceLabel = (id: string, reference: IntroReference) => {
    if (reference.state === "MISSING") return `삭제된 Champion (${id})`;
    if (reference.state === "DISABLED") return `${reference.name ?? id} (비활성화됨)`;
    if (reference.state === "DRAFT") return `${reference.name ?? id} (DRAFT)`;
    return reference.name ?? id;
  };
  useEffect(()=>setListPage(0),[search,status]);
  useEffect(()=>setListPage(p=>Math.min(p,Math.max(0,Math.ceil(champions.length/20)-1))),[champions.length]);
  const adminDraftDirty=useAdminDraftGuard(open,form);
  const brokenIntroInteractions = introInteractions.filter(hasBrokenIntroReference);
  const input = "w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm";
  return <div>
    {editOnly && !open && <div className="p-10 text-center text-sm text-neutral-500">챔피언을 여는 중…</div>}
    {!editOnly && <>
    <div className="mb-5 flex items-end justify-between">
      <div><p className="text-sm text-neutral-400">새 챔피언은 비활성으로 만들어지고, 처음 체력은 20이에요.</p></div>
      <button onClick={() => editor()} className="flex gap-2 rounded bg-primary px-4 py-2.5 text-sm font-black text-black"><Plus className="h-4 w-4"/> 새 챔피언</button>
    </div>

    {error && <div className="mb-4 rounded border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">{error}</div>}
    {messageText && <div className="mb-4 rounded border border-emerald-900 bg-emerald-950/30 p-3 text-sm text-emerald-300">{messageText}</div>}
    {brokenIntroInteractions.length > 0 && (
      <section className="mb-4 rounded border border-amber-800 bg-amber-950/20 p-3" data-testid="broken-champion-intro-references">
        <h3 className="text-sm font-bold text-amber-200">삭제되었거나 비활성화된 Champion을 참조하는 특수 Intro</h3>
        <p className="mt-1 text-xs text-amber-100/70">이 관계는 온라인 매치에서 사용되지 않습니다. 기본 대사 또는 대사 없음으로 진행됩니다.</p>
        <ul className="mt-2 space-y-2">
          {brokenIntroInteractions.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-900/70 p-2 text-xs">
              <span>{introReferenceLabel(item.championOneId, item.championOneReference)} ↔ {introReferenceLabel(item.championTwoId, item.championTwoReference)}</span>
              <button type="button" onClick={() => void deleteIntroInteraction(item.id)} className="rounded border border-red-900 px-2 py-1 text-red-300">관계 삭제</button>
            </li>
          ))}
        </ul>
      </section>
    )}
    <div className="mb-4 flex gap-2"><label className="flex flex-1 items-center gap-2 rounded border border-neutral-800 px-3"><Search className="h-4 w-4"/><input aria-label="챔피언 검색" value={search} onChange={(e)=>setSearch(e.target.value)} className="w-full bg-transparent py-2 outline-none" placeholder="챔피언 검색"/></label>
      <select aria-label="챔피언 공개 상태" value={status} onChange={(e)=>setStatus(e.target.value)} className={input}><option value="">모든 상태</option><option value="DRAFT">미공개</option><option value="PUBLISHED">공개</option><option value="DISABLED">비활성화</option></select></div>
     <div className="grid gap-3 md:grid-cols-2">{champions.slice(listPage*20,(listPage+1)*20).map((champion)=><article key={champion.id} className="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
      <div className="flex gap-4">{champion.imageUrl ? (
        <CardArtwork
          src={champion.imageUrl}
          alt=""
          className="h-24 w-20 rounded"
          imageDisplayMode={champion.imageDisplayMode}
          imageScale={champion.imageScale}
          imagePositionX={champion.imagePositionX}
          imagePositionY={champion.imagePositionY}
        />
      ) : <div className="h-24 w-20 rounded bg-neutral-900"/>}
        <div><div className="text-xs text-primary">{STATUS_LABELS[champion.status]} · {CHAMPION_USAGE_LABELS[championUsageType(champion)]} · v{champion.version}</div><h3 className="text-lg font-black">{champion.name}</h3><p className="text-xs text-neutral-400">HP {champion.maxHealth} · {champion.abilityCost}G</p><p className="mt-1 line-clamp-2 text-sm">{champion.abilityText}</p>{champion.hasQuest && <p className="mt-1 text-xs text-amber-300">피니셔 준비 (0/{champion.questProgressRequired})</p>}</div></div>
       <div className="mt-3 flex flex-wrap gap-2 text-xs"><button type="button" onClick={()=>editor(champion)} className="rounded border px-2 py-1"><FilePenLine className="mr-1 inline h-3 w-3"/>수정</button><button type="button" onClick={()=>void mutate(champion.id,"duplicate")} className="rounded border px-2 py-1"><Copy className="mr-1 inline h-3 w-3"/>복제</button><button type="button" disabled={busy} onClick={()=>void deleteChampion(champion)} data-testid={`button-delete-champion-${champion.id}`} className="rounded border border-red-900 px-2 py-1 text-red-400 disabled:opacity-40"><Trash2 className="mr-1 inline h-3 w-3"/>삭제</button><button type="button" disabled={draftSelectionBusy || excludedDraftChampionIds === null} aria-pressed={excludedDraftChampionIds?.includes(champion.id) ?? false} title="새 드래프트의 챔피언 선택에서만 제외합니다." onClick={()=>void toggleDraftSelection(champion)} data-testid={"button-draft-champion-selection-" + champion.id} className="rounded border border-amber-800 px-2 py-1 text-amber-300 disabled:opacity-40">{excludedDraftChampionIds?.includes(champion.id) ? "드래프트 선택에 다시 표시" : "드래프트 선택에서 숨기기"}</button>{champion.status!=="PUBLISHED"&&<button type="button" onClick={()=>void mutate(champion.id,"status",{status:"PUBLISHED"})} className="rounded border border-emerald-800 px-2 py-1 text-emerald-400"><CheckCircle2 className="mr-1 inline h-3 w-3"/>공개</button>}{champion.status!=="DRAFT"&&<button type="button" disabled={busy} onClick={()=>void mutate(champion.id,"status",{status:"DRAFT"})} data-testid={"button-private-champion-" + champion.id} className="rounded border border-neutral-600 px-2 py-1 text-neutral-200 disabled:opacity-40">미공개</button>}{champion.status!=="DISABLED"&&<button type="button" onClick={()=>void mutate(champion.id,"status",{status:"DISABLED"})} className="rounded border border-red-900 px-2 py-1 text-red-400"><Ban className="mr-1 inline h-3 w-3"/>비활성화</button>}</div>
    </article>)}</div>
<div className="admin-pagination"><button disabled={!listPage} onClick={()=>setListPage(p=>p-1)}>이전</button><span>{listPage+1} / {Math.max(1,Math.ceil(champions.length/20))} · {champions.length}명</span><button disabled={(listPage+1)*20>=champions.length} onClick={()=>setListPage(p=>p+1)}>다음</button></div>
    </>}
    {open && <AdminEditorWorkspace title={editing ? `${form.name || '챔피언'} 편집` : '새 챔피언 만들기'} description={editing ? `현재 버전 v${editing.version} · 능력, 이미지, 대사를 한곳에서 편집합니다.` : '기본 정보와 능력을 설정하세요. 새 챔피언은 비활성으로 저장됩니다.'} dirty={adminDraftDirty} isNew={!editing} busy={busy} uploading={basicPortraitUploading||portraitUploading||entranceMusicUploading} error={error} onClose={closeEditor} onSave={()=>void save()}>
      <div className="admin-workbench-columns"><div className="admin-workbench-fields">
        <details className="admin-champion-advanced"><summary>특수 인트로 관계</summary>
        {editing && <section className="mb-4 rounded border border-neutral-800 bg-neutral-900/50 p-3">
          <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-black">이 챔피언의 특수 인트로 관계</h4><button type="button" disabled={introBusy} onClick={() => setIntroDraft({ championOneId: editing.id, championTwoId: champions.find(c => c.id !== editing.id)?.id, lineOne: "", lineTwo: "", firstSpeaker: "ONE", status: "DRAFT" })} className="rounded bg-primary px-2 py-1 text-[11px] font-bold text-black">새 관계</button></div>
          {introError && <p className="mb-2 text-xs text-red-300">{introError}</p>}
          {introInteractions.filter(item => item.championOneId === editing.id || item.championTwoId === editing.id).map(item => {
            const currentIsOne = item.championOneId === editing.id;
            const opponentId = currentIsOne ? item.championTwoId : item.championOneId;
            const opponentReference = currentIsOne ? item.championTwoReference : item.championOneReference;
            const missingReference = hasMissingIntroReference(item);
            return <div key={item.id} className="mb-2 flex items-center justify-between gap-2 rounded border border-neutral-800 p-2 text-xs"><span><b>현재: {editing.name}</b> ↔ <b>상대: {introReferenceLabel(opponentId, opponentReference)}</b><br/>현재 대사: {currentIsOne ? item.lineOne || "(없음)" : item.lineTwo || "(없음)"} · 상대 대사: {currentIsOne ? item.lineTwo || "(없음)" : item.lineOne || "(없음)"} · {item.status}</span><span className="flex gap-2"><button type="button" disabled={missingReference} title={missingReference ? "삭제된 Champion 참조는 편집할 수 없습니다. 관계를 삭제한 뒤 새로 등록해 주세요." : undefined} onClick={() => setIntroDraft(item)} className="text-primary disabled:opacity-40">편집</button><button type="button" onClick={() => void deleteIntroInteraction(item.id)} className="text-red-300">삭제</button></span></div>;
          })}
          {introDraft && <div className="grid gap-2 border-t border-neutral-800 pt-2 md:grid-cols-2">
            <label className="text-xs">Champion 1<select className={input} value={introDraft.championOneId ?? ""} onChange={e => setIntroDraft({ ...introDraft, championOneId: e.target.value })}>{champions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="text-xs">Champion 2<select className={input} value={introDraft.championTwoId ?? ""} onChange={e => setIntroDraft({ ...introDraft, championTwoId: e.target.value })}>{champions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <input className={input} maxLength={80} placeholder="Champion 1 대사" value={introDraft.lineOne ?? ""} onChange={e => setIntroDraft({ ...introDraft, lineOne: e.target.value })}/><input className={input} maxLength={80} placeholder="Champion 2 대사" value={introDraft.lineTwo ?? ""} onChange={e => setIntroDraft({ ...introDraft, lineTwo: e.target.value })}/>
            <select className={input} value={introDraft.firstSpeaker ?? "ONE"} onChange={e => setIntroDraft({ ...introDraft, firstSpeaker: e.target.value as "ONE" | "TWO" })}><option value="ONE">첫 화자: Champion 1</option><option value="TWO">첫 화자: Champion 2</option></select><select className={input} value={introDraft.status ?? "DRAFT"} onChange={e => setIntroDraft({ ...introDraft, status: e.target.value as IntroInteraction["status"] })}><option value="DRAFT">DRAFT</option><option value="PUBLISHED">PUBLISHED</option><option value="DISABLED">DISABLED</option></select>
            <div className="flex gap-2 md:col-span-2"><button type="button" disabled={introBusy} onClick={() => void saveIntroInteraction()} className="rounded bg-emerald-700 px-3 py-1 text-xs">저장</button><button type="button" onClick={() => setIntroDraft(null)} className="rounded border px-3 py-1 text-xs">취소</button></div>
          </div>}
        </section>}
      </details>
      <div className="grid gap-4 md:grid-cols-2">
        <AdminEditorSections panels={[{"id":"admin-champion-manager-0","label":"기본 정보"},{"id":"admin-champion-manager-1","label":"고유 · 시작 능력"},{"id":"admin-champion-manager-2","label":"피니셔 준비"},{"id":"admin-champion-manager-3","label":"피니셔 연결"},{"id":"admin-champion-manager-4","label":"대사 · 등장 음악"},{"id":"admin-champion-manager-5","label":"이미지"}]}>{[<><label>이름<input name="championName" className={input} value={form.name} onChange={e=>update("name",e.target.value)}/></label>
<ChampionUsageSelect value={form.usageType} onChange={value=>update("usageType",value)} className={input}/>
<label>최대 HP<input type="number" className={input} value={form.maxHealth} onChange={e=>update("maxHealth",Number(e.target.value))}/></label>
<label className="md:col-span-2">설명<textarea className={input} value={form.description} onChange={e=>update("description",e.target.value)}/></label>
<label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isCraftable} disabled={form.usageType !== "STANDARD"} onChange={e=>update("isCraftable", e.target.checked)} />
            프리즘 제작 허용 (일반 챔피언에만 적용 · 해제해도 피니셔 준비·보상 획득은 가능)
          </label>
<label className="md:col-span-2 flex items-center gap-2 rounded border border-amber-900/60 bg-amber-950/20 p-3 text-sm">
            <input type="checkbox" checked={form.isStarterGrant} disabled={form.usageType !== "STANDARD"} onChange={e=>update("isStarterGrant", e.target.checked)} />
            신규 계정 Starter Champion (일반 챔피언에만 적용)
          </label></>,
<>
<p className="md:col-span-2 text-sm text-neutral-400">효과 설명을 적어 저장하세요. 설명을 바꿔도 기존 동작은 유지되며, 새로운 효과는 별도로 구현합니다.</p>
<label>Gold 비용<input type="number" className={input} value={form.abilityCost} onChange={e=>update("abilityCost",Number(e.target.value))}/></label>
<EffectField title="고유 능력 효과" value={form.abilityText} onChange={v=>update("abilityText",v)} />

<p className="md:col-span-2 text-xs text-neutral-400">초기 손패를 나누기 전에 챔피언당 한 번 자동 발동합니다. 비용이나 고유 능력 사용 횟수를 소모하지 않습니다. 직접 대상 선택이 필요한 효과는 사용할 수 없습니다.</p>
<EffectField title="게임 시작 능력 효과" value={form.gameStartAbilityText ?? ""} onChange={v=>update("gameStartAbilityText",v)} /></>,
<><ChampionPreparationEditor value={form} onChange={patch=>replaceForm({...formRef.current,...patch})} cards={tokenCards}
 reward={<EffectField title="준비 완료 효과" value={form.questRewardText??""} onChange={v=>update("questRewardText",v)} />}
 ability={null}
 presentation={<AdminAudioField
           title="챔피언 피니셔 준비 완료 음악"
           value={{
             assetId: form.questCompleteAudioAssetId,
             url: form.questCompleteAudioUrl,
             volume: form.questCompleteAudioVolume,
             enabled: form.questCompleteAudioEnabled,
             uploadToken: form.questCompleteAudioUploadToken,
             fileName: form.questCompleteAudioFileName,
           }}
           onChange={(value) => {
             update("questCompleteAudioAssetId", value.assetId);
             update("questCompleteAudioUrl", value.url);
             update("questCompleteAudioVolume", value.volume);
             update("questCompleteAudioEnabled", value.enabled);
             update("questCompleteAudioUploadToken", value.uploadToken);
             update("questCompleteAudioFileName", value.fileName);
           }}
           onError={(messageText) => {
             setError(messageText);
             if (messageText) toast({ title: "음악 업로드 실패", description: messageText, variant: "destructive" });
           }}
           onMessage={(messageText) => {
             setError("");
             setMessageText(messageText);
           }}
         />}

 /></>,
<FinisherLinkEditor publishedChampion={editing?.status==='PUBLISHED'} condition={form.questCondition} cards={tokenCards} hasQuest={form.hasQuest} legacyId={form.championTokenDefinitionId} onChange={value=>update('questCondition',value)}/>,
<><label>기본 Intro 대사 1 (최대 80자)<input maxLength={80} className={input} value={form.introLineOne ?? ""} onChange={e=>update("introLineOne",e.target.value || null)}/></label>
<label>기본 Intro 대사 2 (최대 80자)<input maxLength={80} className={input} value={form.introLineTwo ?? ""} onChange={e=>update("introLineTwo",e.target.value || null)}/></label>
<div className="md:col-span-2 grid gap-2">
  <MusicTrackEditor label="등장 음악 (선택)" value={form.presentationLines?.ENTRANCE_MUSIC}
    onChange={track=>{const next={...form.presentationLines};if(track)next.ENTRANCE_MUSIC=track;else delete next.ENTRANCE_MUSIC;update("presentationLines",next);}}
    onUploadingChange={setEntranceMusicUploading}/>
  <p className="text-xs text-neutral-400">경기 중 이 챔피언으로 교체되어 들어올 때 "챔피언 교체" 연출과 함께 재생되고, 이후 경기 배경음악으로 이어집니다. 비워 두면 기존 배경음악을 그대로 둡니다. 피니셔 준비 완료 음악이 나중에 울리면 그 음악이 우선합니다.</p>
</div>
<div className="md:col-span-2 border border-neutral-700 p-4"><strong>대전 스프라이트</strong><p className="my-2 text-sm text-neutral-400">등록·배치·표정 반응은 큰 전용 작업 화면에서 관리합니다.</p>{editing?<a className="inline-flex min-h-11 items-center border border-amber-700 px-3 text-amber-200" href={`/admin/battle-sprites?champion=${encodeURIComponent(editing.id)}`}>스프라이트 전용 관리 열기</a>:<p>챔피언을 먼저 저장해 주세요.</p>}</div>
<label className="md:col-span-2">교대 등장 대사
  <textarea aria-label="교대 등장 대사" className={input} maxLength={120} value={form.presentationLines?.SWAP_IN ?? ''} onChange={event => update('presentationLines', {...form.presentationLines, SWAP_IN: event.target.value})} placeholder="선택 사항 · 최대 120자" />
  <span className="mt-1 block text-xs text-neutral-400">게임 도중 이 챔피언으로 교대해 들어온 뒤 표시합니다. 경기 시작에는 쓰지 않으며, 빈칸이면 말하지 않습니다.</span>
</label>
<label className="md:col-span-2">피니셔 준비 완료 대사
  <input aria-label="피니셔 준비 완료 대사" data-testid="champion-quest-complete-line" className={input} maxLength={120} value={form.presentationLines?.QUEST_COMPLETE ?? ""} onChange={event => update("presentationLines", { ...form.presentationLines, QUEST_COMPLETE: event.target.value })} placeholder="선택 사항 · 최대 120자" />
  <span className="mt-1 block text-xs text-neutral-400">피니셔 준비를 완료하는 순간 표시됩니다. 빈칸이면 표시하지 않으며, 완료 후 감정표현 대사와 별도로 설정합니다.</span>
</label>
<div className="md:col-span-2 grid gap-3 lg:grid-cols-2">
          {(["BEFORE_QUEST", "AFTER_QUEST"] as const).map((phase) => (
            <section key={phase} className="rounded-lg border border-amber-800/60 bg-neutral-900/70 p-3">
              <h4 className="mb-2 font-black text-amber-200">{phase === "BEFORE_QUEST" ? "피니셔 준비 완료 전 대사" : "피니셔 준비 완료 후 대사"}</h4>
              <p className="mb-3 text-xs text-neutral-400">빈칸은 대사를 재생하지 않습니다. 완료 후 대사가 비어 있으면 완료 전 대사를 사용합니다.</p>
              {[...CHAMPION_EMOTES, "VICTORY", "DEFEAT"].map((key) => (
                <label key={key} className="mb-2 block text-xs text-neutral-300">
                  {key === "VICTORY" ? "승리" : key === "DEFEAT" ? "패배" : CHAMPION_EMOTE_LABELS[key as typeof CHAMPION_EMOTES[number]]}
                  <input className={input} maxLength={120} value={form.presentationLines?.[phase]?.[key as keyof ChampionVoiceLines] ?? ""}
                    onChange={(event) => update("presentationLines", {
                      ...form.presentationLines,
                      [phase]: { ...form.presentationLines?.[phase], [key]: event.target.value },
                    })} placeholder="선택 사항 · 최대 120자" />
                </label>
              ))}
            </section>
          ))}
          <section className="md:col-span-2 rounded-lg border border-amber-800/60 bg-neutral-900/70 p-3">
            <h4 className="mb-2 font-black text-amber-200">특정 상대 챔피언 대사</h4>
            <p className="mb-2 text-xs text-neutral-400">상대 챔피언을 고르면 이 조합의 승리·패배 대사를 따로 설정할 수 있습니다. 비어 있으면 일반 대사를 사용합니다.</p>
            <select className={input} value={rivalChampionId} onChange={(event) => setRivalChampionId(event.target.value)} aria-label="상대 챔피언 선택">
              <option value="">상대 챔피언 선택</option>
              {champions.filter((champion) => champion.id !== editing?.id).map((champion) => <option key={champion.id} value={champion.id}>{champion.name}</option>)}
            </select>
            {rivalChampionId && <div className="mt-3 grid gap-3 md:grid-cols-2">
              {(['BEFORE_QUEST', 'AFTER_QUEST'] as const).map((phase) => <div key={phase}>
                <p className="text-xs font-bold text-amber-300">{phase === 'BEFORE_QUEST' ? '피니셔 준비 완료 전' : '피니셔 준비 완료 후'}</p>
                {(['VICTORY', 'DEFEAT'] as const).map((kind) => <label key={kind} className="mt-2 block text-xs text-neutral-300">
                  {kind === 'VICTORY' ? '승리' : '패배'}
                  <input className={input} maxLength={120} value={form.presentationLines?.MATCHUPS?.[rivalChampionId]?.[phase]?.[kind] ?? ''}
                    onChange={(event) => update('presentationLines', {
                      ...form.presentationLines,
                      MATCHUPS: { ...form.presentationLines?.MATCHUPS, [rivalChampionId]: {
                        ...form.presentationLines?.MATCHUPS?.[rivalChampionId],
                        [phase]: { ...form.presentationLines?.MATCHUPS?.[rivalChampionId]?.[phase], [kind]: event.target.value },
                      } },
                    })} placeholder="선택 사항 · 최대 120자" />
                </label>)}
              </div>)}
            </div>}
          </section>
        </div></>,
<><div className="md:col-span-2 grid gap-3 md:grid-cols-2">
            <div className="rounded border border-neutral-800 bg-neutral-900/40 p-3">
              <div className="text-xs font-bold text-neutral-300">기본 초상화</div>
              <p className="mt-1 text-[10px] text-neutral-500">게임 시작부터 표시됩니다. 피니셔 준비 완료 초상화가 없으면 이 이미지를 계속 사용합니다.</p>
              <div className="mt-3 grid gap-3 md:grid-cols-[auto_1fr]">
                <CardArtwork
                  src={basicPortraitLocalUrl ?? form.imageUrl}
                  alt={form.name || "챔피언 초상화"}
                  className="h-44 w-32 rounded border border-neutral-700"
                  imageDisplayMode={basicPortraitDisplay.imageDisplayMode}
                  imageScale={basicPortraitDisplay.imageScale}
                  imagePositionX={basicPortraitDisplay.imagePositionX}
                  imagePositionY={basicPortraitDisplay.imagePositionY}
                  interactive={!basicPortraitUploading}
                  showHint={Boolean(basicPortraitLocalUrl || form.imageUrl)}
                   onPositionChange={(position) => replaceForm({ ...formRef.current, ...position })}
                />
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={basicPortraitUploading}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        basicPortraitInputRef.current?.click();
                      }}
                      className="flex items-center gap-2 rounded border border-neutral-700 px-3 py-2 text-xs font-bold hover:border-primary hover:text-primary disabled:opacity-40"
                    >
                      <ImagePlus className="h-4 w-4" />
                      {basicPortraitUploading ? "업로드 중..." : basicPortraitLocalUrl || form.imageUrl ? "이미지 변경" : "이미지 파일 선택"}
                    </button>
                    {(basicPortraitLocalUrl || form.imageUrl) && (
                      <button type="button" disabled={basicPortraitUploading} onClick={removeBasicPortrait} className="flex items-center gap-2 rounded border border-red-900 px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-950 disabled:opacity-40">
                        <Trash2 className="h-4 w-4" /> 이미지 제거
                      </button>
                    )}
                  </div>
                  <ChampionImageDisplayControls
                    settings={basicPortraitDisplay}
                    disabled={basicPortraitUploading}
                     onChange={(patch) => replaceForm({ ...formRef.current, ...patch })}
                  />
                </div>
              </div>
              <p className="mt-2 text-[10px] text-neutral-600">새 초상화는 전체 보기·100%·가운데로 시작합니다. 등록 후 직접 조절할 수 있습니다. PNG, JPG, JPEG, WEBP · 저장 전 미리보기</p>
              <input
                ref={basicPortraitInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                className="hidden"
                onClick={(event) => event.stopPropagation()}
                onChange={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  const file = event.target.files?.[0];
                  if (file) void uploadPortrait(file, "basic");
                }}
              />
            </div>
            <div className="rounded border border-neutral-800 bg-neutral-900/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-neutral-300">피니셔 준비 완료 후 초상화</div>
                  <p className="mt-1 text-[10px] text-neutral-500">피니셔 준비 완료 후 표시할 이미지입니다. 업로드하지 않으면 기본 초상화가 표시됩니다.</p>
                </div>
                <label className="flex items-center gap-2 text-xs text-neutral-400">
                  <input type="checkbox" checked={form.questCompletedPortraitEnabled} onChange={(event) => update("questCompletedPortraitEnabled", event.target.checked)} />
                  사용
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {portraitLocalUrl || form.questCompletedPortraitUrl ? (
                  <CardArtwork
                    src={portraitLocalUrl ?? form.questCompletedPortraitUrl}
                    alt={form.name || "피니셔 준비 완료 초상화"}
                    className="h-24 w-20 rounded border border-neutral-700"
                    imageDisplayMode={form.imageDisplayMode}
                    imageScale={form.imageScale}
                    imagePositionX={form.imagePositionX}
                    imagePositionY={form.imagePositionY}
                  />
                ) : (
                  <div className="flex h-24 w-20 items-center justify-center rounded border border-dashed border-neutral-700 text-[10px] text-neutral-600">이미지 없음</div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={portraitUploading}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      portraitInputRef.current?.click();
                    }}
                    className="flex items-center gap-2 rounded border border-neutral-700 px-3 py-2 text-xs font-bold hover:border-primary hover:text-primary disabled:opacity-40"
                  >
                    <ImagePlus className="h-4 w-4" />
                    {portraitUploading ? "업로드 중..." : portraitLocalUrl || form.questCompletedPortraitUrl ? "이미지 변경" : "이미지 파일 선택"}
                  </button>
                  {(portraitLocalUrl || form.questCompletedPortraitUrl) && (
                    <button type="button" disabled={portraitUploading} onClick={removePortrait} className="flex items-center gap-2 rounded border border-red-900 px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-950 disabled:opacity-40">
                      <Trash2 className="h-4 w-4" /> 이미지 제거
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-2 text-[10px] text-neutral-600">PNG, JPG, JPEG, WEBP · 저장 전 미리보기</p>
              <input
                ref={portraitInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                className="hidden"
                onClick={(event) => event.stopPropagation()}
                onChange={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  const file = event.target.files?.[0];
                  if (file) void uploadPortrait(file, "completed");
                }}
              />
            </div>
          </div></>]}</AdminEditorSections>
       </div>

       <p className="mt-4 text-xs text-neutral-400">효과 설명은 표시용이며 실제 동작은 저장된 효과 설정을 사용합니다.</p>
      </div>
      <aside className="admin-editor-preview admin-workbench-summary" aria-label="챔피언 미리보기">
       <h4>챔피언 정보 미리보기</h4><div className="admin-workbench-summary-art">{basicPortraitLocalUrl||form.imageUrl?<CardArtwork src={basicPortraitLocalUrl??form.imageUrl!} alt={form.name||'챔피언'} className="h-full w-full" imageDisplayMode={basicPortraitDisplay.imageDisplayMode} imageScale={basicPortraitDisplay.imageScale} imagePositionX={basicPortraitDisplay.imagePositionX} imagePositionY={basicPortraitDisplay.imagePositionY}/>:<span>이미지를 등록하면 여기에 표시됩니다.</span>}</div>
       <h5>{form.name||'새 챔피언'}</h5><dl><div><dt>최대 체력</dt><dd>{form.maxHealth}</dd></div><div><dt>능력 비용</dt><dd>{form.abilityCost} 골드</dd></div></dl>
       <strong>고유 능력</strong><p>{form.abilityText||'능력 설명을 입력하세요.'}</p>{form.hasQuest&&<><h5>피니셔 준비</h5><p>{form.questText||'준비 조건을 입력하세요.'}</p></>}
       <p>표시 설정과 입력 내용을 확인하는 미리보기입니다. 전투 판정은 실행하지 않습니다.</p>
      </aside></div>
       <div className="admin-editor-footer mt-5 flex flex-wrap justify-end gap-2">
         {editing && editing.status !== "DISABLED" && (
           <button
             type="button"
             onClick={() => {
               navigate(`${ROUTES.MAIN_MENU}?source=admin&testChampionId=${encodeURIComponent(editing.id)}`);
             }}
             className="rounded border border-sky-700 px-4 py-2.5 font-bold text-sky-300"
             data-testid="button-test-champion"
           >
             테스트 게임에서 확인
           </button>
         )}
         <button
           disabled={busy || basicPortraitUploading || portraitUploading || entranceMusicUploading}
           onClick={()=>void save()}
           className="rounded bg-primary px-5 py-2.5 font-black text-black disabled:cursor-not-allowed disabled:opacity-50"
         >
           {entranceMusicUploading ? "음악 업로드 중..." : basicPortraitUploading || portraitUploading ? "이미지 업로드 중..." : editing ? "수정 저장" : "미공개로 생성"}
         </button>
       </div>
    </AdminEditorWorkspace>}
    <FinisherPublicationDialog cards={open?publicationCards:null} onCancel={()=>setPublicationCards(null)} onConfirm={()=>{const consent=publicationCards?.map(({id,version})=>({id,version}));setPublicationCards(null);if(consent?.length)void save(consent);}}/>
  </div>;
}

function EffectField({title,value,onChange}:{title:string;value:string;onChange:(value:string)=>void}) {
  return <section className="md:col-span-2"><label className="block space-y-2">{title}<textarea aria-label={title} className="min-h-28 w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm" value={value} onChange={event=>onChange(event.target.value)} placeholder="원하는 효과를 문장으로 적어주세요."/></label></section>;
}

function ChampionImageDisplayControls({
  settings,
  onChange,
  disabled = false,
}: {
  settings: Pick<ImageDisplaySettings, "imageDisplayMode" | "imageScale" | "imagePositionX" | "imagePositionY">;
  onChange: (patch: Partial<ImageDisplaySettings>) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-3 rounded border border-neutral-800 bg-neutral-950/50 p-3">
      <div className="text-xs font-bold text-neutral-400">이미지 표시 설정</div>
      <div className="grid grid-cols-3 gap-2">
        {([
          ["COVER", "채우기"],
          ["CONTAIN", "전체 보기"],
          ["CUSTOM", "수동 조절"],
        ] as const).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => onChange({ imageDisplayMode: mode })}
            className={`rounded border px-2 py-2 text-xs font-bold ${
              settings.imageDisplayMode === mode
                ? "border-primary bg-primary/15 text-primary"
                : "border-neutral-700 text-neutral-400 hover:border-neutral-500"
            }`}
            data-testid={`button-champion-image-mode-${mode.toLowerCase()}`}
          >
            {label}
          </button>
        ))}
      </div>
      <ChampionImageSlider
        label="확대/축소"
        value={settings.imageScale}
        min={0.5}
        max={2}
        step={0.01}
        displayValue={`${Math.round(settings.imageScale * 100)}%`}
        onChange={(value) => onChange({ imageScale: value })}
        testId="input-champion-image-scale"
      />
      <ChampionImageSlider
        label="좌우 위치"
        value={settings.imagePositionX}
        min={0}
        max={100}
        step={0.1}
        displayValue={`${Math.round(settings.imagePositionX)}`}
        onChange={(value) => onChange({ imagePositionX: value })}
        testId="input-champion-image-position-x"
      />
      <ChampionImageSlider
        label="상하 위치"
        value={settings.imagePositionY}
        min={0}
        max={100}
        step={0.1}
        displayValue={`${Math.round(settings.imagePositionY)}`}
        onChange={(value) => onChange({ imagePositionY: value })}
        testId="input-champion-image-position-y"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_IMAGE_DISPLAY_SETTINGS })}
          className="flex items-center gap-1.5 rounded border border-neutral-700 px-2.5 py-1.5 text-xs font-bold text-neutral-300 hover:border-primary hover:text-primary"
          data-testid="button-reset-champion-image-position"
        >
          <RotateCcw className="h-3.5 w-3.5" /> 이미지 위치 초기화
        </button>
        <button
          type="button"
          onClick={() => onChange({
            imageDisplayMode: "CONTAIN",
            imageScale: 1,
            imagePositionX: 50,
            imagePositionY: 50,
          })}
          className="flex items-center gap-1.5 rounded border border-neutral-700 px-2.5 py-1.5 text-xs font-bold text-neutral-300 hover:border-primary hover:text-primary"
          data-testid="button-fit-champion-image"
        >
          <Maximize2 className="h-3.5 w-3.5" /> 이미지 전체 보기
        </button>
      </div>
    </fieldset>
  );
}

function ChampionImageSlider({
  label,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
  testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  onChange: (value: number) => void;
  testId: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="flex items-center justify-between text-[11px] font-bold text-neutral-400">
        <span>{label}</span>
        <span className="text-primary">{displayValue}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-primary"
        data-testid={testId}
      />
    </label>
  );
}
