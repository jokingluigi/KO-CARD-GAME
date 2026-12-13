import { requestJson, ClientRequestError } from "./client-request";
import type { CosmeticItem } from "@workspace/cosmetics";
export type CollectionCard = {
  isToken?:boolean;
  isChampionToken?:boolean;
  isSilenceImmune?:boolean;
  keywords?: import('../game/effects/types').CardKeyword[];
  effectConfig?: Record<string, unknown> | null;
  id: string;
  name: string;
  rarity: string;
  cardType: string;
  text: string;
  lore?: string;
  tags?: string[];
  attack: number;
  health: number;
  cost: number;
  imageUrl: string | null;
  imageDisplayMode: "COVER" | "CONTAIN" | "CUSTOM";
  imageScale: number;
  imagePositionX: number;
  imagePositionY: number;
  entranceAudioUrl: string | null;
  entranceAudioVolume: number;
  entranceAudioEnabled: boolean;
  quantity: number;
  status: string;
};
export type PrismRarity = "NORMAL" | "EPIC" | "LEGENDARY";
export type PrismSetting = {
  rarity: PrismRarity;
  craftCost: number | null;
  disenchantReward: number | null;
  configured: boolean;
};
export type CollectionChampion = {
  isCraftable?: boolean;
  id: string;
  name: string;
  description: string;
  imageUrl: string | null;
  imageDisplayMode: "COVER" | "CONTAIN" | "CUSTOM";
  imageScale: number;
  imagePositionX: number;
  imagePositionY: number;
  maxHealth: number;
  abilityName: string;
  abilityCost: number;
  abilityText: string;
  gameStartAbilityName?: string | null; gameStartAbilityText?: string | null;
  hasQuest: boolean;
  questName: string | null;
  questText: string | null;
  questCondition?: unknown;
  questProgressRequired: number | null;
  questRewardText: string | null;
  upgradedAbilityName: string | null;
  upgradedAbilityCost: number | null;
  upgradedAbilityText: string | null;
  questCompleteAudioUrl: string | null;
  questCompleteAudioVolume: number;
  questCompleteAudioEnabled: boolean;
  status: string;
  owned: boolean;
  obtainedAt: string | null;
};
export type Collection = {
  cards: CollectionCard[];
  craftableCards: CollectionCard[];
  champions: CollectionChampion[];
  prismBalance: number;
  championPrismBalance: number;
  championPrismSetting: ChampionPrismSetting;
  prismSettings: PrismSetting[];
  isTestAccount: boolean;
};
export type ChampionPrismSetting = {
  craftCost: number | null;
  duplicateReward: number | null;
  configured: boolean;
};
export type Pack = {
  id: string; name: string; description: string; cardsPerPack: number;
  normalRate: number; epicRate: number; legendaryRate: number; championRate: number; skinChance: number; emoteRate?:number;
  imageUrl: string | null; quantity: number;
};
export type PackDetailCard = Pick<CollectionCard, "id" | "name" | "cardType" | "cost" | "attack" | "health" | "text" | "rarity" | "imageUrl" | "imageDisplayMode" | "imageScale" | "imagePositionX" | "imagePositionY"> & {
  individualProbability: number;
};
export type PackDetailChampion = Pick<CollectionChampion, "id" | "name" | "description" | "imageUrl" | "imageDisplayMode" | "imageScale" | "imagePositionX" | "imagePositionY" | "maxHealth" | "abilityName" | "abilityCost" | "abilityText"> & {
  individualProbability: number;
};
export type PackDetailSkin = {
  cosmetic?: CosmeticItem;
  id: string;
  name: string;
  description: string;
  imageUrl: string | null;
  imageDisplayMode: "COVER" | "CONTAIN" | "CUSTOM";
  imageScale: number;
  imagePositionX: number;
  imagePositionY: number;
  card: PackDetailCard;
  individualProbability: number;
};
export type PackDetails = {
  valid: boolean;
  invalidReasons: string[];
  normalCards: PackDetailCard[];
  epicCards: PackDetailCard[];
  legendaryCards: PackDetailCard[];
  champions: PackDetailChampion[];
  skins: PackDetailSkin[];
  emotes?:{cosmetic:CosmeticItem;individualProbability:number}[];
};
export const fetchPackDetails = (id: string) => request<{ pack: Pack; details: PackDetails }>(
  `/packs/${encodeURIComponent(id)}/details`,
);
const base = `${(import.meta.env?.BASE_URL ?? "").replace(/\/$/, "")}/api`;
export class CollectionRequestError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "CollectionRequestError";
  }
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await requestJson<T>(`${base}${path}`, {...init, headers: { ...(init?.body ? {"Content-Type":"application/json"} : {}), ...init?.headers }}, {label: init?.method ? '처리' : '정보 확인'});
  } catch(error) {
    if(error instanceof ClientRequestError && error.status && !error.outcomeUnknown) throw new CollectionRequestError(error.message,error.status);
    throw error;
  }
}

