import { Router, type Request } from "express";
import { z } from "zod";
const label = z.string().regex(/^[a-zA-Z0-9가-힣_-]{1,64}$/);
export const visitorEventSchema = z
  .object({
    event: z.enum([
      "landing_visit",
      "trial_click",
      "practice_start",
      "practice_complete",
      "signup_start",
      "signup_complete",
      "first_ai_start",
      "first_ai_complete",
    ]),
    session: z.string().uuid(),
    audience: z.enum(["visitor", "player", "internal"]),
    attribution: z
      .object({
        utm_source: label.optional(),
        utm_medium: label.optional(),
        utm_campaign: label.optional(),
        utm_term: label.optional(),
        utm_content: label.optional(),
      })
      .strict(),
  })
  .strict();
type User = { role?: string; isTestAccount?: boolean } | null;
/** Small, bounded collector. Structured logs only: no schema migration or account writes. */
export function createVisitorEventsRouter(
  authenticate: (req: Request) => Promise<User>,
) {
  const router = Router();
  const windows = new Map<string, { at: number; count: number }>();
  router.post("/", async (req, res, next) => {
    const parsed = visitorEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.sendStatus(400);
      return;
    }
    const now = Date.now(),
      key = req.ip ?? "unknown";
    // Bound both storage and request work. IP is used in memory only, never logged here.
    if (windows.size >= 1000)
      for (const [k, v] of windows) if (now - v.at >= 60000) windows.delete(k);
    const prior = windows.get(key);
    if (prior && now - prior.at < 60000 && prior.count >= 30) {
      res.sendStatus(429);
      return;
    }
    if (!prior || now - prior.at >= 60000) {
      if (windows.size >= 1000) {
        res.sendStatus(429);
        return;
      }
      windows.set(key, { at: now, count: 1 });
    } else prior.count++;
    try {
      const user = await authenticate(req);
      const audience =
        user?.isTestAccount ||
        user?.role === "ADMIN" ||
        parsed.data.audience === "internal"
          ? "internal"
          : user
            ? "player"
            : "visitor";
      if (audience !== "internal")
        req.log.info(
          { visitorJourney: { ...parsed.data, audience } },
          "Visitor journey milestone",
        );
      res.sendStatus(202);
    } catch (error) {
      next(error);
    }
  });
  return router;
}
