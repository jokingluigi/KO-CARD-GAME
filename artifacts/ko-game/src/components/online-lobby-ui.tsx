import { useCallback, useEffect, useRef, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Bot, Layers3, Check, CircleAlert, Crown, LockKeyhole, Radio, Shield, Swords } from "lucide-react";
import { useLocation } from "wouter";
import { fetchCurrentUser, type AuthUser } from "@/lib/auth-client";
import { fetchDecks, type Deck } from "@/lib/decks-client";
import { ROUTES } from "@/lib/routes";
import { deckValidityLabel } from "@/lib/display-labels";
import { resolveAvailableDeckId } from "@/lib/selected-deck";

export type OnlineAuthState =
  | { status: "loading"; user: null }
  | { status: "ready"; user: AuthUser }
  | { status: "error"; user: null; message: string }
  /** 로그인 안 한 손님: 오류가 아니라 로그인 안내를 보여 준다 */
  | { status: "guest"; user: null };

export function useOnlineAuth() {
  const [auth, setAuth] = useState<OnlineAuthState>({ status: "loading", user: null });
  const requestGeneration = useRef(0);
  const checkAuthentication = useCallback(() => {
    const generation = ++requestGeneration.current;
    setAuth({ status: "loading", user: null });
    fetchCurrentUser()
      .then((response) => {
        if (generation !== requestGeneration.current) return;
        setAuth(response.authenticated && response.user
          ? { status: "ready", user: response.user }
          : { status: "guest", user: null });
      })
      .catch((error) => {
        if (generation !== requestGeneration.current) return;
        setAuth({ status: "error", user: null, message: error instanceof Error ? error.message : "로그인 상태를 확인하지 못했습니다." });
      });
  }, []);

  useEffect(() => {
    checkAuthentication();
    return () => {
      requestGeneration.current += 1;
    };
  }, [checkAuthentication]);
  return { auth, retry: checkAuthentication };
}

export function OnlineShell({
  eyebrow,
  title,
  description,
  children,
  backHref = ROUTES.ONLINE,
  status,
  titleStatus,
  brand="ONLINE",
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  backHref?: string;
  status?: ReactNode;
  titleStatus?: ReactNode;
  brand?: "ONLINE"|"BATTLE";
}) {
  const [, navigate] = useLocation();
  return (
    <main className="ko-online-shell relative overflow-hidden px-5 py-6 text-white sm:px-8 sm:py-10">
      <div className="ko-online-grid pointer-events-none absolute inset-0 opacity-80" />
      <div className="relative mx-auto flex min-h-[calc(100dvh-3rem)] w-full max-w-5xl flex-col">
        <header className="flex items-start justify-between gap-4">
          <button
            type="button"
            data-testid="button-online-back"
            onClick={() => navigate(backHref)}
            className="ko-online-action inline-flex items-center gap-2 rounded border border-neutral-800 bg-black/30 px-3 py-2 text-xs font-black text-neutral-400 hover:border-amber-500/70 hover:text-amber-200"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            뒤로
          </button>
          <div className="text-right">
            <div className="font-display text-[0.68rem] font-black tracking-[0.42em] text-amber-400">KO · {brand === "BATTLE" ? "대전" : "온라인"}</div>
            {status}
          </div>
        </header>
        <section className="ko-lobby-heading">
          <p className="font-display text-xs font-bold tracking-[0.34em] text-amber-500">{eyebrow}</p>
          <h1 className="mt-3 flex items-center gap-3 font-display text-5xl font-black tracking-tight text-white sm:text-7xl"><span className="min-w-0">{title}</span>{titleStatus}</h1>
          <p className="mt-5 max-w-xl text-sm leading-7 text-neutral-400 sm:text-base">{description}</p>
        </section>
        <div className="ko-lobby-content">{children}</div>
        <footer className="border-t border-neutral-900 py-5 text-[0.65rem] font-bold tracking-[0.12em] text-neutral-600">
          KO CARD GAME / {brand === "BATTLE" ? "대전 모드" : "온라인 대전"}
        </footer>
      </div>
    </main>
  );
}

