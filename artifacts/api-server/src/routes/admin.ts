import { isAttackWeapon, type AttackWeapon } from "@workspace/game-engine/attack-weapon";
import {validChampionLine, validFinisherLines} from '@workspace/game-engine';
import {cardPlayConditionFromText} from '@workspace/game-engine/card-play-condition';
import {removeObserverImage} from '../lib/observer-media';
import {validChampionUsageType, type ChampionUsageType} from '@workspace/game-engine';
import {audioStartSeconds,audioFileUrl,validAudioStartUrl,validAudioStartSeconds,withAudioStart} from '../../../../lib/game-engine/src/audio-start';
import {championSaveValuesMatch} from '../../../../lib/game-engine/src/champion-save-values';
import {logger} from '../lib/logger';
import {createAdminCardImageSave} from '../lib/admin-card-image-save';
import { validFinisherChoices, validFinisherReward } from '@workspace/game-engine';
import {removeHomeMenuImage} from "../lib/home-menu-media";
import {verifyCatalogAssets} from "./cosmetics";
import {parseBattleSprite,spriteFrames} from "@workspace/cosmetics";
import {AssetCleanupGate} from "../lib/asset-cleanup-gate";
import { availableCardTags } from "../lib/card-tag-catalog";
import { validProgramConfig, validAbilityReplacementConfig, validCountdownCardSettings } from '@workspace/effect-registry';
import { validChampionQuestCondition, validAwakeningQuestConfig, AWAKENING_CARD_IDS, createAwakeningCards } from '@workspace/game-engine';
import { ensureAwakeningCards } from '../lib/awakening-card-service';
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import {
  cardsTable, lineVoicesTable, voiceRequestsTable,
  cosmeticItemsTable,
  cardFrameDefinitionsTable,
  championsTable,
  championIntroInteractionsTable,
  db,
  gameMediaTable,
  mechanicRequestsTable,
  shopListingsTable,
} from "@workspace/db";
import express, { Router, type IRouter, type Request, type Response } from "express";
import { parseCardTags } from "@workspace/api-zod";
import { normalizeCardRarityForType, allowedCardRarities } from "@workspace/game-engine";
import { expandNamedCardReferences } from '../lib/named-card-references';
import {
  AudioStorage,
  BackgroundImageStorage,
  CardImageStorage,
  GameAttackStorage,
  GameBgmStorage,
} from "../lib/object-storage";
import {
  isPendingMechanicRequestConflict,
  prepareMechanicRequest,
} from "../lib/mechanic-request-service";
import { summarizeIntroReference } from "../online/intro";
import { prepareReplitAgentPrompt } from "../lib/replit-agent-prompt";
import {
  createChampionFullPrompt,
  dedupeUnsupportedMechanics,
  type ChampionFullPromptData,
  type ChampionFullSection,
  type ChampionFullSectionStatus,
  type ChampionFullToken,
} from "../lib/champion-full-prompt";
import {
  collectUnifiedMechanics,
  createUnifiedEffectPrompt,
  type UnifiedEffectPromptData,
  type UnifiedEntry,
} from "../lib/unified-effect-prompt";
import { analyzeChampionQuestText } from "../lib/champion-quest-analysis";
import {
  analyzeEffectText,
  effectLibrary,
  isEffectScriptConfig,
  isChampionQuestRewardEffects,
  isStructuredEffects,
  type Analysis,
  type CardReferenceCandidate,
  type Trigger,
} from "../lib/structured-effects";
import {
  countStructuredEffectUsage,
  prepareCompletionApply,
  validateMechanicCompletion,
} from "../lib/mechanic-completion-service";
import {
  EffectAiError,
  generateEffectDraft,
  repairRuntimeRejectedDraft,
  type EffectAiContext,
} from "../lib/admin-effect-ai";
import { dryRunCardEffect } from "../lib/effect-dry-run";
import { createMechanismImplementationPrompt } from "../lib/mechanism-implementation-prompt";
import { auditCardCatalog } from "../lib/card-effect-audit-service";
import { getAuthenticatedUser } from "../lib/auth";
import { compareAndAdvanceChampionVersion } from "../lib/champion-save-contract";
import {
  saveCardEffectFields,
  saveChampionEffectSlot,
  validatePublishedEffectReferences,
  type ChampionEffectSlot,
} from "../lib/effect-save-service";

const router: IRouter = Router();
const cardImageStorage = new CardImageStorage();
const backgroundImageStorage = new BackgroundImageStorage();
const audioStorage = new AudioStorage();
const gameBgmStorage = new GameBgmStorage();
const gameAttackStorage = new GameAttackStorage();

const ADMIN_SESSION_COOKIE = "ko_admin_session";
const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;

type AdminSessionPayload = {
  subject: "admin";
  username: string;
  expiresAt: number;
};

const CARD_TYPES = ["WRESTLER", "TECHNIQUE"] as const;
const CARD_RARITIES = ["NORMAL", "EPIC", "LEGENDARY", "CHAMPION", "TOKEN"] as const;
const CARD_STATUSES = ["DRAFT", "PUBLISHED", "DISABLED"] as const;
const CHAMPION_STATUSES = ["DRAFT", "PUBLISHED", "DISABLED"] as const;
const CARD_KEYWORDS = [
  "PROGRAM",
  "RUSH",
  "SURPRISE",
  "TAUNT",
  "DODGE",
  "MULTI_STRIKE", "IMMUNE", "REGEN", "ARMOR", "CONDITION", "DEFENSE", "LIFESTEAL", "COUNTDOWN", "WANTED", "FUSION", "CANNOT_ATTACK",
] as const;
const IMAGE_DISPLAY_MODES = ["COVER", "CONTAIN", "CUSTOM"] as const;
const GAME_MEDIA_TYPES = [
  "HOME_MENU_ART",
  "OBSERVER_ART",
  "BACKGROUND",
  "BGM",
  'VICTORY_BGM',
  'DEFEAT_BGM',
  "LIGHT_ATTACK",
  "NORMAL_ATTACK",
  "HEAVY_ATTACK",
  "VERY_HEAVY_ATTACK",
] as const;
const CARD_FRAME_SCALE_RANGE = { min: 0.75, max: 1.5 };
const CARD_FRAME_OFFSET_RANGE = { min: -15, max: 15 };

type CardInput = {
  name: string;
  cardType: (typeof CARD_TYPES)[number];
  rarity: (typeof CARD_RARITIES)[number];
  cost: number;
  attack: number;
  health: number;
  text: string;
  lore?: string;
  keywords: (typeof CARD_KEYWORDS)[number][];
  tags: string[];
  isToken: boolean;
  isChampionToken: boolean;
  isStarterGrant: boolean;
  effectId: string | null;
  effectConfig: Record<string, unknown>;
  imageAssetId: string | null;
  imageUrl: string | null;
  imageDisplayMode: (typeof IMAGE_DISPLAY_MODES)[number];
  imageScale: number;
  imagePositionX: number;
  imagePositionY: number;
  imageUploadToken: string | null;
  entranceAudioAssetId: string | null;
  entranceAudioUrl: string | null;
  entranceAudioVolume: number;
  entranceAudioEnabled: boolean;
  entranceAudioUploadToken: string | null;
  summonLine: string | null;
  retireLine: string | null;
  /** 보내지 않으면 저장된 값을 그대로 둔다 */
  attackLine?: string | null;
  /** 보내지 않으면 저장된 값을 그대로 둔다 */
  attackWeapon?: AttackWeapon | null;
};

type ChampionInput = {
  usageType: ChampionUsageType;
  name: string; description: string; imageAssetId: string | null; imageUrl: string | null;
  imageUploadToken: string | null;
  imageDisplayMode: (typeof IMAGE_DISPLAY_MODES)[number];
  imageScale: number; imagePositionX: number; imagePositionY: number;
  questCompletedPortraitEnabled: boolean;
  questCompletedPortraitAssetId: string | null; questCompletedPortraitUrl: string | null;
  questCompletedPortraitUploadToken: string | null;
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
  presentationLines: Record<string, unknown>;
  questCompleteAudioUploadToken: string | null;
};

function parseChampionInput(value: unknown, existing: Record<string, unknown> = {}): ChampionInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input: Record<string, unknown> = { ...existing, ...value as Record<string, unknown> };
  const usageType = input.usageType === undefined ? 'STANDARD' : input.usageType;
  if (!validChampionUsageType(usageType)) return null;
  // Incomplete administrator drafts are saved; battle execution validates effects separately.
  const result: Record<string, unknown> = {usageType};
  for (const key of ['name', 'description', 'abilityName', 'abilityText']) result[key] = typeof input[key] === 'string' ? input[key] : '';
  for (const key of ['imageAssetId','imageUrl','imageUploadToken','questCompletedPortraitAssetId','questCompletedPortraitUrl','questCompletedPortraitUploadToken','gameStartAbilityName','gameStartAbilityText','questName','questText','questRewardText','upgradedAbilityName','upgradedAbilityText','championTokenDefinitionId','abilityAudioAssetId','abilityAudioUrl','questCompleteAudioAssetId','questCompleteAudioUrl','questCompleteAudioUploadToken','introLineOne','introLineTwo']) result[key] = typeof input[key] === 'string' && input[key] !== '' ? input[key] : null;
  const number = (key: keyof ChampionInput, fallback: number | null, integer = true) => {
    const raw = input[key];
    if (raw == null || raw === '') return existing[key] ?? fallback;
    const parsed = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
    return Number.isFinite(parsed) && (!integer || (Number.isInteger(parsed) && parsed >= -2147483648 && parsed <= 2147483647)) ? parsed : existing[key] ?? fallback;
  };
  for (const [key, fallback] of Object.entries({maxHealth:20,abilityCost:0,abilityAudioVolume:100,questCompleteAudioVolume:100,questProgressRequired:null,upgradedAbilityCost:null})) result[key] = number(key as keyof ChampionInput, fallback);
  for (const [key, fallback] of Object.entries({imageScale:1,imagePositionX:50,imagePositionY:50})) result[key] = number(key as keyof ChampionInput, fallback, false);
  for (const key of ['hasQuest','isStarterGrant','questCompletedPortraitEnabled','questCompleteAudioEnabled']) result[key] = input[key] === true;
  result.isCraftable = input.isCraftable !== false;
  result.imageDisplayMode = IMAGE_DISPLAY_MODES.includes(input.imageDisplayMode as (typeof IMAGE_DISPLAY_MODES)[number]) ? input.imageDisplayMode : 'COVER';
  for (const key of ['abilityEffects','gameStartAbilityEffects','questCondition','questRewardEffects','upgradedAbilityEffects','presentationLines']) result[key] = input[key] ?? (key === 'abilityEffects' || key === 'presentationLines' ? {} : null);
  const finisher=(result.questCondition as Record<string,unknown>|null)?.finisher;
  if(finisher!==undefined&&!validFinisherReward(finisher))return null;
  const choices=(result.questCondition as Record<string,unknown>|null)?.finisherChoices;
  if (choices !== undefined && !validFinisherChoices(choices)) return null;
  const sprite=(result.presentationLines as Record<string,unknown>|null)?.BATTLE_SPRITE;
  if(sprite!==undefined&&!parseBattleSprite(sprite))return null;
  const completionLine = (result.presentationLines as Record<string, unknown> | null)?.QUEST_COMPLETE;
  for (const key of ['SWAP_IN', 'ABILITY']) if (!validChampionLine((result.presentationLines as Record<string, unknown> | null)?.[key])) return null;
  if (!validFinisherLines((result.presentationLines as Record<string, unknown> | null)?.FINISHER_LINES)) return null;
  if (completionLine !== undefined && (typeof completionLine !== 'string' || completionLine.length > 120 || /<[^>]*>/.test(completionLine))) return null;
  const entranceMusic = (result.presentationLines as Record<string, unknown> | null)?.ENTRANCE_MUSIC as Record<string, unknown> | undefined;
  if (entranceMusic !== undefined && (!entranceMusic || typeof entranceMusic !== 'object' || Array.isArray(entranceMusic)
    || typeof entranceMusic.name !== 'string' || entranceMusic.name.length > 120
    || typeof entranceMusic.assetUrl !== 'string' || entranceMusic.assetUrl.length > 2048 || !/^(https:\/\/|\/api\/storage\/)/.test(entranceMusic.assetUrl)
    || typeof entranceMusic.volume !== 'number' || !Number.isFinite(entranceMusic.volume) || entranceMusic.volume < 0 || entranceMusic.volume > 100)) return null;
  if (result.questProgressRequired == null && result.questCondition && typeof result.questCondition === 'object') {
    const required = (result.questCondition as Record<string, unknown>).required;
    if (typeof required === 'number' && Number.isInteger(required) && required >= -2147483648 && required <= 2147483647) result.questProgressRequired = required;
  }
  for (const [assetKey, urlKey] of [['imageAssetId','imageUrl'],['questCompletedPortraitAssetId','questCompletedPortraitUrl'],['questCompleteAudioAssetId','questCompleteAudioUrl']]) {
    const asset = result[assetKey], url = result[urlKey];
    if (urlKey === 'questCompleteAudioUrl' && !validAudioStartUrl(typeof url === 'string' ? url : null)) return null;
    if (typeof asset === 'string' && asset.startsWith('/objects/uploads/')) result[urlKey] = urlKey === 'questCompleteAudioUrl' ? withAudioStart('/api/storage' + asset,audioStartSeconds(typeof url === 'string' ? url : null)) : '/api/storage' + asset;
    else if (typeof url === 'string' && url.startsWith('/api/storage/objects/')) result[assetKey] = audioFileUrl(url).slice('/api/storage'.length);
  }
  return result as ChampionInput;
}

function championInputError(value: unknown): string {
  if (value && typeof value === 'object') {
    const lines = (value as Record<string,unknown>).presentationLines;
    for (const [key, name] of [['SWAP_IN', '교대 등장 대사'], ['ABILITY', '고유 능력 대사']] as const)
      if (lines && typeof lines === 'object' && !validChampionLine((lines as Record<string,unknown>)[key])) return `${name}는 120자 이내의 일반 텍스트로 입력해 주세요.`;
    if (lines && typeof lines === 'object' && !validFinisherLines((lines as Record<string,unknown>).FINISHER_LINES)) return '피니셔 달성 대사는 피니셔마다 120자 이내의 일반 텍스트로 입력해 주세요.';
  }
  return '챔피언 등장 용도(일반·퀘스트 변신 전용·NPC 전용)와 설정을 확인하세요. 피니셔 선택지는 서로 다른 ID의 2~8개 항목과 유효한 조건·카드 참조가 필요합니다.'; }

async function validatePublishedChampionToken(
  championTokenDefinitionId: string | null,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!championTokenDefinitionId) return { ok: true };
  const [card] = await db
    .select({
      id: cardsTable.id,
      isChampionToken: cardsTable.isChampionToken,
      status: cardsTable.status,
    })
    .from(cardsTable)
    .where(eq(cardsTable.id, championTokenDefinitionId))
    .limit(1);
  if (!card || !card.isChampionToken) {
    return { ok: false, message: "공개할 Champion Token 참조가 유효하지 않습니다." };
  }
  if (card.status !== "PUBLISHED") {
    return { ok: false, message: "공개 Champion에는 PUBLISHED Champion Token만 연결할 수 있습니다." };
  }
  return { ok: true };
}

function containsStructuredAction(value: unknown, action: string): boolean {
  if (Array.isArray(value)) return value.some((item) => containsStructuredAction(item, action));
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.action === action ||
    Object.values(record).some((item) => containsStructuredAction(item, action));
}

type FinisherPublishConsent = { id: string; version: number };
type AdminTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
class FinisherLinkSaveError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
function finisherReferences(condition: Record<string,unknown>|null): Array<{cardDefinitionId:string;name:string}> {
  if(validFinisherChoices(condition?.finisherChoices))return condition.finisherChoices;
  return condition?.finisherChoices===undefined&&validFinisherReward(condition?.finisher)
    ? [{...condition.finisher,name:'준비 완료 피니셔'}] : [];
}
async function validateFinisherReferences(condition: Record<string,unknown>|null, published=false, publishingIds:ReadonlySet<string>=new Set(), database:typeof db|AdminTransaction=db): Promise<string|null> {
  if(condition?.finisher!==undefined&&!validFinisherReward(condition.finisher))return '피니셔 연결 설정이 올바르지 않습니다.';
  if(condition?.finisherChoices!==undefined&&!validFinisherChoices(condition.finisherChoices))return '피니셔 선택지 설정이 올바르지 않습니다.';
  for(const option of finisherReferences(condition)){
    const [card]=await database.select({id:cardsTable.id,name:cardsTable.name,cardType:cardsTable.cardType,rarity:cardsTable.rarity,isChampionToken:cardsTable.isChampionToken,status:cardsTable.status}).from(cardsTable).where(eq(cardsTable.id,option.cardDefinitionId)).limit(1);
    if(!card)return `피니셔 '${option.name}'에 연결된 카드를 찾을 수 없습니다. 다른 피니셔를 선택하세요.`;
    if(card.cardType!=='TECHNIQUE'||card.rarity!=='CHAMPION'||!card.isChampionToken)return `'${card.name}'은 챔피언 등급 토큰 주문이 아닙니다. 카드 유형·등급·챔피언 토큰 설정을 확인하세요.`;
    if(card.status==='DISABLED')return `'${card.name}'은 비활성화된 카드입니다. 사용할 수 있는 다른 피니셔를 선택하세요.`;
    if(published&&card.status!=='PUBLISHED'&&!publishingIds.has(card.id))return `'${card.name}'은 미공개 카드입니다. 공개 챔피언에 연결하려면 이 피니셔를 공개한 뒤 저장해야 합니다.`;
  }
  return null;
}

