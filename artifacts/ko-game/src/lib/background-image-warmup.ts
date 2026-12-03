/** A small, bounded number of optional decodes at a time (default 2). Completed Image
 * objects are released, not retained for the match lifetime. Current on-screen art owns high priority.
 * 2026-12-03: 한 장씩 150ms 간격이면 챔피언 반응 그림 15장 남짓이 다 준비되기까지 오래 걸려
 * 경기 초반 피격·공격 자세가 늦게 바뀌었다 → 2장씩, 간격 60ms. */
export function warmImagesInBackground(
  urls: readonly string[],
  ready: (url: string) => void,
  has: (url: string) => boolean,
  delay = 60,
  parallel = 2,
) {
  const queue = [...new Set(urls)];
  let index = 0,
    canceled = false;
  const images = new Set<HTMLImageElement>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const schedule = () => {
    if (canceled || index >= queue.length) return;
    const timer = setTimeout(() => { timers.delete(timer); next(); }, delay);
    timers.add(timer);
  };
  const next = () => {
    if (canceled) return;
    if (index >= queue.length) return;
    const url = queue[index++]!;
    if (has(url)) {
      schedule();
      return;
    }
    const current = new Image();
    images.add(current);
    current.decoding = "async";
    current.fetchPriority = "low";
    const finish = () => {
      current.onload = null;
      current.onerror = null;
      images.delete(current);
      if (!canceled) schedule();
    };
    current.onload = () => {
      void (
        typeof current.decode === "function"
          ? current.decode()
          : Promise.resolve()
      )
        .catch(() => undefined)
        .then(() => {
          if (!canceled && current.naturalWidth > 0) ready(url);
          finish();
        });
    };
    current.onerror = finish;
    current.src = url;
  };
  for (let worker = 0; worker < Math.max(1, parallel); worker++) schedule();
  return () => {
    canceled = true;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    for (const image of images) {
      image.onload = null;
      image.onerror = null;
      image.src = "";
    }
    images.clear();
  };
}
