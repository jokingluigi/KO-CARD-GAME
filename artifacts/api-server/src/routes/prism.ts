import { and, eq, inArray, sql, ne } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { maxCardCopies } from "@workspace/game-engine/rules";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  cardsTable,
  championsTable,
  championPrismTransactionsTable,
  db,
  prismEconomySettingsTable,
  prismTransactionsTable,
  userCardCollectionsTable,
  userChampionCollectionsTable,
  usersTable,
} from "@workspace/db";
import { getAuthenticatedUser } from "../lib/auth";
import {
  PRISM_RARITIES,
  isPrismRarity,
  isValidPrismValue,
  toPrismSettingView,
  type PrismRarity,
} from "../lib/prism-economy";
import { isTestAccountUser, TEST_ACCOUNT_UNLIMITED_BALANCE } from "../lib/test-account";
import { getChampionPrismSetting } from "../lib/champion-prism";

const router: IRouter = Router();
type QueryExecutor = { select: typeof db.select };

class PrismError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

function requireUser(request: Request, response: Response): NonNullable<Request["authUser"]> | null {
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
    next();
  } catch (error) {
    next(error);
  }
});

router.get("/", async (request, response): Promise<void> => {
  const user = requireUser(request, response);
  if (!user) return;
  const rows = await db.select().from(prismEconomySettingsTable)
    .where(inArray(prismEconomySettingsTable.rarity, [...PRISM_RARITIES]));
  response.json({
    prismBalance: isTestAccountUser(user) ? TEST_ACCOUNT_UNLIMITED_BALANCE : user.prismBalance,
    isTestAccount: isTestAccountUser(user),
    settings: PRISM_RARITIES.map((rarity) => toPrismSettingView(
      rarity,
      rows.find((row) => row.rarity === rarity),
    )),
  });
});

async function getUsableSetting(rarity: PrismRarity, action: "제작" | "분해", executor: QueryExecutor = db) {
  const [setting] = await executor.select().from(prismEconomySettingsTable)
    .where(eq(prismEconomySettingsTable.rarity, rarity))
    .limit(1);
  if (!setting || !isValidPrismValue(setting.craftCost) || !isValidPrismValue(setting.disenchantReward)) {
    throw new PrismError(503, `프리즘 ${action} 설정이 없어 해당 기능을 사용할 수 없습니다.`);
  }
  return setting;
}

async function getCraftableCard(cardDefinitionId: string, executor: QueryExecutor = db) {
  const [card] = await executor.select().from(cardsTable).where(and(
    eq(cardsTable.id, cardDefinitionId),
    eq(cardsTable.status, "PUBLISHED"),
    inArray(cardsTable.rarity, ["NORMAL", "EPIC", "LEGENDARY"]),
    eq(cardsTable.isToken, false),
        ne(cardsTable.rarity, "TOKEN"),
    eq(cardsTable.isChampionToken, false),
  )).limit(1);
  return card ?? null;
}

async function getCraftableChampion(championDefinitionId: string, executor: QueryExecutor = db) {
  const [champion] = await executor.select().from(championsTable).where(and(
    eq(championsTable.id, championDefinitionId),
    eq(championsTable.status, "PUBLISHED"),
    eq(championsTable.isCraftable, true),
    eq(championsTable.usageType, "STANDARD"),
  )).limit(1);
  return champion ?? null;
}