async function validatePublishedChampionEffects(
  champion: {
    championTokenDefinitionId: string | null;
    questCondition?: Record<string,unknown>|null;
    abilityEffects: unknown;
    questRewardEffects: unknown;
    upgradedAbilityEffects: unknown;
  },
): Promise<{ ok: true } | { ok: false; message: string }> {
  const finisherError=await validateFinisherReferences(champion.questCondition??null,true);
  if(finisherError)return {ok:false,message:finisherError};
  const requiresChampionToken = [
    champion.abilityEffects,
    champion.questRewardEffects,
    champion.upgradedAbilityEffects,
  ].some((config) => containsStructuredAction(config, "DEPLOY_CHAMPION_TOKEN"));
  if (requiresChampionToken && !champion.championTokenDefinitionId) {
    return { ok: false, message: "챔피언 토큰 전개 효과에는 연결된 Champion Token 카드가 필요합니다." };
  }
  return validatePublishedChampionToken(champion.championTokenDefinitionId);
}

const CARD_IMAGE_TYPES = {
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
} as const;
const AUDIO_TYPES = {
  "audio/mpeg": ["mp3"],
  "audio/ogg": ["ogg"],
  "audio/wav": ["wav"],
  "audio/x-wav": ["wav"],
} as const;
const MAX_AUDIO_SIZE = 20 * 1024 * 1024;
const GAME_BACKGROUND_TYPES = {
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
} as const;
const GAME_BGM_TYPES = AUDIO_TYPES;
const configuredMaxCardImageSize = Number(
  process.env["MAX_CARD_IMAGE_SIZE"] ?? 5 * 1024 * 1024,
);
const MAX_CARD_IMAGE_SIZE =
  Number.isFinite(configuredMaxCardImageSize) &&
  configuredMaxCardImageSize > 0
    ? Math.floor(configuredMaxCardImageSize)
    : 5 * 1024 * 1024;

function imageUrlFor(assetId: string) {
  return `/api/storage${assetId}`;
}

const PENDING_IMAGE_TTL_MS = 2 * 60 * 60 * 1000;

function signImageAsset(assetId: string, expiresAt: number) {
  const secret = configuredSecret();
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  const signature = createHmac("sha256", secret)
    .update(`card-image:${assetId}:${expiresAt}`)
    .digest("base64url");
  return `${expiresAt}.${signature}`;
}

function signAudioAsset(assetId: string, expiresAt: number) {
  const secret = configuredSecret();
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  const signature = createHmac("sha256", secret)
    .update(`card-audio:${assetId}:${expiresAt}`)
    .digest("base64url");
  return `${expiresAt}.${signature}`;
}

function signGameMediaAsset(mediaType: (typeof GAME_MEDIA_TYPES)[number], assetId: string, expiresAt: number) {
  const secret = configuredSecret();
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  const signature = createHmac("sha256", secret)
    .update(`game-media:${mediaType}:${assetId}:${expiresAt}`)
    .digest("base64url");
  return `${expiresAt}.${signature}`;
}

function validImageAssetToken(assetId: string, token: string | null) {
  if (!token) return false;
  const separator = token.indexOf(".");
  const expiresAt = Number(token.slice(0, separator));
  const signature = token.slice(separator + 1);
  if (
    separator < 1 ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= Date.now()
  ) {
    return false;
  }
  const expected = Buffer.from(signImageAsset(assetId, expiresAt).slice(separator + 1));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function validAudioAssetToken(assetId: string, token: string | null) {
  if (!token) return false;
  const separator = token.indexOf(".");
  const expiresAt = Number(token.slice(0, separator));
  const signature = token.slice(separator + 1);
  if (separator < 1 || !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
    return false;
  }
  const expected = Buffer.from(signAudioAsset(assetId, expiresAt).slice(separator + 1));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function validGameMediaAssetToken(
  mediaType: (typeof GAME_MEDIA_TYPES)[number],
  assetId: string,
  token: string | null,
) {
  if (!token) return false;
  const separator = token.indexOf(".");
  const expiresAt = Number(token.slice(0, separator));
  const signature = token.slice(separator + 1);
  if (separator < 1 || !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
    return false;
  }
  const expected = Buffer.from(signGameMediaAsset(mediaType, assetId, expiresAt).slice(separator + 1));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function imageContentType(assetId: string) {
  const extension = assetId.toLowerCase().split(".").pop();
  if (extension === "png") return "image/png";
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "webp") return "image/webp";
  return null;
}

async function validNewImageAsset(assetId: string, token: string | null) {
  const contentType = imageContentType(assetId);
  return Boolean(
    contentType &&
      validImageAssetToken(assetId, token) &&
      (await cardImageStorage.verifyImage(
        assetId,
        contentType,
        MAX_CARD_IMAGE_SIZE,
      )),
  );
}

export async function validNewAudioAsset(assetId: string, token: string | null) {
  const extension = assetId.toLowerCase().split(".").pop() ?? "";
  if (!Object.values(AUDIO_TYPES).some((extensions) => extensions.some((item) => item === extension)) ||
      !validAudioAssetToken(assetId, token)) return false;
  return (await Promise.all(
    Object.entries(AUDIO_TYPES)
      .filter(([, extensions]) => extensions.some((item) => item === extension))
      .map(([contentType]) => audioStorage.verifyAudio(assetId, contentType, MAX_AUDIO_SIZE)),
  )).some(Boolean);
}

async function removeImageIfUnreferenced(assetId: string) {
  const [cardReference] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(cardsTable)
    .where(eq(cardsTable.imageAssetId, assetId));
  const [championReference] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(championsTable)
    .where(or(
      eq(championsTable.imageAssetId, assetId),
      eq(championsTable.questCompletedPortraitAssetId, assetId),
    ));
  const [shopReference] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(shopListingsTable)
    .where(eq(shopListingsTable.imageAssetId, assetId));
  const [frameReference] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(cardFrameDefinitionsTable)
    .where(eq(cardFrameDefinitionsTable.frameAssetId, assetId));
  // Preserve attachments referenced by archived content as well as active cards.
  if((cardReference?.count??0)>0||(championReference?.count??0)>0||(shopReference?.count??0)>0||(frameReference?.count??0)>0)return;
  let archivedContentReferenced = false;
  try {
    const result = await db.execute(sql`SELECT EXISTS (
      SELECT 1 FROM tower_characters WHERE strpos(data::text, ${assetId}) > 0
      UNION ALL SELECT 1 FROM tower_relics WHERE strpos(data::text, ${assetId}) > 0
      UNION ALL SELECT 1 FROM tower_runs WHERE strpos(snapshot::text, ${assetId}) > 0
    ) AS referenced`);
    archivedContentReferenced = result.rows[0]?.referenced === true;
  } catch (error) {
    const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code;
    if (code !== '42P01') throw error;
    // Existing installations without Tower migration retain their current image cleanup behavior.
  }
  if (
    !archivedContentReferenced &&
    (cardReference?.count ?? 0) === 0 &&
    (championReference?.count ?? 0) === 0 &&
    (shopReference?.count ?? 0) === 0 &&
    (frameReference?.count ?? 0) === 0
  ) {
    await cardImageStorage.remove(assetId);
  }
}

export async function removeAudioIfUnreferenced(assetId: string) {
  const [cardReference] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(cardsTable)
    .where(eq(cardsTable.entranceAudioAssetId, assetId));
  const [questReference] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(championsTable)
    .where(eq(championsTable.questCompleteAudioAssetId, assetId));
  const [abilityReference] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(championsTable)
    .where(eq(championsTable.abilityAudioAssetId, assetId));
  const [voiceReference] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(lineVoicesTable)
    .where(eq(lineVoicesTable.audioAssetId, assetId));
  if (
    (cardReference?.count ?? 0) === 0 &&
    (questReference?.count ?? 0) === 0 &&
    (voiceReference?.count ?? 0) === 0 &&
    (abilityReference?.count ?? 0) === 0
  ) {
    await audioStorage.remove(assetId);
  }
}

/** 카드·챔피언을 지우면 그 대사 목소리와 목소리 요청사항도 함께 정리한다. */
async function removeLineVoices(ownerKind: "CARD" | "CHAMPION", ownerId: string) {
  await db.delete(voiceRequestsTable).where(and(eq(voiceRequestsTable.ownerKind, ownerKind), eq(voiceRequestsTable.ownerId, ownerId)));
  const removed = await db.delete(lineVoicesTable)
    .where(and(eq(lineVoicesTable.ownerKind, ownerKind), eq(lineVoicesTable.ownerId, ownerId)))
    .returning({ assetId: lineVoicesTable.audioAssetId });
  await Promise.all([...new Set(removed.flatMap((row) => row.assetId ? [row.assetId] : []))].map(removeAudioIfUnreferenced));
}

const imageCleanupGate=new AssetCleanupGate();
async function cleanupAbandonedImages() {
  return imageCleanupGate.run(async()=>{
    const stale=await cardImageStorage.staleUploads(new Date(Date.now()-PENDING_IMAGE_TTL_MS));
    // Bound concurrent JSON scans and deduplicate paths returned by the provider.
    const assets=[...new Set(stale)];
    for(let i=0;i<assets.length;i+=4)await Promise.all(assets.slice(i,i+4).map(removeImageIfUnreferenced));
  });
}

router.use((request, response, next) => {
  delete request.headers["if-none-match"];
  delete request.headers["if-modified-since"];
  response.setHeader("Cache-Control", "no-store, max-age=0");
  response.setHeader("Pragma", "no-cache");
  response.setHeader("Expires", "0");
  next();
});

router.use(async (request, response, next) => {
  if (request.path === "/login" || request.path === "/session" || request.path === "/logout") {
    next();
    return;
  }

  try {
    const user = request.authUser ?? await getAuthenticatedUser(request);
    if (!user) {
      response.status(401).json({ message: "로그인이 필요합니다." });
      return;
    }
    request.authUser = user;
    if (user.role !== "ADMIN") {
      response.status(403).json({ message: "관리자 권한이 필요합니다." });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
});

function configuredSecret(): string | null {
  return process.env["SESSION_SECRET"] ?? null;
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function createSessionToken(username: string): string | null {
  const secret = configuredSecret();
  if (!secret) {
    return null;
  }

  const payload: AdminSessionPayload = {
    subject: "admin",
    username,
    expiresAt: Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
    "base64url",
  );

  return `${encodedPayload}.${sign(encodedPayload, secret)}`;
}

function cookieValue(request: Request): string | null {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) {
    return null;
  }

  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ADMIN_SESSION_COOKIE}=`));

  return cookie?.slice(`${ADMIN_SESSION_COOKIE}=`.length) ?? null;
}

function isValidSession(request: Request): boolean {
  const secret = configuredSecret();
  const configuredUsername = process.env["ADMIN_USERNAME"];
  const configuredPassword = process.env["ADMIN_PASSWORD"];
  const token = cookieValue(request);
  if (!secret || !configuredUsername || !configuredPassword || !token) {
    return false;
  }

  const [encodedPayload, signature] = token.split(".");
  if (!encodedPayload || !signature) {
    return false;
  }

  const expectedSignature = sign(encodedPayload, secret);
  if (!safeEqual(signature, expectedSignature)) {
    return false;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as Partial<AdminSessionPayload>;

    return (
      payload.subject === "admin" &&
      typeof payload.username === "string" &&
      safeEqual(payload.username, configuredUsername) &&
      typeof payload.expiresAt === "number" &&
      payload.expiresAt > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

function adminSessionUsername(request: Request): string | null {
  if (!isValidSession(request)) return null;
  const token = cookieValue(request);
  if (!token) return null;
  try {
    const [encodedPayload] = token.split(".");
    const payload = JSON.parse(
      Buffer.from(encodedPayload ?? "", "base64url").toString("utf8"),
    ) as Partial<AdminSessionPayload>;
    return typeof payload.username === "string" ? payload.username : null;
  } catch {
    return null;
  }
}

function setSessionCookie(response: Response, token: string): void {
  const secure = process.env["NODE_ENV"] === "production" ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${ADMIN_SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${ADMIN_SESSION_TTL_SECONDS}${secure}`,
  );
}

function clearSessionCookie(response: Response): void {
  response.setHeader(
    "Set-Cookie",
    `${ADMIN_SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`,
  );
}

export function requireAdmin(request: Request, response: Response): boolean {
  if (request.authUser?.role === "ADMIN") {
    return true;
  }

  response.status(request.authUser ? 403 : 401).json({
    message: request.authUser ? "관리자 권한이 필요합니다." : "로그인이 필요합니다.",
  });
  return false;
}

export function parseCardInput(value: unknown): CardInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const input = value as Record<string, unknown>;
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const text = typeof input.text === "string" ? input.text.trim() : "";
  const cardType = input.cardType === "TECHNIQUE" ? "TECHNIQUE" : "WRESTLER";
  const requestedRarity = CARD_RARITIES.includes(input.rarity as (typeof CARD_RARITIES)[number])
    ? input.rarity as (typeof CARD_RARITIES)[number]
    : "NORMAL";
  const rarity = normalizeCardRarityForType(cardType, requestedRarity, {
    isToken: input.isToken === true, isChampionToken: input.isChampionToken === true,
  });
  const explicitEffectId =
    typeof input.effectId === "string" && input.effectId.trim()
      ? input.effectId.trim()
      : null;
  const effectId = explicitEffectId;
  const imageAssetId =
    typeof input.imageAssetId === "string" && input.imageAssetId
      ? input.imageAssetId
      : null;
  const imageUrl =
    typeof input.imageUrl === "string" && input.imageUrl ? input.imageUrl : null;
  const imageUploadToken =
    typeof input.imageUploadToken === "string" ? input.imageUploadToken : null;
  const boundedNumber = (candidate: unknown, fallback: number, min: number, max: number) =>
    typeof candidate === "number" && Number.isFinite(candidate)
      ? Math.min(max, Math.max(min, candidate))
      : fallback;
  const entranceAudioAssetId =
    typeof input.entranceAudioAssetId === "string" && input.entranceAudioAssetId
      ? input.entranceAudioAssetId : null;
  const entranceAudioUrl =
    typeof input.entranceAudioUrl === "string" && input.entranceAudioUrl
      ? input.entranceAudioUrl : null;
  const entranceAudioVolume = boundedNumber(input.entranceAudioVolume, 100, 0, 100);
  const entranceAudioEnabled = input.entranceAudioEnabled === true;
  const summonLine = typeof input.summonLine === "string" ? input.summonLine.trim() : "";
  const spokenLines: Record<'retireLine' | 'attackLine', string | null> = { retireLine: null, attackLine: null };
  for (const key of ['retireLine', 'attackLine'] as const) {
    if (input[key] != null && typeof input[key] !== 'string') return null;
    const line = typeof input[key] === 'string' ? (input[key] as string).trim() : '';
    if (line.length > 140 || /<[^>]*>|javascript:/i.test(line)) return null;
    spokenLines[key] = line || null;
  }
  if (summonLine.length > 140 || /<[^>]*>|javascript:/i.test(summonLine)) return null;
  const entranceAudioUploadToken =
    typeof input.entranceAudioUploadToken === "string" ? input.entranceAudioUploadToken : null;
  const imageDisplayMode = IMAGE_DISPLAY_MODES.includes(input.imageDisplayMode as (typeof IMAGE_DISPLAY_MODES)[number])
    ? input.imageDisplayMode as (typeof IMAGE_DISPLAY_MODES)[number]
    : "COVER";
  const imageScale = boundedNumber(input.imageScale, 1, 0.5, 2);
  const imagePositionX = boundedNumber(input.imagePositionX, 50, 0, 100);
  const imagePositionY = boundedNumber(input.imagePositionY, 50, 0, 100);
  const isStarterGrant = input.isStarterGrant === true;
  const rawTags = input.tags;
  const tags = parseCardTags(rawTags);
  const validInteger = (candidate: unknown) =>
    typeof candidate === "number" &&
    Number.isInteger(candidate) &&
    candidate >= 0 &&
    candidate <= 999;

  if (
    (input.lore !== undefined && (typeof input.lore !== "string" || input.lore.length > 5000)) ||
    (input.attackWeapon !== undefined && input.attackWeapon !== null && !isAttackWeapon(input.attackWeapon)) ||
    !name ||
    name.length > 120 ||
    !CARD_TYPES.includes(input.cardType as (typeof CARD_TYPES)[number]) ||
    (input.rarity !== undefined && !CARD_RARITIES.includes(input.rarity as (typeof CARD_RARITIES)[number])) ||
    !validInteger(input.cost) ||
    !validInteger(input.attack) ||
    !validInteger(input.health) ||
    typeof input.isToken !== "boolean" ||
    typeof input.isChampionToken !== "boolean" ||
    (input.isChampionToken && !input.isToken) ||
    !Array.isArray(input.keywords) ||
    !input.keywords.every((keyword) =>
      CARD_KEYWORDS.includes(keyword as (typeof CARD_KEYWORDS)[number]),
    ) ||
    tags === null ||
    tags.some((tag) => tag.length === 0) ||
    !input.effectConfig ||
    typeof input.effectConfig !== "object" ||
    Array.isArray(input.effectConfig)
     || ((input.effectConfig as Record<string, unknown>).armor !== undefined && (!Number.isSafeInteger((input.effectConfig as Record<string, unknown>).armor) || Number((input.effectConfig as Record<string, unknown>).armor) < 0 || Number((input.effectConfig as Record<string, unknown>).armor) > 999))
     || ((input.effectConfig as Record<string, unknown>).dodgeCharges !== undefined && (!Number.isSafeInteger((input.effectConfig as Record<string, unknown>).dodgeCharges) || Number((input.effectConfig as Record<string, unknown>).dodgeCharges) < 1 || Number((input.effectConfig as Record<string, unknown>).dodgeCharges) > 999))
     || ((input.keywords as string[]).includes('CONDITION') && !validChampionQuestCondition((input.effectConfig as Record<string, unknown>).playCondition) && !validChampionQuestCondition(cardPlayConditionFromText(typeof (input.effectConfig as Record<string, unknown>).effectText==='string' ? (input.effectConfig as Record<string, unknown>).effectText as string : text)?.condition))
     || !validCountdownCardSettings(input.cardType, input.keywords as string[], input.effectConfig as Record<string, unknown>)
     || !validAbilityReplacementConfig(input.effectConfig) || !validProgramConfig(input.effectConfig)

    || (imageAssetId === null) !== (imageUrl === null)
    || (imageAssetId !== null &&
      !imageAssetId.startsWith("/objects/uploads/card-images/"))
    || (imageUrl !== null && !imageUrl.startsWith("/api/storage/objects/"))
    || (entranceAudioAssetId === null) !== (entranceAudioUrl === null)
    || (entranceAudioAssetId !== null &&
      !entranceAudioAssetId.startsWith("/objects/uploads/audio/"))
    || (entranceAudioUrl !== null &&
      (!entranceAudioUrl.startsWith("/api/storage/objects/") || !validAudioStartUrl(entranceAudioUrl)))
  ) {
    return null;
  }

  return {
    name,
    cardType: cardType as CardInput["cardType"],
    rarity,
    cost: input.cost as number,
    attack: input.attack as number,
    health: input.health as number,
    text,
    ...(typeof input.lore === "string" ? {lore:input.lore.trim()} : {}),
    keywords: [...new Set(input.keywords)] as CardInput["keywords"],
    tags,
    isToken: input.isToken || rarity === "TOKEN",
    isChampionToken: input.isChampionToken,
    isStarterGrant,
    effectId,
    effectConfig: input.effectConfig as Record<string, unknown>,
    imageAssetId,
    imageUrl: imageAssetId ? imageUrlFor(imageAssetId) : null,
    imageDisplayMode,
    imageScale,
    imagePositionX,
    imagePositionY,
    imageUploadToken,
    entranceAudioAssetId,
    entranceAudioUrl: entranceAudioAssetId ? withAudioStart(`/api/storage${entranceAudioAssetId}`,audioStartSeconds(entranceAudioUrl)) : null,
    entranceAudioVolume,
    entranceAudioEnabled,
    entranceAudioUploadToken,
    summonLine: summonLine || null,
    retireLine: spokenLines.retireLine,
    ...(input.attackLine !== undefined ? { attackLine: spokenLines.attackLine } : {}),
    ...(input.attackWeapon !== undefined ? { attackWeapon: input.attackWeapon as AttackWeapon | null } : {}),
  };
}

function firstParam(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

const CHAMPION_EFFECT_CONTEXTS = [
  "CHAMPION_ABILITY",
  "QUEST_CONDITION",
  "QUEST_REWARD",
  "UPGRADED_CHAMPION_ABILITY",
] as const;
type ChampionEffectContext = (typeof CHAMPION_EFFECT_CONTEXTS)[number];

function championEffectContext(body: Record<string, unknown>): ChampionEffectContext | undefined {
  if (typeof body.effectContext === "string" &&
      CHAMPION_EFFECT_CONTEXTS.includes(body.effectContext as ChampionEffectContext)) {
    return body.effectContext as ChampionEffectContext;
  }
  if (body.sourceType !== "CHAMPION") return undefined;
  const legacySlot = body.effectSlot;
  if (legacySlot === "ABILITY") return "CHAMPION_ABILITY";
  if (legacySlot === "QUEST_REWARD") return "QUEST_REWARD";
  if (legacySlot === "UPGRADED_ABILITY") return "UPGRADED_CHAMPION_ABILITY";
  return undefined;
}

async function cardReferenceCatalog(): Promise<CardReferenceCandidate[]> {
  const cards = await db.select({
    id: cardsTable.id,
    name: cardsTable.name,
    cardType: cardsTable.cardType,
    isToken: cardsTable.isToken,
    isChampionToken: cardsTable.isChampionToken,
    attack: cardsTable.attack,
    health: cardsTable.health,
  }).from(cardsTable);
  return cards.map((card) => ({
    id: card.id,
    name: card.name,
    cardType: card.cardType === "TECHNIQUE" ? "TECHNIQUE" : "WRESTLER",
    isToken: card.isToken,
    isChampionToken: card.isChampionToken,
    attack: card.attack,
    health: card.health,
  }));
}

async function trustedEffectContext(
  sourceType: "CARD" | "CHAMPION",
  sourceId: string | undefined,
  requestedCardType: EffectAiContext["cardType"] | undefined,
  effectContext: EffectAiContext["effectContext"] | undefined,
): Promise<EffectAiContext | null> {
  if (!sourceId) {
    return {
      sourceType,
      ...(requestedCardType ? { cardType: requestedCardType } : {}),
      ...(effectContext ? { effectContext } : {}),
    };
  }
  if (sourceType === "CARD") {
    const [card] = await db.select({
      id: cardsTable.id,
      name: cardsTable.name,
      cardType: cardsTable.cardType,
    }).from(cardsTable).where(eq(cardsTable.id, sourceId)).limit(1);
    if (!card || (requestedCardType && card.cardType !== requestedCardType)) return null;
    return {
      sourceType,
      sourceId: card.id,
      sourceName: card.name,
      cardType: card.cardType === "TECHNIQUE" ? "TECHNIQUE" : "WRESTLER",
    };
  }
  const [champion] = await db.select({
    id: championsTable.id,
    name: championsTable.name,
  }).from(championsTable).where(eq(championsTable.id, sourceId)).limit(1);
  if (!champion) return null;
  return {
    sourceType,
    sourceId: champion.id,
    sourceName: champion.name,
    ...(effectContext ? { effectContext } : {}),
  };
}

function repairedKnownPublishedEffect(card: { id: string; name: string; text: string }):
  { effectId: string; effectConfig: Record<string, unknown> } | null {
  const name = card.name.replace(/\s+/gu, "");
  if (name === "도금구슬마스터" || card.id === "99514068-68c8-46ca-b9f5-7f16b2ea4253") {
    return { effectId: "STRUCTURED_EFFECTS_V1", effectConfig: { effects: [{ trigger: "ENTER_FIELD", action: "REDUCE_COST",
      target: { zones: !card.text.trim() || card.text.includes("덱") ? ["HAND", "DECK"] : ["HAND"], owner: "SELF", filter: { minCost: 6 }, selection: "ALL", count: 1 },
      values: { amount: 1 } }] } };
  }
  if (name === "오젠" || card.id === "dc43dc88-38d7-499b-ad89-6b83f773fe62") {
    return { effectId: "STRUCTURED_EFFECTS_V1", effectConfig: { effects: [{ trigger: "ENTER_FIELD", action: "RETIRE",
      target: { zone: "BOARD", owner: "ENEMY", cardType: "WRESTLER", filter: { maxCost: 1, isChampionToken: false, excludeChampionRarity: true },
        selection: "RANDOM", count: 1 } }] } };
  }
  return null;
}

function collectCardDefinitionReferenceIds(value: unknown, ids = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectCardDefinitionReferenceIds(item, ids);
    return ids;
  }
  if (!value || typeof value !== "object") return ids;
  const record = value as Record<string, unknown>;
  const definitionRef = record.definitionRef;
  if (definitionRef && typeof definitionRef === "object" && !Array.isArray(definitionRef)) {
    const id = (definitionRef as Record<string, unknown>).id;
    if (typeof id === "string" && id.trim()) ids.add(id);
  }
  for (const child of Object.values(record)) collectCardDefinitionReferenceIds(child, ids);
  return ids;
}

async function validatePublishedCardReferences(rootId: string, database:typeof db|AdminTransaction=db, publishingIds:ReadonlySet<string>=new Set()): Promise<string[]> {
  const cards = await database.select({
    id: cardsTable.id,
    name: cardsTable.name,
    status: cardsTable.status,
    effectConfig: cardsTable.effectConfig,
  }).from(cardsTable);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const visited = new Set<string>();
  const errors: string[] = [];
  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const card = byId.get(id);
    if (!card) {
      errors.push(`없는 참조 카드 ID: ${id}`);
      return;
    }
    if (card.status !== "PUBLISHED" && id !== rootId && !publishingIds.has(id)) {
      errors.push(`공개되지 않은 참조 카드: ${card.name} (${id})`);
      return;
    }
    for (const referencedId of collectCardDefinitionReferenceIds(card.effectConfig)) visit(referencedId);
  };
  visit(rootId);
  return [...new Set(errors)];
}

