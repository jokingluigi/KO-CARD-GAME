import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { configureJsonBodyParsing } from "./lib/request-body";
import { logger } from "./lib/logger";

const app: Express = express();
// Explicit deployment configuration: never trust arbitrary forwarded headers.
const proxyHops=Number(process.env['TRUST_PROXY_HOPS']??0);
if(Number.isInteger(proxyHops)&&proxyHops>0&&proxyHops<=3)app.set('trust proxy',proxyHops);


const configuredCorsOrigins = new Set(
  (process.env["CORS_ORIGINS"] ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
configuredCorsOrigins.add("https://ko-card-game-vr69.onrender.com");

function isAllowedCorsOrigin(origin: string): boolean {
  if (configuredCorsOrigins.has(origin)) return true;
  if (process.env["NODE_ENV"] === "production") return false;
  return (
    /^https?:\/\/localhost(?::\d+)?$/.test(origin) ||
    /^https?:\/\/127\.0\.0\.1(?::\d+)?$/.test(origin) ||
    /^https:\/\/[^/]+\.replit\.dev$/.test(origin)
  );
}

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(
  cors({
    credentials: true,
    origin: (origin, callback) => {
      if (!origin || isAllowedCorsOrigin(origin)) {
        callback(null, origin ?? true);
        return;
      }
      callback(null, false);
    },
  }),
);
configureJsonBodyParsing(app);
app.use(express.urlencoded({ extended: true }));

app.get(
  ["/__test/login/user", "/__test/login/admin"],
  (_request, response) => {
    response.status(404).json({ message: "Not found" });
  },
);

app.use("/api", router);
// 없는 서버 주소는 영어 HTML("Cannot GET …") 대신 한국어 JSON으로 답한다(2026-12-12)
app.use("/api", (_request, response) => {
  response.status(404).json({ message: "요청한 기능을 찾을 수 없어요." });
});

export default app;
