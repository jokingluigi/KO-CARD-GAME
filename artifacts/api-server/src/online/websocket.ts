import {sendImageEmote} from './service';
import {BattleSocketSender} from './socket-sender';
import {recordPerformance} from './performance';
import {sitePresence} from './site-presence';
import {readMaintenance,maintenanceAllows,socketMaintenance} from '../lib/maintenance';
import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { Duplex } from "node:stream";
import { randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import {
  AUTH_SESSION_COOKIE,
  getAuthenticatedUserFromSessionToken,
  getCookieFromHeader,
  type PublicUser,
} from "../lib/auth";
import {
  applyMatchAction,
  attachConnection,
  broadcastExecution,
  isPrimaryConnection,
  markConnectionDisconnected,
  getRuntime,
  matchSeat,
  rejectionMessage,
  snapshotMessage,
  type OnlineMatchConnection,
  type OnlineMatchRuntime,
} from "./service";
import {
  createPrivateRoom,
  detachLobbyConnection,
  joinPrivateRoom,
  joinQuickQueue,
  leavePrivateRoom,
  leaveQuickQueue,
  setPrivateRoomReady,
} from "./lobby";
import { getUserFromWebSocketAuthTicket } from "./websocket-auth";
import type { OnlineClientMessage, OnlineServerMessage } from "./protocol";
import { classifyOnlineClientMessage } from "./client-message-parser";
import { logger } from "../lib/logger";
import {
  classifyOnlineBackgroundFailure,
  runOnlineBackgroundTask,
} from "./background-task";

const ONLINE_WS_PATH = "/api/online-matches/ws";
const performanceReports=new WeakMap<OnlineMatchConnection,number>();

function send(socket: WebSocket, message: OnlineServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function rejectUpgrade(socket: Duplex, status = "401 Unauthorized"): void {
  socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

function runWebSocketBackgroundTask(
  operation: string,
  task: () => Promise<unknown>,
  matchId?: string,
  onFailure?: () => void,
): void {
  runOnlineBackgroundTask(
    task,
    {
      requestId: `${operation}:${randomUUID()}`,
      route: `websocket.${operation}`,
      ...(matchId ? { matchId } : {}),
    },
    (failure) => {
      logger.error(failure, "WebSocket background task failed");
      onFailure?.();
    },
  );
}

export function attachOnlineMatchWebSocket(server: HttpServer): void {
  const webSockets = new WebSocketServer({
    noServer: true,
    // Browsers negotiate this transparently. Full authoritative snapshots
    // remain compatible with older clients and reconnects.
    perMessageDeflate: {
      threshold: 1024,
      serverNoContextTakeover: true,
      clientNoContextTakeover: true,
      concurrencyLimit: 2,
      zlibDeflateOptions: { level: 1 },
    },
  });
  const alive = new WeakSet<WebSocket>();
  webSockets.on('connection', socket => {
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
  });
  // Native ping/pong never enters the game-message/DB authorization path.
  const heartbeat = setInterval(() => {
    for (const socket of webSockets.clients) {
      if (!alive.has(socket)) { socket.terminate(); continue; }
      alive.delete(socket); socket.ping();
    }
  }, 30_000);
  heartbeat.unref();
  server.once('close', () => { clearInterval(heartbeat); for (const socket of webSockets.clients) socket.terminate(); webSockets.close(); });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
    if (url.pathname !== ONLINE_WS_PATH) return;

    runWebSocketBackgroundTask("upgrade", async () => {
      const user = await authenticateUpgrade(request);
      if (!user || !maintenanceAllows((await readMaintenance()).enabled,user.role)) {
        rejectUpgrade(socket);
        return;
      }
      webSockets.handleUpgrade(request, socket, head, (webSocket) => {
        webSockets.emit('connection', webSocket, request);
        handleConnection(webSocket, user);
      });
    }, undefined, () => rejectUpgrade(socket, "500 Internal Server Error"));
  });
}

async function authenticateUpgrade(request: IncomingMessage): Promise<PublicUser | null> {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  const ticket = url.searchParams.get("ticket");
  if (ticket) {
    const user = await getUserFromWebSocketAuthTicket(ticket);
    if (user) return user;
  }

  const token = getCookieFromHeader(request.headers.cookie, AUTH_SESSION_COOKIE);
  return token ? getAuthenticatedUserFromSessionToken(token) : null;
}

function handleConnection(socket: WebSocket, user: PublicUser): void {
  const sender=new BattleSocketSender(socket,()=>!!connection.catalogProtocol,()=>connection.catalogProtocol===2);
  const removePresence = sitePresence.add(user.id, {send: online => send(socket, {type:'SITE_PRESENCE',otherUsersOnline:online})});
  let subscribedRuntime: OnlineMatchRuntime | null = null;
  const connection = {
    userId: user.id,
    nickname: user.nickname,
    catalogProtocol: undefined as 1|2|undefined,
    send: (message) => sender.send(message),
  } satisfies OnlineMatchConnection & { nickname: string };

  const detach = () => {
    sender.dispose();
    removePresence();
    if (subscribedRuntime) {
      const runtime = subscribedRuntime;
      runWebSocketBackgroundTask(
        "match-disconnect",
        () => markConnectionDisconnected(runtime, connection),
        runtime.matchId,
      );
      subscribedRuntime = null;
    }
    runWebSocketBackgroundTask(
      "lobby-detach",
      () => detachLobbyConnection(connection),
    );
  };

  socket.on("close", detach);
  socket.on("error", detach);
  socket.on("message", (raw) => {
    runWebSocketBackgroundTask(
      "message",
      async () => {
        if (!maintenanceAllows((await socketMaintenance.get()).enabled,user.role)) {send(socket,{type:"ERROR",code:"MATCH_UNAVAILABLE",message:"서버 점검 중입니다."});socket.close(1013,"서버 점검");return;}
        return handleMessage(raw.toString(), socket, connection, () => subscribedRuntime, (runtime) => {
        subscribedRuntime = runtime;
      });},
      subscribedRuntime?.matchId,
      () => send(socket, {
        type: "ERROR",
        code: "MATCH_UNAVAILABLE",
        message: "매치 상태를 확인하지 못했습니다. 다시 연결하거나 메인으로 돌아갈 수 있습니다.",
      }),
    );
  });
}

async function handleMessage(
  raw: string,
  socket: WebSocket,
  connection: OnlineMatchConnection & { nickname: string },
  getSubscription: () => OnlineMatchRuntime | null,
  setSubscription: (runtime: OnlineMatchRuntime | null) => void,
): Promise<void> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    send(socket, { type: "ERROR", code: "INVALID_JSON", message: "JSON 메시지를 확인해 주세요." });
    return;
  }
  const classification = classifyOnlineClientMessage(parsed);
  if (classification.kind !== "VALID") {
    send(socket, {
      type: "ERROR",
      code: classification.code,
      message: classification.message,
    });
    return;
  }
  const message: OnlineClientMessage = classification.message;

  if (message.type === "JOIN_QUICK_QUEUE") {
    await joinQuickQueue(connection, message.deckId, message.mode);
    return;
  }
  if (message.type === "LEAVE_QUICK_QUEUE") {
    await leaveQuickQueue(connection);
    return;
  }
  if (message.type === "CREATE_PRIVATE_ROOM") {
    await createPrivateRoom(connection, message.deckId, message.mode);
    return;
  }
  if (message.type === "JOIN_PRIVATE_ROOM") {
    await joinPrivateRoom(connection, message.roomCode, message.deckId);
    return;
  }
  if (message.type === "LEAVE_PRIVATE_ROOM") {
    await leavePrivateRoom(connection);
    return;
  }
  if (message.type === "CLOSE_PRIVATE_ROOM") {
    await leavePrivateRoom(connection, true);
    return;
  }
  if (message.type === "SET_ROOM_READY") {
    await setPrivateRoomReady(connection, message.ready);
    return;
  }

  if (message.type === "SUBSCRIBE") {
    connection.catalogProtocol=message.catalogProtocol===2?2:message.catalogProtocol===1?1:undefined;
    const runtime = await getRuntime(message.matchId);
    if (!runtime || !matchSeat(runtime, connection.userId)) {
      send(socket, { type: "ERROR", code: "FORBIDDEN", message: "참가 중인 매치만 구독할 수 있습니다." });
      return;
    }
    const previous = getSubscription();
    if (previous && previous !== runtime) {
      runWebSocketBackgroundTask(
        "match-disconnect",
        () => markConnectionDisconnected(previous, connection),
        previous.matchId,
      );
    }
    setSubscription(runtime);
    attachConnection(runtime, connection);
    connection.send(snapshotMessage(runtime, connection.userId));
    return;
  }

  if (message.type === "RESYNC") {
    const runtime = await getRuntime(message.matchId);
    if (!runtime || !matchSeat(runtime, connection.userId)) {
      send(socket, { type: "ERROR", code: "FORBIDDEN", message: "참가 중인 매치만 동기화할 수 있습니다." });
      return;
    }
    const previous = getSubscription();
    if (previous && previous !== runtime) {
      runWebSocketBackgroundTask(
        "match-disconnect",
        () => markConnectionDisconnected(previous, connection),
        previous.matchId,
      );
    }
    setSubscription(runtime);
    attachConnection(runtime, connection);
    const snapshot = snapshotMessage(runtime, connection.userId);
    if (snapshot.type !== "MATCH_SNAPSHOT") return;
    connection.send({ ...snapshot, type: "RESYNC_REQUIRED" });
    return;
  }

  if (message.type === "UNSUBSCRIBE") {
    const runtime = getSubscription();
    if (runtime?.matchId === message.matchId) {
      runWebSocketBackgroundTask(
        "match-disconnect",
        () => markConnectionDisconnected(runtime, connection),
        runtime.matchId,
      );
      setSubscription(null);
    }
    return;
  }

  const runtime = getSubscription();
  if (!runtime || runtime.matchId !== message.matchId) {
    send(socket, { type: "ERROR", code: "NOT_SUBSCRIBED", message: "먼저 매치를 구독해야 합니다." });
    return;
  }

  if(message.type==='PERFORMANCE_SAMPLE'){
    const now=Date.now();if(now-(performanceReports.get(connection)??0)<1000)return;performanceReports.set(connection,now);
    if(isPrimaryConnection(runtime,connection))for(const sample of message.samples)recordPerformance('client.'+sample.kind,sample.value);
    return;
  }
  if(message.type === "IMAGE_EMOTE"){
    if(isPrimaryConnection(runtime,connection)){try{await sendImageEmote(runtime,connection.userId,message.requestId,message.itemId??message.slot!);}catch{send(socket,{type:'ERROR',code:'IMAGE_EMOTE_UNAVAILABLE',message:'이모티콘 보유 정보를 확인하지 못했습니다.'});}}
    return;
  }
  try {
    if (!isPrimaryConnection(runtime, connection)) {
      send(socket, {
        type: "ACTION_REJECTED",
        matchId: runtime.matchId,
        requestId: message.requestId,
        code: "NOT_PRIMARY_CONNECTION",
        message: "다른 창에서 이 대전에 접속했습니다.",
        currentVersion: runtime.version,
      });
      return;
    }
    const result = await applyMatchAction(
      message.matchId,
      connection.userId,
      message.requestId,
      message.expectedVersion,
      message.action,
      connection,
    );
    if (!result.ok) {
      send(socket, rejectionMessage(result));
      return;
    }

    broadcastExecution(result);
    if (runtime.state.status === "FINISHED") {
      setSubscription(null);
    }
  } catch (error) {
    logger.error(
      classifyOnlineBackgroundFailure(error, {
        requestId: message.requestId,
        route: "websocket.match-action",
        matchId: runtime.matchId,
      }),
      "Online match action failed",
    );
    send(socket, {
      type: "ERROR",
      code: "MATCH_ACTION_FAILED",
      message: "매치 action을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    });
  }
}
