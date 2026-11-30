import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { canQuitApp } from "@/lib/app-shell";
import { recordJourney } from "@/lib/visitor-journey";
import "./title-screen.css";

type AuthMode = "login" | "register";
const root = import.meta.env.BASE_URL;

/** 설치형 프로그램의 첫 화면: 웹 홍보 페이지 대신 게임 타이틀. */
export function TitleScreen({ renderAuth }: { renderAuth: (mode: AuthMode, onModeChange: (mode: AuthMode) => void) => ReactNode }) {
  const [authOpen, setAuthOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>("login");
  const open = (next: AuthMode) => { setMode(next); setAuthOpen(true); if (next === "register") recordJourney("signup_start"); };
  return (
    <main className="kts" data-testid="title-screen">
      <img className="kts-art" src={`${root}welcome/mafia-vs-hero-1672.webp`} srcSet={`${root}welcome/mafia-vs-hero-960.webp 960w, ${root}welcome/mafia-vs-hero-1672.webp 1672w`} sizes="100vw" alt="" aria-hidden="true" />
      <div className="kts-shade" aria-hidden="true" />
      <div className="kts-dust" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} />)}</div>
      <section className="kts-center">
        <h1 className="kts-logo" aria-label="KO CARD GAME">
          <span className="kts-logo__ko font-display">KO</span>
          <span className="kts-logo__sub font-display">CARD GAME</span>
        </h1>
        <nav className="kts-menu" aria-label="시작 메뉴">
          <button type="button" className="kts-btn kts-btn--main" data-testid="title-start" onClick={() => open("login")}>게임 시작</button>
          <Link className="kts-btn" href="/practice" onClick={() => recordJourney("trial_click")}>체험하기</Link>
          <button type="button" className="kts-btn" onClick={() => open("register")}>새 계정 만들기</button>
          <div className="kts-row">
            <Link className="kts-link" href="/guide">게임 규칙</Link>
            {canQuitApp() && <button type="button" className="kts-link" onClick={() => void window.koDesktop?.quit?.()}>게임 종료</button>}
          </div>
        </nav>
      </section>
      <p className="kts-version">KO CARD GAME</p>
      <Dialog open={authOpen} onOpenChange={setAuthOpen}>
        <DialogContent className="kw-auth-dialog kts-auth">
          <DialogTitle>{mode === "login" ? "로그인" : "새 계정 만들기"}</DialogTitle>
          <DialogDescription>계정에 덱과 보유 카드가 저장됩니다.</DialogDescription>
          {renderAuth(mode, setMode)}
        </DialogContent>
      </Dialog>
    </main>
  );
}
