import {isStandardChampion} from '@workspace/game-engine';
import {isTokenCard} from "@workspace/game-engine";
import {packCategory,validPackRates} from "@workspace/cosmetics";
import {packEmotePool} from "../lib/pack-emote-pool";
import { ensureAdminSkins } from "../lib/admin-skin-access";
import { championSkinPool } from "../lib/champion-skin-pool";
import { randomInt } from "node:crypto";
import { and, asc, eq, inArray, sql, ne } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  cardsTable,
  cardSkinDefinitionsTable,
  championsTable,
  db,
  packDefinitionsTable,
  prismEconomySettingsTable,
  userCardCollectionsTable,
  userChampionCollectionsTable,
  userCardSkinCollectionsTable,
} from "@workspace/db";
import { ensureStarterCollection } from "../lib/collection";
import { getAuthenticatedUser } from "../lib/auth";
import { getChampionPrismSetting, toChampionPrismSettingView } from "../lib/champion-prism";
import { PRISM_RARITIES, toPrismSettingView } from "../lib/prism-economy";
import {
  isEligibleTestCard,
  isTestAccountUser,
  TEST_ACCOUNT_UNLIMITED_BALANCE,
  TEST_ACCOUNT_UNLIMITED_QUANTITY,
} from "../lib/test-account";

const router: IRouter = Router();

function requireUser(request: Request, response: Response) {
  if (request.authUser) return request.authUser;
  response.status(401).json({ message: "로그인이 필요합니다." });
  return null;
}

router.use(async (request, response, next) => {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      response.status(401).json({ message: "로그인이 필요합니다." });
      return;
    }
    request.authUser = user;
    await ensureStarterCollection(user.id);
    next();
  } catch (error) {
    next(error);
  }
});

router.get("/", async (request, response): Promise<void> => {
  const user = requireUser(request, response);
  if (!user) return;
  const admin = user.role === "ADMIN";
  if (admin) await ensureAdminSkins(user.id);
  const sharedCards = db.select().from(cardsTable).where(and(inArray(cardsTable.status,admin?["PUBLISHED","DRAFT"]:["PUBLISHED"]),eq(cardsTable.isToken,false),ne(cardsTable.rarity,"TOKEN"),eq(cardsTable.isChampionToken,false))).orderBy(asc(cardsTable.cost),asc(cardsTable.name)).then(rows=>rows);
  const [cardRows, championOwnershipRows, craftableCards, prismSettings, publishedTestCards, publishedChampions, championPrismSetting] = await Promise.all([
    db.select({
      quantity: userCardCollectionsTable.quantity,
      obtainedAt: userCardCollectionsTable.obtainedAt,
      card: cardsTable,
    }).from(userCardCollectionsTable)
      .innerJoin(cardsTable, eq(cardsTable.id, userCardCollectionsTable.cardDefinitionId))
      .where(and(
        eq(userCardCollectionsTable.userId, user.id),
        inArray(cardsTable.status, ["PUBLISHED", "DRAFT"]),
        eq(cardsTable.isToken, false),
        ne(cardsTable.rarity, "TOKEN"),
        eq(cardsTable.isChampionToken, false),
      ))
      .orderBy(asc(cardsTable.cost), asc(cardsTable.name)),
    db.select({
      championDefinitionId: userChampionCollectionsTable.championDefinitionId,
      owned: userChampionCollectionsTable.owned,
      obtainedAt: userChampionCollectionsTable.obtainedAt,
    }).from(userChampionCollectionsTable)
      .where(eq(userChampionCollectionsTable.userId, user.id)),
    sharedCards.then(rows=>rows.filter(card=>card.status==="PUBLISHED" && (PRISM_RARITIES as readonly string[]).includes(card.rarity))),
    db.select().from(prismEconomySettingsTable)
      .where(inArray(prismEconomySettingsTable.rarity, [...PRISM_RARITIES])),
    sharedCards.then(rows=>rows.filter(card=>admin || card.status==="PUBLISHED")),
    db.select().from(championsTable)
      .where(inArray(championsTable.status, ["PUBLISHED", "DRAFT"]))
      .orderBy(asc(championsTable.name)),
    getChampionPrismSetting(),
  ]);
  const testAccount = isTestAccountUser(user);
  const visibleCardRows = admin || testAccount
    ? publishedTestCards.filter(card => admin ? !isTokenCard(card) : isEligibleTestCard(card)).map((card) => ({
      quantity: TEST_ACCOUNT_UNLIMITED_QUANTITY,
      obtainedAt: null,
      card,
    }))
    : cardRows;
  const visibleChampionRows = publishedChampions.filter(champion => admin || champion.status === "PUBLISHED" || championOwnershipRows.some(row => row.championDefinitionId === champion.id && row.owned)).map((champion) => {
    const ownership = championOwnershipRows.find((row) => row.championDefinitionId === champion.id);
    return {
      isCraftable: champion.isCraftable && isStandardChampion(champion),
      owned: admin || testAccount && champion.status === "PUBLISHED" || ownership?.owned === true,
      obtainedAt: testAccount ? null : ownership?.obtainedAt ?? null,
      champion,
    };
  });
  response.json({
    prismBalance: testAccount ? TEST_ACCOUNT_UNLIMITED_BALANCE : user.prismBalance,
    championPrismBalance: testAccount ? TEST_ACCOUNT_UNLIMITED_BALANCE : user.championPrismBalance,
    championPrismSetting: toChampionPrismSettingView(championPrismSetting ?? undefined),
    isTestAccount: testAccount,
    cards: visibleCardRows.map((row) => ({ ...row.card, quantity: row.quantity, obtainedAt: row.obtainedAt })),
    champions: visibleChampionRows.map((row) => ({ ...row.champion, isCraftable: row.isCraftable, owned: row.owned, obtainedAt: row.obtainedAt })),
    craftableCards: craftableCards.map((card) => ({
      ...card,
      quantity: testAccount
        ? TEST_ACCOUNT_UNLIMITED_QUANTITY
        : cardRows.find((row) => row.card.id === card.id)?.quantity ?? 0,
    })),
    prismSettings: PRISM_RARITIES.map((rarity) => toPrismSettingView(
      rarity,
      prismSettings.find((setting) => setting.rarity === rarity),
    )),
  });
});

