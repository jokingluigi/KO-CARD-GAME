import type { GameState } from '@/game/types/game-state';
import { BattleChoiceStage } from './battle-choice-stage';
import { CardRenderer } from './card-renderer';
import { CardRulesText } from './card-rules-text';

export function CatalogChoiceStage({state, playerId, onSelect}: {state: GameState; playerId: string; onSelect: (id: string) => void}) {
  const pending = state.targetingState!;
  const options = (pending.catalogChoice?.definitionIds ?? []).flatMap(id => {
    const c = state.cardPool?.find(c => c.id === id) ?? state.minionACardPool?.find(c => c.id === id);
    if (!c || !pending.validTargetIds.includes(`catalog:${id}`)) return [];
    return [{id:`catalog:${id}`,name:c.name,card:true,
      face:<CardRenderer cardId={c.id} cosmeticOwnerId={playerId} name={c.name} cardType={c.cardType} rarity={c.rarity}
        cost={c.cost} attack={c.attack} health={c.health} keywords={c.keywords} rulesText={c.rulesText}
        isToken={c.isToken} keywordConfig={c.effectConfig} isChampionToken={c.isChampionToken} imageUrl={c.imageUrl ?? null} size="hand" className="pointer-events-none !h-full !w-full"
        imageDisplaySettings={{imageDisplayMode:c.imageDisplayMode,imageScale:c.imageScale,imagePositionX:c.imagePositionX,imagePositionY:c.imagePositionY}}/>,
      details:<><h3>{c.name}</h3><p><b>비용 {c.cost}</b>{c.cardType==='WRESTLER' && `공격력 ${c.attack} · 체력 ${c.health}`}</p>
        <CardRulesText text={c.rulesText} interactive={false}/></>,
    }];
  });
  const onlyWrestlers = options.every(o => (state.cardPool?.find(c => `catalog:${c.id}` === o.id) ?? state.minionACardPool?.find(c => `catalog:${c.id}` === o.id))?.cardType === 'WRESTLER');
  return <BattleChoiceStage options={options} onSelect={onSelect} title={onlyWrestlers ? '선발된 선수 선택' : '선발된 카드 선택'}
    description="펼쳐진 후보 중 손패에 가져올 카드 한 장을 고르세요." optionsLabel="선발 후보" hint="카드를 선택하면 능력을 자세히 확인할 수 있어요."
    note="확정한 카드 한 장만 손패에 추가돼요. 손패가 가득 차면 버릴 카드를 이어서 선택해요."
    confirmLabel="선택한 카드 받기" leavingLabel="카드 받는 중…"/>;
}