export function OnlineAuthGate({ children }: { children: (user: AuthUser) => ReactNode }) {
  const { auth, retry } = useOnlineAuth();
  const [, navigate] = useLocation();
  if (auth.status === "loading") {
    return (
      <main className="ko-online-shell flex min-h-[100dvh] items-center justify-center p-6">
        <section className="ko-online-panel w-full max-w-md rounded-xl p-8" data-testid="status-online-auth-loading">
          <div className="h-2 w-24 animate-pulse rounded bg-amber-400/40" />
          <div className="mt-5 h-8 w-56 animate-pulse rounded bg-neutral-800" />
          <div className="mt-3 h-4 w-full animate-pulse rounded bg-neutral-900" />
        </section>
      </main>
    );
  }
  if (auth.status === "guest") {
    // 2026-12-12: 손님에게 '열 수 없습니다 + 다시 시도'(오류처럼 보임) 대신 로그인·연습 안내
    return (
      <main className="ko-online-shell flex min-h-[100dvh] items-center justify-center p-6">
        <section className="ko-online-panel w-full max-w-md rounded-xl p-8 text-center" data-testid="status-online-auth-guest">
          <LockKeyhole className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-black text-white">로그인하고 대전을 시작하세요</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-400" data-testid="status-online-auth-error">온라인 대전·AI 대전은 내 덱으로 싸우기 때문에 로그인이 필요해요. 가입 없이 전투 실습부터 해 볼 수도 있어요.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button type="button" data-testid="button-online-auth-main" onClick={() => navigate(`/?auth=login&next=${encodeURIComponent(window.location.pathname)}`)}
              className="ko-online-action rounded bg-amber-400 px-5 py-3 text-sm font-black text-black hover:bg-amber-300">로그인하러 가기</button>
            <button type="button" data-testid="button-online-auth-practice" onClick={() => navigate("/practice")}
              className="ko-online-action rounded border border-neutral-700 px-5 py-3 text-sm font-black text-neutral-200 hover:border-neutral-500">가입 없이 실습하기</button>
          </div>
        </section>
      </main>
    );
  }
  if (auth.status === "error") {
    return (
      <main className="ko-online-shell flex min-h-[100dvh] items-center justify-center p-6">
        <section className="ko-online-panel w-full max-w-md rounded-xl p-8 text-center">
          <CircleAlert className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-black text-white">온라인 대전을 열 수 없습니다</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-400" data-testid="status-online-auth-error">{auth.message}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              data-testid="button-online-auth-retry"
              onClick={retry}
              className="ko-online-action rounded bg-amber-400 px-5 py-3 text-sm font-black text-black hover:bg-amber-300"
            >
              다시 시도
            </button>
            <button
              type="button"
              data-testid="button-online-auth-main"
              onClick={() => navigate(ROUTES.MAIN_MENU)}
              className="ko-online-action rounded border border-neutral-700 px-5 py-3 text-sm font-black text-neutral-200 hover:border-neutral-500"
            >
              메인으로
            </button>
          </div>
        </section>
      </main>
    );
  }
  return <>{children(auth.user)}</>;
}

export function useOnlineDecks() {
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt,setAttempt]=useState(0);
  const retry=useCallback(()=>setAttempt(x=>x+1),[]);
  useEffect(() => {
    const controller=new AbortController();setError(null);setDecks(null);
    fetchDecks({signal:controller.signal})
      .then(value=>{if(!controller.signal.aborted)setDecks(value);})
      .catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'덱을 불러오지 못했습니다.');});
    return ()=>controller.abort();
  }, [attempt]);
  return { decks, error, retry };
}

export function useAvailableDeckSelection(
  decks: Deck[] | null,
  selectedDeckId: string | null,
  setSelectedDeckId: (id: string | null) => void,
) {
  useEffect(() => {
    if (!decks) return;
    const nextId = resolveAvailableDeckId(decks, selectedDeckId);
    if (nextId !== selectedDeckId) setSelectedDeckId(nextId);
  }, [decks, selectedDeckId, setSelectedDeckId]);
}

