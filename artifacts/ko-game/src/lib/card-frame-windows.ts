export type FrameRegion = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};
export type DetectedFrameWindows = {
  name?: { left: number; right: number; top: number; height: number };
  rules?: FrameRegion;
  cost: { centerX: number; centerY: number; size: number };
  attack?: { centerX: number; centerY: number; size: number };
  health?: { centerX: number; centerY: number; size: number };
  opaqueArtWindow?: FrameRegion;
  /** 투명·불투명 여부와 관계없는 실제 그림 창. 화면에서 키운 그림의 넘침을 막는다. */
  artWindow?: FrameRegion;
  /** 테두리 바깥이 불투명한 검은 바탕인 틀: 테두리 선이 시작하는 자리(%, 가장자리에서 안쪽으로). 장식은 제외한 선 위치 */
  opaqueOuter?: FrameRegion;
};
type Region = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
  area: number;
  opaque: number;
  ratio: number;
};
/** Read the empty windows bounded by a registered frame's borders, independent of rarity. */
export function detectFrameWindows(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): DetectedFrameWindows | null {
  if (width < 20 || height < 20 || data.length !== width * height * 4)
    return null;
  const count = width * height,
    mask = new Uint8Array(count),
    seen = new Uint8Array(count),
    queue = new Int32Array(count),
    regions: Region[] = [];
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    mask[i] =
      data[o + 3] < 40 || Math.max(data[o], data[o + 1], data[o + 2]) < 38
        ? 1
        : 0;
  }
  for (let i = 0; i < count; i++) {
    if (!mask[i] || seen[i]) continue;
    let head = 0,
      tail = 1,
      minX = width,
      maxX = 0,
      minY = height,
      maxY = 0,
      sumX = 0,
      sumY = 0,
      opaque = 0;
    queue[0] = i;
    seen[i] = 1;
    const push = (n: number) => {
      if (!seen[n] && mask[n]) {
        seen[n] = 1;
        queue[tail++] = n;
      }
    };
    while (head < tail) {
      const n = queue[head++],
        x = n % width,
        y = Math.floor(n / width);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      sumX += x;
      sumY += y;
      if (data[n * 4 + 3] > 128) opaque++;
      if (x > 0) push(n - 1);
      if (x < width - 1) push(n + 1);
      if (y > 0) push(n - width);
      if (y < height - 1) push(n + width);
    }
    if (
      tail < count * 0.0015 ||
      minX === 0 ||
      minY === 0 ||
      maxX === width - 1 ||
      maxY === height - 1
    )
      continue;
    regions.push({
      left: (minX / width) * 100,
      right: ((maxX + 1) / width) * 100,
      top: (minY / height) * 100,
      bottom: ((maxY + 1) / height) * 100,
      cx: (sumX / tail / width) * 100,
      cy: (sumY / tail / height) * 100,
      width: ((maxX - minX + 1) / width) * 100,
      height: ((maxY - minY + 1) / height) * 100,
      area: tail / count,
      opaque: opaque / tail,
      ratio: (maxX - minX + 1) / (maxY - minY + 1),
    });
  }
  // 2026-12-20: 틀 그림 바깥 여백이 '투명'이 아니라 '불투명한 검정'이면 카드를 크게 띄울 때 카드 밖에 검은 네모가 보였다.
  // 가장자리 한 줄이 대부분 불투명한 검정이면, 테두리 '선'의 위치를 잰다(장식이 튀어나온 가운데·모서리는 피해서 1/4·3/4 지점에서).
  let edgeDark = 0, edgeTotal = 0;
  const edge = (i: number) => { edgeTotal++; if (mask[i] && data[i * 4 + 3] > 128) edgeDark++; };
  for (let x = 0; x < width; x++) { edge(x); edge((height - 1) * width + x); }
  for (let y = 1; y < height - 1; y++) { edge(y * width); edge(y * width + width - 1); }
  let outer: FrameRegion | undefined;
  if (edgeDark / edgeTotal > 0.6) {
    const scanX = (y: number, dir: 1 | -1) => { for (let k = 0; k < width; k++) { const x = dir > 0 ? k : width - 1 - k; if (!mask[y * width + x]) return k; } return -1; };
    const scanY = (x: number, dir: 1 | -1) => { for (let k = 0; k < height; k++) { const y = dir > 0 ? k : height - 1 - k; if (!mask[y * width + x]) return k; } return -1; };
    const rows = [Math.round(height * 0.3), Math.round(height * 0.7)], cols = [Math.round(width * 0.3), Math.round(width * 0.7)];
    const L = Math.max(...rows.map((y) => scanX(y, 1))), R = Math.max(...rows.map((y) => scanX(y, -1)));
    const T = Math.max(...cols.map((x) => scanY(x, 1))), B = Math.max(...cols.map((x) => scanY(x, -1)));
    if (L >= 0 && R >= 0 && T >= 0 && B >= 0 && L < width * 0.2 && R < width * 0.2 && T < height * 0.2 && B < height * 0.2 && (L > 0 || R > 0 || T > 0 || B > 0))
      outer = { left: (L / width) * 100, right: (R / width) * 100, top: (T / height) * 100, bottom: (B / height) * 100 };
  }
  const largest = (items: Region[]) => items.sort((a, b) => b.area - a.area)[0];
  const art = largest(
    regions.filter(
      (r) => r.width > 45 && r.area > 0.1 && r.cy > 25 && r.cy < 60,
    ),
  );
  const name = largest(
    regions.filter(
      (r) => r.width > 35 && r.cy < 20 && r.left > 15 && r.ratio > 3,
    ),
  );
  const rules = largest(
    regions.filter((r) => r.width > 45 && r.height > 7 && r.cy > 65),
  );
  const circles = regions.filter(
    (r) =>
      r.width > 7 &&
      r.width < 25 &&
      r.height < 20 &&
      r.ratio > 0.6 &&
      r.ratio < 1.8,
  );
  const cost = largest(circles.filter((r) => r.cx < 30 && r.cy < 20));
  if (!cost) return null;
  const point = (r: Region) => ({
    centerX: r.cx,
    centerY: r.cy,
    size: r.width,
  });
  const inset = (r: Region, pad: number) => ({
    left: r.left + pad,
    right: 100 - r.right + pad,
    top: r.top + pad,
    bottom: 100 - r.bottom + pad,
  });
  const attack = largest(circles.filter((r) => r.cx < 30 && r.cy > 75)),
    health = largest(circles.filter((r) => r.cx > 70 && r.cy > 75));
  return {
    ...(name
      ? {
          name: {
            left: name.left + 1,
            right: 100 - name.right + 1,
            top: name.top + 0.3,
            height: Math.max(2, name.height - 0.6),
          },
        }
      : {}),
    ...(rules ? { rules: inset(rules, 1) } : {}),
    cost: point(cost),
    ...(attack ? { attack: point(attack) } : {}),
    ...(health ? { health: point(health) } : {}),
    ...(art && art.opaque > 0.8 ? { opaqueArtWindow: inset(art, 0.5) } : {}),
    ...(art ? { artWindow: inset(art, 0.2) } : {}),
    ...(outer ? { opaqueOuter: outer } : {}),
  };
}
const cache = new Map<string, DetectedFrameWindows | null>();
/** 이미 잰 틀이면 바로 돌려준다(카드가 새로 나타날 때 첫 그림부터 맞는 자리로) */
export function cachedFrameWindows(src: string | null | undefined): DetectedFrameWindows | null {
  if (!src || typeof document === "undefined") return null;
  try { return cache.get(new URL(src, document.baseURI).href) ?? null; } catch { return null; }
}
export function frameWindowsFromImage(
  image: HTMLImageElement,
): DetectedFrameWindows | null {
  const src = image.currentSrc || image.src;
  if (cache.has(src)) return cache.get(src)!;
  let result: DetectedFrameWindows | null = null;
  try {
    const scale = Math.min(
      1,
      384 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      result = detectFrameWindows(
        ctx.getImageData(0, 0, canvas.width, canvas.height).data,
        canvas.width,
        canvas.height,
      );
    }
  } catch {
    /* Third-party images without pixel access keep the default geometry. */
  }
  if (cache.size >= 32) cache.delete(cache.keys().next().value!);
  cache.set(src, result);
  return result;
}