async function publishedCardDependents(targetId: string): Promise<string[]> {
  const cards = await db.select({
    id: cardsTable.id,
    name: cardsTable.name,
    status: cardsTable.status,
    effectConfig: cardsTable.effectConfig,
  }).from(cardsTable);
  return cards
    .filter((card) => card.status === "PUBLISHED" && card.id !== targetId)
    .filter((card) => collectCardDefinitionReferenceIds(card.effectConfig).has(targetId))
    .map((card) => `${card.name} (${card.id})`);
}

export function analyzeForContext(
  text: string,
  context?: ChampionEffectContext,
  catalog?: readonly CardReferenceCandidate[],
  availableTags: readonly string[] = [],
): Analysis {
  if (context === "QUEST_CONDITION") {
    const quest = analyzeChampionQuestText(text);
    const condition = "condition" in quest ? quest.condition : undefined;
    const unsupportedParts = "unsupportedParts" in quest ? quest.unsupportedParts : [];
    return {
      status: quest.outcome === "supported" ? "success" : "failure",
      outcome: quest.outcome,
      effects: [],
      keywords: [],
      unsupportedSegments: unsupportedParts,
      summaries: condition ? [JSON.stringify(condition)] : [],
      ...(condition ? { condition } : {}),
      ...(quest.outcome !== "supported"
        ? { reason: "퀘스트 조건을 현재 공유 Analyzer에서 완전히 해석하지 못했습니다." }
        : {}),
    };
  }
  const championUpgradePattern =
    /고유\s*능력(?:을|이)?\s*(?:강화(?:시키고|시킨다|시킵니다|하고|한다|합니다)?|업그레이드(?:하고|한다|합니다)?)\s*,?/i;
  const championUpgrade = context === "QUEST_REWARD" &&
    championUpgradePattern.test(text);
  const effectText = championUpgrade
    ? text.replace(championUpgradePattern, "").replace(/^[,.\s]+|[,.\s]+$/g, "").trim()
    : text;
  const analysis = effectText
    ? analyzeEffectText(effectText, {
        ...(context ? { defaultTrigger: "ENTER_FIELD" as Trigger } : {}),
        ...(catalog ? { cardCatalog: catalog } : {}),
        availableTags,
      })
    : {
        status: "success" as const,
        outcome: "supported" as const,
        effects: [],
        keywords: [],
        unsupportedSegments: [],
        summaries: [],
      };
  if (!championUpgrade) return analysis;
  const unsupportedSegments = analysis.unsupportedSegments.filter(
    (segment) => !/능력|강화/i.test(segment),
  );
  return {
    ...analysis,
    status: unsupportedSegments.length ? "partial" : "success",
    outcome: unsupportedSegments.length ? analysis.outcome : "supported",
    effects: [
      { trigger: "ENTER_FIELD", action: "UPGRADE_CHAMPION_ABILITY" } as unknown as Analysis["effects"][number],
      ...analysis.effects,
    ],
    unsupportedSegments,
    ...(unsupportedSegments.length ? {} : { reason: undefined }),
  };
}

function fullPromptText(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 2000) : "";
}

function fullPromptObject(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function hasStructuredPayload(value: unknown): boolean {
  const object = fullPromptObject(value);
  return Boolean(object && Object.keys(object).length);
}

function fullSectionStatus(analysis: Analysis): ChampionFullSectionStatus {
  return analysis.outcome === "supported"
    ? "SUPPORTED"
    : analysis.outcome === "mechanism_required"
      ? "NEW_MECHANIC_REQUIRED"
      : "ANALYSIS_FAILED";
}

type FullPromptInput = {
  name: string;
  description: string;
  maxHealth: unknown;
  abilityName: string;
  abilityCost: unknown;
  abilityText: string;
  abilityEffects?: Record<string, unknown>;
  gameStartAbilityName?: string; gameStartAbilityText?: string; gameStartAbilityEffects?: Record<string, unknown>;
  hasQuest: boolean;
  questName: string;
  questText: string;
  questCondition?: Record<string, unknown>;
  questProgressRequired: unknown;
  questRewardText: string;
  questRewardEffects?: Record<string, unknown>;
  upgradedAbilityName: string;
  upgradedAbilityCost: unknown;
  upgradedAbilityText: string;
  upgradedAbilityEffects?: Record<string, unknown>;
  championTokenDefinitionId: string;
};

function fullPromptInput(value: unknown): FullPromptInput | null {
  const input = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
  if (!input) return null;
  const stringValue = (key: string) => fullPromptText(input[key]);
  const tokenId = stringValue("championTokenDefinitionId");
  return {
    name: stringValue("name"),
    description: stringValue("description"),
    maxHealth: input.maxHealth,
    abilityName: stringValue("abilityName"),
    abilityCost: input.abilityCost,
    abilityText: stringValue("abilityText"),
    abilityEffects: fullPromptObject(input.abilityEffects),
    gameStartAbilityName: stringValue("gameStartAbilityName"), gameStartAbilityText: stringValue("gameStartAbilityText"), gameStartAbilityEffects: fullPromptObject(input.gameStartAbilityEffects),
    hasQuest: input.hasQuest === true,
    questName: stringValue("questName"),
    questText: stringValue("questText"),
    questCondition: fullPromptObject(input.questCondition),
    questProgressRequired: input.questProgressRequired,
    questRewardText: stringValue("questRewardText"),
    questRewardEffects: fullPromptObject(input.questRewardEffects),
    upgradedAbilityName: stringValue("upgradedAbilityName"),
    upgradedAbilityCost: input.upgradedAbilityCost,
    upgradedAbilityText: stringValue("upgradedAbilityText"),
    upgradedAbilityEffects: fullPromptObject(input.upgradedAbilityEffects),
    championTokenDefinitionId: tokenId,
  };
}

async function buildChampionFullPromptData(input: FullPromptInput): Promise<ChampionFullPromptData> {
  const catalog = await cardReferenceCatalog();
  const sections: ChampionFullSection[] = [];
  const unsupportedParts: string[] = [];
  const addSection = (
    key: string,
    label: string,
    sourceText: string,
    structuredEffect: unknown,
    context?: ChampionEffectContext,
  ) => {
    if (!sourceText && !hasStructuredPayload(structuredEffect)) return;
    const analysis = sourceText
      ? analyzeForContext(sourceText, context, catalog)
      : undefined;
    const status = analysis ? fullSectionStatus(analysis) : "SUPPORTED";
    const section: ChampionFullSection = {
      key,
      label,
      status,
      ...(sourceText ? { sourceText } : {}),
      ...(hasStructuredPayload(structuredEffect) ? { structuredEffect } : {}),
      ...(analysis ? { analysis } : {}),
    };
    sections.push(section);
    if (analysis && analysis.outcome !== "supported") {
      const parts = analysis.unsupportedSegments.length
        ? analysis.unsupportedSegments
        : [analysis.reason ?? `${label} 분석 실패`];
      unsupportedParts.push(...parts);
    }
  };

  addSection("CHAMPION_ABILITY", "기본 Champion Ability", input.abilityText, input.abilityEffects, "CHAMPION_ABILITY");
  if (input.gameStartAbilityText || hasStructuredPayload(input.gameStartAbilityEffects)) addSection("CHAMPION_GAME_START", "게임 시작 능력", input.gameStartAbilityText ?? "", input.gameStartAbilityEffects, "CHAMPION_ABILITY");
  if (input.hasQuest) {
    addSection("QUEST_CONDITION", "Quest Condition", input.questText, input.questCondition, "QUEST_CONDITION");
    addSection("QUEST_REWARD", "Quest Reward", input.questRewardText, input.questRewardEffects, "QUEST_REWARD");
  }
  addSection(
    "UPGRADED_CHAMPION_ABILITY",
    "강화 Champion Ability",
    input.upgradedAbilityText,
    input.upgradedAbilityEffects,
    "UPGRADED_CHAMPION_ABILITY",
  );

  let token: ChampionFullToken | undefined;
  let tokenReferenceError: string | undefined;
  if (input.championTokenDefinitionId) {
    const [card] = await db.select({
      id: cardsTable.id,
      name: cardsTable.name,
      cardType: cardsTable.cardType,
      cost: cardsTable.cost,
      attack: cardsTable.attack,
      health: cardsTable.health,
      text: cardsTable.text,
      keywords: cardsTable.keywords,
      effectId: cardsTable.effectId,
      effectConfig: cardsTable.effectConfig,
      isToken: cardsTable.isToken,
      isChampionToken: cardsTable.isChampionToken,
      status: cardsTable.status,
    }).from(cardsTable).where(eq(cardsTable.id, input.championTokenDefinitionId)).limit(1);
    if (!card) {
      tokenReferenceError = `CardDefinition을 찾을 수 없습니다: ${input.championTokenDefinitionId}`;
    } else {
      token = card;
      if (!card.isChampionToken) tokenReferenceError = "연결된 CardDefinition이 Champion Token이 아닙니다.";
      addSection("CHAMPION_TOKEN_EFFECT", "연결된 Champion Token 효과", card.text, card.effectConfig, undefined);
    }
  }
  if (tokenReferenceError) unsupportedParts.push(`Champion Token: ${tokenReferenceError}`);

  const library = effectLibrary();
  const analysis = {
    sections,
    unsupportedParts: dedupeUnsupportedMechanics(unsupportedParts),
    fullySupported: unsupportedParts.length === 0 && !tokenReferenceError,
    ...(token ? { token } : {}),
    ...(tokenReferenceError ? { tokenReferenceError } : {}),
  };
  return {
    champion: {
      name: input.name,
      description: input.description,
      maxHealth: input.maxHealth,
      abilityName: input.abilityName,
      abilityCost: input.abilityCost,
      abilityText: input.abilityText,
      abilityEffects: input.abilityEffects ?? {},
      hasQuest: input.hasQuest,
      ...(input.hasQuest ? {
        questName: input.questName,
        questText: input.questText,
        questCondition: input.questCondition ?? null,
        questProgressRequired: input.questProgressRequired,
        questRewardText: input.questRewardText,
        questRewardEffects: input.questRewardEffects ?? null,
      } : {}),
      ...(input.upgradedAbilityName || input.upgradedAbilityText || input.upgradedAbilityEffects ? {
        upgradedAbilityName: input.upgradedAbilityName,
        upgradedAbilityCost: input.upgradedAbilityCost,
        upgradedAbilityText: input.upgradedAbilityText,
        upgradedAbilityEffects: input.upgradedAbilityEffects ?? null,
      } : {}),
      ...(input.championTokenDefinitionId ? {
        championTokenDefinitionId: input.championTokenDefinitionId,
      } : {}),
    },
    sections,
    unsupportedParts: analysis.unsupportedParts,
    ...(token ? { token } : {}),
    ...(tokenReferenceError ? { tokenReferenceError } : {}),
    library: {
      actions: library.actions.map((entry) => ({ ...entry })),
      triggers: library.triggers.map((entry) => ({ ...entry })),
      conditions: (library.conditions ?? []).map((entry) => ({ ...entry })),
      targetResolvers: library.targetResolvers.map((entry) => ({ ...entry })),
      valueResolvers: library.valueResolvers.map((entry) => ({ ...entry })),
    },
  };
}

router.post("/effects/analyze", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object" ? request.body as Record<string, unknown> : {};
  const text = body.text;
  if (typeof text !== "string" || text.length > 2000) {
    response.status(400).json({ message: "효과 텍스트를 확인해 주세요." }); return;
  }
  const context = championEffectContext(body);
  const analysis = analyzeForContext(text, context, await cardReferenceCatalog(), await availableCardTags());
  response.json(context ? { ...analysis, unsupportedParts: analysis.unsupportedSegments } : analysis);
});

