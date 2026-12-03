import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { clearImageCache, deliverImage, IMMUTABLE_CACHE, prewarmThumbnails } from "./image-delivery";
import { collectImagePaths, prewarmPlan } from "./image-prewarm";

async function png(width: number, height: number) {
  const data = Buffer.alloc(width * height * 3);
  for (let i = 0; i < data.length; i++) data[i] = (i * 31) & 255;
  return sharp(data, { raw: { width, height, channels: 3 } }).png().toBuffer();
}
function fakeResponse() {
  const headers: Record<string, string> = {};
  let body: Buffer | null = null;
  return { headers, statusCode: 200, status(code: number) { this.statusCode = code; return this; }, get body() { return body; }, setHeader(k: string, v: string) { headers[k.toLowerCase()] = v; }, end(b: Buffer) { body = b; } };
}

test("a very slow first thumbnail sends the original right away (not stored), and the next request gets the small WebP", async () => {
  clearImageCache();
  const raw = await png(900, 1200);
  const prototype = Object.getPrototypeOf(sharp(raw)), originalToBuffer = prototype.toBuffer;
  prototype.toBuffer = async function (this: sharp.Sharp, ...args: unknown[]) {
    await new Promise((resolve) => setTimeout(resolve, 2500)); // 배포 직후 바쁜 서버처럼 아주 느린 변환
    return originalToBuffer.apply(this, args);
  };
  try {
    let downloads = 0;
    const download = async () => { downloads++; return { buffer: raw, contentType: "image/png" }; };
    const first = fakeResponse();
    const started = performance.now();
    await deliverImage("/slow-first.png", "card-images", true, download, first as never, 640);
    const waited = performance.now() - started;
    assert.ok(waited < 2000, `player must not wait for the whole conversion (${Math.round(waited)}ms)`);
    assert.equal(first.headers["content-type"], "image/png");
    assert.equal(first.headers["cache-control"], "no-store", "the full-size fallback is never cached under the thumbnail URL");
    assert.deepEqual(first.body, raw);
    await new Promise((resolve) => setTimeout(resolve, 2700)); // 뒤에서 변환이 끝나기를 기다림
    const second = fakeResponse();
    await deliverImage("/slow-first.png", "card-images", true, download, second as never, 640);
    assert.equal(second.headers["content-type"], "image/webp");
    assert.equal(second.headers["cache-control"], IMMUTABLE_CACHE);
    assert.equal(downloads, 1, "the original is downloaded only once");
  } finally { prototype.toBuffer = originalToBuffer; clearImageCache(); }
});

test("prewarming makes the first player request an instant small WebP", async () => {
  clearImageCache();
  const raw = await png(600, 800);
  let downloads = 0;
  const download = async () => { downloads++; return { buffer: raw, contentType: "image/png" }; };
  const result = await prewarmThumbnails([{ objectPath: "/warm.png", folder: "card-images", width: 640, download }], 0);
  assert.equal(result.done, 1);
  const response = fakeResponse();
  const started = performance.now();
  await deliverImage("/warm.png", "card-images", true, download, response as never, 640);
  assert.ok(performance.now() - started < 100);
  assert.equal(response.headers["content-type"], "image/webp");
  assert.equal(downloads, 1);
  clearImageCache();
});

test("prewarm plan: every champion/sprite image at sprite widths first, then card images", () => {
  const champions = { champions: [{ imageUrl: "/api/storage/objects/uploads/card-images/a.png", spriteConfig: { idle: { url: "/api/storage/objects/uploads/card-images/b.png?w=640" } } }] };
  const cards = { cards: [{ imageUrl: "/api/storage/objects/uploads/card-images/c.png" }, { imageUrl: "/api/storage/objects/uploads/card-images/a.png" }, { imageUrl: "/api/storage/objects/uploads/audio/x.mp3" }] };
  const plan = prewarmPlan(collectImagePaths(champions), collectImagePaths(cards), async () => null);
  assert.deepEqual(plan.map((p) => `${p.objectPath.split("/").pop()}@${p.width}`), ["a.png@640", "b.png@640", "a.png@1024", "b.png@1024", "a.png@512", "b.png@512", "c.png@384", "c.png@256"]);
});