export const fetchCollection = async () => {
  const result = await request<Collection>("/collection");
  const normalize = (card: CollectionCard) => card.name === '디 오리진'
    ? { ...card, text: card.text.replace(/선수(?:\s*카드)?\s*\d+\s*장당/u, '선수 2장당') } : card;
  return { ...result, cards: result.cards.map(normalize), craftableCards: result.craftableCards.map(normalize) };
};
export const disenchantExtras = () => request<{ dismantledQuantity: number; reward: number }>("/prism/disenchant-extras", { method: "POST" });
export const craftCard = (cardDefinitionId: string, quantity = 1) => request<{
  prismBalance: number;
  quantity: number;
  card: CollectionCard;
  craftedQuantity: number;
  cost: number;
}>(`/prism/craft/${encodeURIComponent(cardDefinitionId)}`, { method: "POST", body: JSON.stringify({quantity}) });
export const craftChampion = (championDefinitionId: string) => request<{
  championPrismBalance: number;
  owned: true;
  champion: CollectionChampion;
}>(`/prism/champion/craft/${encodeURIComponent(championDefinitionId)}`, { method: "POST" });
export const disenchantCard = (cardDefinitionId: string, quantity = 1, keepPlayableCopies = false) => request<{
  prismBalance: number;
  quantity: number;
  dismantledQuantity: number;
  reward: number;
  card: CollectionCard;
}>(`/prism/disenchant/${encodeURIComponent(cardDefinitionId)}`, {
  method: "POST",
  body: JSON.stringify({ quantity, keepPlayableCopies }),
});
export const fetchPacks = (options?:{signal?:AbortSignal}) => request<{ packs: Pack[] }>("/packs",options);
export type PackReward = {
  rewardType: "NORMAL_CARD" | "EPIC_CARD" | "LEGENDARY_CARD" | "CHAMPION_UNLOCK" | "SKIN" | "CHAMPION_SKIN" | "IMAGE_EMOTE";
  originalGranted?: boolean;
  cosmeticId?: string;
  cosmetic?: CosmeticItem;
  cardDefinitionId?: string;
  championDefinitionId?: string;
  card?: CollectionCard;
  champion?: CollectionChampion;
  skinDefinitionId?: string;
  skin?: {
    imageDisplayMode?: "CONTAIN" | "COVER" | "CUSTOM";
    imageScale?: number;
    imagePositionX?: number;
    imagePositionY?: number;
    id: string;
    cardDefinitionId: string;
    name: string;
    description: string;
    imageUrl: string | null;
    status: string;
  };
  alreadyOwned?: boolean;
  championPrismReward?: number;
  prismReward?: number;
};
export const openPack = (id: string, idempotencyKey: string) => request<{ rewards: PackReward[] }>(`/packs/${encodeURIComponent(id)}/open`, {
  method: "POST",
  headers: { "Idempotency-Key": idempotencyKey },
});
export type BulkPackOpening = { rewards: PackReward[] };
export type BulkPackOpenResult = { quantity: number; openings: BulkPackOpening[] };
export type BulkOpenIntention = { packId: string; quantity: number; key: string };
export type AggregatedPackReward = { key: string; reward: PackReward; quantity: number };
export type BulkOpenIntentionStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const MAX_BULK_PACK_OPEN_QUANTITY = 100;
export const BULK_OPEN_STORAGE_KEY = "ko-game:unresolved-pack-open:v1";

export function getBulkOpenStorageKey(userId: string): string {
  return `${BULK_OPEN_STORAGE_KEY}:${encodeURIComponent(userId)}`;
}

