/**
 * 실제 대전에서 고유 능력 컷인·피니셔 스플래시를 띄운다.
 * - 고유 능력: CHAMPION_ABILITY_USED 이벤트
 * - 피니셔: 챔피언 전용 기술 카드(희귀도 CHAMPION + 챔피언 토큰 + 기술)가 사용된 CARD_PLAYED 이벤트
 * 연출이 나오는 동안 다른 효과 표시는 기다렸다가, 끝나면 이어서 보여 준다.
 */
import { useEffect } from "react";
import type { GameState } from "@/game";
import { useCosmeticImage } from "./cosmetic-battle";
import { questPortrait } from "./quest-media";
import { AbilityCutin, FinisherSplash, preloadCutinArt } from "./persona-cutin";
import { preloadCutinSfx } from "@/audio/cutin-sfx";
import { CardRenderer } from "./card-renderer";

import { definitionOf, type CutinRequest } from "./battle-cutin-pick";
export { pickCutin, isFinisherDefinition, type CutinRequest } from "./battle-cutin-pick";

/** 대전 시작 때 두 챔피언 그림·피니셔 카드 그림·효과음을 미리 받아 둔다. */
export function useCutinPreload(state: GameState) {
  const key = state.players.map(p => p.champion?.id ?? "").join("|");
  useEffect(() => {
    preloadCutinSfx();
    const srcs: (string | undefined)[] = [];
    for (const p of state.players) {
      const c = p.champion;
      if (!c) continue;
      srcs.push(questPortrait(c) ?? undefined);
      const finisherId = (c as unknown as { questCondition?: { finisher?: { cardDefinitionId?: string } } }).questCondition?.finisher?.cardDefinitionId;
      srcs.push(definitionOf(state, finisherId)?.imageUrl ?? undefined);
    }
    void preloadCutinArt(...srcs);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.gameId, key]);
}

export function BattleCutinLayer({ request, state, meId, onDone }: { request: CutinRequest | null; state: GameState; meId: string; onDone: () => void }) {
  const owner = request ? state.players.find(p => p.id === request.playerId) : undefined;
  const champion = owner?.champion;
  const definition = request?.kind === "FINISHER" ? definitionOf(state, request.definitionId) : undefined;
  const championArt = useCosmeticImage(owner?.id, champion?.id, "CHAMPION_SKIN", questPortrait(champion), champion?.questCompleted ? "awakened" : "portrait", champion?.selectedFinisherId);
  const cardArt = useCosmeticImage(owner?.id, definition?.id, "CARD_SKIN", definition?.imageUrl);
  if (!request || !champion) return null;
  const art = { src: championArt.src ?? questPortrait(champion) ?? "", positionX: 50, positionY: request.kind === "FINISHER" ? 30 : 50 };
  if (request.kind === "ABILITY" && !art.src) return null;
  if (request.kind === "ABILITY")
    return <AbilityCutin key={request.id} art={art} side={request.playerId === meId ? "player" : "opponent"} onDone={onDone} />;
  // 피니셔: 챔피언 초상화 대신 피니셔 카드를 주문 카드처럼 가운데에 크게 (2026-12-19 대표님)
  const card = definition ? (
    <CardRenderer cardId={definition.id} cosmeticOwnerId={owner?.id} name={definition.name} cardType="TECHNIQUE"
      cost={definition.cost ?? 0} attack={definition.attack ?? 0} health={definition.health ?? 0}
      rulesText={definition.rulesText ?? ""} imageUrl={definition.imageUrl} rarity={definition.rarity}
      size="detail" imageDisplaySettings={definition} className="h-full w-full" />
  ) : undefined;
  return <FinisherSplash key={request.id} championName={champion.name} finisherName={definition?.name ?? "피니셔"} cardArt={cardArt.src ?? definition?.imageUrl ?? undefined} card={card} onDone={onDone} />;
}
