import { TutorialRewardsPanel, type TutorialProof } from "./tutorial-rewards";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "wouter";
import { GameGuideDialogTrigger } from "../game-guide/game-guide-dialog";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../ui/dialog";
import { LESSONS, lessonUnavailable, type LessonId, type TutorialCatalog, type TutorialGoal } from "./lesson-engine";
import { TUTORIAL_CARDS, TUTORIAL_CHAMPION } from "@workspace/game-engine";
import { haptic } from "@/lib/haptics";
import "./tutorial.css";

/*
 * 2026-12-09 새 튜토리얼 화면
 * - 실습 고르기: 진행도, 카드 그림이 있는 실습 카드, 다음 추천 실습 강조
 * - 실습 중: 안내 캐릭터(여울)의 말풍선 + 단계 점, 눌러야 할 곳을 금색 고리와 화살표로 비춤
 * - 시작·완료: 초상화가 있는 큰 안내 카드, 완료 때 보상
 */

const storageKey = (account: string) => `ko-tutorial-v1:${account}`;
export function readTutorialProgress(account: string): LessonId[] {
  try {
    const v = JSON.parse(localStorage.getItem(storageKey(account)) ?? "[]");
    return Array.isArray(v) ? v.filter((id) => LESSONS.some((l) => l.id === id)) : [];
  } catch {
    return [];
  }
}
export function saveTutorialProgress(account: string, id: LessonId) {
  try {
    localStorage.setItem(storageKey(account), JSON.stringify([...new Set([...readTutorialProgress(account), id])]));
  } catch {}
}

const GUIDE_NAME = TUTORIAL_CHAMPION.name;
const GUIDE_ART = TUTORIAL_CHAMPION.imageUrl ?? "";
const LESSON_ART: Record<LessonId, string> = {
  basics: TUTORIAL_CARDS.unit.imageUrl!, combat: TUTORIAL_CARDS.fighter.imageUrl!, taunt: TUTORIAL_CARDS.guard.imageUrl!,
  rush: TUTORIAL_CARDS.rush.imageUrl!, spell: TUTORIAL_CARDS.spell.imageUrl!, active: TUTORIAL_CARDS.active.imageUrl!,
  champion: TUTORIAL_CARDS.finisher.imageUrl!, position: TUTORIAL_CARDS.position.imageUrl!,
};

function GuidePortrait({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <span className="kt-portrait" data-size={size} aria-hidden="true">
      {GUIDE_ART ? <img src={GUIDE_ART} alt="" draggable={false} /> : null}
    </span>
  );
}

