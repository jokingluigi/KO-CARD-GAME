import {useCallback, useState} from 'react';
import type {BattleSprite} from '@workspace/cosmetics';
import {BattleSpriteEditor} from './battle-sprite-editor';
import {MusicTrackEditor} from './music-track-editor';

/** 퀘스트 완료는 외형을 바꾸지 않는다. 선택지별 설정은 보상 음악만 편집한다. */
export function FinisherPresentationEditor({value, onChange, choices, onBusyChange, championName, fallbackImage, inheritedMotion}: {
  value: BattleSprite | null;
  onChange: (value: BattleSprite) => void;
  choices: {id: string; name: string}[];
  onBusyChange: (busy: boolean) => void;
  championName: string;
  fallbackImage?: string | null;
  inheritedMotion?: BattleSprite['motion'];
}) {
  const [branch, setBranch] = useState('');
  const [busy, setBusy] = useState(false);
  const root = value ?? {version: 1 as const, frames: {}, reactions: {}};
  const uploading = useCallback((yes: boolean) => {setBusy(yes); onBusyChange(yes);}, [onBusyChange]);
  return <section className="min-w-0 space-y-4">
    {choices.length > 0 && <label className="block text-amber-200">
      편집할 항목
      <select aria-label="편집할 퀘스트 연출" className="mt-2 min-h-12 w-full rounded border border-neutral-700 bg-neutral-950 p-3" disabled={busy} value={branch} onChange={e=>setBranch(e.target.value)}>
        <option value="">챔피언 스프라이트</option>
        {choices.map(c=><option key={c.id} value={c.id}>{c.name} · 퀘스트 보상 음악</option>)}
      </select>
    </label>}
    {!branch ? <BattleSpriteEditor key="common" championName={championName} fallbackImage={fallbackImage} inheritedMotion={inheritedMotion} value={value} workspace onBusyChange={uploading} onChange={onChange}/>
      : <>
        <p className="text-sm text-neutral-300">퀘스트를 완료해도 챔피언 스프라이트와 대사는 바뀌지 않습니다. 이 선택지의 보상 음악만 설정합니다.</p>
        <MusicTrackEditor key={branch} label="퀘스트 보상 음악" value={root.finishers?.[branch]?.music} onUploadingChange={uploading} onChange={music=>onChange({...root, finishers:{...root.finishers,[branch]:{...root.finishers?.[branch], music}}})}/>
      </>}
  </section>;
}