export function DeckPicker({
  decks,
  selectedDeckId,
  onSelect,
}: {
  decks: Deck[];
  selectedDeckId: string | null;
  onSelect: (deckId: string) => void;
}) {
  const validDecks = useMemo(() => decks.filter((deck) => deck.isValid), [decks]);
  return (
    <section aria-label="온라인 덱 선택" className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-display text-xs font-black tracking-[0.2em] text-amber-400">01 / 덱 선택</p>
          <h2 className="mt-2 text-xl font-black text-white">대전에 사용할 덱을 선택하세요</h2>
        </div>
        <span className="text-right text-[0.68rem] font-bold text-neutral-500" data-testid="text-valid-deck-count">
           {validDecks.length}개 사용 가능
        </span>
      </div>
      {decks.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-700 bg-black/20 p-8 text-center text-sm text-neutral-500" data-testid="status-online-empty-decks">
          온라인 대전에 사용할 덱이 없습니다. 덱 편집에서 챔피언과 카드를 준비해 주세요.
          <a href="/decks" className="ko-experience-action">덱 만들러 가기 →</a>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {/* 2026-12-12: 쓸 수 있는 덱을 위로, '수정 필요' 덱은 아래로 */}
          {[...decks].sort((a, b) => Number(b.isValid) - Number(a.isValid)).map((deck) => {
            const selected = deck.id === selectedDeckId;
            const valid = deck.isValid;
            return (
              <button
                key={deck.id}
                type="button"
                data-testid={`button-online-deck-${deck.id}`}
                aria-pressed={selected}
                disabled={!valid}
                onClick={() => onSelect(deck.id)}
                className={`ko-online-action group rounded-lg border p-5 text-left ${
                  selected
                    ? "border-amber-400 bg-amber-400/[0.09]"
                    : valid
                      ? "ko-online-panel hover:bg-amber-400/[0.04]"
                      : "border-neutral-800 bg-neutral-950/70 opacity-60"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate text-lg font-black text-white">{deck.name}</p>
                    <p className="mt-2 flex items-center gap-2 text-xs font-bold text-neutral-400">
                      <Crown className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                      {deck.champion?.name ?? "챔피언 없음"}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded border px-2 py-1 text-[0.62rem] font-black tracking-[0.14em] ${
                    valid ? "border-emerald-700/60 bg-emerald-950/40 text-emerald-300" : "border-red-900 bg-red-950/30 text-red-300"
                  }`} data-testid={`status-online-deck-${deck.id}`}>
                     {deckValidityLabel(valid)}
                  </span>
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-3 text-[0.68rem] font-bold text-neutral-500">
                   <span>{deck.cards.length}장</span>
                  <span>{selected ? "선택됨" : valid ? "선택하기" : deck.invalidReasons[0] ?? "사용할 수 없음"}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function SelectedDeckStamp({ deck }: { deck: {name:string;champion:{name:string}|null;isValid?:boolean} | undefined }) {
  if (!deck) return null;
  return (
    <div className="flex items-center gap-3 rounded border border-amber-500/25 bg-amber-400/[0.05] px-4 py-3" data-testid="status-online-selected-deck">
      <Shield className="h-4 w-4 text-amber-400" aria-hidden="true" />
      <div className="min-w-0">
        <p className="truncate text-sm font-black text-white">{deck.name}</p>
         <p className="truncate text-[0.68rem] font-bold text-neutral-500">{deck.champion?.name ?? "챔피언 없음"} · {deck.isValid===false?"구성 확인 필요":"대전 준비"}</p>
      </div>
      {deck.isValid!==false&&<Check className="ml-auto h-4 w-4 text-emerald-400" aria-hidden="true" />}
    </div>
  );
}

export function ModeCard({
  title,
  titleStatus,
  description,
  icon,
  onClick,
  testId,
  disabled = false,
  actionLabel,
}: {
  title: string;
  titleStatus?: ReactNode;
  description: string;
  icon: "quick" | "friendly" | "ai" | "draft";
  onClick: () => void;
  testId: string;
  disabled?: boolean;
  actionLabel?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className="ko-mode-choice ko-online-panel ko-online-action group text-left"
    >
      <div className="flex items-start justify-between">
        <div className="rounded border border-amber-500/25 bg-amber-400/[0.06] p-3 text-amber-400">
          {icon === "ai" ? <Bot className="h-6 w-6" aria-hidden="true" /> : icon === "draft" ? <Layers3 className="h-6 w-6" aria-hidden="true" /> : icon === "quick" ? <Radio className="h-6 w-6" aria-hidden="true" /> : <LockKeyhole className="h-6 w-6" aria-hidden="true" />}
        </div>
        <Swords className="h-5 w-5 text-neutral-700 transition-colors group-hover:text-amber-500" aria-hidden="true" />
      </div>
      <h2 className="ko-mode-choice__title flex items-center gap-3 text-2xl text-white"><span>{title}</span>{titleStatus}</h2>
      <p className="mt-3 max-w-sm text-sm leading-6 text-neutral-400">{description}</p>
      <span className="mt-7 block text-xs font-black tracking-[0.18em] text-amber-400">{actionLabel ?? (icon === "quick" ? "출전 덱으로 대전 찾기 →" : "방 만들기 / 코드 입력 →")}</span>
    </button>
  );
}
