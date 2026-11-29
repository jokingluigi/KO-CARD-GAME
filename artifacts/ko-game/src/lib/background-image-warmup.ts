/** One optional decode at a time. Completed Image objects are released, not
 * retained for the match lifetime. Current on-screen art owns high priority. */
export function warmImagesInBackground(
  urls: readonly string[],
  ready: (url: string) => void,
  has: (url: string) => boolean,
  delay = 150,
) {
  const queue = [...new Set(urls)];
  let index = 0,
    canceled = false;
  let image: HTMLImageElement | null = null,
    timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = () => {
    if (!canceled && index < queue.length) timer = setTimeout(next, delay);
  };
  const next = () => {
    if (canceled) return;
    const url = queue[index++]!;
    if (has(url)) {
      schedule();
      return;
    }
    const current = new Image();
    image = current;
    current.decoding = "async";
    current.fetchPriority = "low";
    const finish = () => {
      current.onload = null;
      current.onerror = null;
      if (image === current) image = null;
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
  schedule();
  return () => {
    canceled = true;
    if (timer) clearTimeout(timer);
    if (image) {
      image.onload = null;
      image.onerror = null;
      image.src = "";
      image = null;
    }
  };
}
