import type {MatchMode} from '@workspace/game-engine';
import type {MatchCosmetics,ImageEmoteEvent} from '@workspace/cosmetics';
import {CatalogDecoder,type CatalogWire} from '@workspace/game-engine/online-catalog';
import type {MatchRecap} from '@workspace/game-engine';
import type { OnlineActionPayload } from "./online-match-protocol";
import {
  ONLINE_WS_TICKET_PATH,
  onlineApiUrl,
  onlineWebSocketUrl,
} from "./online-transport";

export type LobbyDeckSummary = { deckId: string; deckName: string; championName: string | null };
export type LobbyOpponentSummary = { nickname: string; championName: string | null; deckName: string };
export type LobbyRoomMember = LobbyDeckSummary & { userId: string; nickname: string; ready: boolean };
export type LobbyRoomState = { mode?: MatchMode; roomId: string; roomCode: string; host: LobbyRoomMember; guest: LobbyRoomMember | null; youAreHost: boolean };

export type OnlineLobbyMessage =
  | { type: 'QUICK_AI_MATCH_FOUND'; matchId: string }
  | { type: "QUICK_QUEUE_JOINED"; deck: LobbyDeckSummary }
  | { type: "QUICK_QUEUE_LEFT"; reason?: string }
  | { type: "MATCH_FOUND"; matchId: string; opponent?: LobbyOpponentSummary }
  | { type: "PRIVATE_ROOM_CREATED"; room: LobbyRoomState }
  | { type: "PRIVATE_ROOM_JOINED"; room: LobbyRoomState }
  | { type: "PRIVATE_ROOM_UPDATED"; room: LobbyRoomState }
  | { type: "PRIVATE_ROOM_LEFT"; roomId?: string; message?: string }
  | { type: "PRIVATE_ROOM_CLOSED"; roomId?: string; message?: string }
  | { type: "MATCH_STARTING"; matchId: string; opponent?: LobbyOpponentSummary }
  | { type: "LOBBY_ERROR" | "ERROR"; code: string; message: string };

type MatchPayload = {
 acknowledgedRequests?:Array<{requestId:string;version:number}>;
 catalogWire?:CatalogWire;
 cosmetics?:MatchCosmetics;
 cosmeticEmotes?:ImageEmoteEvent[];
  matchId: string; version: number; state: unknown; events: unknown[];
  recap?:MatchRecap|null;
  serverTime: number; turnStartedAt: number | null; turnDeadlineAt: number | null;
  gameplayStartsAt: number | null;
  publicPlayers: Array<{
    seat: "PLAYER_ONE" | "PLAYER_TWO";
    displayName: string;
    championDefinitionId: string;
    championName: string;
    portraitUrl: string | null;
    dialogueLine: string | null;
  }>;
  introFirstSpeaker: "PLAYER_ONE" | "PLAYER_TWO" | null;
  connectionStates: Record<"PLAYER_ONE" | "PLAYER_TWO", "CONNECTED" | "DISCONNECTED_GRACE" | "FORFEITED">;
};
export type OnlineMatchMessage =
 | ImageEmoteEvent
  | ({ type: "MATCH_SNAPSHOT"; seat: "PLAYER_ONE" | "PLAYER_TWO" } & MatchPayload)
  | ({ type: "ACTION_ACCEPTED"; requestId: string } & MatchPayload)
  | { type: "ACTION_REJECTED"; matchId: string; requestId?: string; code: string; message: string; currentVersion: number }
  | ({ type: "MATCH_ENDED" | "RESYNC_REQUIRED" } & MatchPayload)
  | { type: "MATCH_CONNECTION_STATUS"; matchId: string; playerId: "PLAYER_ONE" | "PLAYER_TWO"; status: "CONNECTED" | "DISCONNECTED_GRACE" | "FORFEITED"; reconnectDeadlineAt: number | null; serverTime: number }
  | { type: "SESSION_REPLACED"; matchId: string; message: string };
export type OnlineServerMessage = OnlineLobbyMessage | OnlineMatchMessage | {type:'SITE_PRESENCE';otherUsersOnline:boolean};

