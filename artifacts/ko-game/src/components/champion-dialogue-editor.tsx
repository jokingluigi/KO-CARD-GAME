import {useState} from 'react';
import {CHAMPION_EMOTES, CHAMPION_EMOTE_LABELS, type ChampionPresentationLines} from '../game/champions/types';
import {updateChampionDialogueLine, updateChampionMatchupLine} from '../lib/champion-dialogue-settings';
import {ChampionIntroInteractions} from './admin-champion-intros';
import {Field, Grid, Panel} from './admin-kit';

type ChampionLite = {id: string; name: string; status: string};
export type ChampionDialogueValue = {
  introLineOne?: string | null;
  introLineTwo?: string | null;
  presentationLines?: ChampionPresentationLines;
};

/** 챔피언 대사 입력은 이곳에 모으고 기존 저장 필드는 유지한다. */
export function ChampionDialogueEditor({champion, champions, value, onChange, onUnauthorized}: {
  champion: ChampionLite;
  champions: ChampionLite[];
  value: ChampionDialogueValue;
  onChange: (patch: Partial<ChampionDialogueValue>) => void;
  onUnauthorized: () => void;
}) {
  const [rival, setRival] = useState('');
  const lines = value.presentationLines ?? {};
  const voices = [...CHAMPION_EMOTES, 'VICTORY', 'DEFEAT'] as const;
  const label = (kind: typeof voices[number]) => kind === 'VICTORY' ? '승리' : kind === 'DEFEAT' ? '패배' : CHAMPION_EMOTE_LABELS[kind];
  const previous = [
    ...(lines.QUEST_COMPLETE?.trim() ? [{label:'예전 피니셔 준비 완료 대사', text:lines.QUEST_COMPLETE}] : []),
    ...voices.flatMap(kind => lines.AFTER_QUEST?.[kind]?.trim() ? [{label:`예전 준비 후 · ${label(kind)}`,text:lines.AFTER_QUEST[kind]!}] : []),
    ...Object.entries(lines.MATCHUPS ?? {}).flatMap(([id, matchup]) => (['VICTORY','DEFEAT'] as const).flatMap(kind => matchup.AFTER_QUEST?.[kind]?.trim() ? [{label:`예전 준비 후 · ${champions.find(c=>c.id===id)?.name ?? '삭제된 챔피언'} 상대 ${label(kind)}`, text:matchup.AFTER_QUEST[kind]!}] : [])),
  ];
  return <div className="ak-dialogue-editor space-y-4" data-testid="champion-dialogue-editor">
    <div><h2 className="text-lg font-bold">{champion.name} · 대사</h2><p className="ak-hint">이 챔피언의 대사를 여기서 모두 관리합니다. 고치면 자동 저장됩니다.</p></div>
    <Panel title="경기 시작" hint="특수 대사가 없는 상대를 만나면 사용하는 기본 대사입니다.">
      <Grid>
        <Field label="시작 대사 · 첫 줄"><input maxLength={80} value={value.introLineOne ?? ''} onChange={e=>onChange({introLineOne:e.target.value || null})}/></Field>
        <Field label="시작 대사 · 둘째 줄"><input maxLength={80} value={value.introLineTwo ?? ''} onChange={e=>onChange({introLineTwo:e.target.value || null})}/></Field>
      </Grid>
    </Panel>
    <Panel title="교대 등장" hint="게임 도중 새로 들어올 때 사용합니다. 경기 시작에는 나오지 않으며, 빈칸이면 말하지 않습니다.">
      <Field label="교대 등장 대사"><textarea aria-label="교대 등장 대사" rows={2} maxLength={120} value={lines.SWAP_IN ?? ''} onChange={e=>onChange({presentationLines:updateChampionDialogueLine(lines,'SWAP_IN',e.target.value)})}/></Field>
    </Panel>
    <Panel title="감정표현 · 승리 · 패배" hint="현재 게임에서 사용하는 기본 대사입니다. 피니셔 준비 후에도 같은 대사를 사용합니다.">
      <Grid>{voices.map(kind=><Field key={kind} label={`${label(kind)} 대사`}><input maxLength={120} value={lines.BEFORE_QUEST?.[kind] ?? ''} onChange={e=>onChange({presentationLines:updateChampionDialogueLine(lines,kind,e.target.value)})}/></Field>)}</Grid>
    </Panel>
    <ChampionIntroInteractions key={champion.id} champion={champion} champions={champions} onUnauthorized={onUnauthorized}/>
    <Panel title="상대별 승리 · 패배" hint="특정 상대에게 이기거나 졌을 때 사용합니다. 비워 두면 기본 승리·패배 대사를 사용합니다.">
      <Field label="승패 대사를 설정할 상대"><select value={rival} onChange={e=>setRival(e.target.value)}><option value="">상대 챔피언 고르기</option>{champions.filter(c=>c.id!==champion.id).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      {rival && <Grid>{(['VICTORY','DEFEAT'] as const).map(kind=><Field key={kind} label={`상대별 ${label(kind)} 대사`}><input maxLength={120} value={lines.MATCHUPS?.[rival]?.BEFORE_QUEST?.[kind] ?? ''} onChange={e=>onChange({presentationLines:updateChampionMatchupLine(lines,rival,kind,e.target.value)})}/></Field>)}</Grid>}
    </Panel>
    {previous.length > 0 && <details className="ak-panel"><summary>현재 사용하지 않는 예전 대사 ({previous.length})</summary><p className="ak-hint">저장된 내용은 그대로 보관합니다. 아래 대사는 현재 게임에서 재생되지 않습니다.</p><div className="ak-panel-body"><Grid>{previous.map((line,index)=><Field key={index} label={line.label}><textarea readOnly rows={2} value={line.text}/></Field>)}</Grid></div></details>}
  </div>;
}
