import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearch } from "wouter";
import { ArrowRight, Swords, Layers3, Zap, Maximize2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { recordJourney, safeEntryDestination } from "@/lib/visitor-journey";
import { LESSONS } from "./tutorial/lesson-engine";
import "./welcome-landing.css";
type AuthMode = "login" | "register";
const root = import.meta.env.BASE_URL;
const pictures = {
  battle: {
    file: "practice-battle.webp",
    title: "전략적인 카드 연계",
    text: "선수를 소환하고, 카드의 능력을 연결해 전황을 바꾸세요.",
    alt: "실제 전투 실습: 내 선수 두 명과 상대의 도발 선수",
    icon: Layers3,
  },
  champion: {
    file: "practice-champion.webp",
    title: "개성 넘치는 챔피언",
    text: "능력과 플레이 방식이 다른 챔피언. 나에게 맞는 전략을 찾아보세요.",
    alt: "실제 챔피언 실습: 챔피언 초상과 고유 능력, 피니셔 준비 상태",
    icon: Swords,
  },
  finisher: {
    file: "practice-finisher.webp",
    title: "각성과 피니셔",
    text: "챔피언마다 정해진 조건을 달성하고, 고유한 보상으로 승부를 뒤집으세요.",
    alt: "실제 챔피언 실습: 피니셔 준비 완료와 손패에 들어온 피니셔 카드",
    icon: Zap,
  },
};
export function WelcomeLanding({
  renderAuth,
}: {
  renderAuth: (
    mode: AuthMode,
    onModeChange: (mode: AuthMode) => void,
  ) => ReactNode;
}) {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const requested = params.get("auth");
  const [mode, setMode] = useState<AuthMode>(
    requested === "register" ? "register" : "login",
  );
  const [authOpen, setAuthOpen] = useState(
    requested === "login" || requested === "register",
  );
  const [preview, setPreview] = useState<keyof typeof pictures | null>(null);
  const authTrigger = useRef<HTMLElement | null>(null),
    previewTrigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    recordJourney("landing_visit");
    if (requested === "login" || requested === "register") {
      setMode(requested);
      setAuthOpen(true);
      if (requested === "register") recordJourney("signup_start");
    }
  }, [requested]);
  function openAuth(next: AuthMode) {
    authTrigger.current = document.activeElement as HTMLElement;
    setMode(next);
    setAuthOpen(true);
    if (next === "register") recordJourney("signup_start");
  }
  function openPreview(key: keyof typeof pictures) {
    previewTrigger.current = document.activeElement as HTMLElement;
    setPreview(key);
  }
  const destination = safeEntryDestination(params.get("next"));
  return (
    <main className="ko-welcome" id="welcome-top">
      <a className="kw-skip" href="#welcome-play">
        무료 체험으로 건너뛰기
      </a>
      <header className="kw-header">
        <a
          href="#welcome-top"
          className="kw-brand"
          aria-label="KO CARD GAME 처음으로"
        >
          <span className="font-display">KO</span>
          <span>카드 배틀</span>
        </a>
        <nav aria-label="첫 화면 메뉴">
          <a href="#welcome-game" className="kw-about">
            게임 소개
          </a>
          <button type="button" onClick={() => openAuth("login")}>
            로그인
          </button>
          <button type="button" onClick={() => openAuth("register")}>
            회원가입
          </button>
        </nav>
      </header>
      <section className="kw-hero" aria-labelledby="welcome-title">
        <div className="kw-copy">
          <p className="kw-eyebrow">KO CARD GAME · 전략 카드 게임</p>
          <h1 id="welcome-title">
            당신만의 챔피언으로
            <br />
            <em>승리하라!</em>
          </h1>
          <p className="kw-description">
            개성 넘치는 챔피언과 다양한 카드 연계로
            <br className="kw-desktop-break" /> 승부하는 전략 카드 게임.
          </p>
          <div className="kw-actions" id="welcome-play">
            <Link
              className="kw-primary"
              href="/practice"
              onClick={() => recordJourney("trial_click")}
            >
              무료로 게임 체험하기 <ArrowRight size={20} aria-hidden="true" />
            </Link>
            <p>가입 없이 {LESSONS.length}개 전투 실습 · 준비된 카드로 바로 시작</p>
            <Link className="kw-guide" href="/guide">
              플레이 방법 먼저 보기 <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
        <figure className="kw-hero-art">
          <img
            src={`${root}welcome/mafia-vs-hero-960.webp`}
            srcSet={`${root}welcome/mafia-vs-hero-640.webp 640w, ${root}welcome/mafia-vs-hero-960.webp 960w, ${root}welcome/mafia-vs-hero-1672.webp 1672w`}
            sizes="(max-width: 767px) 100vw, (max-width: 1100px) 56vw, 740px"
            width={1672}
            height={941}
            fetchPriority="high"
            alt="마피아와 슈퍼히어로가 정면으로 맞붙는 KO CARD GAME의 대결 일러스트"
          />
          <figcaption>
            <span>마피아</span>
            <span className="font-display" aria-hidden="true">
              VS
            </span>
            <span>슈퍼히어로</span>
          </figcaption>
        </figure>
      </section>
      <section
        className="kw-game"
        id="welcome-game"
        aria-labelledby="welcome-game-title"
      >
        <div className="kw-section-heading">
          <div>
            <p className="kw-eyebrow">다음 한 수는 당신의 것</p>
            <h2 id="welcome-game-title">
              한 장의 선택으로,
              <br className="kw-mobile-break" /> 전투의 흐름을 바꾸다.
            </h2>
          </div>
          <p>
            선수 네 명, 챔피언 하나.
            <br />
            카드를 내고, 공격하고, 다음 한 수를 준비하세요.
          </p>
        </div>
        <figure className="kw-battle">
          <button
            type="button"
            onClick={() => openPreview("battle")}
            aria-label="실제 전투 화면 크게 보기"
          >
            <img
              src={`${root}welcome/practice-battle.webp`}
              width={1440}
              height={900}
              loading="lazy"
              decoding="async"
              alt={pictures.battle.alt}
            />
            <span>
              <Maximize2 size={16} aria-hidden="true" /> 전투 화면 크게 보기
            </span>
          </button>
          <figcaption>
            현재 게임 화면 그대로 · 게스트 전투 실습 캡처{" "}
            <span>
              실습은 준비된 상황에서 진행되며, 상대는 공격하지 않습니다.
            </span>
          </figcaption>
        </figure>
        <div className="kw-features">
          {Object.entries(pictures).map(([key, item], i) => (
            <article key={key}>
              <div className="kw-feature-heading">
                <item.icon size={20} aria-hidden="true" />
                <span>0{i + 1}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
              <button
                type="button"
                className="kw-feature-image"
                onClick={() => openPreview(key as keyof typeof pictures)}
                aria-label={`${item.title} 실제 화면 크게 보기`}
              >
                <img
                  src={`${root}welcome/practice-${key}-detail.webp`}
                  width={key === "battle" ? 196 : 292}
                  height={
                    key === "battle" ? 262 : key === "champion" ? 455 : 210
                  }
                  alt={`${item.alt}의 실제 UI 일부`}
                  loading="lazy"
                  decoding="async"
                />
                <span>화면 일부 · 전체 화면 보기 ↗</span>
              </button>
            </article>
          ))}
        </div>
      </section>
      <section className="kw-start" aria-labelledby="welcome-start-title">
        <div>
          <p className="kw-eyebrow">준비됐나요?</p>
          <h2 id="welcome-start-title">첫 한 수는, 부담 없이.</h2>
          <p>카드를 보유하지 않아도 실습할 수 있어요.</p>
        </div>
        <div>
          <Link
            href="/practice"
            className="kw-primary"
            onClick={() => recordJourney("trial_click")}
          >
            무료로 게임 체험하기 <ArrowRight size={20} aria-hidden="true" />
          </Link>
          <p>
            실습 결과·보상은 계정에 반영되지 않아요.
            <br />
            일반 AI 대전은 로그인 후 출전 덱을 준비해 시작하세요.
          </p>
        </div>
      </section>
      <footer className="kw-footer">
        <span>KO CARD GAME</span>
        <Link href="/guide">게임 규칙</Link>
        <button type="button" onClick={() => openAuth("register")}>
          회원가입
        </button>
      </footer>
      <Dialog open={authOpen} onOpenChange={setAuthOpen}>
        <DialogContent
          className="kw-auth-dialog"
          // 2026-12-12: 창이 열리자마자 첫 탭('로그인')에 포커스 테두리가 그려져 디버그 표시처럼 보였다 → 창 자체에 포커스
          onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement | null)?.focus?.(); }}
          onCloseAutoFocus={(event) => {
            if (authTrigger.current) {
              event.preventDefault();
              authTrigger.current.focus();
            }
          }}
        >
          <DialogTitle>
            {mode === "login"
              ? "다시 만나 반가워요."
              : "나만의 덱을 시작하세요."}
          </DialogTitle>
          <DialogDescription>
            {destination === "/decks"
              ? "계정 연결 후 덱 편집기로 돌아가요. 기존 덱이 있으면 그대로 사용할 수 있어요."
              : "계정에 덱과 보유 카드를 저장하고, 출전 덱으로 대전하세요."}
          </DialogDescription>
          {renderAuth(mode, setMode)}
        </DialogContent>
      </Dialog>
      <Dialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
      >
        <DialogContent
          className="kw-preview-dialog"
          onCloseAutoFocus={(event) => {
            if (previewTrigger.current) {
              event.preventDefault();
              previewTrigger.current.focus();
            }
          }}
        >
          <DialogTitle>
            {preview ? pictures[preview].title : "실제 게임 화면"}
          </DialogTitle>
          <DialogDescription>
            게스트 전투 실습에서 직접 캡처한 화면입니다. 이미지를 확대하거나
            가로로 움직여 카드와 UI를 확인하세요.
          </DialogDescription>
          {preview && (
            <div className="kw-preview-scroll">
              <img
                src={`${root}welcome/${pictures[preview].file}`}
                width={1440}
                height={900}
                alt={pictures[preview].alt}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