export function TutorialMenu({
  accountId, catalog, error, completed, onStart, onBack, onRetry, onDeckEdit,
}: {
  accountId?: string;
  catalog: TutorialCatalog | null;
  error: string | null;
  completed: LessonId[];
  onStart: (id: LessonId) => void;
  onBack: () => void;
  onRetry: () => void;
  onDeckEdit: () => void;
}) {
  const guest = accountId?.startsWith("guest-") ?? false;
  const done = LESSONS.filter((l) => completed.includes(l.id)).length;
  const next = LESSONS.find((l) => !completed.includes(l.id));
  const greeting = done === 0
    ? "어서 와요! 저는 여울이에요. 카드 한 장 내는 것부터 필살기까지, 직접 해 보면서 금방 익힐 수 있어요."
    : next
      ? `벌써 ${done}개나 했네요! 다음은 '${next.title}' 차례예요.`
      : "전부 끝냈어요! 이제 진짜 대전에서 실력을 보여 줄 차례예요.";
  return (
    <main className="kt-menu">
      <header className="kt-menu__hero">
        <GuidePortrait size="lg" />
        <div className="kt-menu__hello">
          <span className="kt-eyebrow">KO · 튜토리얼</span>
          <h1>직접 해 보는 카드 전투</h1>
          <p className="kt-bubble" data-testid="tutorial-greeting"><b>{GUIDE_NAME}</b>{greeting}</p>
        </div>
      </header>

      <section className="kt-progress" aria-label="실습 진행도">
        <div className="kt-progress__bar"><i style={{ width: `${(done / LESSONS.length) * 100}%` }} /></div>
        <span>{done} / {LESSONS.length} 완료</span>
      </section>

      {error ? (
        <div className="kt-alert" role="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry}>다시 불러오기</button>
        </div>
      ) : !catalog ? (
        <p className="kt-loading" role="status">실습을 준비하고 있어요…</p>
      ) : (
        <ol className="kt-lessons">
          {LESSONS.map((lesson, i) => {
            const reason = lessonUnavailable(catalog, lesson.id);
            const isDone = completed.includes(lesson.id);
            const isNext = lesson.id === next?.id;
            return (
              <li key={lesson.id}>
                <button
                  type="button"
                  className="kt-lesson"
                  data-testid={`lesson-${lesson.id}`}
                  data-done={isDone || undefined}
                  data-next={isNext || undefined}
                  disabled={Boolean(reason)}
                  onClick={() => { haptic("tap"); onStart(lesson.id); }}
                >
                  <span className="kt-lesson__art" aria-hidden="true">
                    <img src={LESSON_ART[lesson.id]} alt="" loading="lazy" draggable={false} />
                    <em>{String(i + 1).padStart(2, "0")}</em>
                  </span>
                  <span className="kt-lesson__text">
                    <strong>{lesson.title}</strong>
                    <small>{reason ?? lesson.detail}</small>
                  </span>
                  <span className="kt-lesson__state">{isDone ? "✓ 완료" : isNext ? "추천" : "시작"}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <TutorialRewardsPanel accountId={accountId} />
      <p className="kt-note">
        연습용 카드로 진행해서 내 덱과 전적은 바뀌지 않아요. 연습 상대는 공격하지 않아요.
        {guest ? " 게스트로 한 실습은 보상이 지급되지 않아요." : " 실습마다 처음 완료하면 보상을 받아요."}
      </p>

      <footer className="kt-menu__footer">
        <GameGuideDialogTrigger label="게임 규칙 자세히 보기" inBattle={false} />
        <div>
          <button type="button" onClick={onDeckEdit}>{guest ? "계정 만들고 덱 준비하기" : "내 덱 준비하기"}</button>
          {guest && <Link href="/?auth=login&next=%2Fdecks">기존 계정으로 로그인</Link>}
          <button type="button" onClick={onBack}>메인 메뉴</button>
        </div>
      </footer>
    </main>
  );
}

/** 실습 중 눌러야 할 곳을 금색 고리 + 화살표로 비춘다. 실제 화면 요소 위치를 재서 따라간다. */
const FOCUS_TARGETS: Record<string, string> = {
  HAND: ".ko-player-hand",
  OWN_BOARD: ".ko-player-board-row",
  ENEMY_BOARD: ".ko-opponent-board-row",
  OPPONENT: ".ko-opponent-champion",
  ABILITY: ".ko-champion-ability",
  END_TURN: ".ko-turn-end",
  CANCEL_ACTION: '[data-testid="button-cancel-effect-target"]',
};
function focusRect(focus: string): DOMRect | null {
  if (focus === "SLOT_RIGHT") {
    const slots = [...document.querySelectorAll<HTMLElement>(".ko-player-board-row .ko-board-slot")];
    const right = slots.slice(2, 4).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
    if (!right.length) return null;
    const left = Math.min(...right.map((r) => r.left)), top = Math.min(...right.map((r) => r.top));
    return new DOMRect(left, top, Math.max(...right.map((r) => r.right)) - left, Math.max(...right.map((r) => r.bottom)) - top);
  }
  const selector = FOCUS_TARGETS[focus];
  const el = selector ? [...document.querySelectorAll<HTMLElement>(selector)].find((node) => node.getBoundingClientRect().width > 0) : null;
  return el ? el.getBoundingClientRect() : null;
}
function TutorialSpotlight({ focus, hidden }: { focus: string; hidden: boolean }) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (hidden) { setRect(null); return; }
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const next = focusRect(focus);
      setRect((prev) => (prev && next && Math.abs(prev.x - next.x) < 1 && Math.abs(prev.y - next.y) < 1 && Math.abs(prev.width - next.width) < 1 && Math.abs(prev.height - next.height) < 1 ? prev : next));
    };
    measure();
    const timer = window.setInterval(measure, 400);
    window.addEventListener("resize", measure);
    return () => { alive = false; window.clearInterval(timer); window.removeEventListener("resize", measure); };
  }, [focus, hidden]);
  if (!rect || hidden) return null;
  const pad = 6;
  // 화살표가 여울 안내 줄이나 챔피언 체력·고유 능력 칸을 가리면, 고리 안쪽 위에 표시
  const arrowTop = rect.top - pad - 4;
  const arrowBox = { left: rect.left + rect.width / 2 - 40, right: rect.left + rect.width / 2 + 40, top: arrowTop - 34, bottom: arrowTop };
  const covers = [".kt-coach", ".ko-player-champion", ".ko-opponent-champion", ".ko-champion-ability"].some((selector) => {
    const element = document.querySelector(selector);
    if (!element || element.contains((FOCUS_TARGETS[focus] ? document.querySelector(FOCUS_TARGETS[focus]!) : null) ?? null)) return false;
    const box = element.getBoundingClientRect();
    return box.width > 0 && arrowBox.left < box.right && arrowBox.right > box.left && arrowBox.top < box.bottom && arrowBox.bottom > box.top;
  });
  const inside = covers;
  const below = rect.top < 110 && !inside;
  return createPortal(
    <div className="kt-spot" aria-hidden="true" data-focus={focus}>
      <span className="kt-spot__ring" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
      <span className="kt-spot__arrow" data-below={below || inside || undefined}
        style={{ left: rect.left + rect.width / 2, top: inside ? rect.top + pad + 10 : below ? rect.bottom + pad + 4 : arrowTop }}>
        {focus === "SLOT_RIGHT" ? "R 칸" : "여기!"}
      </span>
    </div>,
    document.body,
  );
}

export function TutorialCoach({
  accountId, rewardProof, id, goal, busy, error, onRestart, onCourses, onNext,
}: {
  accountId?: string;
  rewardProof?: TutorialProof;
  id: LessonId;
  goal: TutorialGoal;
  setup?: string;
  busy: boolean;
  error: string | null;
  onRestart: () => void;
  onCourses: () => void;
  onNext: () => void;
}) {
  const lesson = LESSONS.find((l) => l.id === id)!;
  const index = LESSONS.findIndex((l) => l.id === id);
  const last = index === LESSONS.length - 1;
  const [intro, setIntro] = useState(true);
  const [menu, setMenu] = useState(false);
  const [settled, setSettled] = useState(false);
  const [cheer, setCheer] = useState<string | null>(null);
  const previousStep = useRef(goal.step);

  // 단계가 넘어갈 때마다 짧게 칭찬 + 진동
  useEffect(() => {
    if (goal.step > previousStep.current && !goal.complete) {
      const words = ["좋아요!", "잘했어요!", "바로 그거예요!", "완벽해요!"];
      setCheer(words[(goal.step + index) % words.length]!);
      haptic("tap");
      const t = window.setTimeout(() => setCheer(null), 1400);
      previousStep.current = goal.step;
      return () => window.clearTimeout(t);
    }
    previousStep.current = goal.step;
    return undefined;
  }, [goal.step, goal.complete, index]);
  // 완료: 마지막 연출이 끝난 뒤 축하 카드
  useEffect(() => {
    if (!goal.complete || busy) { setSettled(false); return; }
    const t = window.setTimeout(() => { setSettled(true); haptic("reward"); }, 900);
    return () => window.clearTimeout(t);
  }, [goal.complete, busy]);

  const speech = error ?? goal.say;
  return (
    <>
      <div className="ko-tutorial-command kt-coach" data-testid="tutorial-current-goal" data-goal={goal.key} data-busy={busy} aria-busy={busy}>
        <GuidePortrait size="sm" />
        <div className="kt-coach__talk" role="status" aria-live="polite">
          <strong>
            <span className="kt-dots" aria-label={`${goal.total}단계 중 ${goal.step}단계`}>
              {Array.from({ length: goal.total }, (_, i) => <i key={i} data-on={i < goal.step - (goal.complete ? 0 : 1) || undefined} data-now={(!goal.complete && i === goal.step - 1) || undefined} />)}
            </span>
            {goal.complete ? "실습 성공!" : goal.title.replace(/^\d+\/\d+ · /, "")}
          </strong>
          <span key={speech} className="kt-coach__say" data-error={error ? true : undefined}>{goal.complete ? "잘했어요! 결과를 확인해 볼까요?" : speech}</span>
        </div>
        <button type="button" onClick={() => setMenu(true)} aria-label="실습 안내와 메뉴 열기">안내</button>
        {cheer && <span className="kt-cheer" role="status">{cheer}</span>}
      </div>

      <TutorialSpotlight focus={goal.focus} hidden={intro || menu || goal.complete || busy} />

      {/* 시작 카드 */}
      <Dialog open={intro && !goal.complete} onOpenChange={(open) => !open && setIntro(false)}>
        <DialogContent className="kt-card !z-[221]" overlayClassName="!z-[220]">
          <div className="kt-card__head">
            <GuidePortrait size="lg" />
            <div>
              <span className="kt-eyebrow">실습 {String(index + 1).padStart(2, "0")} / {String(LESSONS.length).padStart(2, "0")}</span>
              <DialogTitle>{lesson.title}</DialogTitle>
            </div>
          </div>
          <DialogDescription className="kt-bubble"><b>{GUIDE_NAME}</b>{lesson.intro}</DialogDescription>
          <p className="kt-card__goal"><span>첫 목표</span>{goal.hint}</p>
          <button type="button" className="kt-primary" data-testid="tutorial-start" onClick={() => setIntro(false)}>시작하기</button>
        </DialogContent>
      </Dialog>

      {/* 실습 중 메뉴 */}
      <Dialog open={menu && !goal.complete} onOpenChange={setMenu}>
        <DialogContent className="kt-card !z-[221]" overlayClassName="!z-[220]">
          <DialogTitle>{lesson.title}</DialogTitle>
          <DialogDescription className="kt-bubble"><b>{GUIDE_NAME}</b>{goal.say}</DialogDescription>
          <p className="kt-card__goal"><span>지금 할 일 · {goal.step}/{goal.total}</span>{goal.hint}</p>
          <button type="button" className="kt-primary" onClick={() => setMenu(false)}>계속하기</button>
          <nav className="kt-card__nav">
            <button type="button" onClick={() => { setMenu(false); onRestart(); }}>처음부터 다시</button>
            <button type="button" onClick={onCourses}>실습 목록</button>
          </nav>
        </DialogContent>
      </Dialog>

      {/* 완료 카드 */}
      <Dialog open={goal.complete && settled} onOpenChange={(open) => { if (!open) onCourses(); }}>
        <DialogContent className="kt-card kt-card--win !z-[221]" overlayClassName="!z-[220]">
          <div className="kt-card__head">
            <GuidePortrait size="lg" />
            <div>
              <span className="kt-eyebrow">실습 {String(index + 1).padStart(2, "0")} 완료</span>
              <DialogTitle>{lesson.title} 성공!</DialogTitle>
            </div>
          </div>
          <DialogDescription className="kt-bubble"><b>{GUIDE_NAME}</b>{lesson.outro}</DialogDescription>
          <TutorialRewardsPanel accountId={accountId} proof={rewardProof} />
          {accountId?.startsWith("guest-") && (
            <div className="ko-guest-next-step">
              <p>이제 내 덱으로 도전해 볼까요? AI 대전은 계정과 출전 덱이 필요해요.</p>
              <Link href="/?auth=register&next=%2Fdecks">계정 만들고 덱 준비하기</Link>
              <Link href="/?auth=login&next=%2Fdecks">기존 계정으로 로그인</Link>
            </div>
          )}
          <button type="button" className="kt-primary" data-testid="tutorial-next" onClick={onNext}>
            {last ? "실습 목록으로" : `다음 실습 · ${LESSONS[index + 1]!.title}`}
          </button>
          <nav className="kt-card__nav">
            <button type="button" onClick={onRestart}>한 번 더 하기</button>
            <button type="button" onClick={onCourses}>실습 목록</button>
          </nav>
        </DialogContent>
      </Dialog>
    </>
  );
}
