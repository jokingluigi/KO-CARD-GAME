import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
export async function bundleMetrics(dir) {
  const files = await readdir(dir, { recursive: true });
  const assets = [];
  for (const name of files.filter((n) => /\.(js|css)$/.test(n))) {
    const bytes = await readFile(join(dir, name));
    assets.push({
      name,
      bytes: bytes.length,
      gzipBytes: gzipSync(bytes).length,
    });
  }
  return {
    jsGzipBytes: assets
      .filter((a) => a.name.endsWith(".js"))
      .reduce((s, a) => s + a.gzipBytes, 0),
    largestJsGzipBytes: Math.max(
      0,
      ...assets.filter((a) => a.name.endsWith(".js")).map((a) => a.gzipBytes),
    ),
    cssGzipBytes: assets
      .filter((a) => a.name.endsWith(".css"))
      .reduce((s, a) => s + a.gzipBytes, 0),
    assets,
  };
}
export function assertBudgets(metrics, budgets) {
  const exceeded = Object.entries(budgets).filter(
    ([key, max]) =>
      typeof metrics[key] !== "number" ||
      !Number.isFinite(metrics[key]) ||
      metrics[key] > max,
  );
  if (exceeded.length)
    throw Error(
      "성능 예산 초과: " +
        exceeded
          .map(([k, max]) => `${k}=${metrics[k]} (한도 ${max})`)
          .join(", "),
    );
}
export async function installProbe(page) {
  await page.addInitScript(() => {
    const probe = (window.__koQuality = {
      longTasks: [],
      frameGaps: [],
      imageErrors: 0,
    });
    document.addEventListener(
      "error",
      (event) => {
        if (event.target instanceof HTMLImageElement) probe.imageErrors++;
      },
      true,
    );
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) probe.longTasks.push(e.duration);
    }).observe({ type: "longtask", buffered: true });
    let previous;
    const tick = (now) => {
      if (
        previous !== undefined &&
        document.visibilityState === "visible" &&
        now - previous > 50
      )
        probe.frameGaps.push(now - previous);
      previous = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
export async function browserMetrics(page, session) {
  const base = await page.evaluate(() => {
    const p = window.__koQuality;
    const images = performance
      .getEntriesByType("resource")
      .filter((e) => e.initiatorType === "img");
    return {
      imageErrors: p.imageErrors,
      longTaskCount: p.longTasks.length,
      longTaskTotalMs: p.longTasks.reduce((a, b) => a + b, 0),
      longTaskMaxMs: Math.max(0, ...p.longTasks),
      frameGapCount: p.frameGaps.length,
      frameGapMaxMs: Math.max(0, ...p.frameGaps),
      imageRequests: images.length,
      imageTransferBytes: images.reduce((s, e) => s + e.transferSize, 0),
      imageLoadMaxMs: Math.max(0, ...images.map((e) => e.duration)),
      imageNodes: document.images.length,
      brokenImages: [...document.images].filter(
        (i) => i.complete && i.currentSrc && i.naturalWidth === 0,
      ).length,
    };
  });
  const { metrics } = await session.send("Performance.getMetrics");
  return {
    ...base,
    jsHeapUsedBytes:
      metrics.find((m) => m.name === "JSHeapUsedSize")?.value ?? 0,
  };
}
