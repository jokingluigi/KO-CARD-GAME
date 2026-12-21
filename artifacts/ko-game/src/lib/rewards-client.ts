import type { GameState } from '@/game';
import { submitWithReceipt } from './reward-receipt';
import type { AIMatchQuestProgressInput } from "@workspace/api-client-react";

const base = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { message?: string };
    throw new Error(body.message ?? "요청을 처리하지 못했어요.");
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}

export type DailyQuest = {
  platform?: {questType:"DAILY"|"SEASON";seasonId:string|null;version:number;rewards:Array<{rewardType:string;rewardAmount:number;rewardTargetId:string|null}>};
  id: string;
  definitionId: string;
  assignmentDate: string;
  slot: number;
  title: string;
  description: string;
  objectiveType: string;
  cardType: string | null;
  targetValue: number;
  rewardType: string;
  rewardAmount: number;
  rewardTargetId: string | null;
  progress: number;
  status: "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "CLAIMED";
  claimedAt: string | null;
};

export type AttendanceDay = {
  dayIndex: number;
  rewardType: string;
  rewardAmount: number;
  rewardTargetId: string | null;
  enabled: boolean;
  state: "CLAIMED" | "AVAILABLE" | "LOCKED";
};

export type AttendanceData = {
  today: string;
  nextDayIndex: number | null;
  cycle?: number;
  repeats?: boolean;
  definitions: AttendanceDay[];
  claims: Array<{
    id: string;
    claimDate: string;
    dayIndex: number;
    rewardType: string;
    rewardAmount: number;
    rewardTargetId: string | null;
    claimedAt: string;
  }>;
};

export type RewardAdminData = {
  settings: Array<{ key: string; rewardType: string; amount: number; enabled: boolean }>;
  dailyQuests: Array<{
    id: string;
    title: string;
    description: string;
    schemaVersion?: string;
    condition?: unknown;
    objectiveType: string;
    cardType: string | null;
    targetValue: number;
    rewardType: string;
    rewardAmount: number;
    rewardTargetId: string | null;
    enabled: boolean;
  }>;
  attendance: Array<{ dayIndex: number; rewardType: string; rewardAmount: number; rewardTargetId: string | null; enabled: boolean }>;
  rewardType: string;
  rewardTypes: string[];
  objectiveTypes: string[];
};

export type DailyCompletionBonus = {
 date:string;targetValue:number;progress:number;enabled:boolean;
 rewardType:string;rewardAmount:number;rewardTargetId:string|null;
 status:"DISABLED"|"IN_PROGRESS"|"COMPLETED"|"CLAIMED";claimedAt:string|null;
};
export const claimDailyCompletionBonus=()=>request<{bonus:DailyCompletionBonus;reward:unknown;alreadyClaimed:boolean}>("/daily-quests/completion-bonus/claim",{method:"POST"});
export const fetchDailyQuests = (options?:{signal?:AbortSignal}) => request<{ assignments: DailyQuest[]; completionBonus?:DailyCompletionBonus; seasons?: Array<{id:string;name:string;endsAt:string}>; timezone?:string }>("/daily-quests",options);
export const completeAIMatchQuestProgress = (body: AIMatchQuestProgressInput) =>
  submitWithReceipt(
    () => request<{ completed: boolean; message?: string; reward: { amount: number; sourceType: string } | null }>("/daily-quests/ai-match-progress", { method: "POST", body: JSON.stringify(body) }),
    async () => {
      const receipt = await request<{ completed?:boolean; reward: { amount: number; sourceType: string } | null }>(`/daily-quests/ai-match-progress/${encodeURIComponent(body.matchId)}/reward`);
      return receipt.reward ? { completed: receipt.completed===true, reward: receipt.reward } : null;
    },
  );
export const claimDailyQuest = (id: string) => request<{ assignment: DailyQuest; reward: { amount: number; balanceAfter: number } | null; alreadyClaimed: boolean }>(`/daily-quests/${encodeURIComponent(id)}/claim`, { method: "POST" });
export const fetchAttendance = (options?:{signal?:AbortSignal}) => request<AttendanceData>("/attendance",options);
export const claimAttendance = () => request<{ attendance: AttendanceData; reward: { amount: number; balanceAfter: number } | null; alreadyClaimed: boolean }>("/attendance/claim", { method: "POST" });
export const fetchRewardAdminData = () => request<RewardAdminData>("/admin/rewards");
export type RewardCatalogCard = { id: string; name: string; imageUrl: string | null; status: string; isToken: boolean; isChampionToken: boolean };
export type RewardCatalogPack = { id: string; name: string; imageUrl: string | null; status: string; deletedAt: string | null };
export type RewardCatalogChampion = { id: string; name: string; imageUrl: string | null; status: string };
export const fetchRewardCatalogs = () => Promise.all([
  request<{ cards: RewardCatalogCard[] }>("/cards"),
  request<{ packs: RewardCatalogPack[] }>("/packs"),
  request<{ champions: RewardCatalogChampion[] }>("/champions"),
]).then(([cards, packs, champions]) => ({ cards: cards.cards, packs: packs.packs, champions: champions.champions }));
export const saveMatchRewardSettings = (body: { winAmount: number; lossAmount: number; enabled: boolean }) => request<{ updated: boolean }>("/admin/rewards/match", { method: "PATCH", body: JSON.stringify(body) });
export const createDailyQuest = (body: object) => request("/admin/rewards/daily-quests", { method: "POST", body: JSON.stringify(body) });
export const updateDailyQuest = (id: string, body: object) => request(`/admin/rewards/daily-quests/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) });
export const upsertAttendanceReward = (body: object) => request("/admin/rewards/attendance", { method: "POST", body: JSON.stringify(body) });
export const updateAttendanceReward = (dayIndex: number, body: object) => request(`/admin/rewards/attendance/${dayIndex}`, { method: "PATCH", body: JSON.stringify(body) });
export const fetchOnlineMatchRewards = (matchId: string) => request<{
  status: string;
  winnerUserId: string | null;
  rewardEnabled: boolean;
  grants: Array<{ sourceType: string; amount: number; rewardType: string; balanceAfter: number; createdAt: string }>;
}>(`/online-matches/${encodeURIComponent(matchId)}/rewards`);

export const prepareAIMatchQuest = (body:{deckId:string;aiDeckId:string;matchId:string;mode?:"STANDARD"|"BATTLEFIELD"}) => request<{state:GameState;difficulty:'NORMAL'|'HARD'|'BOSS';intro?:import('./ai-match-opening').MatchIntroDialogue}>('/daily-quests/ai-match-start',{method:'POST',body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
