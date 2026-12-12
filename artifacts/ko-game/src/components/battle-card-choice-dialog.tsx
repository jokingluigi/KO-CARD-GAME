import { CatalogChoiceStage } from './catalog-choice-stage';
import { ChampionChoiceStage } from './champion-choice-stage';
import type { GameState } from "@/game/types/game-state";
import { CardRenderer } from "./card-renderer";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
/** The authoritative frame owns candidates and multi-selection; only the one-card highlight is local. */
export function BattleCardChoiceDialog({
  state,
  playerId,
  onSelect,
}: {
  state: GameState;
  playerId: string;
  onSelect: (id: string) => void;
}) {
  const pending = state.targetingState;
  if (!pending) return null;
  if (pending.championChoice) return <ChampionChoiceStage key={pending.sourceInstanceId+":"+pending.championChoice.definitionIds.join(":")} state={state} onSelect={onSelect}/>;
  if (pending.catalogChoice) return <CatalogChoiceStage key={pending.sourceInstanceId+":"+pending.catalogChoice.definitionIds.join(":")} state={state} playerId={playerId} onSelect={onSelect}/>;
  const effect=pending.effects[pending.effectIndex];
  const exchange=effect?.type==='STRUCTURED'&&effect.values?.balance?.operation==='EXCHANGE_SELECTED_HAND';
  const candidates = pending.validTargetIds.map((id) => {
          const instance =
            state.players
              .flatMap((p) => [...p.board,...p.hand,...p.graveyard])
              .find((c) => c?.instanceId === id) ?? undefined;
          return {
            id,
            instance,
            definition: state.cardPool?.find(
              (d) => d.id === instance?.definitionId,
            ),
          };
        });
  const ids = pending.selectedTargetIds;
  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent
        overlayClassName="ko-card-choice-backdrop z-[200] bg-black/50"
        className="ko-battle-card-choice z-[201] [&>.ko-game-dialog-close]:hidden max-h-[90dvh] overflow-y-auto sm:max-w-3xl"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogTitle>
          {exchange?'덱으로 돌려보낼 손패 선택':'데미지를 줄 선수 선택'}
        </DialogTitle>
        <DialogDescription>
          {exchange?`0~${candidates.length}장을 선택해 덱에 섞고 같은 수만큼 뽑습니다. 선택하지 않고 계속할 수도 있습니다.`:'원하는 선수를 한 장 이상 선택한 뒤 효과를 발동하세요.'}
        </DialogDescription>
        <div className="ko-card-choice-grid grid grid-cols-2 gap-3 sm:grid-cols-3">
          {candidates.map(({ id, definition, instance }) => (
            <button
              key={id}
              type="button"
              aria-pressed={ids.includes(id)}
              data-testid={'effect-choice-'+id}
              className={`min-w-0 rounded border p-2 text-left ${ids.includes(id) ? "border-amber-300 bg-amber-950/50" : "border-neutral-700"}`}
              onClick={() => onSelect(id)}
            >
              {instance && (
                <span className="mb-1 block text-xs text-amber-100">
                  {exchange?'내 손패':<>{state.players.find((p) =>
                    p.board.some((c) => c?.instanceId === id),
                  )?.id === playerId
                    ? "내 선수"
                    : "상대 선수"}{" "}
                  · {(instance.boardSlot ?? 0) + 1}구역</>}
                </span>
              )}
              {definition && (
                <CardRenderer
                  cardId={definition.id}
                  name={definition.name}
                  cardType={definition.cardType}
                  rarity={definition.rarity}
                  cost={instance?.currentCost ?? definition.cost}
                  attack={instance?.currentAttack ?? definition.attack}
                  health={instance?.currentHealth ?? definition.health}
                  rulesText={definition.rulesText}
                  keywords={definition.keywords}
                  imageUrl={definition.imageUrl ?? null}
                  imageDisplaySettings={{imageDisplayMode:definition.imageDisplayMode,imageScale:definition.imageScale,imagePositionX:definition.imagePositionX,imagePositionY:definition.imagePositionY}}
                  isChampionToken={definition.isChampionToken}
                  size="hand"
                  className="!h-auto !w-full aspect-[5/7]"
                />
              )}
              <strong className="block">{definition?.name ?? id}</strong>
            </button>
          ))}
        </div>
        <p role="status">{ids.length}장 선택</p>
        <button
          type="button"
          className="min-h-12 rounded bg-amber-300 p-3 font-bold text-black disabled:opacity-40"
          disabled={ids.length < pending.minTargets}
          onClick={() => onSelect("effect:confirm")}
        >
          {exchange?(ids.length?`선택한 ${ids.length}장 교환`:'교환하지 않고 계속'):'선택한 선수에게 효과 발동'}
        </button>
      </DialogContent>
    </Dialog>
  );
}
