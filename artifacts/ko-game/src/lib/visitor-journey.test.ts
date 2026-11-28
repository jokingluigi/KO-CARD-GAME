import assert from "node:assert/strict";
import test from "node:test";
import {
  safeAttribution,
  safeEntryDestination,
  journeyAudience,
} from "./visitor-journey";
test("auth return destination is local and allowlisted; external and query payloads are rejected", () => {
  for (const value of [
    "https://evil.test",
    "//evil.test",
    "/\\evil.test",
    "/admin",
    "/decks?token=secret",
    "/%2f%2fevil.test",
    null,
  ])
    assert.equal(safeEntryDestination(value), "/");
  for (const value of ["/decks", "/ai-match", "/tutorial", "/"])
    assert.equal(safeEntryDestination(value), value);
});
test("attribution preserves only bounded campaign labels, excluding email, URLs, credentials and unrelated queries", () => {
  assert.deepEqual(
    safeAttribution(
      "?utm_source=discord&utm_medium=social&utm_campaign=시즌4&token=secret&email=a@b.com",
    ),
    { utm_source: "discord", utm_medium: "social", utm_campaign: "시즌4" },
  );
  assert.deepEqual(
    safeAttribution(
      "?utm_source=a@b.com&utm_medium=https://evil.test&utm_campaign=" +
        "x".repeat(65),
    ),
    {},
  );
});
test("local development, admins and marked test accounts are excluded from ordinary player counts", () => {
  assert.equal(journeyAudience(null, "localhost"), "internal");
  assert.equal(journeyAudience({ role: "ADMIN" }, "game.test"), "internal");
  assert.equal(
    journeyAudience({ isTestAccount: true }, "game.test"),
    "internal",
  );
  assert.equal(journeyAudience({ role: "USER" }, "game.test"), "player");
  assert.equal(journeyAudience(null, "game.test"), "visitor");
});
test("journey milestones deduplicate in a tab, preserve campaign across routes, and tolerate disabled storage", async () => {
  const { recordJourney } = await import("./visitor-journey");
  const previous = Object.fromEntries(
    ["window", "location", "sessionStorage"].map((k) => [
      k,
      Object.getOwnPropertyDescriptor(globalThis, k),
    ]),
  );
  const values = new Map<string, string>();
  const target = new EventTarget();
  const records: unknown[] = [];
  target.addEventListener("ko:visitor-journey", (e) =>
    records.push((e as CustomEvent).detail),
  );
  const location = {
    search: "?utm_source=discord&token=secret",
    hostname: "localhost",
  };
  try {
    Object.defineProperties(globalThis, {
      window: { configurable: true, value: target },
      location: { configurable: true, value: location },
      sessionStorage: {
        configurable: true,
        value: {
          getItem: (k: string) => values.get(k) ?? null,
          setItem: (k: string, v: string) => values.set(k, v),
        },
      },
    });
    recordJourney("landing_visit");
    recordJourney("landing_visit");
    location.search = "";
    recordJourney("trial_click");
    assert.equal(records.length, 2);
    assert.deepEqual((records[1] as { attribution: unknown }).attribution, {
      utm_source: "discord",
    });
    assert.doesNotMatch(
      values.get("ko-visitor-journey-v1")!,
      /token|secret|email/,
    );
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      get() {
        throw Error("disabled");
      },
    });
    assert.doesNotThrow(() => recordJourney("practice_start"));
  } finally {
    for (const [key, descriptor] of Object.entries(previous))
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
  }
});
