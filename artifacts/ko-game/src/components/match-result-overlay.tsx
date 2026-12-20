
import {questPortraitForSkin} from './quest-media';
import {prefersReducedMotion} from "./presentation-config";
import {ResultTools,type DeckRecord} from "./player-tools/result-tools";
import {
  buildMatchRecap,
  type MatchRecap,
} from "../../../../lib/game-engine/src/match-recap";
import { MatchRecapPanel } from "./match-recap-panel";
import { useEffect, useRef, useState } from "react";
import { CardArtwork } from "./card-artwork";
import { questPortrait } from "./quest-media";
import {
  cosmeticImage,
  cosmeticImageSettings,
  type MatchCosmetics,
} from "@workspace/cosmetics";
import { optionalCosmetics } from "@/lib/cosmetics-client";
import { matchTurnNumber } from "../../../../lib/game-engine/src/rules";
import "./match-result.css";
import { getCardDefinition, type GameState } from "@/game";
import { matchEndReason, matchSummary } from "@/lib/match-summary";
import { audioManager } from "@/audio/audio-manager";
import type { GameMediaCatalog } from "@/game/media";
import "./cinematic-presentation.css";
import { spawnResultStinger } from "./battle-moments";
import { bestHitOf, recordMatchResult } from "./battle-juice";
import { BestHitReplay } from "./best-hit-replay";
import { celebrate } from "@/lib/celebrate";
import { countUp } from "./visual-polish";
import { fxRoot } from '../lib/fx-root';

