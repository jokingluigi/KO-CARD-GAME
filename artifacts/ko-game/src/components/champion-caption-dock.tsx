import type { ChampionCaption } from "./champion-caption-policy";
import { ChampionSpeechBubble } from "./champion-speech-bubble";
export function ChampionCaptionDock({
  line,
  playerId,
  self,
  onHold,
  onDismiss,
}: {
  line?: ChampionCaption;
  playerId: string;
  self: boolean;
  onHold: (playerId: string, held: boolean) => void;
  onDismiss: (playerId: string) => void;
}) {
  return (
    <div
      className="ko-champion-caption-dock"
      data-caption-owner={playerId}
      data-caption-side={self ? "self" : "opponent"}
    >
      {line && (
        <>
          <ChampionSpeechBubble
            key={line.id}
            playerId={playerId}
            speaker={line.speaker}
            text={line.text}
            label={
              line.kind === "QUEST_COMPLETE"
                ? "피니셔 준비 완료"
                : line.kind === 'SWAP_IN'
                  ? '교대'
                : self
                  ? "나"
                  : "상대"
            }
            quest={line.kind === "QUEST_COMPLETE"}
            onHold={(held) => onHold(playerId, held)}
            onDismiss={() => onDismiss(playerId)}
          />
          <button
            type="button"
            className="ko-caption-dismiss"
            onClick={() => onDismiss(playerId)}
            aria-label={`${self ? "내" : "상대"} 챔피언 대사 닫기`}
          >
            ×
          </button>
        </>
      )}
    </div>
  );
}