router.post("/champion/craft/:championDefinitionId", async (request, response): Promise<void> => {
  const user = requireUser(request, response);
  if (!user) return;
  try {
    const result = await db.transaction(async (tx) => {
      const champion = await getCraftableChampion(request.params.championDefinitionId, tx);
      if (!champion) throw new PrismError(404, "제작할 수 없는 챔피언입니다.");
      const setting = await getChampionPrismSetting(tx);
      if (!setting) throw new PrismError(503, "챔피언 프리즘 설정이 없어 해당 기능을 사용할 수 없습니다.");

      const [claimedExisting] = await tx.update(userChampionCollectionsTable)
        .set({ owned: true, obtainedAt: new Date() })
        .where(and(
          eq(userChampionCollectionsTable.userId, user.id),
          eq(userChampionCollectionsTable.championDefinitionId, champion.id),
          eq(userChampionCollectionsTable.owned, false),
        ))
        .returning({ championDefinitionId: userChampionCollectionsTable.championDefinitionId });
      const [claimedNew] = claimedExisting
        ? [claimedExisting]
        : await tx.insert(userChampionCollectionsTable).values({
          userId: user.id,
          championDefinitionId: champion.id,
          owned: true,
        }).onConflictDoNothing().returning({ championDefinitionId: userChampionCollectionsTable.championDefinitionId });
      if (!claimedNew) throw new PrismError(409, "이미 보유한 챔피언입니다.");

      let championPrismBalance = user.championPrismBalance;
      if (!isTestAccountUser(user)) {
        const [updatedUser] = await tx.update(usersTable)
          .set({
            championPrismBalance: sql`${usersTable.championPrismBalance} - ${setting.craftCost}`,
            updatedAt: new Date(),
          })
          .where(and(
            eq(usersTable.id, user.id),
            sql`${usersTable.championPrismBalance} >= ${setting.craftCost}`,
          ))
          .returning({ championPrismBalance: usersTable.championPrismBalance });
        if (!updatedUser) throw new PrismError(422, "챔피언 프리즘이 부족합니다.");
        championPrismBalance = updatedUser.championPrismBalance;
      } else {
        championPrismBalance = TEST_ACCOUNT_UNLIMITED_BALANCE;
      }

      await tx.insert(championPrismTransactionsTable).values({
        id: randomUUID(),
        userId: user.id,
        type: "CRAFT",
        amount: -setting.craftCost,
        balanceAfter: championPrismBalance,
        championDefinitionId: champion.id,
        metadata: JSON.stringify({ source: "COLLECTION" }),
      });
      return { champion, championPrismBalance };
    });
    response.json({ ...result, owned: true });
  } catch (error) {
    const status = error instanceof PrismError ? error.status : 500;
    response.status(status).json({ message: error instanceof Error ? error.message : "챔피언 제작에 실패했습니다." });
  }
});

router.post("/craft/:cardDefinitionId", async (request, response): Promise<void> => {
  const user = requireUser(request, response);
  if (!user) return;
  const quantity = request.body?.quantity === undefined ? 1 : request.body.quantity;
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > maxCardCopies('NORMAL')) {
    response.status(400).json({message:'제작 수량은 1~3 사이의 정수여야 합니다.'});
    return;
  }
  try {
    const result = await db.transaction(async (tx) => {
      const card = await getCraftableCard(request.params.cardDefinitionId, tx);
      if (!card) throw new PrismError(404, "제작할 수 없는 카드입니다.");
      const limit = maxCardCopies(card.rarity);
      if (quantity > limit) throw new PrismError(422, `이 카드는 최대 ${limit}장까지 제작할 수 있습니다.`);
      const setting = await getUsableSetting(card.rarity as PrismRarity, "제작", tx);
      const totalCost = setting.craftCost * quantity;
      if (!Number.isSafeInteger(totalCost) || totalCost > 2_147_483_647) throw new PrismError(422, '총 제작 비용이 너무 큽니다.');
      let prismBalance = user.prismBalance;
      if (!isTestAccountUser(user)) {
        const [updatedUser] = await tx.update(usersTable)
          .set({
            prismBalance: sql`${usersTable.prismBalance} - ${totalCost}`,
            updatedAt: new Date(),
          })
          .where(and(
            eq(usersTable.id, user.id),
            sql`${usersTable.prismBalance} >= ${totalCost}`,
          ))
          .returning({ prismBalance: usersTable.prismBalance });
        if (!updatedUser) throw new PrismError(422, "프리즘이 부족합니다.");
        prismBalance = updatedUser.prismBalance;
      } else {
        prismBalance = TEST_ACCOUNT_UNLIMITED_BALANCE;
      }
      const [collection] = await tx.insert(userCardCollectionsTable)
        .values({
          userId: user.id,
          cardDefinitionId: card.id,
          quantity,
        })
        .onConflictDoUpdate({
          target: [userCardCollectionsTable.userId, userCardCollectionsTable.cardDefinitionId],
          set: {
            quantity: sql`${userCardCollectionsTable.quantity} + ${quantity}`,
          },
          setWhere: sql`${userCardCollectionsTable.quantity} + ${quantity} <= ${limit}`,
        })
        .returning({ quantity: userCardCollectionsTable.quantity });
      if (!collection) throw new PrismError(422, `이 카드는 최대 ${maxCardCopies(card.rarity)}장까지 제작할 수 있습니다.`);
      await tx.insert(prismTransactionsTable).values({
        id: randomUUID(),
        userId: user.id,
        type: "CRAFT",
        amount: -totalCost,
        balanceAfter: prismBalance,
        cardDefinitionId: card.id,
        metadata: JSON.stringify({ rarity: card.rarity, quantity }),
      });
      return { card, prismBalance, quantity: collection.quantity, craftedQuantity: quantity, cost: totalCost };
    });
    response.json(result);
  } catch (error) {
    const status = error instanceof PrismError ? error.status : 500;
    response.status(status).json({ message: error instanceof Error ? error.message : "카드 제작에 실패했습니다." });
  }
});

