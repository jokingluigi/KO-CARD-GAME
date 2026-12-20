import type { GameState } from "../game/types/game-state";
import type { CardDefinition, CardInstance } from "../game/cards/types";
import { CardRenderer } from "./card-renderer";
import { CardInspectContent, Inspectable } from "./alt-inspector";
import { getCardRuntimeRulesText } from "../lib/card-display-state";

/** 묘지 열람/선택만 담당한다. 대전 상태와 카탈로그는 화면에서 주입한다. */
export function GraveyardModal({
  player,
  getCardDefinition,
  keywordsForCard,
  onClose,
  onSelect,
}: {
  player: GameState["players"][number];
  getCardDefinition: (id: string) => CardDefinition | undefined;
  keywordsForCard: (card: CardInstance) => CardDefinition["keywords"];
  onClose: () => void;
  onSelect?: (targetId: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-[180] flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${player.id === "player-1" ? "내" : "상대"} 묘지`}
        className="max-h-[80dvh] w-full max-w-2xl overflow-hidden rounded-lg border border-neutral-700 bg-neutral-950 p-4 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between border-b border-neutral-800 pb-3">
          <div>
            <div className="text-[10px] font-bold tracking-widest text-neutral-500">
              {player.id === "player-1" ? "내 묘지" : "상대 묘지"}
            </div>
            <h2 className="text-lg font-black text-white">
              {onSelect
                ? `복귀할 선수 선택 (${player.graveyard.length}장 중 1장)`
                : `묘지 카드 ${player.graveyard.length}장`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded border border-neutral-700 px-3 py-1.5 text-xs font-bold text-neutral-300 hover:bg-neutral-800"
          >
            닫기
          </button>
        </div>
        {player.graveyard.length === 0 ? (
          <div className="py-12 text-center text-sm text-neutral-500">
            묘지가 비어 있어요.
          </div>
        ) : (
          <div
            data-testid="graveyard-cards"
            className="grid max-h-[62dvh] grid-cols-2 items-start gap-4 overflow-y-auto p-2 sm:grid-cols-3 md:grid-cols-4"
          >
            {player.graveyard
              .slice()
              .reverse()
              .map((card) => {
                const definition = getCardDefinition(card.definitionId);
                return (
                  <Inspectable
                    key={card.instanceId}
                    touchInspectTriggerOnly={Boolean(onSelect)}
                    className="relative min-w-0"
                    content={
                      <CardInspectContent
                        cosmeticOwnerId={player.id}
                        card={card}
                        definition={definition}
                      />
                    }
                  >
                    <CardRenderer
                      cardId={card.definitionId}
                      cosmeticOwnerId={
                        !card.isToken || card.isChampionToken
                          ? player.id
                          : undefined
                      }
                      name={definition?.name ?? "알 수 없는 카드"}
                      cardType={card.cardType}
                      cost={card.currentCost}
                      attack={card.currentAttack}
                      health={card.currentHealth}
                      rulesText={getCardRuntimeRulesText(
                        card,
                        definition?.rulesText ?? "",
                      )}
                      imageUrl={definition?.imageUrl}
                      rarity={definition?.rarity}
                      imageDisplaySettings={definition}
                      runtimeKeywords={keywordsForCard(card)}
                      keywordConfig={{
                        ...definition?.effectConfig,
                        armor: card.grantedText?.armor ?? card.armor,
                      }}
                      isSilenced={card.isSilenced}
                      isStunned={card.isStunned}
                      isAbilityDisabled={card.isAbilityDisabled}
                      dodgeCharges={
                        card.dodgeCharges ?? (card.dodgeAvailable ? 1 : 0)
                      }
                      countdownTurns={
                        card.grantedText?.countdownTurns ?? card.countdownTurns
                      }
                      countdownRemaining={card.countdownRemaining}
                      countdownResolved={card.countdownResolved}
                      isChampionToken={card.isChampionToken}
                      isToken={card.isToken}
                      isSilenceImmune={card.isSilenceImmune}
                      size="board"
                      className="w-full cursor-pointer bg-black"
                      tabIndex={0}
                      onClick={
                        onSelect ? () => onSelect(card.instanceId) : undefined
                      }
                    />
                    {onSelect && (
                      <p className="mt-2 text-center text-xs text-primary">
                        선택하여 덱으로 복귀
                      </p>
                    )}
                    <button
                      type="button"
                      data-touch-inspect-trigger
                      aria-label={`${definition?.name ?? "카드"} 상세정보`}
                      className="absolute right-0 top-0 flex min-h-11 min-w-11 items-center justify-center text-lg text-amber-200"
                      onClick={(event) => event.stopPropagation()}
                    >
                      ⓘ
                    </button>
                  </Inspectable>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}
