/** Session-only attribution and bounded, anonymous events. No credentials or URL queries. */
export type JourneyEvent =
  | "landing_visit"
  | "trial_click"
  | "practice_start"
  | "practice_complete"
  | "signup_start"
  | "signup_complete"
  | "first_ai_start"
  | "first_ai_complete";
export type JourneyAudience = "visitor" | "player" | "internal";
const attributionKey = "ko-visitor-attribution-v1";
const journalKey = "ko-visitor-journey-v1";
const utmKeys = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
] as const;
export function safeAttribution(search: string): Record<string, string> {
  const params = new URLSearchParams(search);
  return Object.fromEntries(
    utmKeys.flatMap((key) => {
      const value = params.get(key);
      // Labels only. Reject URLs, emails, long IDs and arbitrary payloads.
      return value && /^[a-zA-Z0-9가-힣_-]{1,64}$/.test(value)
        ? [[key, value]]
        : [];
    }),
  );
}
export function safeEntryDestination(value: string | null): string {
  return value && ["/", "/decks", "/ai-match", "/tutorial"].includes(value)
    ? value
    : "/";
}
export function journeyAudience(
  user?: { role?: string; isTestAccount?: boolean } | null,
  hostname?: string,
): JourneyAudience {
  if (
    user?.isTestAccount ||
    user?.role === "ADMIN" ||
    ["localhost", "127.0.0.1"].includes(hostname ?? "")
  )
    return "internal";
  return user ? "player" : "visitor";
}
export function recordJourney(
  event: JourneyEvent,
  user?: { role?: string; isTestAccount?: boolean } | null,
) {
  try {
    const current = safeAttribution(location.search);
    if (Object.keys(current).length)
      sessionStorage.setItem(attributionKey, JSON.stringify(current));
    const attribution = safeAttribution(
      new URLSearchParams(
        JSON.parse(sessionStorage.getItem(attributionKey) ?? "{}"),
      ).toString(),
    );
    const audience = journeyAudience(user, location.hostname);
    const raw = JSON.parse(sessionStorage.getItem(journalKey) ?? "[]");
    const journal = Array.isArray(raw) ? raw.slice(-39) : [];
    // One funnel milestone per tab. Does not record lesson IDs, players or card data.
    if (journal.some((e) => e?.event === event)) return;
    let session = sessionStorage.getItem("ko-visitor-session-v1");
    if (!session) {
      session = crypto.randomUUID();
      sessionStorage.setItem("ko-visitor-session-v1", session);
    }
    const detail = { event, audience, attribution, session };
    sessionStorage.setItem(journalKey, JSON.stringify([...journal, detail]));
    window.dispatchEvent(new CustomEvent("ko:visitor-journey", { detail }));
    if (audience !== "internal")
      void fetch(
        `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/visitor-events`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(detail),
          keepalive: true,
          signal: AbortSignal.timeout(3000),
        },
      ).catch(() => {});
  } catch {
    /* Disabled storage never blocks playing or authentication. */
  }
}