router.post("/effects/implementation-prompt", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const sourceType = body.sourceType === "CARD" || body.sourceType === "CHAMPION" ? body.sourceType : null;
  const effectContext = typeof body.effectContext === "string" &&
    ["CHAMPION_ABILITY", "QUEST_REWARD", "UPGRADED_CHAMPION_ABILITY"].includes(body.effectContext)
    ? body.effectContext as EffectAiContext["effectContext"] : undefined;
  const cardType = body.cardType === "TECHNIQUE" || body.cardType === "WRESTLER" ? body.cardType : undefined;
  const sourceId = typeof body.sourceId === "string" && body.sourceId.trim() ? body.sourceId.trim() : undefined;
  if (!text || text.length > 2000 || !sourceType ||
      (sourceType === "CHAMPION" && !effectContext) ||
      (sourceType === "CARD" && effectContext) ||
      (body.sourceId !== undefined && !sourceId)) {
    response.status(400).json({ message: "구현 프롬프트 입력값을 확인해 주세요." });
    return;
  }
  try {
    const context = await trustedEffectContext(sourceType, sourceId, cardType, effectContext);
    if (!context) {
      response.status(400).json({ message: "현재 편집 중인 카드/챔피언을 확인해 주세요." });
      return;
    }
    const analysis = analyzeForContext(
      text, effectContext, await cardReferenceCatalog(), await availableCardTags(),
    );
    response.json({
      outcome: analysis.outcome,
      prompt: createMechanismImplementationPrompt(text, context, analysis, effectLibrary()),
    });
  } catch (error) {
    request.log.error({ error }, "Mechanism implementation prompt generation failed");
    response.status(500).json({ message: "구현 프롬프트를 생성하지 못했습니다." });
  }
});

router.post("/effects/generate", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown>
    : {};
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const sourceType = body.sourceType === "CHAMPION" ? "CHAMPION" : body.sourceType === "CARD" ? "CARD" : null;
  const effectContext = typeof body.effectContext === "string" &&
    ["CHAMPION_ABILITY", "QUEST_REWARD", "UPGRADED_CHAMPION_ABILITY"].includes(body.effectContext)
    ? body.effectContext as EffectAiContext["effectContext"]
    : undefined;
  const cardType = body.cardType === "TECHNIQUE" ? "TECHNIQUE" : body.cardType === "WRESTLER" ? "WRESTLER" : undefined;
   const sourceId = typeof body.sourceId === "string" && body.sourceId.trim()
     ? body.sourceId.trim()
     : undefined;
  if (!text || text.length > 2000 || !sourceType ||
      (sourceType === "CHAMPION" && !effectContext) ||
       (sourceType === "CARD" && effectContext) ||
       (body.sourceId !== undefined && !sourceId)) {
    response.status(400).json({ message: "AI 효과 생성 입력값을 확인해 주세요." });
    return;
  }
  const requestId = randomUUID();
  try {
    const context = await trustedEffectContext(sourceType, sourceId, cardType, effectContext);
    if (!context) {
      response.status(400).json({ message: "현재 편집 중인 CardDefinition/ChampionDefinition을 확인해 주세요." });
      return;
    }
    const trustedContext = { ...context, availableTags: await availableCardTags() };
    const catalog = await cardReferenceCatalog();
    let result = await generateEffectDraft(
      text,
      trustedContext,
      catalog,
      {
        requestId,
        onDiagnostic: (diagnostic) => request.log.info(diagnostic, "AI effect compiler schema diagnostic"),
      },
    );
    if (result.status === "NEEDS_CLARIFICATION") {
      response.status(409).json(result);
      return;
    }
    let dryRun = dryRunCardEffect(result);
    const failure = dryRun.find((run) => run.status === "ERROR");
    if (failure) {
      result = await repairRuntimeRejectedDraft(text, result, failure.note, trustedContext, catalog);
      if (result.status === "NEEDS_CLARIFICATION") {
        response.status(409).json(result);
        return;
      }
      dryRun = dryRunCardEffect(result);
    }
    if (dryRun.some((run) => run.status === "ERROR")) {
      response.status(422).json({ message: "생성된 효과가 기본 경기 실행에 실패했습니다. 저장하지 않았습니다.", requestId });
      return;
    }
    response.json({
      ...result,
      structuredEffect: result.effectConfig,
      dryRun,
    });
  } catch (error) {
    if (error instanceof EffectAiError) {
      const status = error.code === "NOT_CONFIGURED" ? 503
        : error.code === "INVALID_DRAFT" || error.code === "MALFORMED_RESPONSE" ? 422
          : 502;
      const path = error.message.match(/(?:analysis|draft|clarification|effects|scripts|keywords)(?:\[\d+\])?/u)?.[0];
      const schema = /analysis\./u.test(error.message) ? "provider-analysis" : "executable-dsl";
      request.log.warn({
        requestId,
        code: error.code,
        schema,
        ...(path ? { path } : {}),
      }, "AI effect draft rejected");
      response.status(status).json({
        message: error.code === "INVALID_DRAFT" || error.code === "MALFORMED_RESPONSE"
          ? `AI가 만든 효과 형식이 검증을 통과하지 못했습니다: ${error.message.slice(0, 180)}`
          : error.message,
        code: error.code,
        requestId,
        developerDetail: {
          requestId,
          schema,
          ...(path ? { path } : {}),
          reason: error.code,
        },
      });
      return;
    }
    request.log.warn({ requestId }, "AI effect generation failed");
    response.status(502).json({
      message: "AI 효과 생성 요청을 처리하지 못했습니다.",
      requestId,
    });
  }
});

router.post("/quests/analyze", (request, response) => {
  if (!requireAdmin(request, response)) return;
  const text = request.body && typeof request.body === "object"
    ? (request.body as Record<string, unknown>).text : null;
  if (typeof text !== "string" || !text.trim() || text.length > 2000) {
    response.status(400).json({ message: "퀘스트 조건을 확인해 주세요." }); return;
  }
  const analysis = analyzeChampionQuestText(text);
  if (analysis.outcome === "supported") {
    response.json(analysis); return;
  }
  response.status(422).json(analysis);
});

router.post("/effects/replit-prompt", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const context = championEffectContext(body);
  const name = typeof body.championName === "string" && body.championName.trim()
    ? body.championName.trim().slice(0, 120) : "이름 미입력";
  if (!text || text.length > 2000 || !context) {
    response.status(400).json({ message: "효과와 Champion 효과 영역을 확인해 주세요." });
    return;
  }
   const analysis = analyzeForContext(text, context, await cardReferenceCatalog());
  const promptDecision = prepareReplitAgentPrompt(
    text,
    analysis,
    effectLibrary(),
    name,
    context,
  );
  if (promptDecision.kind === "supported") {
    response.status(409).json({ message: "현재 Effect Library로 구현할 수 있습니다.", analysis });
    return;
  }
  response.json({ analysis, prompt: promptDecision.prompt });
});

async function fullChampionPromptRequest(
  request: Request,
  response: Response,
  includePrompt: boolean,
): Promise<void> {
  if (!requireAdmin(request, response)) return;
  const input = fullPromptInput(request.body);
  if (!input) {
    response.status(400).json({ message: "Champion 전체 분석에 필요한 현재 폼 데이터를 확인해 주세요." });
    return;
  }
  const data = await buildChampionFullPromptData(input);
  const analysis = {
    sections: data.sections,
    unsupportedParts: data.unsupportedParts,
    fullySupported: data.unsupportedParts.length === 0 && !data.tokenReferenceError,
    ...(data.token ? { token: data.token } : {}),
    ...(data.tokenReferenceError ? { tokenReferenceError: data.tokenReferenceError } : {}),
  };
  response.json({
    analysis,
    ...(includePrompt ? { prompt: createChampionFullPrompt(data) } : {}),
  });
}

router.post("/champions/full-analyze", async (request, response): Promise<void> => {
  await fullChampionPromptRequest(request, response, false);
});

router.post("/champions/full-prompt", async (request, response): Promise<void> => {
  await fullChampionPromptRequest(request, response, true);
});

router.post("/effects/unified-full-prompt", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;

  const [cards, champions, catalog] = await Promise.all([
    db.select().from(cardsTable).orderBy(asc(cardsTable.name)),
    db.select().from(championsTable).orderBy(asc(championsTable.name)),
    cardReferenceCatalog(),
  ]);
  const entries: UnifiedEntry[] = [];
  const tokenReferences: UnifiedEffectPromptData["tokenReferences"] = [];

  for (const card of cards) {
    if (card.cardType !== "WRESTLER") continue;
    const sourceText = card.text.trim();
    const analysis = analyzeForContext(sourceText, undefined, catalog);
    entries.push({
      kind: "WRESTLER_CARD",
      id: card.id,
      name: card.name,
      version: card.version,
      recordStatus: card.status,
      slot: "CARD_EFFECT",
      label: "선수 카드 효과",
      sourceText,
      status: fullSectionStatus(analysis),
      analysis,
      ...(hasStructuredPayload(card.effectConfig) ? { storedStructuredEffect: card.effectConfig } : {}),
      ...(!sourceText ? { note: "원문 효과가 없어 실행할 효과가 없습니다." } : {}),
    });
  }

  const cardById = new Map(cards.map((card) => [card.id, card]));
  const addChampionEntry = (
    champion: typeof champions[number],
    slot: string,
    label: string,
    sourceText: string | null,
    context: ChampionEffectContext,
    storedStructuredEffect: unknown,
  ) => {
    const text = (sourceText ?? "").trim();
    const analysis = analyzeForContext(text, context, catalog);
    entries.push({
      kind: "CHAMPION",
      id: champion.id,
      name: champion.name,
      version: champion.version,
      recordStatus: champion.status,
      slot,
      label,
      sourceText: text,
      status: fullSectionStatus(analysis),
      analysis,
      ...(hasStructuredPayload(storedStructuredEffect) ? { storedStructuredEffect } : {}),
      ...(!text ? { note: "이 슬롯에 저장된 원문이 없습니다." } : {}),
    });
  };

  for (const champion of champions) {
    addChampionEntry(
      champion,
      "CHAMPION_ABILITY",
      "기본 Champion Ability",
      champion.abilityText,
      "CHAMPION_ABILITY",
      champion.abilityEffects,
    );
    if (champion.hasQuest) {
      addChampionEntry(
        champion,
        "QUEST_CONDITION",
        "Quest Condition",
        champion.questText,
        "QUEST_CONDITION",
        champion.questCondition,
      );
      addChampionEntry(
        champion,
        "QUEST_REWARD",
        "Quest Reward",
        champion.questRewardText,
        "QUEST_REWARD",
        champion.questRewardEffects,
      );
    }
    if (champion.upgradedAbilityText?.trim() || champion.upgradedAbilityEffects) {
      addChampionEntry(
        champion,
        "UPGRADED_CHAMPION_ABILITY",
        "강화 Champion Ability",
        champion.upgradedAbilityText,
        "UPGRADED_CHAMPION_ABILITY",
        champion.upgradedAbilityEffects,
      );
    }

    if (!champion.championTokenDefinitionId) continue;
    const token = cardById.get(champion.championTokenDefinitionId);
    if (token) {
      tokenReferences.push({
        championId: champion.id,
        championName: champion.name,
        definitionId: token.id,
        name: token.name,
        text: token.text,
        status: token.status,
      });
    } else {
      entries.push({
        kind: "CHAMPION",
        id: champion.id,
        name: champion.name,
        version: champion.version,
        recordStatus: champion.status,
        slot: "CHAMPION_TOKEN_REFERENCE",
        label: "Champion Token 참조",
        sourceText: champion.championTokenDefinitionId,
        status: "ANALYSIS_FAILED",
        note: `연결된 CardDefinition을 찾을 수 없습니다: ${champion.championTokenDefinitionId}`,
        analysis: {
          status: "failure",
          outcome: "analysis_failure",
          effects: [],
          keywords: [],
          unsupportedSegments: [`Champion Token 참조 누락: ${champion.championTokenDefinitionId}`],
          summaries: [],
        },
      });
    }
  }

  const library = effectLibrary();
  const data: UnifiedEffectPromptData = {
    entries,
    mechanics: collectUnifiedMechanics(entries),
    tokenReferences,
    library: {
      actions: library.actions.map((entry) => ({ ...entry })),
      triggers: library.triggers.map((entry) => ({ ...entry })),
      conditions: (library.conditions ?? []).map((entry) => ({ ...entry })),
      targetResolvers: library.targetResolvers.map((entry) => ({ ...entry })),
      valueResolvers: library.valueResolvers.map((entry) => ({ ...entry })),
    },
  };
  response.json({
    analysis: {
      entries: data.entries,
      mechanics: data.mechanics,
      tokenReferences: data.tokenReferences,
      summary: {
        total: data.entries.length,
        supported: data.entries.filter((entry) => entry.status === "SUPPORTED").length,
        newMechanicRequired: data.entries.filter((entry) => entry.status === "NEW_MECHANIC_REQUIRED").length,
        analysisFailed: data.entries.filter((entry) => entry.status === "ANALYSIS_FAILED").length,
        fullySupported: data.mechanics.length === 0,
      },
    },
    prompt: createUnifiedEffectPrompt(data),
  });
});

router.get("/champion-intro-interactions", async (_request, response): Promise<void> => {
  const rows = await db.select().from(championIntroInteractionsTable);
  const championIds = [...new Set(rows.flatMap((row) => [row.championOneId, row.championTwoId]))];
  const champions = championIds.length
    ? await db.select({ id: championsTable.id, name: championsTable.name, status: championsTable.status })
      .from(championsTable)
      .where(inArray(championsTable.id, championIds))
    : [];
  const championsById = new Map(champions.map((champion) => [champion.id, champion]));
  response.json({
    interactions: rows.map((row) => ({
      ...row,
      championOneReference: summarizeIntroReference(championsById.get(row.championOneId)),
      championTwoReference: summarizeIntroReference(championsById.get(row.championTwoId)),
    })),
  });
});

router.post("/champion-intro-interactions", async (request, response): Promise<void> => {
  let first = typeof request.body?.championOneId === "string" ? request.body.championOneId.trim() : "";
  let second = typeof request.body?.championTwoId === "string" ? request.body.championTwoId.trim() : "";
  let lineOne = request.body?.lineOne;
  let lineTwo = request.body?.lineTwo;
  if (first > second) {
    [first, second] = [second, first];
    [lineOne, lineTwo] = [lineTwo, lineOne];
  }
  const clean = (value: unknown) => {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const text = String(value).trim();
    if (text.length > 80 || /<[^>]*>|javascript:/i.test(text)) throw new Error("대사는 80자 이내의 일반 텍스트만 입력할 수 있습니다.");
    return text;
  };
  if (!first || !second || first === second) {
    response.status(400).json({ message: "서로 다른 챔피언 두 명을 선택해 주세요." });
    return;
  }
  const requestedStatus = request.body?.status;
  if (requestedStatus !== undefined && !["DRAFT", "PUBLISHED", "DISABLED"].includes(requestedStatus)) {
    response.status(400).json({ message: "상태는 DRAFT, PUBLISHED, DISABLED 중 하나여야 합니다." });
    return;
  }
  const [one, two] = await Promise.all([
    db.select({ id: championsTable.id }).from(championsTable).where(eq(championsTable.id, first)).limit(1),
    db.select({ id: championsTable.id }).from(championsTable).where(eq(championsTable.id, second)).limit(1),
  ]);
  if (!one[0] || !two[0]) {
    response.status(400).json({ message: "챔피언을 찾을 수 없습니다." });
    return;
  }
  try {
    const [created] = await db.insert(championIntroInteractionsTable).values({
      id: randomUUID(), championOneId: first, championTwoId: second,
      lineOne: clean(lineOne), lineTwo: clean(lineTwo),
      firstSpeaker: request.body?.firstSpeaker === "TWO" ? "TWO" : "ONE",
      status: requestedStatus ?? "DRAFT",
    }).returning();
    response.status(201).json({ interaction: created });
  } catch (error) {
    response.status(409).json({ message: error instanceof Error ? error.message : "이미 등록된 챔피언 조합입니다." });
  }
});