export function MatchResultOverlay({
  state, onRematch,onChooseDeck,deckRecord,chooseDeckLabel,
  cosmetics: providedCosmetics,
  onReturnToMainMenu,
  reward,
  rewardStatus,
  rewardError,
  onRetryReward,
  questError,
  onRetryQuest,
  recap,
  mediaCatalog,
  opponentNickname,
  continueLabel = "메인 화면으로",
}: {
  onRematch?:()=>void|Promise<void>;onChooseDeck?:()=>void;deckRecord?:DeckRecord;
  chooseDeckLabel?: string;
  continueLabel?: string;
  recap?: MatchRecap | null;
  mediaCatalog?: GameMediaCatalog;
  opponentNickname?: string;
  state: GameState;
  cosmetics?: MatchCosmetics;
  onReturnToMainMenu: () => void;
  reward?: { amount: number; sourceType: string } | null;
  rewardStatus?: "pending" | "success" | "error";
  rewardError?: string | null;
  onRetryReward?: () => void;
  questError?: string | null;
  onRetryQuest?: () => void;
}) {
  const [details, setDetails] = useState(false);
  const [bellCenter, setBellCenter] = useState<number>();
  useEffect(()=>{
    const measure=()=>{const r=document.querySelector(".ko-game-controls")?.getBoundingClientRect();setBellCenter(r ? r.top+r.height/2 : undefined);};
    measure();window.addEventListener("resize",measure);return()=>window.removeEventListener("resize",measure);
  },[state.gameId]);
  useEffect(()=>setDetails(false),[state.gameId]);
  const player = state.players[0];
  const isVictory = state.winnerId === player?.id;
  const isDefeat = state.loserId === player?.id;


  // The verdict lands with a stinger: VICTORY bursts gold, DEFEAT cracks the screen.
  const stingerRef=useRef('');
  const [record,setRecord]=useState<{streak:number;firstWinToday:boolean}|null>(null);
  // 19·44·47: 승리 꽃가루, 패배 흑백, 연승 기록, 오늘의 첫 승리
  useEffect(()=>{
    if(state.status!=="FINISHED"||(!isVictory&&!isDefeat))return;
    const result=recordMatchResult(state.gameId,isVictory);
    setRecord(result);
    const timers:number[]=[];
    if(isVictory&&result.counted){
      timers.push(window.setTimeout(()=>void celebrate("legendary"),1300));
      if(result.firstWinToday)timers.push(window.setTimeout(()=>{
        void celebrate("boss");
        const stamp=document.createElement("div");stamp.className="kj-first-win";stamp.setAttribute("aria-hidden","true");stamp.textContent="오늘의 첫 승리!";
        fxRoot().appendChild(stamp);window.setTimeout(()=>stamp.remove(),3400);
      },2400));
    }else if(isDefeat)document.documentElement.classList.add("kj-defeat-gray");
    return()=>{timers.forEach(t=>window.clearTimeout(t));document.documentElement.classList.remove("kj-defeat-gray");};
  },[state.gameId,state.status,isVictory,isDefeat]);
  useEffect(()=>{
    if(state.status!=="FINISHED"||(!isVictory&&!isDefeat)||stingerRef.current===state.gameId)return;
    stingerRef.current=state.gameId;
    // 2026-12-12: 승리 연출 첫 장면에서 챔피언 그림이 아직 안 받아져 빈 액자(금 간 선만)가 보였다 →
    // 그림을 먼저 받아 두고(최대 0.7초만 기다림) 연출을 시작한다.
    const art=isVictory?{loser:opponentPortrait??questPortrait(state.players[1]?.champion),winner:portrait??originalPortrait}:{loser:portrait??originalPortrait};
    let cancelled=false;
    const ready=Promise.all([art.loser,art.winner].filter((u):u is string=>Boolean(u)).map(u=>{const img=new Image();img.src=u;return img.decode().catch(()=>undefined);}));
    void Promise.race([ready,new Promise(r=>window.setTimeout(r,700))]).then(()=>{
      if(cancelled)return;
      spawnResultStinger(isVictory?"victory":"defeat",art);
      audioManager.playImpactOverlay(`${import.meta.env.BASE_URL}sfx/${isVictory?"victory":"defeat"}-stinger.wav`,isVictory?70:64,9);
    });
    return()=>{cancelled=true;};
  },[state.gameId,state.status,isVictory,isDefeat]);
  const resultMusic =
    mediaCatalog?.resultMusic?.[isVictory ? "VICTORY_BGM" : "DEFEAT_BGM"];
  useEffect(() => {
    if (
      state.status !== "FINISHED" ||
      (!isVictory && !isDefeat) ||
      !resultMusic
    )
      return;
    // Run after the parents' normal battle-audio shutdown effects.
    const timer = window.setTimeout(
      () =>
        audioManager.playResultMusic(resultMusic.assetUrl, resultMusic.volume),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      audioManager.stopResultMusic();
    };
  }, [
    state.gameId,
    state.status,
    isVictory,
    isDefeat,
    resultMusic?.id,
    resultMusic?.assetUrl,
    resultMusic?.volume,
  ]);
  const title = isVictory ? "승리" : isDefeat ? "패배" : "경기 종료";
  const subtitle = isVictory
    ? "VICTORY"
    : isDefeat
      ? "DEFEAT"
      : "경기 종료";
  const reason = matchEndReason(state, player?.id ?? "");
  const [ownSummary, opponentSummary] = matchSummary(state);
  // 14. 매치 리포트 숫자가 0부터 올라간다
  const reportReady = Boolean(ownSummary && opponentSummary);
  useEffect(()=>countUp(root.current,".ko-result-score-row strong",700),[state.gameId,reportReady]);
  // 3차-23. 보상 크레딧도 0부터 촤라락 올라간다
  useEffect(()=>countUp(root.current,".ko-reward-count",250),[state.gameId,reward?.amount]);
  const winner = state.players.find(
    (candidate) => candidate.id === state.winnerId,
  );
  const resolvedRecap = recap ?? buildMatchRecap(state);
  const finisher = resolvedRecap.highlights.find((h) => h.kind === "FINISHER");
  const finishingHit = finisher
    ? state.events[finisher.eventIndex]
    : [...state.events]
        .reverse()
        .find(
          (event) =>
            event.type === "DAMAGE_DEALT" &&
            event.target?.type === "PLAYER" &&
            event.target.playerId === state.loserId &&
            event.reason !== "FATIGUE",
        );
  const finishingSourceId =
    finishingHit?.source?.type === "CARD"
      ? finishingHit.source.cardInstanceId
      : null;
  const finishingCard = finishingSourceId
    ? state.players
        .flatMap((participant) => [
          ...participant.board,
          ...participant.graveyard,
          ...participant.removedFromGame,
          ...participant.hand,
        ])
        .find((card) => card?.instanceId === finishingSourceId)
    : null;
  const finishingName =
    finishingCard &&
    (
      state.cardPool?.find((card) => card.id === finishingCard.definitionId) ??
      getCardDefinition(finishingCard.definitionId)
    )?.name;
  const [localCosmetics, setLocalCosmetics] = useState<MatchCosmetics>({});
  useEffect(() => {
    if (providedCosmetics !== undefined || !player) return;
    let cancelled = false;
    void optionalCosmetics().then((loadout) => {
      if (!cancelled) setLocalCosmetics({ [player.id]: loadout });
    });
    return () => {
      cancelled = true;
    };
  }, [state.gameId, providedCosmetics === undefined, player?.id]);
  const cosmetics = providedCosmetics ?? localCosmetics;
  const champion = player?.champion;
  const originalPortrait = questPortrait(champion);
  const portrait=questPortraitForSkin(champion,cosmetics[player?.id??'']);
  const opponentPortrait=questPortraitForSkin(state.players[1]?.champion,cosmetics[state.players[1]?.id??'']);
  const root = useRef<HTMLDivElement>(null);
  const bestHit = bestHitOf(state.gameId);
  useEffect(() => {
    const previous = document.activeElement;
    root.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, [state.gameId]);

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="경기 결과"
      data-testid="match-result-overlay"
      className="ko-result-overlay"
      data-motion={prefersReducedMotion()?"reduced":"full"}
      data-view={details ? "details" : "battlefield"}
      style={bellCenter === undefined ? undefined : {"--result-bell-center":`${bellCenter}px`} as React.CSSProperties}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const nodes = Array.from(
          root.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled), summary, [tabindex="0"]',
          ) ?? [],
        ).filter((node) => node.getClientRects().length > 0);
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (!first) return;
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === root.current)
        ) {
          event.preventDefault();
          last?.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === root.current)
        ) {
          event.preventDefault();
          first.focus();
        }
      }}
    >
      <article
        data-result={isVictory ? "victory" : isDefeat ? "defeat" : "complete"}
        className="ko-result-poster"
      >
        <div className="ko-result-scroll">
          <header className="ko-result-hero">
            <div className="ko-result-verdict">
              <p className="ko-result-eyebrow">
                <span>KO · 경기 종료</span>
                <span>{matchTurnNumber(state.turn)}턴 종료</span>
              </p>
              <h1>
                <span className="ko-result-english">{subtitle}</span>
                <span className="ko-result-korean">{title}</span>
              </h1>
              <p className="ko-result-reason">{reason}</p>
              {isVictory && record && record.streak >= 2 && <p className="kj-streak" aria-label={`${record.streak}연승`}><i aria-hidden="true" />{record.streak}연승!</p>}
              {champion && (
                <p className="ko-result-champion-name">
                  {champion.name}
                  <span>
                    {champion.questCompleted ? "각성" : "내 챔피언"}
                  </span>
                </p>
              )}
            </div>
            {portrait && (
              <div className="ko-result-portrait">
                <CardArtwork
                  src={portrait}
                  fallbackSrc={originalPortrait}
                  displayOverride={cosmeticImageSettings(
                    cosmetics[player?.id ?? ""],
                    "CHAMPION_SKIN",
                    champion?.id ?? "",
                    champion?.questCompleted ? "awakened" : "portrait",
                  )}
                  alt={champion?.name ?? "내 챔피언"}
                  imageDisplayMode="CONTAIN"
                  className="h-full w-full"
                />
              </div>
            )}
            <span className="ko-result-corner" aria-hidden="true">
              KO
            </span>
          </header>
          <div className="ko-result-content">
            <div className="ko-result-analysis">
              {bestHit && <BestHitReplay hit={bestHit} />}
              {finishingHit && (
                <div className="ko-result-finisher">
                  <span>마지막 일격</span>
                  <strong>
                    {finisher?.sourceName ??
                      finishingName ??
                      winner?.champion?.name ??
                      "효과"}
                  </strong>
                  <b>
                    {finishingHit.amount ?? 0}
                    <small>데미지</small>
                  </b>
                </div>
              )}
              {ownSummary && opponentSummary && (
                <section
                  className="ko-result-scoreboard"
                  aria-label="경기 기록"
                >
                  <h2>
                    경기 리포트 <span>경기 기록</span>
                  </h2>
                  <div className="ko-result-score-row ko-result-score-heading">
                    <span>기록</span>
                    <span>나</span>
                    <span>{opponentNickname || "상대"}</span>
                  </div>
                  <div className="ko-result-score-row">
                    <span>준 데미지</span>
                    <strong>{ownSummary.damageDealt}</strong>
                    <strong>{opponentSummary.damageDealt}</strong>
                  </div>
                  <div className="ko-result-score-row">
                    <span>사용한 카드</span>
                    <b>{ownSummary.cardsPlayed}</b>
                    <b>{opponentSummary.cardsPlayed}</b>
                  </div>
                  <div className="ko-result-score-row">
                    <span>종료 시 피니셔 준비</span>
                    {[ownSummary, opponentSummary].map((summary) => (
                      <b key={summary.playerId} className="ko-result-quest">
                        {summary.preparationAtEnd}
                      </b>
                    ))}
                  </div>
                  <div className="ko-result-score-row">
                    <span>피니셔 사용 횟수</span>
                    <b>{ownSummary.finishersPlayed}회</b>
                    <b>{opponentSummary.finishersPlayed}회</b>
                  </div>
                </section>
              )}
            </div>
            <MatchRecapPanel
              recap={resolvedRecap}
              viewerId={player?.id ?? ""}
              variant="result"
              cosmetics={cosmetics}
            />
          </div>
          <div className="ko-result-notices">
            {questError && (
              <div role="alert" data-testid="quest-progress-error">
                <p>{questError}</p>
                {onRetryQuest && (
                  <button type="button" onClick={onRetryQuest}>
                    퀘스트 다시 저장
                  </button>
                )}
              </div>
            )}
            {rewardStatus === "error" && !reward && (
              <div role="alert">
                <p>경기 보상 지급에 실패했어요. {rewardError}</p>
                {onRetryReward && (
                  <button type="button" onClick={onRetryReward}>
                    다시 시도
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <footer className="ko-result-footer">


          <div className="ko-result-reward" data-reward-state={reward?"confirmed":rewardStatus??"none"} data-testid="match-reward" aria-live="polite">
            {reward ? (
              <>
                <span>경기 보상 · 지급 완료</span>
                <strong>
                  +<span className="ko-reward-count">{reward.amount < 1000 ? reward.amount : reward.amount.toLocaleString()}</span>
                  <small>크레딧</small>
                </strong>
              </>
            ) : rewardStatus === "pending" ? (
              <p role="status">경기 결과와 크레딧 지급을 확인하는 중이에요…</p>
            ) : (
              <span>{rewardStatus==="error"?"보상 확인 실패 · 위에서 다시 확인하세요":"경기 종료 · 수고했어요"}</span>
            )}
          </div>
<ResultTools state={state} deck={deckRecord} onRematch={onRematch} onChooseDeck={onChooseDeck} chooseDeckLabel={chooseDeckLabel} disabled={rewardStatus==="pending"||rewardStatus==="error"||Boolean(questError)}/>
          <button
            type="button"
            onClick={onReturnToMainMenu}
            data-testid="button-return-to-main-menu"
            className="ko-result-continue"
          >
            {continueLabel}
            <span aria-hidden="true">↗</span>
          </button>
        <button type="button" className="ko-result-details" aria-expanded={details} onClick={()=>setDetails(v=>!v)}>{details ? "전장과 챔피언 보기" : "상세 결과 · 경기 기록 보기"}</button>
        </footer>
      </article>
    </div>
  );
}
