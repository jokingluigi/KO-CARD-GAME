import {useState} from 'react';
import {CHAMPION_EMOTES, CHAMPION_EMOTE_LABELS, type ChampionPresentationLines} from '../game/champions/types';
import {updateChampionDialogueLine, updateChampionFinisherLine, updateChampionMatchupLine} from '../lib/champion-dialogue-settings';
import {ChampionIntroInteractions} from './admin-champion-intros';
import {Field, Grid, Panel} from './admin-kit';
import {AdminLineVoice, AdminVoiceRequest, useAdminVoices} from './admin-line-voice';
import {linkedFinisherIds} from '@workspace/game-engine';
import {finisherVoiceSlot, type ChampionVoiceSlot} from '@workspace/game-engine/line-voice';

type ChampionLite = {id: string; name: string; status: string};
export type ChampionDialogueValue = {
  introLineOne?: string | null;
  introLineTwo?: string | null;
  presentationLines?: ChampionPresentationLines;
  hasQuest?: boolean;
  questCondition?: unknown;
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
  const sound = useAdminVoices(onUnauthorized);
  /** 대사 칸 바로 아래 붙는 목소리 줄(듣기·올리기). 대사가 비어 있으면 나오지 않는다. */
  const voice = (slot: ChampionVoiceSlot, name: string, line: string | null | undefined) => <AdminLineVoice key={`${champion.id}:${slot}`} ownerKind="CHAMPION" ownerId={champion.id} slot={slot} label={name} line={line ?? ''} data={sound.data} onVoices={sound.update} onUnauthorized={onUnauthorized}/>;
  // 연결한 피니셔 카드마다 한 칸. 카드가 연결돼 있지 않은 챔피언은 공통 칸 하나
  const linked = value.hasQuest ? linkedFinisherIds(value.questCondition) : [], finishers: Array<string|null> = linked.length || !value.hasQuest ? linked : [null];
  const finisherLabel = (id: string|null) => id ? `‘${sound.data?.finishers?.find(card=>card.id===id)?.name ?? '피니셔'}’ 달성 대사` : '피니셔 달성 대사';
  const voices = [...CHAMPION_EMOTES, 'VICTORY', 'DEFEAT'] as const;
  const label = (kind: typeof voices[number]) => kind === 'VICTORY' ? '승리' : kind === 'DEFEAT' ? '패배' : CHAMPION_EMOTE_LABELS[kind];
  return <div className="ak-dialogue-editor space-y-4" data-testid="champion-dialogue-editor">
    <div><h2 className="text-lg font-bold">{champion.name} · 대사</h2><p className="ak-hint">이 챔피언의 대사를 여기서 모두 관리합니다. 고치면 자동 저장됩니다.</p></div>
    {sound.data && <Panel title="목소리"><AdminVoiceRequest key={champion.id} ownerKind="CHAMPION" ownerId={champion.id} data={sound.data} onRequests={sound.updateRequests} onUnauthorized={onUnauthorized}/></Panel>}
    <Panel title="고유 능력" hint="고유 능력을 쓸 때마다 초상화 옆에 말풍선으로 나옵니다. 비워 두면 말하지 않습니다.">
      <Field label="고유 능력 대사"><textarea aria-label="고유 능력 대사" rows={2} maxLength={120} value={lines.ABILITY ?? ''} onChange={e=>onChange({presentationLines:updateChampionDialogueLine(lines,'ABILITY',e.target.value)})}/></Field>
      {voice('ABILITY','고유 능력',lines.ABILITY)}
    </Panel>
    {finishers.length>0 && <Panel title="피니셔 달성" hint={`피니셔를 얻는 순간 한 번, 화면 가운데 연출과 함께 말합니다. ${finishers.length>1?'피니셔마다 따로 적을 수 있습니다. ':''}비워 두면 말하지 않습니다. 25자 안팎이면 읽기 좋습니다.`}>
      <Grid>{finishers.map(id=>{const line=(id?lines.FINISHER_LINES?.[id]:undefined) ?? lines.QUEST_COMPLETE ?? '';return <div key={id??'common'}><Field label={finisherLabel(id)}><input maxLength={60} value={line} onChange={e=>onChange({presentationLines:updateChampionFinisherLine(lines,id,e.target.value)})}/></Field>{voice(id?finisherVoiceSlot(id):'QUEST_COMPLETE',finisherLabel(id),line)}</div>;})}</Grid>
    </Panel>}
    <Panel title="경기 시작" hint="특수 대사가 없는 상대를 만나면 사용하는 기본 대사입니다.">
      <Grid>
        <div><Field label="시작 대사 · 첫 줄"><input maxLength={80} value={value.introLineOne ?? ''} onChange={e=>onChange({introLineOne:e.target.value || null})}/></Field>{voice('introLineOne','시작 첫 줄',value.introLineOne)}</div>
        <div><Field label="시작 대사 · 둘째 줄"><input maxLength={80} value={value.introLineTwo ?? ''} onChange={e=>onChange({introLineTwo:e.target.value || null})}/></Field>{voice('introLineTwo','시작 둘째 줄',value.introLineTwo)}</div>
      </Grid>
    </Panel>
    <Panel title="교대 등장" hint="게임 도중 새로 들어올 때 사용합니다. 경기 시작에는 나오지 않으며, 빈칸이면 말하지 않습니다.">
      <Field label="교대 등장 대사"><textarea aria-label="교대 등장 대사" rows={2} maxLength={120} value={lines.SWAP_IN ?? ''} onChange={e=>onChange({presentationLines:updateChampionDialogueLine(lines,'SWAP_IN',e.target.value)})}/></Field>
      {voice('SWAP_IN','교대 등장',lines.SWAP_IN)}
    </Panel>
    <Panel title="감정표현 · 승리 · 패배" hint="현재 게임에서 사용하는 기본 대사입니다. 피니셔 준비 후에도 같은 대사를 사용합니다.">
      <Grid>{voices.map(kind=><div key={kind}><Field label={`${label(kind)} 대사`}><input maxLength={120} value={lines.BEFORE_QUEST?.[kind] ?? ''} onChange={e=>onChange({presentationLines:updateChampionDialogueLine(lines,kind,e.target.value)})}/></Field>{voice(kind,label(kind),lines.BEFORE_QUEST?.[kind])}</div>)}</Grid>
    </Panel>
    <ChampionIntroInteractions key={champion.id} champion={champion} champions={champions} onUnauthorized={onUnauthorized}/>
    <Panel title="상대별 승리 · 패배" hint="특정 상대에게 이기거나 졌을 때 사용합니다. 비워 두면 기본 승리·패배 대사를 사용합니다. 상대별 대사는 아직 글만 나옵니다.">
      <Field label="승패 대사를 설정할 상대"><select value={rival} onChange={e=>setRival(e.target.value)}><option value="">상대 챔피언 고르기</option>{champions.filter(c=>c.id!==champion.id).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      {rival && <Grid>{(['VICTORY','DEFEAT'] as const).map(kind=><Field key={kind} label={`상대별 ${label(kind)} 대사`}><input maxLength={120} value={lines.MATCHUPS?.[rival]?.BEFORE_QUEST?.[kind] ?? ''} onChange={e=>onChange({presentationLines:updateChampionMatchupLine(lines,rival,kind,e.target.value)})}/></Field>)}</Grid>}
    </Panel>
  </div>;
}