router.patch("/champion-intro-interactions/:id", async (request, response): Promise<void> => {
  const clean = (value: unknown) => {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const text = String(value).trim();
    if (text.length > 80 || /<[^>]*>|javascript:/i.test(text)) throw new Error("대사는 80자 이내의 일반 텍스트만 입력할 수 있습니다.");
    return text;
  };
  try {
    const requestedStatus = request.body?.status;
    if (requestedStatus !== undefined && !["DRAFT", "PUBLISHED", "DISABLED"].includes(requestedStatus)) {
      response.status(400).json({ message: "상태는 DRAFT, PUBLISHED, DISABLED 중 하나여야 합니다." });
      return;
    }
    const [updated] = await db.update(championIntroInteractionsTable).set({
      lineOne: clean(request.body?.lineOne), lineTwo: clean(request.body?.lineTwo),
      firstSpeaker: request.body?.firstSpeaker === "TWO" ? "TWO" : "ONE",
      ...(requestedStatus === undefined ? {} : { status: requestedStatus }),
      version: sql`${championIntroInteractionsTable.version} + 1`, updatedAt: new Date(),
    }).where(eq(championIntroInteractionsTable.id, request.params.id)).returning();
    if (!updated) { response.status(404).json({ message: "대화 조합을 찾을 수 없습니다." }); return; }
    response.json({ interaction: updated });
  } catch (error) {
    response.status(400).json({ message: error instanceof Error ? error.message : "대화를 저장하지 못했습니다." });
  }
});

router.delete("/champion-intro-interactions/:id", async (request, response): Promise<void> => {
  await db.delete(championIntroInteractionsTable).where(eq(championIntroInteractionsTable.id, request.params.id));
  response.status(204).send();
});

router.get("/champions", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const search = firstParam(request.query.search)?.trim();
  const status = firstParam(request.query.status);
  const filters = [];
  if (search) filters.push(ilike(championsTable.name, `%${search}%`));
  if (CHAMPION_STATUSES.includes(status as (typeof CHAMPION_STATUSES)[number])) {
    filters.push(eq(championsTable.status, status as string));
  }
  const champions = await db.select().from(championsTable)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(asc(championsTable.name));
  response.json({ champions:champions.filter(champion=>champion.id!=='champion-tower-vanilla') });
});

router.get(["/champions/:id","/champions/:id/test"], async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  response.setHeader("Cache-Control","no-store");
  const id = firstParam(request.params.id);
  if (!id) {
    response.status(400).json({ message: "챔피언 ID가 올바르지 않습니다." });
    return;
  }
  const [champion] = await db.select().from(championsTable).where(eq(championsTable.id, id)).limit(1);
  if (!champion || champion.status === "DISABLED") {
    response.status(404).json({ message: "테스트할 수 있는 챔피언을 찾을 수 없습니다." });
    return;
  }
  response.json({ champion });
});

router.post("/champions", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const input = parseChampionInput(request.body);
  if (!input) { response.status(400).json({ message: championInputError(request.body) }); return; }
  const key=request.get('Idempotency-Key')?.toLowerCase();
  if(key!==undefined&&!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)){response.status(400).json({message:'저장 요청 ID가 올바르지 않습니다.'});return;}
  if(key){const [saved]=await db.select().from(championsTable).where(eq(championsTable.id,key)).limit(1);if(saved){if(championSaveValuesMatch(input as unknown as Record<string,unknown>,saved))response.json({champion:saved,replayed:true});else response.status(409).json({message:'이 생성 요청으로 이미 다른 내용이 저장되어 있습니다.'});return;}}
  const finisherError=await validateFinisherReferences(input.questCondition);
  if(finisherError){response.status(400).json({message:finisherError});return;}
  try {const sprite=(input.presentationLines as Record<string,unknown>)?.BATTLE_SPRITE;if(sprite)await verifyCatalogAssets({__battle:JSON.stringify(sprite)});}catch{response.status(400).json({message:'검증된 스프라이트 업로드가 필요합니다.'});return;}
  if (
    input.imageAssetId &&
    !(await validNewImageAsset(input.imageAssetId, input.imageUploadToken))
  ) {
    response.status(400).json({ message: "검증된 기본 초상화 업로드 정보가 필요합니다." });
    return;
  }
  if (
    input.questCompleteAudioAssetId &&
    !(await validNewAudioAsset(input.questCompleteAudioAssetId, input.questCompleteAudioUploadToken))
  ) {
    response.status(400).json({ message: "검증된 퀘스트 완료 음악 업로드 정보가 필요합니다." });
    return;
  }
  if (
    input.questCompletedPortraitAssetId &&
    !(await validNewImageAsset(
      input.questCompletedPortraitAssetId,
      input.questCompletedPortraitUploadToken,
    ))
  ) {
    response.status(400).json({ message: "검증된 퀘스트 완료 초상화 업로드 정보가 필요합니다." });
    return;
  }
  const {
    imageUploadToken: _imageUploadToken,
    questCompleteAudioUploadToken: _questCompleteAudioUploadToken,
    questCompletedPortraitUploadToken: _questCompletedPortraitUploadToken,
    ...championValues
  } = input;
  const champion = await db.transaction(async transaction => {
    if (validAwakeningQuestConfig(input.questCondition?.awakening)) await ensureAwakeningCards(transaction);
    const [created] = await transaction.insert(championsTable).values({
      id: key??randomUUID(), ...championValues, status: "DISABLED", version: 1,
    }).onConflictDoNothing({target:championsTable.id}).returning();
    if(created)return created;
    if(!key)return null;
    const [saved]=await transaction.select().from(championsTable).where(eq(championsTable.id,key!)).limit(1);
    if(saved&&championSaveValuesMatch(championValues as unknown as Record<string,unknown>,saved))return saved;
    return null;
  });
  if(!champion){response.status(409).json({message:'이 생성 요청으로 이미 다른 내용이 저장되어 있습니다.'});return;}
  response.status(201).json({ champion });
});

