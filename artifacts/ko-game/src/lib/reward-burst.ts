import { haptic } from "./haptics";
import { fxRoot } from './fx-root';
/**
 * 재화 보상을 받을 때: 누른 버튼에서 금화가 튀어 올라 화면 오른쪽 위(보유 재화 쪽)로 날아가고 "+100 크레딧"이 떠오른다.
 * 화면 요소를 잠깐 만들었다가 지운다(게임 상태와 무관). 움직임 줄이기 설정이면 글자만 잠깐 보인다.
 */
const TARGETS = "[data-currency-target], .ko-market-balance, .kmm-currency, .lux-pagehead__aside";

function pointOf(el: Element | null | undefined, fallback: { x: number; y: number }) {
  if (!el) return fallback;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return fallback;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function rewardBurst(amount: number, label = "크레딧", origin?: Element | null) {
  if (typeof document === "undefined" || !(amount > 0)) return;
  haptic("reward");
  const w = window.innerWidth, h = window.innerHeight;
  const from = pointOf(origin ?? (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null), { x: w / 2, y: h * 0.55 });
  const to = pointOf(document.querySelector(TARGETS), { x: w - 60, y: 40 });
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const layer = document.createElement("div");
  layer.className = "ko-reward-burst";
  layer.setAttribute("aria-hidden", "true");
  fxRoot().appendChild(layer);

  const text = document.createElement("b");
  text.className = "ko-reward-burst__text";
  text.textContent = `+${amount.toLocaleString()} ${label}`;
  text.style.left = `${from.x}px`;
  text.style.top = `${from.y}px`;
  layer.appendChild(text);

  const coins = reduced ? 0 : Math.min(14, 6 + Math.round(Math.log10(amount + 1) * 3));
  for (let i = 0; i < coins; i++) {
    const coin = document.createElement("i");
    coin.className = "ko-reward-burst__coin";
    const spread = (i / Math.max(1, coins - 1) - 0.5) * 160;
    const lift = 60 + Math.random() * 70;
    coin.style.left = `${from.x}px`;
    coin.style.top = `${from.y}px`;
    layer.appendChild(coin);
    coin.animate(
      [
        { transform: "translate(-50%, -50%) scale(.4)", opacity: 0 },
        { transform: `translate(calc(-50% + ${spread}px), calc(-50% - ${lift}px)) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(calc(-50% + ${to.x - from.x}px), calc(-50% + ${to.y - from.y}px)) scale(.55)`, opacity: 0.9, offset: 0.95 },
        { transform: `translate(calc(-50% + ${to.x - from.x}px), calc(-50% + ${to.y - from.y}px)) scale(.3)`, opacity: 0 },
      ],
      { duration: 900 + i * 45, delay: i * 25, easing: "cubic-bezier(.3,.7,.4,1)", fill: "forwards" },
    );
  }
  text.animate(
    [
      { transform: "translate(-50%, -20%) scale(.8)", opacity: 0 },
      { transform: "translate(-50%, -110%) scale(1.05)", opacity: 1, offset: 0.25 },
      { transform: "translate(-50%, -160%) scale(1)", opacity: 1, offset: 0.75 },
      { transform: "translate(-50%, -200%) scale(1)", opacity: 0 },
    ],
    { duration: 1400, easing: "ease-out", fill: "forwards" },
  );
  window.setTimeout(() => layer.remove(), 1800);
}
