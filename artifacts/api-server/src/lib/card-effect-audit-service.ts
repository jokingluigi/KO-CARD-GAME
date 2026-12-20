import {
  resolveCardRecord,
  type PublishedCardRecord,
} from "@workspace/game-engine";
import { auditCardEffect } from "./card-effect-audit";
import type { Analysis } from "./structured-effects";

/** DB/HTTP와 분리해 배포 전 검사에서도 실제 엔진의 해결 경로를 재사용한다. */
export function auditCardCatalog(
  cards: PublishedCardRecord[],
  analyze: (text: string) => Analysis,
) {
  return cards.map((card) => {
    const resolution = resolveCardRecord(card);
    return {
      ...auditCardEffect(
        card,
        card.text.trim() ? analyze(card.text) : undefined,
        resolution,
      ),
      resolution: {
        path: resolution.path,
        usesSavedText: resolution.path.includes("saved-text"),
        abilityCount: resolution.definition.abilities.length,
        keywords: resolution.definition.keywords,
      },
    };
  });
}
