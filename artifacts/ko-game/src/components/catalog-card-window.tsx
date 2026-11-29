import { useEffect, useRef, useState, type ReactNode } from "react";

const listeners = new Map<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | null = null;

/** One observer for the grid, including clipping by its actual scroll parent. */
export function observeCatalogCard(element: Element, changed: (visible: boolean) => void) {
  if (typeof IntersectionObserver === "undefined") {
    changed(true);
    return () => {};
  }
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting);
  }, { rootMargin: "400px 0px" });
  listeners.set(element, changed);
  observer.observe(element);
  return () => {
    observer?.unobserve(element);
    listeners.delete(element);
    if (!listeners.size) {
      observer?.disconnect();
      observer = null;
    }
  };
}

/** Keep the exact card geometry and real action button, while offscreen card
 * faces release their DOM, font probes, images and compositing layers. */
export function CatalogCardWindow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useRef(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const button = element.closest("button");
    const stop = observeCatalogCard(element, value => {
      inView.current = value;
      setVisible(value || button === document.activeElement);
    });
    const focus = () => setVisible(true);
    const blur = () => setVisible(inView.current);
    button?.addEventListener("focus", focus);
    button?.addEventListener("blur", blur);
    return () => {
      stop();
      button?.removeEventListener("focus", focus);
      button?.removeEventListener("blur", blur);
    };
  }, []);
  return <div ref={ref} data-catalog-window={visible ? "ready" : "deferred"}
    className="relative w-full" style={{ aspectRatio: "1060 / 1484" }}>
    {visible ? children : <span aria-hidden="true" className="absolute inset-0 rounded border border-[#5e4a24] bg-[#0a0908]" />}
  </div>;
}
