/** DEV-only driver of the existing screen-impact hook, never part of the app entry. */
import React, { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { useScreenImpactManager } from "../src/components/screen-impact";
import { damageImpact } from "../src/components/screen-impact-policy";
import {
  readCombatPreferences,
  saveCombatPreferences,
} from "../src/components/combat-preferences";
if (!import.meta.env.DEV) throw Error("Development QA only");
function Probe() {
  const container = useRef<HTMLDivElement | null>(null);
  const manager = useScreenImpactManager(container, () => {});
  useEffect(() => {
    Object.assign(window, {
      __captionMotion: {
        configure(mode: "FULL" | "OFF", zoom: number, reducedMotion: boolean) {
          saveCombatPreferences({
            ...readCombatPreferences(),
            zoom,
            reducedMotion,
          });
          manager.api.setMode(mode);
        },
        request() {
          container.current =
            document.querySelector<HTMLDivElement>(".ko-game-shell");
          return manager.api.request({
            id: crypto.randomUUID(),
            profile: damageImpact(12),
            x: innerWidth * 0.7,
            y: innerHeight * 0.2,
            direction: { x: 1, y: 1 },
          });
        },
      },
    });
  });
  return null;
}
export function installCaptionMotionProbe() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  root.render(<Probe />);
  return () => {
    root.unmount();
    host.remove();
  };
}
