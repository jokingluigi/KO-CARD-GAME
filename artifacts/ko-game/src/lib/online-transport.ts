export const ONLINE_WS_PATH = "/api/online-matches/ws";
export const ONLINE_WS_TICKET_PATH = "/api/online-matches/ws-ticket";
export const PRODUCTION_ONLINE_WS_ORIGIN = "https://ko-card-game.onrender.com";
const PRODUCTION_STATIC_HOST = "ko-card-game-vr69.onrender.com";

function normalizedBasePath(baseUrl: string): string {
  return baseUrl.replace(/\/$/, "");
}

export function onlineApiUrl(path: string, baseUrl: string): string {
  return `${normalizedBasePath(baseUrl)}${path}`;
}

export function onlineWebSocketUrl(
  ticket: string | undefined,
  options: {
    production: boolean;
    baseUrl: string;
    protocol: string;
    host: string;
  },
): string {
  const query = ticket ? `?ticket=${encodeURIComponent(ticket)}` : "";
  // 배포용으로 빌드했다는 사실만으로 테스트 서버의 접속권을 운영 서버에 보내지 않는다.
  // 정적 운영 사이트만 별도 API 서버에 연결하고, 별도 테스트 배포는 자기 서버를 사용한다.
  if (options.production && options.host === PRODUCTION_STATIC_HOST)
    return `wss://${new URL(PRODUCTION_ONLINE_WS_ORIGIN).host}${ONLINE_WS_PATH}${query}`;
  const protocol = options.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${options.host}${normalizedBasePath(options.baseUrl)}${ONLINE_WS_PATH}${query}`;
}