router.patch("/champions/:id", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  if (!id) { response.status(400).json({message:"챔피언 ID가 필요합니다."}); return; }
  const rawVersion = request.body && typeof request.body === "object"
    ? (request.body as Record<string, unknown>).version
    : undefined;
  let expectedVersion = typeof rawVersion === "number" && Number.isInteger(rawVersion)
    ? rawVersion
    : typeof rawVersion === "string" && rawVersion.trim() && Number.isInteger(Number(rawVersion))
      ? Number(rawVersion)
      : null;
  const [existing] = await db.select().from(championsTable).where(eq(championsTable.id, id)).limit(1);
  if (!existing) { response.status(404).json({ message: "챔피언을 찾을 수 없습니다." }); return; }
  const input = parseChampionInput(request.body, existing);
  if (!id || !input) {
    response.status(400).json({ message: id ? championInputError(request.body) : "챔피언 ID를 확인해 주세요." });
    return;
  }
  const rawPublication=request.body.publishFinisherCards;
  const publication:FinisherPublishConsent[]=Array.isArray(rawPublication)?rawPublication:[];
  const linkedIds=new Set(finisherReferences(input.questCondition).map(option=>option.cardDefinitionId));
  if(rawPublication!==undefined&&(!Array.isArray(rawPublication)||publication.length<1||publication.length>8||existing.status!=='PUBLISHED'||new Set(publication.map(card=>card?.id)).size!==publication.length||publication.some(card=>!card||typeof card.id!=='string'||!linkedIds.has(card.id)||!Number.isInteger(card.version)||card.version<1))){
    response.status(400).json({message:'공개할 피니셔 목록과 버전을 확인하세요.'});return;
  }
  const publishingIds=new Set(publication.map(card=>card.id));
  const finisherError=await validateFinisherReferences(input.questCondition,existing.status==='PUBLISHED',publishingIds);
  if(finisherError){
    if(existing.status==='PUBLISHED'&&!publication.length&&linkedIds.size){
      const drafts=await db.select({id:cardsTable.id,name:cardsTable.name,version:cardsTable.version}).from(cardsTable).where(and(inArray(cardsTable.id,[...linkedIds]),eq(cardsTable.status,'DRAFT')));
      if(drafts.length&&!await validateFinisherReferences(input.questCondition,true,new Set(drafts.map(card=>card.id)))){
        response.status(422).json({code:'FINISHER_PUBLICATION_REQUIRED',field:'questCondition.finisher',message:'연결할 피니셔가 아직 미공개입니다. 아래 카드를 공개하고 챔피언 연결을 함께 저장할 수 있습니다.',cards:drafts});return;
      }
    }
    response.status(400).json({message:finisherError,field:'questCondition.finisher'});return;
  }
  expectedVersion ??= existing.version;
  const versionCheck = expectedVersion === null
    ? null
    : compareAndAdvanceChampionVersion(existing.version, expectedVersion);
  if (versionCheck && !versionCheck.ok) {
    response.status(409).json({
      message: "다른 관리자 변경이 있어 최신 버전을 다시 불러온 뒤 저장해 주세요.",
      field: "version",
      expectedVersion,
      currentVersion: existing.version,
    });
    return;
  }
  try {
    const sprite=(input.presentationLines as Record<string,unknown>)?.BATTLE_SPRITE;
    const previousSprite=parseBattleSprite(existing.presentationLines?.BATTLE_SPRITE);
    if(sprite)await verifyCatalogAssets({__battle:JSON.stringify(sprite)},new Set(previousSprite?spriteFrames(previousSprite).map(frame=>frame.url):[]));
  } catch { response.status(400).json({message:'검증된 스프라이트 업로드가 필요합니다.'});return; }

  if (
    input.imageAssetId &&
    input.imageAssetId !== existing.imageAssetId &&
    !(await validNewImageAsset(input.imageAssetId, input.imageUploadToken))
  ) {
    response.status(400).json({ message: "검증된 기본 초상화 업로드 정보가 필요합니다." });
    return;
  }
  if (
    input.questCompleteAudioAssetId &&
    input.questCompleteAudioAssetId !== existing.questCompleteAudioAssetId &&
    !(await validNewAudioAsset(input.questCompleteAudioAssetId, input.questCompleteAudioUploadToken))
  ) {
    response.status(400).json({ message: "검증된 퀘스트 완료 음악 업로드 정보가 필요합니다." });
    return;
  }
  if (
    input.questCompletedPortraitAssetId &&
    input.questCompletedPortraitAssetId !== existing.questCompletedPortraitAssetId &&
    !(await validNewImageAsset(
      input.questCompletedPortraitAssetId,
      input.questCompletedPortraitUploadToken,
    ))
  ) {
    response.status(400).json({ message: "검증된 퀘스트 완료 초상화 업로드 정보가 필요합니다." });
    return;
  }
  const {
    imageUploadToken: _imageUploadToken,
    questCompleteAudioUploadToken: _questCompleteAudioUploadToken,
    questCompletedPortraitUploadToken: _questCompletedPortraitUploadToken,
    ...championValues
  } = input;
  let champion;
  try {champion = await db.transaction(async transaction => {
    const [updated] = await transaction.update(championsTable).set({
      ...championValues, isCraftable: request.body.isCraftable === undefined ? existing.isCraftable : input.isCraftable, version: sql`${championsTable.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(championsTable.id, id), eq(championsTable.version, expectedVersion))).returning();
    if(!updated)throw new FinisherLinkSaveError(409,'다른 관리자 변경이 있어 최신 챔피언을 다시 불러온 뒤 저장해 주세요.');
    if(publication.length){
      const cards=await transaction.select().from(cardsTable).where(inArray(cardsTable.id,[...linkedIds])).orderBy(asc(cardsTable.id)).for('update');
      for(const consent of publication){
        const card=cards.find(card=>card.id===consent.id);
        if(!card||card.status!=='DRAFT'||card.version!==consent.version)throw new FinisherLinkSaveError(409,'피니셔 카드가 변경되었습니다. 수정 저장을 다시 눌러 최신 카드를 확인하세요.');
        const errors=await validatePublishedCardReferences(card.id,transaction,publishingIds);
        if(errors.length)throw new FinisherLinkSaveError(422,`'${card.name}'의 참조 카드를 먼저 공개해야 합니다. ${errors.join(' / ')}`);
      }
      const referenceError=await validateFinisherReferences(input.questCondition,true,publishingIds,transaction);
      if(referenceError)throw new FinisherLinkSaveError(400,referenceError);
      for(const consent of publication){
        const card=cards.find(card=>card.id===consent.id)!;
        await transaction.update(cardsTable).set({status:'PUBLISHED',...(repairedKnownPublishedEffect(card)??{}),version:sql`${cardsTable.version} + 1`,updatedAt:new Date()}).where(and(eq(cardsTable.id,card.id),eq(cardsTable.version,consent.version)));
      }
    }
    // Editing a champion must never recreate administrator-deleted card rows.
    return updated;
  });} catch(error){
    if(error instanceof FinisherLinkSaveError){response.status(error.status).json({message:error.message,field:"questCondition.finisher"});return;}
    throw error;
  }
  if (!champion) {
    response.status(409).json({
      message: "다른 관리자 변경이 있어 최신 버전을 다시 불러온 뒤 저장해 주세요.",
      field: "version",
    });
    return;
  }
  // The write has committed. Storage housekeeping cannot turn success into a 5xx/timeout.
  response.json({ champion });
  void Promise.allSettled([
    ...(existing.questCompleteAudioAssetId&&existing.questCompleteAudioAssetId!==input.questCompleteAudioAssetId?[()=>removeAudioIfUnreferenced(existing.questCompleteAudioAssetId!)]:[]),
    ...(existing.questCompletedPortraitAssetId&&existing.questCompletedPortraitAssetId!==input.questCompletedPortraitAssetId?[()=>removeImageIfUnreferenced(existing.questCompletedPortraitAssetId!)]:[]),
  ].map(task=>Promise.resolve().then(task))).then(results=>{for(const result of results)if(result.status==='rejected')logger.warn({err:result.reason,championId:id},'Champion saved; unused asset cleanup deferred');});
});

router.delete("/champions/:id", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  if (!id) { response.status(400).json({ message: "챔피언 ID가 올바르지 않습니다." }); return; }
  const [existing] = await db.select().from(championsTable).where(eq(championsTable.id, id)).limit(1);
  if (!existing) { response.status(404).json({ message: "챔피언을 찾을 수 없습니다." }); return; }
  const [deleted] = await db.delete(championsTable).where(eq(championsTable.id, id)).returning();
  if (!deleted) { response.status(404).json({ message: "챔피언을 찾을 수 없습니다." }); return; }
  const assets = [
    existing.imageAssetId,
    existing.questCompletedPortraitAssetId,
    existing.questCompleteAudioAssetId,
    existing.abilityAudioAssetId,
  ]
    .filter((assetId): assetId is string => Boolean(assetId));
  await Promise.all([
    ...assets.filter((assetId) => assetId.startsWith("/objects/uploads/card-images/")).map(removeImageIfUnreferenced),
    ...assets.filter((assetId) => assetId.startsWith("/objects/uploads/audio/")).map(removeAudioIfUnreferenced),
    removeLineVoices("CHAMPION", id),
  ]);
  response.status(204).end();
});

router.post("/champions/:id/duplicate", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  if (!id) { response.status(400).json({ message: "챔피언 ID가 올바르지 않습니다." }); return; }
  const [source] = await db.select().from(championsTable).where(eq(championsTable.id, id)).limit(1);
  if (!source) { response.status(404).json({ message: "챔피언을 찾을 수 없습니다." }); return; }
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...copy } = source;
  const [champion] = await db.insert(championsTable).values({
    ...copy, id: randomUUID(), name: `${source.name} Copy`, status: "DISABLED", version: 1,
  }).returning();
  response.status(201).json({ champion });
});

router.patch("/champions/:id/effects", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  if (process.env["NODE_ENV"] !== "development") {
    response.status(403).json({ message: "효과 전용 저장은 Development에서만 사용할 수 있습니다." });
    return;
  }

  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown>
    : {};
  const id = firstParam(request.params.id);
  const rawVersion = body["version"];
  const expectedVersion = typeof rawVersion === "number" && Number.isInteger(rawVersion)
    ? rawVersion
    : typeof rawVersion === "string" && rawVersion.trim() && Number.isInteger(Number(rawVersion))
      ? Number(rawVersion)
      : null;
  const rawSlot = body["slot"];
  const validSlot = rawSlot === "ABILITY" || rawSlot === "QUEST_REWARD" || rawSlot === "UPGRADED_ABILITY";
  const effectConfig = body["effectConfig"];
  if (
    !id ||
    expectedVersion === null ||
    !validSlot ||
    !("effectConfig" in body) ||
    (effectConfig !== null &&
      (typeof effectConfig !== "object" || Array.isArray(effectConfig)))
  ) {
    response.status(400).json({ message: "챔피언 버전, 슬롯과 효과 입력값을 확인해 주세요." });
    return;
  }

  const referenceErrors = effectConfig === null
    ? []
    : await validatePublishedEffectReferences(effectConfig);
  if (referenceErrors.length) {
    response.status(422).json({ message: "공개된 참조 카드만 효과에 사용할 수 있습니다.", errors: referenceErrors });
    return;
  }
  const result = await saveChampionEffectSlot({
    id,
    expectedVersion,
    slot: rawSlot as ChampionEffectSlot,
    effectConfig: effectConfig as Record<string, unknown> | null,
  });
  if (!result.ok) {
    response.status(result.status).json({ message: result.message });
    return;
  }
  response.json({ champion: result.record });
});

router.post("/champions/:id/status", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  const status = request.body && typeof request.body === "object"
    ? (request.body as Record<string, unknown>).status : null;
  if (!id || !CHAMPION_STATUSES.includes(status as (typeof CHAMPION_STATUSES)[number])) {
    response.status(400).json({ message: "챔피언 상태를 확인해 주세요." }); return;
  }
  if (status === "PUBLISHED") {
    const [existing] = await db
      .select({ championTokenDefinitionId: championsTable.championTokenDefinitionId })
      .from(championsTable)
      .where(eq(championsTable.id, id))
      .limit(1);
    if (!existing) { response.status(404).json({ message: "챔피언을 찾을 수 없습니다." }); return; }
    const [champion] = await db
      .select({
        championTokenDefinitionId: championsTable.championTokenDefinitionId,
        questCondition: championsTable.questCondition,
        abilityEffects: championsTable.abilityEffects,
        questRewardEffects: championsTable.questRewardEffects,
        upgradedAbilityEffects: championsTable.upgradedAbilityEffects,
      })
      .from(championsTable)
      .where(eq(championsTable.id, id))
      .limit(1);
    const tokenValidation = champion
      ? await validatePublishedChampionEffects(champion)
      : { ok: false as const, message: "챔피언을 찾을 수 없습니다." };
    if (!tokenValidation.ok) { response.status(422).json({ message: tokenValidation.message }); return; }
  }
  const [champion] = await db.update(championsTable).set({
    status: status as string, version: sql`${championsTable.version} + 1`, updatedAt: new Date(),
  }).where(eq(championsTable.id, id)).returning();
  if (!champion) { response.status(404).json({ message: "챔피언을 찾을 수 없습니다." }); return; }
  response.json({ champion });
});

router.get("/effects/library", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const cards = await db.select({ effectId: cardsTable.effectId, effectConfig: cardsTable.effectConfig }).from(cardsTable);
  const usage = countStructuredEffectUsage(cards);
  const library = effectLibrary();
  response.json({ ...library, actions: library.actions.map((action) => ({ ...action, usageCount: usage.get(action.name) ?? 0 })) });
});

router.post("/mechanic-requests", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body =
    request.body && typeof request.body === "object"
      ? (request.body as Record<string, unknown>)
      : {};
  const originalCardText =
    typeof body.originalCardText === "string" ? body.originalCardText.trim() : "";
  const requestedBy = adminSessionUsername(request);
  if (!originalCardText || originalCardText.length > 2000 || !requestedBy) {
    response.status(400).json({ message: "효과 텍스트를 확인해 주세요." });
    return;
  }

  // Client analysis is UX-only. Re-run the current analyzer/library on server.
  const prepared = prepareMechanicRequest(
    originalCardText,
    requestedBy,
    randomUUID(),
  );
  if (prepared.kind === "supported") {
    response.status(409).json({
      message: "현재 Effect Library로 구현할 수 있습니다. 다시 분석한 뒤 Structured Effect를 사용해 주세요.",
      analysis: prepared.analysis,
    });
    return;
  }
  try {
    const [mechanicRequest] = await db
      .insert(mechanicRequestsTable)
      .values(prepared.values)
      .returning();
    response.status(201).json({ mechanicRequest });
  } catch (error) {
    if (!isPendingMechanicRequestConflict(error)) throw error;

    const [duplicate] = await db
      .select()
      .from(mechanicRequestsTable)
      .where(
        and(
          eq(mechanicRequestsTable.originalCardText, originalCardText),
          eq(mechanicRequestsTable.status, "PENDING"),
        ),
      )
      .limit(1);
    if (!duplicate) throw error;
    response.status(409).json({
      message: "같은 효과의 대기 중인 요청이 이미 있습니다.",
      mechanicRequest: duplicate,
    });
  }
});

router.get("/mechanic-requests", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const mechanicRequests = await db
    .select()
    .from(mechanicRequestsTable)
    .orderBy(asc(mechanicRequestsTable.createdAt));
  response.json({ mechanicRequests });
});

router.get("/mechanic-requests/:id", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  if (!id) {
    response.status(400).json({ message: "요청 ID가 올바르지 않습니다." });
    return;
  }
  const [mechanicRequest] = await db
    .select()
    .from(mechanicRequestsTable)
    .where(eq(mechanicRequestsTable.id, id))
    .limit(1);
  if (!mechanicRequest) {
    response.status(404).json({ message: "메커니즘 요청을 찾을 수 없습니다." });
    return;
  }
  response.json({ mechanicRequest });
});

router.post("/mechanic-requests/:id/reanalyze", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  if (!id) { response.status(400).json({ message: "요청 ID가 올바르지 않습니다." }); return; }
  const [mechanicRequest] = await db.select().from(mechanicRequestsTable).where(eq(mechanicRequestsTable.id, id)).limit(1);
  if (!mechanicRequest) { response.status(404).json({ message: "메커니즘 요청을 찾을 수 없습니다." }); return; }
  // The persisted source is intentionally the only input: this always rereads live registry data.
  response.json({ mechanicRequestId: id, validation: validateMechanicCompletion(mechanicRequest.originalCardText) });
});

router.post("/mechanic-requests/:id/replit-prompt", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  if (!id) {
    response.status(400).json({ message: "요청 ID가 올바르지 않습니다." });
    return;
  }
  const [mechanicRequest] = await db.select().from(mechanicRequestsTable)
    .where(eq(mechanicRequestsTable.id, id)).limit(1);
  if (!mechanicRequest) {
    response.status(404).json({ message: "메커니즘 요청을 찾을 수 없습니다." });
    return;
  }
  // Persisted text is the only input; all interpretation and library data are live.
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const cardName = typeof body.cardName === "string" && body.cardName.trim()
    ? body.cardName.trim().slice(0, 120) : undefined;
   const analysis = analyzeEffectText(mechanicRequest.originalCardText, { cardCatalog: await cardReferenceCatalog() });
  const promptDecision = prepareReplitAgentPrompt(mechanicRequest.originalCardText, analysis, effectLibrary(), cardName);
  if (promptDecision.kind === "supported") {
    response.status(409).json({ message: "이제 현재 Effect Library로 구현할 수 있습니다.", analysis });
    return;
  }
  response.json({ mechanicRequestId: mechanicRequest.id, analysis, prompt: promptDecision.prompt });
});

router.post("/mechanic-requests/replit-prompt", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const originalCardText = typeof body.originalCardText === "string"
    ? body.originalCardText.trim() : "";
  const cardName = typeof body.cardName === "string" && body.cardName.trim()
    ? body.cardName.trim().slice(0, 120) : undefined;
  if (!originalCardText || originalCardText.length > 2000) {
    response.status(400).json({ message: "효과 텍스트를 확인해 주세요." });
    return;
  }
  const requests = await db.select().from(mechanicRequestsTable)
    .where(eq(mechanicRequestsTable.originalCardText, originalCardText))
    .orderBy(asc(mechanicRequestsTable.createdAt));
  const mechanicRequest = requests.at(-1);
  if (!mechanicRequest) {
    response.status(404).json({ message: "먼저 메커니즘 요청을 만들어 주세요." });
    return;
  }
   const analysis = analyzeEffectText(mechanicRequest.originalCardText, { cardCatalog: await cardReferenceCatalog() });
  const promptDecision = prepareReplitAgentPrompt(mechanicRequest.originalCardText, analysis, effectLibrary(), cardName);
  if (promptDecision.kind === "supported") {
    response.status(409).json({ message: "이제 현재 Effect Library로 구현할 수 있습니다.", analysis });
    return;
  }
  response.json({ mechanicRequestId: mechanicRequest.id, analysis, prompt: promptDecision.prompt });
});

router.post("/login", (request, response) => {
  const configuredUsername = process.env["ADMIN_USERNAME"];
  const configuredPassword = process.env["ADMIN_PASSWORD"];
  const { username, password } = request.body as {
    username?: unknown;
    password?: unknown;
  };

  if (!configuredUsername || !configuredPassword || !configuredSecret()) {
    response
      .status(503)
      .json({ message: "관리자 인증 서버 설정이 완료되지 않았습니다." });
    return;
  }

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    !safeEqual(username.trim().toUpperCase(), configuredUsername.trim().toUpperCase()) ||
    !safeEqual(password, configuredPassword)
  ) {
    response.status(401).json({ message: "관리자 계정 정보가 올바르지 않습니다." });
    return;
  }

  const token = createSessionToken(configuredUsername);
  if (!token) {
    response
      .status(503)
      .json({ message: "관리자 인증 서버 설정이 완료되지 않았습니다." });
    return;
  }

  setSessionCookie(response, token);
  response.json({ authenticated: true });
});

router.get("/session", async (request, response) => {
  const user = request.authUser ?? await getAuthenticatedUser(request);
  if (!user || user.role !== "ADMIN") {
    response.json({ authenticated: false, user: null });
    return;
  }
  response.json({ authenticated: true, user });
});

router.post("/logout", (_request, response) => {
  clearSessionCookie(response);
  response.json({ authenticated: false });
});

router.post(
  "/cards/images/upload-url",
  async (request, response): Promise<void> => {
    if (!requireAdmin(request, response)) return;
    void cleanupAbandonedImages().catch((error) => {
      request.log.warn({ err: error }, "Failed to clean abandoned card images");
    });
    const body =
      request.body && typeof request.body === "object"
        ? (request.body as Record<string, unknown>)
        : {};
    const name = typeof body.name === "string" ? body.name : "";
    const contentType =
      typeof body.contentType === "string" ? body.contentType : "";
    const size = typeof body.size === "number" ? body.size : 0;
    const extension = name.toLowerCase().split(".").pop() ?? "";
    const validExtensions =
      CARD_IMAGE_TYPES[contentType as keyof typeof CARD_IMAGE_TYPES];
    if (
      !validExtensions ||
      !(validExtensions as readonly string[]).includes(extension) ||
      !Number.isInteger(size) ||
      size <= 0 ||
      size > MAX_CARD_IMAGE_SIZE
    ) {
      response.status(400).json({
        message: `PNG, JPG, JPEG, WEBP 파일만 업로드할 수 있으며 최대 크기는 ${Math.floor(MAX_CARD_IMAGE_SIZE / 1024 / 1024)}MB입니다.`,
      });
      return;
    }
    const upload = await cardImageStorage.createUpload(extension);
    response.json({
      ...upload,
      maxSize: MAX_CARD_IMAGE_SIZE,
      contentType,
    });
  },
);

router.post(
  "/cards/images/complete",
  async (request, response): Promise<void> => {
    if (!requireAdmin(request, response)) return;
    const body =
      request.body && typeof request.body === "object"
        ? (request.body as Record<string, unknown>)
        : {};
    const objectPath =
      typeof body.objectPath === "string" ? body.objectPath : "";
    const contentType =
      typeof body.contentType === "string" ? body.contentType : "";
    if (
      !objectPath.startsWith("/objects/uploads/card-images/") ||
      !(contentType in CARD_IMAGE_TYPES)
    ) {
      response.status(400).json({ message: "이미지 정보가 올바르지 않습니다." });
      return;
    }
    const valid = await cardImageStorage.verifyImage(
      objectPath,
      contentType,
      MAX_CARD_IMAGE_SIZE,
    );
    if (!valid) {
      await cardImageStorage.remove(objectPath);
      response.status(400).json({ message: "이미지 파일 형식을 확인할 수 없습니다." });
      return;
    }
    response.json({
      imageAssetId: objectPath,
      imageUrl: `/api/storage${objectPath}`,
      imageUploadToken: signImageAsset(
        objectPath,
        Date.now() + PENDING_IMAGE_TTL_MS,
      ),
    });
  },
);

router.post(
  "/cards/images/discard",
  async (request, response): Promise<void> => {
    if (!requireAdmin(request, response)) return;
    const body =
      request.body && typeof request.body === "object"
        ? (request.body as Record<string, unknown>)
        : {};
    const imageAssetId =
      typeof body.imageAssetId === "string" ? body.imageAssetId : "";
    const imageUploadToken =
      typeof body.imageUploadToken === "string" ? body.imageUploadToken : null;
    if (
      !imageAssetId.startsWith("/objects/uploads/card-images/") ||
      !validImageAssetToken(imageAssetId, imageUploadToken)
    ) {
      response.status(400).json({ message: "이미지 정보가 올바르지 않습니다." });
      return;
    }
    await removeImageIfUnreferenced(imageAssetId);
    response.status(204).end();
  },
);

router.post("/audio/upload-url", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const name = typeof body.name === "string" ? body.name : "";
  const contentType = typeof body.contentType === "string" ? body.contentType : "";
  const size = typeof body.size === "number" ? body.size : 0;
  const extension = name.toLowerCase().split(".").pop() ?? "";
  const validExtensions = AUDIO_TYPES[contentType as keyof typeof AUDIO_TYPES];
  if (!validExtensions || !validExtensions.some((item) => item === extension) ||
      !Number.isInteger(size) || size <= 0 || size > MAX_AUDIO_SIZE) {
    response.status(400).json({
      message: "MP3, OGG, WAV 오디오 파일만 업로드할 수 있으며 최대 크기는 20MB입니다.",
    });
    return;
  }
  const upload = await audioStorage.createUpload(extension);
  response.json({ ...upload, maxSize: MAX_AUDIO_SIZE, contentType });
});

function parseAudioMultipart(request: Request) {
  const contentType = request.headers["content-type"] ?? "";
  const boundaryMatch = contentType.match(/boundary="?([^";]+)"?/i);
  if (!boundaryMatch || !Buffer.isBuffer(request.body)) return null;
  const boundary = Buffer.from(`--${boundaryMatch[1]}`);
  const body = request.body as Buffer;
  const start = body.indexOf(boundary);
  if (start < 0) return null;
  const headerStart = start + boundary.length + 2;
  const headerEnd = body.indexOf(Buffer.from("\r\n\r\n"), headerStart);
  if (headerEnd < 0) return null;
  const headers = body.subarray(headerStart, headerEnd).toString("utf8");
  const disposition = headers.match(/content-disposition:[^\r\n]*name="file"[^\r\n]*filename="([^"]*)"/i);
  const partContentType = headers.match(/content-type:\s*([^\r\n]+)/i)?.[1]?.trim().toLowerCase();
  if (!disposition || !partContentType) return null;
  const fileStart = headerEnd + 4;
  const nextBoundary = body.indexOf(boundary, fileStart);
  if (nextBoundary < 0) return null;
  const fileEnd = nextBoundary - 2;
  return {
    fileName: disposition[1],
    contentType: partContentType,
    buffer: body.subarray(fileStart, fileEnd),
  };
}

router.post(
  "/audio/upload",
  express.raw({ type: "multipart/form-data", limit: `${MAX_AUDIO_SIZE + 1024 * 1024}b` }),
  async (request, response): Promise<void> => {
    if (!requireAdmin(request, response)) return;
    const audio = parseAudioMultipart(request);
    const extension = audio?.fileName.toLowerCase().split(".").pop() ?? "";
    const validExtensions = audio
      ? Object.entries(AUDIO_TYPES).find(([contentType]) => contentType === audio.contentType)?.[1]
      : undefined;
    if (
      !audio ||
      !validExtensions?.some((item) => item === extension) ||
      audio.buffer.length <= 0 ||
      audio.buffer.length > MAX_AUDIO_SIZE
    ) {
      response.status(400).json({ message: "MP3, OGG, WAV 오디오 파일만 업로드할 수 있으며 최대 크기는 20MB입니다." });
      return;
    }
    const objectPath = `/objects/uploads/audio/${randomUUID()}.${extension}`;
    await audioStorage.save(objectPath, audio.buffer, audio.contentType);
    response.json({
      audioAssetId: objectPath,
      audioUrl: `/api/storage${objectPath}`,
      audioFileName: audio.fileName,
      audioUploadToken: signAudioAsset(objectPath, Date.now() + PENDING_IMAGE_TTL_MS),
    });
  },
);

router.post("/audio/complete", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const objectPath = typeof body.objectPath === "string" ? body.objectPath : "";
  const contentType = typeof body.contentType === "string" ? body.contentType : "";
  const extensions = AUDIO_TYPES[contentType as keyof typeof AUDIO_TYPES];
  const extension = objectPath.toLowerCase().split(".").pop() ?? "";
  if (!objectPath.startsWith("/objects/uploads/audio/") ||
      !extensions || !extensions.some((item) => item === extension) ||
      !(await audioStorage.verifyAudio(objectPath, contentType, MAX_AUDIO_SIZE))) {
    if (objectPath.startsWith("/objects/uploads/audio/")) await audioStorage.remove(objectPath);
    response.status(400).json({ message: "오디오 파일 정보를 확인할 수 없습니다." });
    return;
  }
  response.json({
    audioAssetId: objectPath,
    audioUrl: `/api/storage${objectPath}`,
    audioUploadToken: signAudioAsset(objectPath, Date.now() + PENDING_IMAGE_TTL_MS),
  });
});

router.post("/audio/discard", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const audioAssetId = typeof body.audioAssetId === "string" ? body.audioAssetId : "";
  const audioUploadToken = typeof body.audioUploadToken === "string"
    ? body.audioUploadToken : null;
  if (!audioAssetId.startsWith("/objects/uploads/audio/") ||
      !validAudioAssetToken(audioAssetId, audioUploadToken)) {
    response.status(400).json({ message: "오디오 정보가 올바르지 않습니다." });
    return;
  }
  await removeAudioIfUnreferenced(audioAssetId);
  response.status(204).end();
});

function isGameMediaType(value: unknown): value is (typeof GAME_MEDIA_TYPES)[number] {
  return typeof value === "string" && GAME_MEDIA_TYPES.includes(value as (typeof GAME_MEDIA_TYPES)[number]);
}

function isCardFrameType(value: unknown): value is (typeof CARD_TYPES)[number] {
  return typeof value === "string" && CARD_TYPES.includes(value as (typeof CARD_TYPES)[number]);
}

function isCardFrameRarity(value: unknown): value is (typeof CARD_RARITIES)[number] {
  return typeof value === "string" && CARD_RARITIES.includes(value as (typeof CARD_RARITIES)[number]);
}

function frameNumber(value: unknown, fallback: number, min: number, max: number) {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

router.get("/card-frames", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const frames = await db.select().from(cardFrameDefinitionsTable)
    .orderBy(asc(cardFrameDefinitionsTable.cardType), asc(cardFrameDefinitionsTable.rarity));
  response.json({ frames, cardTypes: CARD_TYPES, rarities: CARD_RARITIES });
});

router.put("/card-frames/:cardType/:rarity", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const { cardType, rarity } = request.params;
  if (!isCardFrameType(cardType) || !isCardFrameRarity(rarity) || !allowedCardRarities(cardType).includes(rarity)) {
    response.status(400).json({ message: "카드 종류 또는 희귀도가 올바르지 않습니다." });
    return;
  }

  const existing = (await db.select().from(cardFrameDefinitionsTable)
    .where(and(
      eq(cardFrameDefinitionsTable.cardType, cardType),
      eq(cardFrameDefinitionsTable.rarity, rarity),
    ))
    .limit(1))[0];
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown>
    : {};
  const frameAssetId = body.frameAssetId === null || body.frameAssetId === undefined || body.frameAssetId === ""
    ? null
    : typeof body.frameAssetId === "string" ? body.frameAssetId : "";
  const frameUrl = frameAssetId
    ? typeof body.frameUrl === "string" ? body.frameUrl : ""
    : null;
  const frameUploadToken = typeof body.frameUploadToken === "string"
    ? body.frameUploadToken
    : null;
  const enabled = body.enabled === undefined ? existing?.enabled ?? true : body.enabled;
  const frameScale = frameNumber(body.frameScale, existing?.frameScale ?? 1.1, CARD_FRAME_SCALE_RANGE.min, CARD_FRAME_SCALE_RANGE.max);
  const frameOffsetX = frameNumber(body.frameOffsetX, existing?.frameOffsetX ?? 0, CARD_FRAME_OFFSET_RANGE.min, CARD_FRAME_OFFSET_RANGE.max);
  const frameOffsetY = frameNumber(body.frameOffsetY, existing?.frameOffsetY ?? 0, CARD_FRAME_OFFSET_RANGE.min, CARD_FRAME_OFFSET_RANGE.max);
  const isExistingAsset = Boolean(frameAssetId && frameAssetId === existing?.frameAssetId);

  if (
    (frameAssetId && (
      !frameAssetId.startsWith("/objects/uploads/card-images/") ||
      frameUrl !== imageUrlFor(frameAssetId) ||
      (!isExistingAsset && !(await validNewImageAsset(frameAssetId, frameUploadToken)))
    )) ||
    typeof enabled !== "boolean"
  ) {
    response.status(400).json({ message: "프레임 이미지 또는 설정값이 올바르지 않습니다." });
    return;
  }

  const [frame] = await db.insert(cardFrameDefinitionsTable)
    .values({
      id: existing?.id ?? randomUUID(),
      cardType,
      rarity,
      frameAssetId,
      frameUrl,
      enabled,
      frameScale,
      frameOffsetX,
      frameOffsetY,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [cardFrameDefinitionsTable.cardType, cardFrameDefinitionsTable.rarity],
      set: {
        frameAssetId,
        frameUrl,
        enabled,
        frameScale,
        frameOffsetX,
        frameOffsetY,
        updatedAt: new Date(),
      },
    })
    .returning();

  if (existing?.frameAssetId && existing.frameAssetId !== frameAssetId) {
    await removeImageIfUnreferenced(existing.frameAssetId);
  }
  response.json({ frame });
});

router.delete("/card-frames/:cardType/:rarity", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const { cardType, rarity } = request.params;
  if (!isCardFrameType(cardType) || !isCardFrameRarity(rarity)) {
    response.status(400).json({ message: "카드 종류 또는 희귀도가 올바르지 않습니다." });
    return;
  }
  const existing = (await db.select().from(cardFrameDefinitionsTable)
    .where(and(
      eq(cardFrameDefinitionsTable.cardType, cardType),
      eq(cardFrameDefinitionsTable.rarity, rarity),
    ))
    .limit(1))[0];
  if (!existing) {
    response.status(204).end();
    return;
  }
  await db.delete(cardFrameDefinitionsTable).where(eq(cardFrameDefinitionsTable.id, existing.id));
  if (existing.frameAssetId) await removeImageIfUnreferenced(existing.frameAssetId);
  response.status(204).end();
});

function gameMediaConfig(mediaType: (typeof GAME_MEDIA_TYPES)[number]) {
  return (mediaType === "BACKGROUND" || (mediaType === "HOME_MENU_ART" || mediaType === "OBSERVER_ART"))
    ? {
        prefix: "/objects/uploads/game-backgrounds/",
        storage: backgroundImageStorage,
        types: GAME_BACKGROUND_TYPES,
        maxSize: (mediaType === "HOME_MENU_ART" || mediaType === "OBSERVER_ART") ? 10 * 1024 * 1024 : MAX_CARD_IMAGE_SIZE,
      }
    : mediaType === "BGM" || mediaType === 'VICTORY_BGM' || mediaType === 'DEFEAT_BGM'
      ? {
          prefix: "/objects/uploads/game-bgm/",
          storage: gameBgmStorage,
          types: GAME_BGM_TYPES,
          maxSize: MAX_AUDIO_SIZE,
        }
      : {
          prefix: "/objects/uploads/game-attack/",
          storage: gameAttackStorage,
          types: GAME_BGM_TYPES,
          maxSize: MAX_AUDIO_SIZE,
        };
}

function gameMediaExtensions(
  mediaType: (typeof GAME_MEDIA_TYPES)[number],
  contentType: string,
) {
  if((mediaType === "HOME_MENU_ART" || mediaType === "OBSERVER_ART") && !["image/png","image/webp"].includes(contentType)) return undefined;
  return (mediaType === "BACKGROUND" || (mediaType === "HOME_MENU_ART" || mediaType === "OBSERVER_ART"))
    ? GAME_BACKGROUND_TYPES[contentType as keyof typeof GAME_BACKGROUND_TYPES]
    : GAME_BGM_TYPES[contentType as keyof typeof GAME_BGM_TYPES];
}

router.get("/game-media", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const media = await db.select().from(gameMediaTable).orderBy(desc(gameMediaTable.createdAt));
  response.json({ media });
});

router.post("/game-media/uploads/request-url", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const mediaType = body.mediaType;
  const name = typeof body.name === "string" ? body.name : "";
  const contentType = typeof body.contentType === "string" ? body.contentType : "";
  const size = typeof body.size === "number" ? body.size : 0;
  if (!isGameMediaType(mediaType)) {
    response.status(400).json({ message: "미디어 종류가 올바르지 않습니다." });
    return;
  }
  const config = gameMediaConfig(mediaType);
  const extension = name.toLowerCase().split(".").pop() ?? "";
  const validExtensions = gameMediaExtensions(mediaType, contentType);
  if (!validExtensions || !validExtensions.some((item) => item === extension) ||
      !Number.isInteger(size) || size <= 0 || size > config.maxSize) {
    response.status(400).json({
      message: (mediaType === "BACKGROUND" || (mediaType === "HOME_MENU_ART" || mediaType === "OBSERVER_ART"))
        ? `${(mediaType === "HOME_MENU_ART" || mediaType === "OBSERVER_ART") ? "PNG, WEBP" : "PNG, JPG, JPEG, WEBP"} 파일만 업로드할 수 있으며 최대 크기는 ${Math.floor(config.maxSize / 1024 / 1024)}MB입니다.`
        : "MP3, OGG, WAV 오디오 파일만 업로드할 수 있으며 최대 크기는 20MB입니다.",
    });
    return;
  }
  const upload = await config.storage.createUpload(extension);
  response.json({ ...upload, mediaType, maxSize: config.maxSize, contentType });
});

router.post("/game-media/uploads/complete", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const mediaType = body.mediaType;
  const objectPath = typeof body.objectPath === "string" ? body.objectPath : "";
  const contentType = typeof body.contentType === "string" ? body.contentType : "";
  if (!isGameMediaType(mediaType)) {
    response.status(400).json({ message: "미디어 종류가 올바르지 않습니다." });
    return;
  }
  const config = gameMediaConfig(mediaType);
  const extension = objectPath.toLowerCase().split(".").pop() ?? "";
  const validExtensions = gameMediaExtensions(mediaType, contentType);
  const validPath = objectPath.startsWith(config.prefix);
  const valid = (mediaType === "BACKGROUND" || (mediaType === "HOME_MENU_ART" || mediaType === "OBSERVER_ART"))
    ? validPath && Boolean(validExtensions?.some((item) => item === extension)) &&
      await backgroundImageStorage.verifyImage(objectPath, contentType, config.maxSize)
    : validPath && Boolean(validExtensions?.some((item) => item === extension)) &&
      await gameBgmStorage.verifyAudio(objectPath, contentType, config.maxSize);
  if (!valid) {
    if (validPath) await config.storage.remove(objectPath);
    response.status(400).json({ message: "업로드한 파일 정보를 확인할 수 없습니다." });
    return;
  }
  const uploadToken = signGameMediaAsset(mediaType, objectPath, Date.now() + PENDING_IMAGE_TTL_MS);
  response.json({
    mediaType,
    assetId: objectPath,
    assetUrl: `/api/storage${objectPath}`,
    uploadToken,
  });
});

router.post("/game-media/uploads/discard", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const mediaType = body.mediaType;
  const assetId = typeof body.assetId === "string" ? body.assetId : "";
  const uploadToken = typeof body.uploadToken === "string" ? body.uploadToken : null;
  if (!isGameMediaType(mediaType) || !validGameMediaAssetToken(mediaType, assetId, uploadToken)) {
    response.status(400).json({ message: "업로드 파일 정보가 올바르지 않습니다." });
    return;
  }
  const config = gameMediaConfig(mediaType);
  if (assetId.startsWith(config.prefix)) await config.storage.remove(assetId);
  response.status(204).end();
});

router.post("/game-media", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  const mediaType = body.mediaType;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const assetId = typeof body.assetId === "string" ? body.assetId : "";
  const assetUrl = typeof body.assetUrl === "string" ? body.assetUrl : "";
  const fileName = typeof body.fileName === "string" ? body.fileName : "";
  const contentType = typeof body.contentType === "string" ? body.contentType : "";
  const uploadToken = typeof body.uploadToken === "string" ? body.uploadToken : null;
  const width = typeof body.width === "number" ? body.width : null;
  const height = typeof body.height === "number" ? body.height : null;
  const volume = typeof body.volume === "number" ? body.volume : 100;
  const gameEnabled = body.gameEnabled === undefined
    ? body.enabled === undefined ? true : body.enabled
    : body.gameEnabled;
  const titleEnabled = body.titleEnabled === undefined
    ? body.mainEnabled === undefined ? false : body.mainEnabled
    : body.titleEnabled;
  const validDimensions = (mediaType !== "BACKGROUND" && mediaType !== "HOME_MENU_ART" && mediaType !== "OBSERVER_ART") ||
    (width !== null && height !== null &&
      Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0);
  if (!isGameMediaType(mediaType) || !name || name.length > 120 ||
      !assetUrl || !fileName || !contentType || !validGameMediaAssetToken(mediaType, assetId, uploadToken) ||
      !validDimensions ||
       (mediaType !== "BACKGROUND" && (!Number.isInteger(volume) || volume < 0 || volume > 100)) ||
       typeof gameEnabled !== "boolean" ||
       typeof titleEnabled !== "boolean" ||
       (titleEnabled && mediaType !== "BACKGROUND" && mediaType !== "BGM")) {
    response.status(400).json({ message: "게임 미디어 정보가 올바르지 않습니다." });
    return;
  }
  const config = gameMediaConfig(mediaType);
  if (!assetId.startsWith(config.prefix) || assetUrl !== `/api/storage${assetId}`) {
    response.status(400).json({ message: "저장된 파일 경로가 올바르지 않습니다." });
    return;
  }
  const [media] = await db.transaction(async (tx) => {
    if (gameEnabled && (mediaType === 'VICTORY_BGM' || mediaType === 'DEFEAT_BGM')) {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'result-music:' + mediaType}))`);
      await tx.update(gameMediaTable).set({ gameEnabled: false, enabled: false, updatedAt: new Date() }).where(eq(gameMediaTable.mediaType, mediaType));
    }
    if (titleEnabled) {
      await tx.update(gameMediaTable)
        .set({ titleEnabled: false, mainEnabled: false, updatedAt: new Date() })
        .where(and(
          eq(gameMediaTable.mediaType, mediaType),
          eq(gameMediaTable.titleEnabled, true),
        ));
    }
    return tx.insert(gameMediaTable).values({
      id: randomUUID(),
      mediaType,
      name,
      assetId,
      assetUrl,
      fileName,
      contentType,
      width: (mediaType === "BACKGROUND" || (mediaType === "HOME_MENU_ART" || mediaType === "OBSERVER_ART")) ? width as number : null,
      height: (mediaType === "BACKGROUND" || (mediaType === "HOME_MENU_ART" || mediaType === "OBSERVER_ART")) ? height as number : null,
      volume: mediaType !== "BACKGROUND" ? volume as number : 100,
      gameEnabled:(mediaType==="HOME_MENU_ART"||mediaType==="OBSERVER_ART")?false:gameEnabled,
      titleEnabled: mediaType === "BACKGROUND" || mediaType === "BGM" ? titleEnabled : false,
      enabled:(mediaType==="HOME_MENU_ART"||mediaType==="OBSERVER_ART")?false:gameEnabled,
      mainEnabled: mediaType === "BACKGROUND" || mediaType === "BGM" ? titleEnabled : false,
    }).returning();
  });
  response.status(201).json({ media });
});

