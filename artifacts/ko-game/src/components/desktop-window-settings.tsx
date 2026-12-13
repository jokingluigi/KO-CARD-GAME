import { useEffect, useState } from "react";
import { canQuitApp } from "@/lib/app-shell";

/**
 * PC 프로그램 안에서만 보이는 '화면 모드'와 '게임 종료'.
 * 웹 브라우저에서는 아무것도 그리지 않는다. 예전 PC 프로그램(전체 화면 상태를 못 알려 주는 판)에서는
 * '전체 화면 켜기/끄기' 한 버튼으로 보여 준다.
 */
export function DesktopWindowSettings() {
  const desktop = typeof window !== "undefined" ? window.koDesktop : undefined;
  const [full, setFull] = useState<boolean | null>(null);
  useEffect(() => {
    if (!desktop?.isFullscreen) return;
    let alive = true;
    const read = () => { void desktop.isFullscreen?.().then((v) => { if (alive) setFull(Boolean(v)); }).catch(() => undefined); };
    read();
    // F11·Alt+Enter로 바꿔도 표시가 따라오게
    window.addEventListener("resize", read);
    return () => { alive = false; window.removeEventListener("resize", read); };
  }, [desktop]);
  if (!desktop?.isApp || !desktop.toggleFullscreen) return null;
  const toggle = async () => { const next = await desktop.toggleFullscreen?.(); if (typeof next === "boolean") setFull(next); };
  return (
    <div className="ko-desktop-window" role="group" aria-label="PC 프로그램 화면">
      <p className="ko-desktop-window__title">화면 모드</p>
      {full === null ? (
        <button type="button" className="ko-desktop-window__btn" onClick={() => void toggle()}>전체 화면 켜기 / 끄기</button>
      ) : (
        <div className="ko-desktop-window__seg" role="radiogroup" aria-label="화면 모드">
          <button type="button" role="radio" aria-checked={!full} className="ko-desktop-window__btn" onClick={() => { if (full) void toggle(); }}>창 모드</button>
          <button type="button" role="radio" aria-checked={full} className="ko-desktop-window__btn" onClick={() => { if (!full) void toggle(); }}>전체 화면</button>
        </div>
      )}
      <p className="ko-desktop-window__hint">키보드 F11 또는 Alt+Enter로도 바꿀 수 있어요.</p>
      {canQuitApp() && <button type="button" className="ko-desktop-window__quit" onClick={() => void desktop.quit?.()}>게임 종료</button>}
    </div>
  );
}