export type OnlineLobbyClientMessage =
 | {type:'PERFORMANCE_SAMPLE';matchId:string;samples:Array<{kind:'actionAckMs'|'frameGapMs'|'stateApplyMs';value:number}>}
 | {type:"IMAGE_EMOTE";matchId:string;requestId:string;slot?:number;itemId?:string}
  | { type: "JOIN_QUICK_QUEUE"; deckId: string; mode?: MatchMode }
  | { type: "LEAVE_QUICK_QUEUE" }
  | { type: "CREATE_PRIVATE_ROOM"; deckId: string; mode?: MatchMode }
  | { type: "JOIN_PRIVATE_ROOM"; roomCode: string; deckId: string }
  | { type: "LEAVE_PRIVATE_ROOM"; roomId: string }
  | { type: "CLOSE_PRIVATE_ROOM"; roomId: string }
  | { type: "SET_ROOM_READY"; roomId: string; ready: boolean }
  | { type: "SUBSCRIBE" | "UNSUBSCRIBE" | "RESYNC"; matchId: string; catalogProtocol?:1|2 }
  | { type: "MATCH_ACTION"; matchId: string; requestId: string; expectedVersion: number; action: OnlineActionPayload };

export type OnlineLobbyConnectionState = "idle" | "connecting" | "open" | "closed" | "error";
export type OnlineLobbyListener = (message: OnlineServerMessage) => void;
export type OnlineLobbyConnectionListener = (state: OnlineLobbyConnectionState) => void;

async function requestWebSocketTicket(): Promise<string> {
  const response = await fetch(onlineApiUrl(ONLINE_WS_TICKET_PATH, import.meta.env.BASE_URL), { method: "POST", credentials: "include" });
  if (!response.ok) throw new Error("온라인 서버 인증 ticket을 발급받지 못했어요.");
  const body = (await response.json()) as { ticket?: unknown };
  if (typeof body.ticket !== "string" || !body.ticket) throw new Error("온라인 서버 인증 ticket 응답이 올바르지 않아요.");
  return body.ticket;
}

export type AbandonOnlineMatchStatus = "ABANDONED" | "ALREADY_TERMINAL" | "NOT_FOUND";

export async function abandonOnlineMatch(matchId: string): Promise<AbandonOnlineMatchStatus> {
  const basePath = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const response = await fetch(
    `${basePath}/api/online-matches/${encodeURIComponent(matchId)}/abandon`,
    { method: "POST", credentials: "include" },
  );
  const body = await response.json().catch(() => null) as {
    status?: unknown;
    message?: unknown;
  } | null;
  if (!response.ok) {
    throw new Error(
      typeof body?.message === "string"
        ? body.message
        : "경기를 안전하게 종료하지 못했어요. 다시 시도해 주세요.",
    );
  }
  if (
    body?.status === "ABANDONED" ||
    body?.status === "ALREADY_TERMINAL" ||
    body?.status === "NOT_FOUND"
  ) {
    return body.status;
  }
  throw new Error("경기 종료 응답을 확인하지 못했어요. 다시 시도해 주세요.");
}

function websocketUrl(ticket?: string): string {
  return onlineWebSocketUrl(ticket, {
    production: import.meta.env.PROD,
    baseUrl: import.meta.env.BASE_URL,
    protocol: window.location.protocol,
    host: window.location.host,
  });
}

class OnlineLobbyClient {
  private socket: WebSocket | null = null;
  private actionTimes=new Map<string,number>();
  private performanceSamples:Array<{kind:'actionAckMs'|'frameGapMs'|'stateApplyMs';value:number}>=[];
  sample(kind:'actionAckMs'|'frameGapMs'|'stateApplyMs',value:number){if(Number.isFinite(value)&&value>=0&&value<=60000){this.performanceSamples.push({kind,value});if(this.performanceSamples.length>100)this.performanceSamples.shift();}}
  flushPerformance(matchId:string){if(this.socket?.readyState===WebSocket.OPEN&&this.performanceSamples.length){const samples=this.performanceSamples.splice(0,50);this.send({type:'PERFORMANCE_SAMPLE',matchId,samples});}}
  private connectionState: OnlineLobbyConnectionState = "idle";
  private readonly listeners = new Set<OnlineLobbyListener>();
  private readonly connectionListeners = new Set<OnlineLobbyConnectionListener>();
  private lastHandoff: Extract<OnlineLobbyMessage, { type: "MATCH_FOUND" | "MATCH_STARTING" }> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private shouldReconnect = true;
  private openingSocket = false;
  private socketGeneration = 0;
  private offlineNoticeSent = false;
  private sitePresence: boolean | null = null;
  private readonly presenceListeners = new Set<(others: boolean | null) => void>();
  onSitePresence(listener: (others: boolean | null) => void) {
    this.presenceListeners.add(listener); listener(this.sitePresence);
    return () => { this.presenceListeners.delete(listener); };
  }
  private updatePresence(value: boolean | null) {
    this.sitePresence = value; this.presenceListeners.forEach(listener => listener(value));
  }

