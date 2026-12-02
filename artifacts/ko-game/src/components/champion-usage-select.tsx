import {CHAMPION_USAGE_TYPES, CHAMPION_USAGE_LABELS, type ChampionUsageType} from '@workspace/game-engine';

export function ChampionUsageSelect({value,onChange,className}: {value:ChampionUsageType;onChange:(value:ChampionUsageType)=>void;className?:string}) {
 return <label className="md:col-span-2">챔피언 등장 용도
  <select aria-label="챔피언 등장 용도" className={className} value={value} onChange={e=>onChange(e.target.value as ChampionUsageType)}>
   {CHAMPION_USAGE_TYPES.map(type=><option key={type} value={type}>{CHAMPION_USAGE_LABELS[type]}</option>)}
  </select>
  <span className="mt-1 block text-xs leading-relaxed text-neutral-400">전용 챔피언은 일반 출전 덱·드래프트·일반 무작위에서 제외됩니다. ‘완전히 무작위’와 지정 변신에는 등장할 수 있습니다. NPC 전용은 AI 시작 챔피언으로 지정할 수 있습니다.</span>
 </label>;
}
