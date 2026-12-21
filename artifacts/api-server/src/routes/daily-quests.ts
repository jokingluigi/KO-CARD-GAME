import {loadAiMatchIntro} from "../lib/ai-match-intro";
import {flushQuestProgress} from '../lib/quest-progress-outbox';
import {enableBattlefield,type GameState} from "@workspace/game-engine";
import {randomInt} from "node:crypto";
import {battlefieldStore} from "../lib/battlefield-store";
import {dailyCompletionBonus,claimDailyCompletionBonus} from "../lib/daily-completion-bonus";
import {saveAIQuestStart,storedAIQuestMatch} from '../lib/ai-quest-match-storage';
import { ensureDraftParticipationQuest } from "../lib/draft-participation-quest";
import { and, asc, eq } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import { CompleteAIMatchQuestProgressBody } from "@workspace/api-zod";
import { dailyQuestAssignmentsTable, dailyQuestDefinitionsTable, rewardGrantsTable, aiQuestMatchesTable, questSeasonsTable, db } from "@workspace/db";
import { getAuthenticatedUser } from "../lib/auth";
import { isTestAccountUser } from "../lib/test-account";
import { completeAIMatchQuestProgress } from "../lib/ai-match-quest-service";
import {
  claimDailyQuest,
  ensureDailyQuestAssignments, ensureAllQuestAssignments, questSettings, dailyDate,
  publicDailyQuest,
} from "../lib/daily-quest-service";

const router: IRouter = Router();

router.use(async (request, response, next) => {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      response.status(401).json({ message: "로그인이 필요합니다." });
      return;
    }
    request.authUser = user;
    await flushQuestProgress(user.id);
    next();
  } catch (error) {
    next(error);
  }
});

router.get("/", async (request, response): Promise<void> => {
  const assignments = await ensureAllQuestAssignments(request.authUser!.id);
  response.setHeader("Cache-Control", "no-store");
  const draftQuest = await ensureDraftParticipationQuest(request.authUser!.id);
  const [settings,seasons] = await Promise.all([questSettings(),db.select().from(questSeasonsTable)]);
  const completionBonus=await dailyCompletionBonus(request.authUser!.id,assignments,dailyDate(new Date(),settings.timezone));
  response.json({ completionBonus, assignments: [...assignments, ...(draftQuest ? [draftQuest] : [])].map(publicDailyQuest), timezone:settings.timezone, seasons:seasons.map(({id,name,endsAt})=>({id,name,endsAt})) });
});

// Recover a committed credit grant when the result response was lost.
router.get('/ai-match-progress/:matchId/reward', async (request, response): Promise<void> => {
  const matchId = String(request.params.matchId);
  if (!/^ai-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(matchId)) {
    response.status(400).json({ message: '경기 정보를 찾을 수 없어요.' }); return;
  }
  const [grant] = await db.select({ amount: rewardGrantsTable.amount, sourceType: rewardGrantsTable.sourceType })
    .from(rewardGrantsTable).where(and(eq(rewardGrantsTable.userId, request.authUser!.id), eq(rewardGrantsTable.sourceId, matchId), eq(rewardGrantsTable.sourceType, 'MATCH_AI_RESULT'))).limit(1);
  response.setHeader('Cache-Control', 'no-store');
  const [saved]=await db.select({processedAt:aiQuestMatchesTable.processedAt}).from(aiQuestMatchesTable).where(and(eq(aiQuestMatchesTable.userId,request.authUser!.id),eq(aiQuestMatchesTable.id,matchId))).limit(1);
  response.json({ reward: grant ?? null, completed: Boolean(saved?.processedAt) });
});

router.post('/ai-match-start',async(request,response):Promise<void>=>{
 const {deckId,aiDeckId,matchId,mode="STANDARD"}=request.body??{};
 if(mode!=="STANDARD"&&mode!=="BATTLEFIELD"){response.status(400).json({message:"대전 모드를 확인해 주세요."});return;}
 if(typeof deckId!=='string'||typeof aiDeckId!=='string'||typeof matchId!=='string'){response.status(400).json({message:'경기와 덱 정보가 필요해요.'});return;}
 const identity={userId:request.authUser!.id,deckId,aiDeckId,matchId,mode};
 try {
  const existing=await storedAIQuestMatch(identity);
  if(existing){
   const state=existing.initialState as unknown as GameState;
   if(Boolean(state.battlefield)!==(mode==="BATTLEFIELD"))throw Error("이미 시작한 경기의 모드를 바꿀 수 없습니다.");
   const first=state.players[0]?.champion,second=state.players[1]?.champion;
   const intro=first&&second?await loadAiMatchIntro(first,second):{playerOneLine:null,playerTwoLine:null,firstSpeaker:null};
   response.json({state,difficulty:existing.difficulty,intro});return;
  }
  const prepared=await completeAIMatchQuestProgress({...identity,isTestAccount:isTestAccountUser(request.authUser!),outcome:'LOSS',actions:[],prepareOnly:true});
  const state=mode==="BATTLEFIELD"?enableBattlefield(prepared.state,randomInt(0,0x100000000),(await battlefieldStore.read()).rules):prepared.state;
  response.json({...await saveAIQuestStart(identity,state,prepared.difficulty,prepared.startingDeck),intro:prepared.intro});
 }catch(error){response.status(422).json({message:error instanceof Error?error.message:'AI 대전을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.'});}
});

router.post("/ai-match-progress", async (request, response): Promise<void> => {
  const parsed = CompleteAIMatchQuestProgressBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ message: "AI 경기 기록 형식이 올바르지 않습니다." });
    return;
  }
  try {
    const result = await completeAIMatchQuestProgress({
      ...parsed.data,
      userId: request.authUser!.id,
      isTestAccount: isTestAccountUser(request.authUser!),
    });
    response.json({ completed: result.completed, message: result.message,
      reward: result.reward ? { amount: result.reward.amount, sourceType: "MATCH_AI_RESULT" } : null });
  } catch (error) {
    response.status(422).json({
      message: error instanceof Error ? error.message : "AI 경기 Quest 진행을 저장할 수 없습니다.",
    });
  }
});

router.post("/completion-bonus/claim",async(request,response):Promise<void>=>{
 try{response.json(await claimDailyCompletionBonus(request.authUser!.id));}
 catch(error){response.status(422).json({message:error instanceof Error?error.message:"추가 보상을 받을 수 없습니다."});}
});

router.post("/:id/claim", async (request, response): Promise<void> => {
  try {
    const result = await claimDailyQuest(request.authUser!.id, request.params.id);
    response.json({
      assignment: publicDailyQuest(result.assignment),
      reward: result.reward,
      alreadyClaimed: result.alreadyClaimed,
    });
  } catch (error) {
    response.status(422).json({ message: error instanceof Error ? error.message : "일일 퀘스트 보상을 받을 수 없습니다." });
  }
});

export default router;