  get state() {
    return this.connectionState;
  }
  get diagnostics() {
    return {
      generation: this.socketGeneration,
      readyState: this.socket?.readyState ?? null,
      connectionState: this.connectionState,
      reconnectScheduled: this.reconnectTimer !== null,
    };
  }
  private trace(event: string, details: Record<string, string | number | boolean | null> = {}) {
    console.info("[KO online WS]", { event, ...this.diagnostics, ...details });
  }

  onMessage(listener: OnlineLobbyListener) {
    this.listeners.add(listener);
    if (this.lastHandoff) {
      const handoff = this.lastHandoff;
      this.lastHandoff = null;
      queueMicrotask(() => { if (this.listeners.has(listener)) listener(handoff); });
    }
    return () => this.listeners.delete(listener);
  }
  onConnectionState(listener: OnlineLobbyConnectionListener) {
    this.connectionListeners.add(listener); listener(this.connectionState);
    return () => this.connectionListeners.delete(listener);
  }
  connect() {
    this.shouldReconnect = true;
    if (
      this.openingSocket ||
      (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING))
    ) {
      this.trace("connect-already-active");
      return;
    }
    this.setConnectionState("connecting");
    const generation = ++this.socketGeneration;
    this.trace("connect-start");
    void this.openSocket(generation);
  }
  reconnectNow() {
    this.trace("manual-reconnect");
    this.shouldReconnect = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
    const generation = ++this.socketGeneration;
    this.openingSocket = false;
    const previous = this.socket;
    this.socket = null;
    previous?.close();
    this.setConnectionState("connecting");
    void this.openSocket(generation);
  }
  private async openSocket(generation: number) {
    this.openingSocket = true;
    let ticket: string | undefined;
    try { if (import.meta.env.PROD) ticket = await requestWebSocketTicket(); }
    catch {
      if (generation !== this.socketGeneration) return;
      this.trace("ticket-failed");
      this.openingSocket = false;
      this.setConnectionState("error");
      this.scheduleReconnect();
      return;
    }
    if (!this.shouldReconnect || generation !== this.socketGeneration) {
      if (generation === this.socketGeneration) this.openingSocket = false;
      return;
    }
    let socket: WebSocket;
    try {
      socket = new WebSocket(websocketUrl(ticket));
    } catch {
      this.trace("socket-constructor-failed");
      this.openingSocket = false;
      this.setConnectionState("error");
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    this.openingSocket = false;
    this.trace("socket-created");
    socket.addEventListener("open", () => {
      if (this.socket !== socket || generation !== this.socketGeneration) {
        this.trace("stale-open-ignored", { eventGeneration: generation });
        socket.close();
        return;
      }
      this.trace("socket-open");
      this.reconnectAttempt = 0;
      this.offlineNoticeSent = false;
      this.setConnectionState("open");
    });
    const catalogDecoder=new CatalogDecoder();
    socket.addEventListener("message", (event) => {
      if (this.socket !== socket || generation !== this.socketGeneration) return;
      try {
        const parsed = JSON.parse(String(event.data)) as OnlineServerMessage;
        const message = catalogDecoder.decode(parsed);
        if(!message){if('matchId' in parsed)this.send({type:'RESYNC',matchId:parsed.matchId});return;}
        if(message.type==='ACTION_ACCEPTED'){
          for(const ack of [{requestId:message.requestId,version:message.version},...message.acknowledgedRequests??[]]){
            const sent=this.actionTimes.get(ack.requestId);if(sent!==undefined){this.sample('actionAckMs',performance.now()-sent);this.actionTimes.delete(ack.requestId);}
          }
        }
        if (message && typeof message.type === "string") {
          if (message.type === 'SITE_PRESENCE') {
            if (typeof message.otherUsersOnline === 'boolean') this.updatePresence(message.otherUsersOnline);
            return;
          }
          if (["MATCH_SNAPSHOT", "MATCH_CONNECTION_STATUS", "ERROR", "SESSION_REPLACED"].includes(message.type)) {
            this.trace("match-message", {
              type: message.type,
              matchId: "matchId" in message && typeof message.matchId === "string" ? message.matchId : null,
              listenerCount: this.listeners.size,
            });
          }
          if (message.type === "MATCH_FOUND" || message.type === "MATCH_STARTING") this.lastHandoff = message;
          this.listeners.forEach((listener) => listener(message));
        }
      } catch {
        this.trace("message-parse-or-listener-failed");
        this.listeners.forEach((listener) => listener({ type: "LOBBY_ERROR", code: "INVALID_SERVER_MESSAGE", message: "온라인 서버 응답을 해석하지 못했어요." }));
      }
    });
    socket.addEventListener("error", () => {
      if (this.socket === socket && generation === this.socketGeneration) {
        this.trace("socket-error", { eventGeneration: generation });
        this.socket = null;
        this.setConnectionState("error");
        socket.close();
        this.scheduleReconnect();
      } else {
        this.trace("stale-error-ignored", { eventGeneration: generation });
      }
    });
    socket.addEventListener("close", () => {
      if (this.socket === socket && generation === this.socketGeneration) {
        this.trace("socket-close", { eventGeneration: generation });
        this.socket = null;
        this.setConnectionState("closed");
        this.scheduleReconnect();
      } else {
        this.trace("stale-close-ignored", { eventGeneration: generation });
      }
    });
  }
  close() {
    this.trace("client-close");
    this.shouldReconnect = false;
    this.socketGeneration += 1;
    this.openingSocket = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null; this.socket?.close(); this.socket = null; this.setConnectionState("closed");
  }
  send(message: OnlineLobbyClientMessage) {
    if (this.socket?.readyState !== WebSocket.OPEN) {
      // Background resync/cleanup uses the connection banner, not repeated action errors.
      const background = ["SUBSCRIBE", "UNSUBSCRIBE", "RESYNC"].includes(message.type);
      if (!background && !this.offlineNoticeSent) {
        this.offlineNoticeSent = true;
        this.listeners.forEach((listener) => listener({ type: "LOBBY_ERROR", code: "OFFLINE", message: "연결이 끊겨 요청을 보내지 못했어요. 재연결 후 다시 시도해 주세요." }));
      }
      if (this.shouldReconnect) {
        this.setConnectionState("connecting");
        this.scheduleReconnect();
      }
      return false;
    }
    if(message.type==='MATCH_ACTION'){this.actionTimes.set(message.requestId,performance.now());if(this.actionTimes.size>64)this.actionTimes.delete(this.actionTimes.keys().next().value!);}
    this.socket.send(JSON.stringify(message.type==='SUBSCRIBE'?{...message,catalogProtocol:2}:message)); return true;
  }
  private setConnectionState(state: OnlineLobbyConnectionState) {
    if (state !== 'open') this.updatePresence(null);
    if (this.connectionState !== state) this.trace("connection-state-change", { from: this.connectionState, to: state });
    this.connectionState = state; this.connectionListeners.forEach((listener) => listener(state));
  }
  private scheduleReconnect() {
    if (!this.shouldReconnect || this.reconnectTimer) return;
    const delay = Math.min(500 * 2 ** this.reconnectAttempt, 8000); this.reconnectAttempt += 1;
    this.trace("reconnect-scheduled", { delayMs: delay });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.trace("reconnect-timer-fired");
      this.connect();
    }, delay);
  }
}
let sharedClient: OnlineLobbyClient | null = null;
export function getOnlineLobbyClient() {
  if (!sharedClient) sharedClient = new OnlineLobbyClient();
  return sharedClient;
}
