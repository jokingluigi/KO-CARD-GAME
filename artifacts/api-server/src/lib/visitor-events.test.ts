import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {
  createVisitorEventsRouter,
  visitorEventSchema,
} from "./visitor-events";
const event = {
  event: "landing_visit",
  session: "3a8b9d6c-19d0-4e39-a4da-5364c957e15c",
  audience: "visitor",
  attribution: { utm_source: "discord" },
};
test("collector rejects unknown payload fields, PII labels and unsupported event names", () => {
  assert.equal(visitorEventSchema.safeParse(event).success, true);
  for (const payload of [
    { ...event, email: "a@b.com" },
    { ...event, attribution: { utm_source: "a@b.com" } },
    { ...event, event: "arbitrary" },
    { ...event, session: "account-id" },
  ])
    assert.equal(visitorEventSchema.safeParse(payload).success, false);
});
test("collector logs only anonymous milestones, excludes admins/test accounts, and bounds request rate", async () => {
  const app = express(),
    records: unknown[] = [];
  let admin = false,
    lookups = 0;
  app.use(express.json());
  app.use((req, _res, next) => {
    req.log = {
      info: (record: unknown) => records.push(record),
    } as unknown as typeof req.log;
    next();
  });
  app.use(
    createVisitorEventsRouter(async () => {
      lookups++;
      return admin ? { role: "ADMIN" } : null;
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address() as { port: number };
  const post = (body: unknown) =>
    fetch(`http://127.0.0.1:${address.port}/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await post({ ...event, token: "secret" })).status, 400);
    assert.equal(lookups, 0);
    assert.equal((await post(event)).status, 202);
    assert.equal(records.length, 1);
    assert.deepEqual(records[0], { visitorJourney: event });
    admin = true;
    assert.equal((await post(event)).status, 202);
    assert.equal(records.length, 1);
    admin = false;
    assert.equal((await post({ ...event, audience: "internal" })).status, 202);
    assert.equal(records.length, 1);
    for (let i = 3; i < 30; i++) assert.equal((await post(event)).status, 202);
    assert.equal((await post(event)).status, 429);
    assert.equal(lookups, 30);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});