// Lock each real ownership row and compute its excess server-side. A concurrent
// request observes the committed remainder, so cards are never removed twice.
router.post("/disenchant-extras", async (request, response): Promise<void> => {
  const user = requireUser(request, response);
  if (!user) return;
  try {
    const result = await db.transaction(async tx => {
      const rows = await tx.select().from(userCardCollectionsTable)
        .where(eq(userCardCollectionsTable.userId, user.id))
        .orderBy(userCardCollectionsTable.cardDefinitionId).for('update');
      let dismantledQuantity = 0;
      let reward = 0;
      const transactions: Array<{ cardId: string; rarity: string; quantity: number; amount: number }> = [];
      for (const row of rows) {
        const card = await getCraftableCard(row.cardDefinitionId, tx);
        if (!card) continue;
        const keep = maxCardCopies(card.rarity);
        const quantity = Math.max(0, row.quantity - keep);
        if (!quantity) continue;
        const setting = await getUsableSetting(card.rarity as PrismRarity, "분해", tx);
        const amount = quantity * setting.disenchantReward;
        if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(reward + amount)) throw new PrismError(422, '분해 수량이 너무 큽니다.');
        await tx.update(userCardCollectionsTable).set({ quantity: keep }).where(and(
          eq(userCardCollectionsTable.userId, user.id), eq(userCardCollectionsTable.cardDefinitionId, card.id)));
        reward += amount;
        dismantledQuantity += quantity;
        transactions.push({ cardId: card.id, rarity: card.rarity, quantity, amount });
      }
      let finalBalance = TEST_ACCOUNT_UNLIMITED_BALANCE;
      if (!isTestAccountUser(user)) {
        const [updated] = await tx.update(usersTable).set({
          prismBalance: sql`${usersTable.prismBalance} + ${reward}`, updatedAt: new Date(),
        }).where(eq(usersTable.id, user.id)).returning({ balance: usersTable.prismBalance });
        if (!updated) throw new PrismError(404, '사용자를 찾을 수 없습니다.');
        finalBalance = updated.balance;
      }
      let balance = finalBalance - reward;
      for (const item of transactions) {
        balance += item.amount;
        await tx.insert(prismTransactionsTable).values({ id: randomUUID(), userId: user.id,
          type: 'DISENCHANT', amount: item.amount, balanceAfter: isTestAccountUser(user) ? finalBalance : balance,
          cardDefinitionId: item.cardId, metadata: JSON.stringify({ rarity: item.rarity, quantity: item.quantity, keep: maxCardCopies(item.rarity) }) });
      }
      return { dismantledQuantity, reward };
    });
    response.json(result);
  } catch (error) {
    response.status(error instanceof PrismError ? error.status : 500).json({ message: error instanceof Error ? error.message : '일괄 분해에 실패했습니다.' });
  }
});