type Reward = { prismReward?:number } & (
  | { rewardType: "NORMAL_CARD"; cardDefinitionId: string; card: typeof cardsTable.$inferSelect; alreadyOwned?: boolean }
  | { rewardType: "EPIC_CARD"; cardDefinitionId: string; card: typeof cardsTable.$inferSelect; alreadyOwned?: boolean }
  | { rewardType: "LEGENDARY_CARD"; cardDefinitionId: string; card: typeof cardsTable.$inferSelect; alreadyOwned?: boolean }
  | { rewardType: "CHAMPION_UNLOCK"; championDefinitionId: string; champion: typeof championsTable.$inferSelect; alreadyOwned?: boolean; championPrismReward?: number }
  | { rewardType: "CHAMPION_SKIN"; originalGranted?: boolean; cosmeticId: string; cosmetic: typeof import("@workspace/db").cosmeticItemsTable.$inferSelect; champion: typeof championsTable.$inferSelect; alreadyOwned?: boolean }
  | { rewardType: "IMAGE_EMOTE"; cosmeticId:string; cosmetic: typeof import("@workspace/db").cosmeticItemsTable.$inferSelect; alreadyOwned?:boolean }
  | { rewardType: "SKIN"; originalGranted?: boolean; skinDefinitionId: string; skin: typeof cardSkinDefinitionsTable.$inferSelect; card: typeof cardsTable.$inferSelect; alreadyOwned?: boolean });

type QueryExecutor = { select: typeof db.select };

