/**
 * 배포 직후 그림 미리 줄여 두기.
 * Render 서버는 배포·재시작 때마다 줄여 둔 그림 보관함이 비워진다. 그래서 배포 직후 첫 플레이어들은
 * 그림 한 장에 몇 초씩 기다렸다(2026-12-03 측정: 챔피언 그림 40장 34초).
 * 서버가 켜지고 잠시 뒤, 공개된 챔피언(스프라이트 포함)·카드 그림을 화면이 실제로 요청하는 폭으로
 * 한 장씩 천천히 줄여 둔다. 플레이어 요청이 있으면 그쪽이 먼저다.
 */
import { CardImageStorage } from "./object-storage";
import { prewarmThumbnails, type PrewarmItem } from "./image-delivery";
import { logger } from "./logger";

const STORAGE_PATH = /\/api\/storage(\/objects\/uploads\/(card-images)\/[^"\s?#]+\.(?:png|jpe?g))/gi;
/** 챔피언(스프라이트): 휴대폰 640 · 512, PC 1024 / 카드: 256 · 384 (화면이 고르는 폭) */
const CHAMPION_WIDTHS = [640, 1024, 512];
const CARD_WIDTHS = [384, 256];

export function collectImagePaths(json: unknown): string[] {
  const text = JSON.stringify(json ?? null);
  const found = new Set<string>();
  for (const match of text.matchAll(STORAGE_PATH)) found.add(match[1]!);
  return [...found];
}

export function prewarmPlan(championPaths: string[], cardPaths: string[], download: (objectPath: string) => Promise<{ buffer: Buffer; contentType: string | null } | null>): PrewarmItem[] {
  const item = (objectPath: string, width: number): PrewarmItem => ({ objectPath, folder: "card-images", width, download: () => download(objectPath) });
  const champions = new Set(championPaths);
  const cards = cardPaths.filter((p) => !champions.has(p));
  return [
    ...CHAMPION_WIDTHS.flatMap((w) => [...champions].map((p) => item(p, w))),
    ...CARD_WIDTHS.flatMap((w) => cards.map((p) => item(p, w))),
  ];
}

export function startImagePrewarm(port: number, delayMs = Number(process.env["IMAGE_PREWARM_DELAY_MS"] ?? 8000)) {
  if (process.env["IMAGE_PREWARM"] === "off") return;
  const timer = setTimeout(async () => {
    try {
      const base = `http://127.0.0.1:${port}/api`;
      const [champions, cards] = await Promise.all([
        fetch(`${base}/champions`).then((r) => (r.ok ? r.json() : null)),
        fetch(`${base}/cards`).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (!champions && !cards) { logger.info("image prewarm skipped (catalog unavailable, e.g. maintenance)"); return; }
      const storage = new CardImageStorage();
      const plan = prewarmPlan(collectImagePaths(champions), collectImagePaths(cards), (p) => storage.download(p));
      const started = Date.now();
      const result = await prewarmThumbnails(plan);
      logger.info({ ...result, total: plan.length, seconds: Math.round((Date.now() - started) / 1000) }, "image prewarm finished");
    } catch (err) {
      logger.warn({ err }, "image prewarm failed");
    }
  }, delayMs);
  timer.unref?.();
}