router.patch("/game-media/:id", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = request.params.id;
  const [existing] = await db.select().from(gameMediaTable).where(eq(gameMediaTable.id, id)).limit(1);
  if (!existing) {
    response.status(404).json({ message: "게임 미디어를 찾을 수 없습니다." });
    return;
  }
  if(existing.mediaType==="HOME_MENU_LAYOUT"||existing.mediaType==="OBSERVER_CONFIG"){response.status(400).json({message:"해당 이미지·관찰자 관리 화면에서 수정하세요."});return;}
  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown> : {};
  if (body.startSeconds !== undefined && (!validAudioStartSeconds(body.startSeconds) || ['BACKGROUND','HOME_MENU_ART','OBSERVER_ART'].includes(existing.mediaType))) {
    response.status(400).json({message:'재생 시작 지점은 0~86400초 사이의 숫자로 입력하세요.'});return;
  }
  const name = body.name === undefined ? existing.name : typeof body.name === "string" ? body.name.trim() : "";
  const gameEnabled = body.gameEnabled === undefined
    ? body.enabled === undefined ? existing.gameEnabled : body.enabled
    : body.gameEnabled;
  const volume = typeof body.volume === "number" ? body.volume : existing.volume;
  const titleEnabled = body.titleEnabled === undefined
    ? body.mainEnabled === undefined ? existing.titleEnabled : body.mainEnabled
    : body.titleEnabled;
  if (!name || name.length > 120 || typeof gameEnabled !== "boolean" ||
      !Number.isInteger(volume) || volume < 0 || volume > 100 ||
      typeof titleEnabled !== "boolean" ||
      (titleEnabled && existing.mediaType !== "BACKGROUND" && existing.mediaType !== "BGM")) {
    response.status(400).json({ message: "게임 미디어 설정이 올바르지 않습니다." });
    return;
  }
  const [media] = await db.transaction(async (tx) => {
    if (gameEnabled && (existing.mediaType === 'VICTORY_BGM' || existing.mediaType === 'DEFEAT_BGM')) {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'result-music:' + existing.mediaType}))`);
      await tx.update(gameMediaTable).set({ gameEnabled: false, enabled: false, updatedAt: new Date() }).where(eq(gameMediaTable.mediaType, existing.mediaType));
    }
    if (titleEnabled) {
      await tx.update(gameMediaTable)
        .set({ titleEnabled: false, mainEnabled: false, updatedAt: new Date() })
        .where(and(
          eq(gameMediaTable.mediaType, existing.mediaType),
          eq(gameMediaTable.titleEnabled, true),
        ));
    }
    return tx.update(gameMediaTable).set({
      name,
      gameEnabled:(existing.mediaType==="HOME_MENU_ART"||existing.mediaType==="OBSERVER_ART")?false:gameEnabled,
      titleEnabled,
      enabled:(existing.mediaType==="HOME_MENU_ART"||existing.mediaType==="OBSERVER_ART")?false:gameEnabled,
      volume: existing.mediaType !== "BACKGROUND" ? volume : existing.volume,
      ...(body.startSeconds !== undefined ? {assetUrl:withAudioStart(`/api/storage${existing.assetId}`,body.startSeconds as number)} : {}),
      mainEnabled: titleEnabled,
      updatedAt: new Date(),
    }).where(eq(gameMediaTable.id, id)).returning();
  });
  response.json({ media });
});

router.delete("/game-media/:id", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = request.params.id;
  const [existing] = await db.select().from(gameMediaTable).where(eq(gameMediaTable.id, id)).limit(1);
  if (!existing) {
    response.status(404).json({ message: "게임 미디어를 찾을 수 없습니다." });
    return;
  }
  if(existing.mediaType==='HOME_MENU_LAYOUT'||existing.mediaType==='OBSERVER_CONFIG'){response.status(400).json({message:'해당 이미지·관찰자 관리 화면에서 등록 해제하세요.'});return;}
  if(existing.mediaType==='OBSERVER_ART'){try{await removeObserverImage(id);response.status(204).end();}catch(e){response.status(409).json({message:e instanceof Error?e.message:'이미지 삭제 실패'});}return;}
  if(existing.mediaType==='HOME_MENU_ART'){
    try{await removeHomeMenuImage(id);response.status(204).end();}catch(e){response.status(409).json({message:e instanceof Error?e.message:'이미지를 삭제하지 못했습니다.'});}return;
  }
  if(existing.mediaType==='BGM'){
    const [champions,skins]=await Promise.all([db.select({lines:championsTable.presentationLines}).from(championsTable),db.select({assets:cosmeticItemsTable.imageAssets}).from(cosmeticItemsTable).where(eq(cosmeticItemsTable.type,'CHAMPION_SKIN'))]);
    if([...champions.map(c=>c.lines?.BATTLE_SPRITE),...skins.map(s=>s.assets.__battle)].some(raw=>Object.values(parseBattleSprite(raw)?.finishers??{}).some(entry=>entry.music?.assetUrl && audioFileUrl(entry.music.assetUrl)===audioFileUrl(existing.assetUrl)))){response.status(409).json({message:'피니셔 선택지에서 사용하는 음악입니다. 스프라이트 관리에서 연결을 해제한 후 삭제하세요.'});return;}
  }
  await db.delete(gameMediaTable).where(eq(gameMediaTable.id, id));
  const config = gameMediaConfig(existing.mediaType as (typeof GAME_MEDIA_TYPES)[number]);
  await config.storage.remove(existing.assetId);
  response.status(204).end();
});

router.get("/cards", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;

  const search = firstParam(request.query.search)?.trim();
  const cardType = firstParam(request.query.cardType);
  const rarity = firstParam(request.query.rarity);
  const status = firstParam(request.query.status);
  const tokenKind = firstParam(request.query.tokenKind);
  const filters = [];

  if (search) filters.push(ilike(cardsTable.name, `%${search}%`));
  if (CARD_TYPES.includes(cardType as (typeof CARD_TYPES)[number])) {
    filters.push(eq(cardsTable.cardType, cardType as string));
  }
  if (CARD_RARITIES.includes(rarity as (typeof CARD_RARITIES)[number])) {
    filters.push(eq(cardsTable.rarity, rarity as string));
  }
  if (CARD_STATUSES.includes(status as (typeof CARD_STATUSES)[number])) {
    filters.push(eq(cardsTable.status, status as string));
  }
  if (tokenKind === "TOKEN") {
    filters.push(eq(cardsTable.isToken, true));
  } else if (tokenKind === "CHAMPION_TOKEN") {
    filters.push(eq(cardsTable.isChampionToken, true));
  } else if (tokenKind === "STANDARD") {
    filters.push(eq(cardsTable.isToken, false));
  }

  const cards = await db
    .select()
    .from(cardsTable)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(asc(cardsTable.name));

  response.json({ cards });
});

router.get("/cards/effect-audit", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  try {
    const cards = await db.select().from(cardsTable);
    const catalog = await cardReferenceCatalog();
    const tags = await availableCardTags();
    const results = auditCardCatalog(cards.map(card => ({
      ...card, createdAt: card.createdAt.toISOString(), updatedAt: card.updatedAt.toISOString(),
    })) as import('@workspace/game-engine').PublishedCardRecord[],
      text => analyzeForContext(text, undefined, catalog, tags));
    response.json({ results });
  } catch (error) {
    request.log.error({ error }, "Card effect audit failed");
    response.status(500).json({ message: "카드 효과 점검을 완료하지 못했습니다." });
  }
});

router.get("/cards/:id/test", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  if (!id) {
    response.status(400).json({ message: "카드 ID가 올바르지 않습니다." });
    return;
  }
  const [card] = await db.select().from(cardsTable).where(eq(cardsTable.id, id)).limit(1);
  if (!card || !["WRESTLER", "TECHNIQUE"].includes(card.cardType)) {
    response.status(404).json({ message: "테스트할 수 있는 카드를 찾을 수 없습니다." });
    return;
  }
  const allCards = await db.select().from(cardsTable);
  const requiredIds = new Set([card.id]);
  expandNamedCardReferences(allCards, requiredIds, { includeDisabledForAdminTest: true });
  // These entrance effects need real catalog targets in their isolated admin test.
  if (["오젠", "도금구슬마스터"].includes(card.name.replace(/\s+/gu, ""))) {
    for (const candidate of allCards) if (candidate.status === "PUBLISHED") requiredIds.add(candidate.id);
  }
  // Admin-only, in-memory tests need the real random/tag pool as well as named dependencies.
  response.json({ card, relatedCards: allCards.filter((candidate) => candidate.id !== card.id && (candidate.status !== 'DISABLED' || requiredIds.has(candidate.id))) });
});

router.post("/cards", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;

  const input = parseCardInput(request.body);
  if (!input) {
    response.status(400).json({ message: "카드 입력값을 확인해 주세요." });
    return;
  }
  if (
    input.imageAssetId &&
    !(await validNewImageAsset(input.imageAssetId, input.imageUploadToken))
  ) {
    response.status(400).json({ message: "검증된 이미지 업로드 정보가 필요합니다." });
    return;
  }
  if (
    input.entranceAudioAssetId &&
    !(await validNewAudioAsset(input.entranceAudioAssetId, input.entranceAudioUploadToken))
  ) {
    response.status(400).json({ message: "검증된 등장 음악 업로드 정보가 필요합니다." });
    return;
  }
  const {
    imageUploadToken: _imageUploadToken,
    entranceAudioUploadToken: _entranceAudioUploadToken,
    ...cardValues
  } = input;

  const [card] = await db
    .insert(cardsTable)
    .values({
      id: randomUUID(),
      ...cardValues,
      status: "DISABLED",
      version: 1,
    })
    .returning();

  response.status(201).json({ card });
});

router.patch('/cards/:id/image',createAdminCardImageSave({
  authorize:requireAdmin,
  read:async(id)=>(await db.select().from(cardsTable).where(eq(cardsTable.id,id)).limit(1))[0],
  verify:validNewImageAsset,
  imageUrl:imageUrlFor,
  update:async(id,version,values)=>(await db.update(cardsTable).set({...values,version:sql`${cardsTable.version} + 1`,updatedAt:new Date()}).where(and(eq(cardsTable.id,id),eq(cardsTable.version,version))).returning())[0],
  cleanup:async(assetId)=>{try{await removeImageIfUnreferenced(assetId);}catch(error){logger.warn({err:error},'카드 이미지 저장 후 이전 파일을 정리하지 못했습니다.');}},
}));

router.patch("/cards/:id", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;

  // 이름만 바꾸는 요청이 나머지 능력치·그림·효과를 기본값으로 덮지 않게 한다.
  const body = request.body;
  if (body && typeof body === 'object' && !Array.isArray(body) && Object.hasOwn(body,'name') && Object.keys(body).every(key => key === 'name' || key === 'version')) {
    const id = firstParam(request.params.id), name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!id || !name || name.length > 120 || !Number.isInteger(body.version) || body.version < 1) {
      response.status(400).json({message:'카드 이름과 현재 버전을 확인해 주세요.'}); return;
    }
    const [card] = await db.update(cardsTable).set({name,version:sql`${cardsTable.version} + 1`,updatedAt:new Date()}).where(and(eq(cardsTable.id,id),eq(cardsTable.version,body.version))).returning();
    if (!card) { response.status(409).json({message:'카드가 변경되었어요. 최신 정보를 다시 불러와 주세요.'}); return; }
    response.json({card}); return;
  }

  const input = parseCardInput(request.body);
  const id = firstParam(request.params.id);
  if (!id || !input) {
    response.status(400).json({ message: "카드 입력값을 확인해 주세요." });
    return;
  }

  const [existing] = await db
    .select()
    .from(cardsTable)
    .where(eq(cardsTable.id, id))
    .limit(1);
  if (!existing) {
    response.status(404).json({ message: "카드를 찾을 수 없습니다." });
    return;
  }
  // 글 자동 저장은 그림을 전송하지 않는다. 생략을 이미지 제거로 해석하면
  // 업로드 직후 도착한 글 저장이 새 그림을 지워 버린다. 명시한 null만 제거한다.
  if (!Object.hasOwn(request.body, 'imageAssetId')) {
    input.imageAssetId = existing.imageAssetId;
    input.imageUrl = existing.imageUrl;
  }
  if (
    input.imageAssetId &&
    input.imageAssetId !== existing.imageAssetId &&
    !(await validNewImageAsset(input.imageAssetId, input.imageUploadToken))
  ) {
    response.status(400).json({ message: "검증된 이미지 업로드 정보가 필요합니다." });
    return;
  }
  if (
    input.entranceAudioAssetId &&
    input.entranceAudioAssetId !== existing.entranceAudioAssetId &&
    !(await validNewAudioAsset(input.entranceAudioAssetId, input.entranceAudioUploadToken))
  ) {
    response.status(400).json({ message: "검증된 등장 음악 업로드 정보가 필요합니다." });
    return;
  }
  const {
    imageUploadToken: _imageUploadToken,
    entranceAudioUploadToken: _entranceAudioUploadToken,
    imageAssetId: _imageAssetId,
    imageUrl: _imageUrl,
    ...cardValues
  } = input;

  const [card] = await db
    .update(cardsTable)
    .set({
      ...cardValues,
      ...(Object.hasOwn(request.body, 'imageAssetId') ? {imageAssetId:input.imageAssetId,imageUrl:input.imageUrl} : {}),
      ...(createAwakeningCards().find(definition => definition.id === id) ? {
        cardType: 'WRESTLER', rarity: 'CHAMPION', isToken: true, isChampionToken: true, isStarterGrant: false,
        effectConfig: { ...cardValues.effectConfig, ...createAwakeningCards().find(definition => definition.id === id)!.effectConfig },
      } : {}),
      version: sql`${cardsTable.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(cardsTable.id, id))
    .returning();

  if (existing.imageAssetId && existing.imageAssetId !== input.imageAssetId) {
    await removeImageIfUnreferenced(existing.imageAssetId);
  }
  if (
    existing.entranceAudioAssetId &&
    existing.entranceAudioAssetId !== input.entranceAudioAssetId
  ) {
    await removeAudioIfUnreferenced(existing.entranceAudioAssetId);
  }

  response.json({ card });
});

