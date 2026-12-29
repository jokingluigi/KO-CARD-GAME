import { useEffect } from "react";
import { audioManager } from "../audio/audio-manager";
import { LegendaryDialogueSpotlight } from "./legendary-dialogue-spotlight";
import { CardArtwork } from "./card-artwork";
import {
  cosmeticImage,
  cosmeticImageSettings,
  type MatchCosmetics,
} from "@workspace/cosmetics";
import type { CardDefinition } from "../game/cards/types";
import "./battle-dialogue.css";
export type WrestlerSpeech = {
  id: string;
  text: string;
  speaker: string;
  playerId: string;
  definitionId: string;
  instanceId: string;
  phase: "ENTER_FIELD" | "ATTACK" | "CARD_RETIRED" | "CARD_DESTROYED";
  ready: boolean;
};
export function WrestlerDialogue({
  speech,
  definition,
  cosmetics,
  selfId,
  durationMs,
  onComplete,
}: {
  speech: WrestlerSpeech;
  definition?: CardDefinition;
  cosmetics: MatchCosmetics;
  selfId: string;
  durationMs?: number;
  onComplete: () => void;
}) {
  // A soft pop as a speech bubble appears (once per line, when it is ready to show).
  useEffect(() => {
    if (speech.ready && !document.hidden) audioManager.playImpactOverlay(import.meta.env.BASE_URL + "sfx/dialogue-pop.wav", 26, 3);
  }, [speech.id, speech.ready]);
  const spotlight =
    definition?.rarity === "LEGENDARY";
  if (spotlight && definition)
    return (
      <LegendaryDialogueSpotlight
        speech={speech}
        definition={definition}
        cosmetics={cosmetics}
        selfId={selfId}
        durationMs={durationMs}
        onComplete={onComplete}
      />
    );
  const legendary = definition?.rarity === "LEGENDARY";
  const label =
    speech.phase === "CARD_RETIRED"
      ? "리타이어"
      : speech.phase === "CARD_DESTROYED"
        ? "파괴"
        : legendary
          ? "LEGENDARY / 등장"
          : definition?.isChampionToken
            ? "챔피언 토큰 / 등장"
            : "선수 / 등장";
  const image = cosmeticImage(
    cosmetics[speech.playerId],
    "CARD_SKIN",
    speech.definitionId,
    "art",
    definition?.imageUrl,
  );
  return (
    <div
      role="status"
      aria-label="선수 대사"
      className={`ko-wrestler-cutin${legendary ? " ko-wrestler-cutin--legendary" : ""}`}
      data-wrestler-speaker={speech.instanceId}
      data-dialogue-event={speech.id}
    >
      <div className="ko-wrestler-cutin__art" aria-hidden="true">
        <CardArtwork
          src={image}
          fallbackSrc={definition?.imageUrl}
          displayOverride={cosmeticImageSettings(
            cosmetics[speech.playerId],
            "CARD_SKIN",
            speech.definitionId,
            "art",
          )}
          alt=""
          className="h-full w-full"
          imageDisplayMode="COVER"
          imagePositionY={20}
        />
      </div>
      <div className="ko-wrestler-cutin__body">
        <div className="ko-wrestler-cutin__header">
          <strong>{speech.speaker}</strong>
          <span>
            {speech.playerId === selfId ? "내" : "상대"} {label}
          </span>
        </div>
        <div className="ko-wrestler-cutin__text">{speech.text}</div>
      </div>
    </div>
  );
}

/**
 * 일반 선수 대사: 말한 카드 위에 뜨는 작은 말풍선(가운데 안내 줄을 가리지 않음).
 * 레전더리는 기존 스포트라이트 연출(WrestlerDialogue)을 그대로 쓴다.
 */
export function WrestlerBubble({
  speech,
  definition,
  selfId,
}: {
  speech: WrestlerSpeech;
  definition?: CardDefinition;
  selfId: string;
}) {
  useEffect(() => {
    if (speech.ready && !document.hidden) audioManager.playImpactOverlay(import.meta.env.BASE_URL + "sfx/dialogue-pop.wav", 26, 3);
  }, [speech.id, speech.ready]);
  const label =
    speech.phase === "CARD_RETIRED"
      ? "리타이어"
      : speech.phase === "CARD_DESTROYED"
        ? "파괴"
        : speech.phase === "ATTACK"
          ? "공격"
          : definition?.isChampionToken
          ? "토큰 등장"
          : "등장";
  return (
    <div
      role="status"
      aria-label="선수 대사"
      className="ko-card-speech"
      data-wrestler-speaker={speech.instanceId}
      data-dialogue-event={speech.id}
    >
      <div className="ko-card-speech__who">
        <strong>{speech.speaker}</strong>
        <span>
          {speech.playerId === selfId ? "내" : "상대"} {label}
        </span>
      </div>
      <div className="ko-card-speech__text">{speech.text}</div>
    </div>
  );
}