/**
 * 2026-12-20: 바깥 여백이 불투명한 검정인 틀 그림을, 가장자리에서 이어진 검정만 투명하게 바꾼 사본으로 만든다(틀마다 한 번).
 * 테두리 밖으로 튀어나온 장식(왕관·다이아몬드·비용 원)은 그대로 남는다. 실패하면 null(원본 그대로 사용).
 */
const exteriorCache = new Map<string, Promise<string | null>>();
const exteriorDone = new Map<string, string>();
/** 이미 만들어 둔 사본이 있으면 바로 돌려준다(카드가 새로 나타날 때 검은 여백이 한 번 번쩍이지 않게) */
export function clearedFrameReady(src: string | null | undefined): string | null {
  if (!src || typeof document === "undefined") return null;
  try { return exteriorDone.get(new URL(src, document.baseURI).href) ?? null; } catch { return null; }
}
export function frameWithTransparentExterior(image: HTMLImageElement): Promise<string | null> {
  const src = image.currentSrc || image.src;
  const hit = exteriorCache.get(src);
  if (hit) return hit;
  const job = new Promise<string | null>((resolve) => {
    try {
      const scale = Math.min(1, 768 / Math.max(image.naturalWidth, image.naturalHeight));
      const w = Math.max(1, Math.round(image.naturalWidth * scale)), h = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return resolve(null);
      ctx.drawImage(image, 0, 0, w, h);
      const img = ctx.getImageData(0, 0, w, h);
      if (!clearDarkExterior(img.data, w, h)) return resolve(null);
      ctx.putImageData(img, 0, 0);
      canvas.toBlob((blob) => { const url = blob ? URL.createObjectURL(blob) : null; if (url) exteriorDone.set(src, url); resolve(url); }, "image/png");
    } catch {
      resolve(null);
    }
  });
  exteriorCache.set(src, job);
  return job;
}

/** 가장자리에서 이어진 '어두운 불투명' 픽셀을 투명하게. 바꾼 게 있으면 true. (테스트용으로 따로 둔다) */
export function clearDarkExterior(data: Uint8ClampedArray, width: number, height: number): boolean {
  const count = width * height, seen = new Uint8Array(count), queue = new Int32Array(count);
  const dark = (i: number) => { const o = i * 4; return data[o + 3] > 128 && Math.max(data[o], data[o + 1], data[o + 2]) < 38; };
  let tail = 0;
  const seed = (i: number) => { if (!seen[i] && dark(i)) { seen[i] = 1; queue[tail++] = i; } };
  for (let x = 0; x < width; x++) { seed(x); seed((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { seed(y * width); seed(y * width + width - 1); }
  for (let head = 0; head < tail; head++) {
    const n = queue[head]!, x = n % width;
    data[n * 4 + 3] = 0;
    if (x > 0) seed(n - 1);
    if (x < width - 1) seed(n + 1);
    if (n >= width) seed(n - width);
    if (n < count - width) seed(n + width);
  }
  return tail > count * 0.01;
}