router.patch("/cards/:id/effects", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  if (process.env["NODE_ENV"] !== "development") {
    response.status(403).json({ message: "효과 전용 저장은 Development에서만 사용할 수 있습니다." });
    return;
  }

  const body = request.body && typeof request.body === "object"
    ? request.body as Record<string, unknown>
    : {};
  const id = firstParam(request.params.id);
  const rawVersion = body["version"];
  const expectedVersion = typeof rawVersion === "number" && Number.isInteger(rawVersion)
    ? rawVersion
    : typeof rawVersion === "string" && rawVersion.trim() && Number.isInteger(Number(rawVersion))
      ? Number(rawVersion)
      : null;
  const effectId = body["effectId"];
  const effectConfig = body["effectConfig"];
  if (
    !id ||
    expectedVersion === null ||
    (effectId !== null && typeof effectId !== "string") ||
    !effectConfig ||
    typeof effectConfig !== "object" ||
    Array.isArray(effectConfig)
  ) {
    response.status(400).json({ message: "카드 버전과 효과 입력값을 확인해 주세요." });
    return;
  }

  const referenceErrors = await validatePublishedEffectReferences(effectConfig, id);
  if (referenceErrors.length) {
    response.status(422).json({ message: "공개된 참조 카드만 효과에 사용할 수 있습니다.", errors: referenceErrors });
    return;
  }
  const result = await saveCardEffectFields({ id, expectedVersion, effectId, effectConfig });
  if (!result.ok) {
    response.status(result.status).json({ message: result.message });
    return;
  }
  response.json({ card: result.record });
});

router.delete("/cards/:id", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  if (!id) { response.status(400).json({ message: "카드 ID가 올바르지 않습니다." }); return; }
  if (Object.values(AWAKENING_CARD_IDS).some(cardId => cardId === id)) {
    response.status(409).json({ message: '위기 각성 연쇄 소환에 필요한 전용 선수는 삭제할 수 없습니다. 이름과 이미지는 카드 관리에서 변경할 수 있습니다.' });
    return;
  }
  const [existing] = await db.select().from(cardsTable).where(eq(cardsTable.id, id)).limit(1);
  if (!existing) { response.status(404).json({ message: "카드를 찾을 수 없습니다." }); return; }
  const dependents = await publishedCardDependents(id);
  if (dependents.length) {
    response.status(422).json({
      message: "공개 카드가 참조 중인 카드는 삭제할 수 없습니다.",
      dependents,
    });
    return;
  }
  const [deleted] = await db.delete(cardsTable).where(eq(cardsTable.id, id)).returning();
  if (!deleted) { response.status(404).json({ message: "카드를 찾을 수 없습니다." }); return; }
  if (existing.imageAssetId) await removeImageIfUnreferenced(existing.imageAssetId);
  if (existing.entranceAudioAssetId) await removeAudioIfUnreferenced(existing.entranceAudioAssetId);
  await removeLineVoices("CARD", id);
  response.status(204).end();
});

router.post("/cards/:id/apply-mechanic-request", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;
  const id = firstParam(request.params.id);
  const mechanicRequestId = request.body && typeof request.body === "object"
    ? (request.body as Record<string, unknown>).mechanicRequestId : null;
  if (!id || typeof mechanicRequestId !== "string") {
    response.status(400).json({ message: "카드와 메커니즘 요청 정보가 필요합니다." }); return;
  }
  try {
    const result = await db.transaction(async (tx) => {
      const [card] = await tx.select().from(cardsTable).where(eq(cardsTable.id, id)).limit(1);
      if (!card) throw new Error("CARD_NOT_FOUND");
      const [mechanicRequest] = await tx.select().from(mechanicRequestsTable).where(eq(mechanicRequestsTable.id, mechanicRequestId)).limit(1);
      if (!mechanicRequest) throw new Error("REQUEST_NOT_FOUND");
      const validation = validateMechanicCompletion(mechanicRequest.originalCardText);
      const decision = prepareCompletionApply(card, mechanicRequest.originalCardText, validation);
      if (!decision.ok) throw new Error(decision.reason);
      const {effects: _oldEffects, scripts: _oldScripts, ...keywordSettings} = card.effectConfig;
      const effectConfig = {...keywordSettings,...decision.values.effectConfig};
      const keywords = [...new Set([...card.keywords, ...validation.analysis.keywords])];
      if (!validCountdownCardSettings(card.cardType,keywords,effectConfig)) throw new Error('REVALIDATION_FAILED');
      const [updatedCard] = await tx.update(cardsTable).set({
        text: decision.values.text,
        effectId: decision.values.effectId,
        effectConfig,
        keywords,
        version: sql`${cardsTable.version} + 1`,
        updatedAt: new Date(),
      }).where(eq(cardsTable.id, id)).returning();
      const [updatedRequest] = await tx.update(mechanicRequestsTable).set({
        status: decision.values.status,
        resolvedEffectIds: decision.values.resolvedEffectIds,
        resolvedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(mechanicRequestsTable.id, mechanicRequestId)).returning();
      return { card: updatedCard, mechanicRequest: updatedRequest };
    });
    response.json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = {
      CARD_NOT_FOUND: "카드를 찾을 수 없습니다.", CARD_NOT_DRAFT: "DRAFT 카드에만 효과를 적용할 수 있습니다.",
      REQUEST_NOT_FOUND: "메커니즘 요청을 찾을 수 없습니다.", REVALIDATION_FAILED: "최신 검증을 통과하지 못해 효과를 적용하지 않았습니다.",
      SOURCE_TEXT_CHANGED: "카드 효과 문장이 요청 당시와 달라 최신 요청을 다시 분석해 주세요.",
    };
    if (messages[code]) { response.status(code === "CARD_NOT_FOUND" || code === "REQUEST_NOT_FOUND" ? 404 : 422).json({ message: messages[code] }); return; }
    throw error;
  }
});

router.post("/cards/:id/duplicate", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;

  const id = firstParam(request.params.id);
  if (!id) {
    response.status(400).json({ message: "카드 ID가 올바르지 않습니다." });
    return;
  }

  const [source] = await db
    .select()
    .from(cardsTable)
    .where(eq(cardsTable.id, id))
    .limit(1);
  if (!source) {
    response.status(404).json({ message: "카드를 찾을 수 없습니다." });
    return;
  }

  const [card] = await db
    .insert(cardsTable)
    .values({
      ...source,
      id: randomUUID(),
      name: `${source.name} Copy`,
      status: "DISABLED",
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning();

  response.status(201).json({ card });
});

router.post("/cards/:id/status", async (request, response): Promise<void> => {
  if (!requireAdmin(request, response)) return;

  const id = firstParam(request.params.id);
  const status =
    request.body && typeof request.body === "object"
      ? (request.body as Record<string, unknown>).status
      : null;
  if (
    !id ||
    !CARD_STATUSES.includes(status as (typeof CARD_STATUSES)[number])
  ) {
    response.status(400).json({ message: "카드 상태가 올바르지 않습니다." });
    return;
  }

  const [existing] = await db
    .select()
    .from(cardsTable)
    .where(eq(cardsTable.id, id))
    .limit(1);
  if (!existing) {
    response.status(404).json({ message: "카드를 찾을 수 없습니다." });
    return;
  }
  if (status === "PUBLISHED") {
    const referenceErrors = await validatePublishedCardReferences(id);
    if (referenceErrors.length) {
      response.status(422).json({
        message: "공개하려면 참조 카드도 먼저 공개해야 합니다.",
        referenceErrors,
      });
      return;
    }
  }
  if (status !== "PUBLISHED") {
    const dependents = await publishedCardDependents(id);
    if (dependents.length) {
      response.status(422).json({
        message: "공개 카드가 참조 중인 카드는 비공개 또는 비활성화할 수 없습니다.",
        dependents,
      });
      return;
    }
  }

  const [card] = await db
    .update(cardsTable)
    .set({
      status: status as (typeof CARD_STATUSES)[number],
      ...(status === "PUBLISHED" ? repairedKnownPublishedEffect(existing) ?? {} : {}),
      version: sql`${cardsTable.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(cardsTable.id, id))
    .returning();

  response.json({ card });
});

router.get("/", (request, response) => {
  if (!requireAdmin(request, response)) {
    return;
  }

  response.json({
    authenticated: true,
    modules: [{ id: "cards", label: "카드 관리", available: true }],
  });
});

export default router;