export function readBulkOpenIntention(storage: BulkOpenIntentionStorage, userId: string): BulkOpenIntention | null {
  try {
    const serialized = storage.getItem(getBulkOpenStorageKey(userId));
    if (!serialized) return null;
    const intention = JSON.parse(serialized) as Partial<BulkOpenIntention>;
    if (
      typeof intention.packId !== "string"
      || !intention.packId
      || typeof intention.quantity !== "number"
      || !isValidBulkOpenQuantity(intention.quantity)
      || typeof intention.key !== "string"
      || !intention.key
    ) return null;
    return { packId: intention.packId, quantity: intention.quantity, key: intention.key };
  } catch {
    return null;
  }
}

export function saveBulkOpenIntention(storage: BulkOpenIntentionStorage, userId: string, intention: BulkOpenIntention): boolean {
  try {
    storage.setItem(getBulkOpenStorageKey(userId), JSON.stringify(intention));
    return true;
  } catch {
    return false;
  }
}

export function clearBulkOpenIntention(storage: BulkOpenIntentionStorage, userId: string): boolean {
  try {
    storage.removeItem(getBulkOpenStorageKey(userId));
    return true;
  } catch {
    return false;
  }
}

export function isDefinitivePackOpenRejection(error: unknown): boolean {
  return error instanceof CollectionRequestError
    && [400, 401, 403, 404, 422].includes(error.status);
}

export function getBulkOpenQuantities(available: number): number[] {
  if (!Number.isInteger(available) || available < 1) return [];
  return [1, 5, 10].filter((quantity) => quantity <= available);
}

export function isValidBulkOpenQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_BULK_PACK_OPEN_QUANTITY;
}

export function getBulkOpenIntention(
  previous: BulkOpenIntention | null,
  packId: string,
  quantity: number,
  createKey: () => string,
): BulkOpenIntention {
  if (previous) {
    if (previous.packId === packId && previous.quantity === quantity) return previous;
    throw new Error("이전 팩 개봉 결과를 먼저 복구해야 새 개봉을 시작할 수 있습니다.");
  }
  return { packId, quantity, key: createKey() };
}

export function aggregatePackRewards(rewards: PackReward[]): AggregatedPackReward[] {
  const aggregated = new Map<string, AggregatedPackReward>();
  for (const [index, reward] of rewards.entries()) {
    const definitionId = (reward.rewardType === "CHAMPION_SKIN"||reward.rewardType === "IMAGE_EMOTE") ? reward.cosmeticId ?? `${reward.rewardType}-${index}` : reward.rewardType === "SKIN"
      ? reward.skinDefinitionId ?? reward.skin?.id ?? `${reward.rewardType}-${index}`
      : reward.rewardType === "CHAMPION_UNLOCK"
        ? reward.championDefinitionId ?? reward.champion?.id ?? `${reward.rewardType}-${index}`
        : reward.cardDefinitionId ?? reward.card?.id ?? `${reward.rewardType}-${index}`;
    const key = `${reward.rewardType}:${definitionId}`;
    const current = aggregated.get(key);
    if (current) current.quantity += 1;
    else aggregated.set(key, { key, reward, quantity: 1 });
  }
  return [...aggregated.values()];
}

export async function openPacksBulk(id: string, quantity: number, idempotencyKey: string): Promise<BulkPackOpenResult> {
  if (!isValidBulkOpenQuantity(quantity)) throw new Error(`개봉 수량은 1~${MAX_BULK_PACK_OPEN_QUANTITY} 사이의 정수여야 합니다.`);
  return request<BulkPackOpenResult>(`/packs/${encodeURIComponent(id)}/open-bulk`, {
    method: "POST",
    body: JSON.stringify({ quantity }),
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

export type ShopListing = {
  id: string;
  name: string;
  description: string;
  imageAssetId: string | null;
  imageUrl: string | null;
  packDefinitionId: string;
  price: number;
  packQuantity: number;
  ownedQuantity: number;
  isActive: number;
  displayOrder: number;
  pack: Pack;
};
export type ShopData = { accountId?: string; purchaseRecovery?: boolean; currencyBalance: number; currencyDisplayName: string; listings: ShopListing[]; isTestAccount: boolean };
export const fetchShop = () => request<ShopData>("/shop");
export const purchaseShopListing = (listingId: string, quantity = 1, intention?: {idempotencyKey:string;accountId:string}) => request<{
  currencyBalance: number;
  packQuantity: number;
  ownedQuantity: number;
  pack: Pack;
}>(`/shop/${encodeURIComponent(listingId)}/purchase`, {
  method: "POST",
  body: JSON.stringify({ quantity, ...intention }),
});