async function rollPack(pack: typeof packDefinitionsTable.$inferSelect, executor: QueryExecutor = db): Promise<Reward[]> {
  const [normalCards, epicCards, legendaryCards, champions, skins, championSkins, emotes] = await Promise.all([
    pack.normalCardPool.length ? executor.select().from(cardsTable).where(and(
      inArray(cardsTable.id, pack.normalCardPool),
      eq(cardsTable.status, "PUBLISHED"),
      eq(cardsTable.rarity, "NORMAL"),
      eq(cardsTable.isToken, false),
        ne(cardsTable.rarity, "TOKEN"),
      eq(cardsTable.isChampionToken, false),
    )) : [],
    pack.epicCardPool.length ? executor.select().from(cardsTable).where(and(
      inArray(cardsTable.id, pack.epicCardPool),
      eq(cardsTable.status, "PUBLISHED"),
      eq(cardsTable.rarity, "EPIC"),
      eq(cardsTable.isToken, false),
        ne(cardsTable.rarity, "TOKEN"),
      eq(cardsTable.isChampionToken, false),
    )) : [],
    pack.legendaryCardPool.length ? executor.select().from(cardsTable).where(and(
      inArray(cardsTable.id, pack.legendaryCardPool),
      eq(cardsTable.status, "PUBLISHED"),
      eq(cardsTable.rarity, "LEGENDARY"),
      eq(cardsTable.isToken, false),
        ne(cardsTable.rarity, "TOKEN"),
      eq(cardsTable.isChampionToken, false),
    )) : [],
    pack.championPool.length ? executor.select().from(championsTable).where(and(
      inArray(championsTable.id, pack.championPool),
      eq(championsTable.status, "PUBLISHED"),
      eq(championsTable.usageType, "STANDARD"),
    )) : [],
    pack.skinPool.length ? executor.select({
      skin: cardSkinDefinitionsTable,
      card: cardsTable,
    }).from(cardSkinDefinitionsTable)
      .innerJoin(cardsTable, eq(cardsTable.id, cardSkinDefinitionsTable.cardDefinitionId))
      .where(and(
        inArray(cardSkinDefinitionsTable.id, pack.skinPool),
        eq(cardSkinDefinitionsTable.status, "PUBLISHED"),
        eq(cardsTable.status, "PUBLISHED"),
        eq(cardsTable.isToken, false),
        ne(cardsTable.rarity, "TOKEN"),
        eq(cardsTable.isChampionToken, false),
      )) : [],
    championSkinPool(pack.skinPool, executor),
    packEmotePool(pack.emotePool??[],executor),
  ]);
  if (pack.normalRate > 0 && normalCards.length === 0) throw new Error("NORMAL 카드 풀이 비어 있어 팩을 열 수 없습니다.");
  if (pack.epicRate > 0 && epicCards.length === 0) throw new Error("EPIC 카드 풀이 비어 있어 팩을 열 수 없습니다.");
  if (pack.legendaryRate > 0 && legendaryCards.length === 0) throw new Error("LEGENDARY 카드 풀이 비어 있어 팩을 열 수 없습니다.");
  if (pack.championRate > 0 && champions.length === 0) throw new Error("Champion 풀이 비어 있어 팩을 열 수 없습니다.");
  if (pack.skinChance > 0 && skins.length + championSkins.length === 0) throw new Error("Skin 풀이 비어 있어 팩을 열 수 없습니다.");

  if(!validPackRates(pack))throw new Error("스킨·이모티콘을 포함한 전체 확률 합계는 100%여야 합니다.");
  if(pack.emoteRate>0&&!emotes.length)throw new Error("이모티콘 풀이 비어 있어 팩을 열 수 없습니다.");
  const rewards: Reward[] = [];
  for (let slot = 0; slot < pack.cardsPerPack; slot += 1) {
    const category=packCategory(pack,randomInt(0,100));
    if(category==="IMAGE_EMOTE"){const cosmetic=emotes[randomInt(0,emotes.length)]!;rewards.push({rewardType:"IMAGE_EMOTE",cosmeticId:cosmetic.id,cosmetic});continue;}
    if (category === "SKIN") {
      const pick = randomInt(0, skins.length + championSkins.length);
      if (pick >= skins.length) {
        const item = championSkins[pick - skins.length]!;
        rewards.push({ rewardType: "CHAMPION_SKIN", cosmeticId: item.cosmetic.id, ...item });
        continue;
      }
      const skin = skins[pick];
      if (skin) rewards.push({ rewardType: "SKIN", skinDefinitionId: skin.skin.id, skin: skin.skin, card: skin.card });
      continue;
    }
    if (category === "NORMAL_CARD") {
      const card = normalCards[randomInt(0, normalCards.length)];
      if (card) rewards.push({ rewardType: category, cardDefinitionId: card.id, card });
    } else if (category === "EPIC_CARD") {
      const card = epicCards[randomInt(0, epicCards.length)];
      if (card) rewards.push({ rewardType: category, cardDefinitionId: card.id, card });
    } else if (category === "LEGENDARY_CARD") {
      const card = legendaryCards[randomInt(0, legendaryCards.length)];
      if (card) rewards.push({ rewardType: category, cardDefinitionId: card.id, card });
    } else {
      const champion = champions[randomInt(0, champions.length)];
      if (champion) rewards.push({ rewardType: category, championDefinitionId: champion.id, champion });
    }
  }
  return rewards;
}

export type { Reward as PackRewardRecord };
export { rollPack };
export default router;
