import type { GameState } from '@/game/types/game-state';
import { CardArtwork } from './card-artwork';
import { BattleChoiceStage } from './battle-choice-stage';

export function ChampionChoiceStage({state, onSelect}: {state: GameState; onSelect: (id: string) => void}) {
  const pending = state.targetingState!;
  const options = (pending.championChoice?.definitionIds ?? []).flatMap(id => {
    const c = state.championPool?.find(c => c.id === id);
    return c && pending.validTargetIds.includes(`champion:${id}`) ? [{
      id:`champion:${id}`, name:c.name,
      face:<><span className="ko-champion-choice-art"><CardArtwork src={c.imageUrl} alt="" imageDisplayMode="CONTAIN"/></span><strong>{c.name}</strong></>,
      details:<><h3>{c.name}</h3><p><b>고유 능력 · 비용 {c.ability.cost ?? c.abilityCost}</b> {c.ability.description}</p>
        {c.quest && <p><b>퀘스트</b> {c.quest.description}</p>}{c.quest?.rewardText && <p><b>보상</b> {c.quest.rewardText}</p>}</>,
    }] : [];
  });
  return <BattleChoiceStage options={options} onSelect={onSelect} title="교체할 챔피언 선택" description="새로 함께할 챔피언 한 명을 고른 뒤 확정하세요."
    optionsLabel="챔피언 후보" hint="챔피언을 선택하면 능력과 퀘스트를 확인할 수 있어요."
    note="현재 체력·최대 체력과 이번 턴 능력 사용 여부는 유지돼요. 새 퀘스트는 처음부터 시작해요."
    confirmLabel="선택한 챔피언으로 교체" leavingLabel="챔피언 교체 중…"/>;
}