router.post("/disenchant/:cardDefinitionId", async (request, response): Promise<void> => {
  const user = requireUser(request, response);
  if (!user) return;
  const requestedQuantity: unknown = request.body === undefined
    ? 1
    : request.body && typeof request.body === "object" && !Array.isArray(request.body)
      ? (request.body as Record<string, unknown>).quantity
      : undefined;
  let quantity: number;
  if (requestedQuantity === undefined) {
    quantity = 1;
  } else if (
    typeof requestedQuantity !== "number" ||
    !Number.isSafeInteger(requestedQuantity) ||
    requestedQuantity < 1
  ) {
    response.status(400).json({ message: "분해 수량은 1 이상의 정수여야 합니다." });
    return;
  } else {
    quantity = requestedQuantity;
  }
  try {
    const result = await db.transaction(async (tx) => {
      const card = await getCraftableCard(request.params.cardDefinitionId, tx);
      if (!card) throw new PrismError(404, "분해할 수 없는 카드입니다.");
      const setting = await getUsableSetting(card.rarity as PrismRarity, "분해", tx);
      if (request.body?.keepPlayableCopies === true) {
        const [owned] = await tx.select().from(userCardCollectionsTable).where(and(eq(userCardCollectionsTable.userId, user.id), eq(userCardCollectionsTable.cardDefinitionId, card.id))).for("update");
        quantity = Math.max(0, (owned?.quantity ?? 0) - maxCardCopies(card.rarity));
        if (!quantity) throw new PrismError(422, "유지 수량을 초과한 카드가 없습니다.");
      }
      const [collection] = await tx.update(userCardCollectionsTable)
        .set({
          quantity: sql`${userCardCollectionsTable.quantity} - ${quantity}`,
        })
        .where(and(
          eq(userCardCollectionsTable.userId, user.id),
          eq(userCardCollectionsTable.cardDefinitionId, card.id),
          sql`${userCardCollectionsTable.quantity} >= ${quantity}`,
        ))
        .returning({ quantity: userCardCollectionsTable.quantity });
      if (!collection) throw new PrismError(422, "소유한 카드만 분해할 수 있습니다.");
      const reward = setting.disenchantReward * quantity;
      if (!Number.isSafeInteger(reward)) {
        throw new PrismError(422, "분해 수량이 너무 큽니다.");
      }
      let prismBalance = user.prismBalance;
      if (!isTestAccountUser(user)) {
        const [updatedUser] = await tx.update(usersTable)
          .set({
            prismBalance: sql`${usersTable.prismBalance} + ${reward}`,
            updatedAt: new Date(),
          })
          .where(eq(usersTable.id, user.id))
          .returning({ prismBalance: usersTable.prismBalance });
        if (!updatedUser) throw new PrismError(404, "사용자를 찾을 수 없습니다.");
        prismBalance = updatedUser.prismBalance;
      } else {
        prismBalance = TEST_ACCOUNT_UNLIMITED_BALANCE;
      }
      await tx.insert(prismTransactionsTable).values({
        id: randomUUID(),
        userId: user.id,
        type: "DISENCHANT",
        amount: reward,
        balanceAfter: prismBalance,
        cardDefinitionId: card.id,
        metadata: JSON.stringify({ rarity: card.rarity, quantity }),
      });
      return { card, prismBalance, quantity: collection.quantity, dismantledQuantity: quantity, reward };
    });
    response.json(result);
  } catch (error) {
    const status = error instanceof PrismError ? error.status : 500;
    response.status(status).json({ message: error instanceof Error ? error.message : "카드 분해에 실패했습니다." });
  }
});

export default router;
