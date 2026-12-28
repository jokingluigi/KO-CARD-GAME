import { useState } from 'react';
import { ATTACK_WEAPONS, type AttackWeapon } from '@workspace/game-engine/attack-weapon';
import type { StrikeChoice } from './strike-model';
import './weapon-picker.css';

/** 공격 무기 고르기(관리자 화면). 그림은 실제 게임에서 맞는 순간을 찍은 것. */
export const WEAPON_NAMES: Record<AttackWeapon, string> = {
  blade: '칼', great: '대검', scythe: '낫', dagger: '단검', moon: '달빛 베기', claw: '발톱', clawRed: '붉은 발톱', neon: '네온 발톱', bite: '물어뜯기', chain: '사슬', string: '현(줄)',
  spear: '창', arrow: '화살', gun: '총', cannon: '대포', beam: '레이저', sling: '돌팔매',
  fist: '주먹', smash: '몸통 박치기', kick: '발차기', wind: '바람 무술', hammer: '둔기·망치', forge: '달군 망치', shield: '방패', sweep: '빗자루',
  fire: '불', crimson: '붉은 불꽃', firework: '폭죽', ice: '얼음', crystal: '수정', thunder: '번개', dark: '어둠', feather: '검은 깃털', plume: '흰 깃털', blood: '피', poison: '독', nature: '덩굴·자연', soul: '영혼', holy: '빛', ink: '먹물', water: '물결',
  card: '트럼프 카드', coin: '동전', page: '책·종이', gear: '톱니바퀴', orb: '구슬', tomato: '토마토', star: '별', heart: '하트', glass: '거울 조각',
};
export const WEAPON_GROUPS: Array<[string, AttackWeapon[]]> = [
  ['맨몸', ['fist', 'kick', 'smash', 'wind']],
  ['베기', ['blade', 'great', 'dagger', 'scythe', 'moon', 'claw', 'clawRed', 'neon', 'bite', 'chain', 'string']],
  ['찌르기·쏘기', ['spear', 'arrow', 'gun', 'cannon', 'beam', 'sling']],
  ['내려치기', ['hammer', 'forge', 'shield', 'sweep']],
  ['불·얼음·번개·자연', ['fire', 'firework', 'ice', 'crystal', 'thunder', 'water', 'nature', 'poison']],
  ['빛과 어둠', ['holy', 'plume', 'dark', 'feather', 'crimson', 'blood', 'soul', 'ink']],
  ['특이한 것', ['card', 'coin', 'page', 'gear', 'orb', 'star', 'heart', 'glass', 'tomato']],
];

const endsWithConsonant = (word = '') => { const code = word.charCodeAt(word.length - 1) - 0xac00; return code >= 0 && code < 11172 && code % 28 > 0; };
/** 자동으로 정한 까닭을 쉬운 말로 */
export function weaponReason({ from, hint }: StrikeChoice, tagName: (tag: string) => string = (tag) => tag): string {
  if (from === 'chosen') return '직접 골랐어요';
  if (from === 'name') return '이 카드 그림에 맞춰 정해 둔 무기예요';
  if (from === 'tag') return `'${tagName(hint ?? '')}' 태그의 기본 무기예요`;
  if (from === 'word') return `이름에 '${hint}'${endsWithConsonant(hint) ? '이' : '가'} 들어 있어서 골랐어요`;
  if (from === 'keyword') return `'${hint}' 키워드를 보고 골랐어요`;
  return '단서가 없어서 맨몸 공격으로 정했어요';
}

function Shot({ kind, size }: { kind: AttackWeapon; size?: 'big' }) {
  const i = ATTACK_WEAPONS.indexOf(kind);
  return <span className="kwp-shot" data-size={size} aria-hidden="true" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}vendor/ui/weapon-previews.webp)`, backgroundPosition: `${(i % 10) / 9 * 100}% ${Math.floor(i / 10) / 4 * 100}%` }} />;
}

export function WeaponPicker({ value, auto, autoReason, onChange, emptyLabel, pickedNote }: {
  /** 직접 고른 무기. null = 자동 */
  value: AttackWeapon | null;
  /** 자동일 때 쓰이는 무기. null = 정해진 무기 없음(태그 화면) */
  auto: AttackWeapon | null;
  autoReason: string;
  onChange: (weapon: AttackWeapon | null) => void;
  emptyLabel?: string;
  pickedNote: string;
}) {
  const [open, setOpen] = useState(false);
  const now = value ?? auto;
  const pick = (weapon: AttackWeapon | null) => { onChange(weapon); setOpen(false); };
  return (
    <div className="kwp" data-testid="weapon-picker">
      <div className="kwp-now">
        {now ? <Shot kind={now} size="big" /> : <span className="kwp-shot kwp-none" data-size="big" aria-hidden="true">?</span>}
        <div>
          <b>{now ? WEAPON_NAMES[now] : emptyLabel ?? '정하지 않음'}{now && <i data-auto={!value || undefined}>{value ? '직접 고름' : '자동'}</i>}</b>
          <small>{value ? pickedNote : autoReason}</small>
        </div>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? '닫기' : '바꾸기'}</button>
      </div>
      {open && <div className="kwp-list">
        <button type="button" className="kwp-auto" aria-pressed={!value} onClick={() => pick(null)}>{auto ? `자동으로 맡기기 (${WEAPON_NAMES[auto]})` : emptyLabel ?? '정하지 않음'}</button>
        {WEAPON_GROUPS.map(([title, kinds]) => <section key={title}>
          <h4>{title}</h4>
          <div className="kwp-grid">{kinds.map((kind) => <button key={kind} type="button" aria-pressed={value === kind} onClick={() => pick(kind)}><Shot kind={kind} /><span>{WEAPON_NAMES[kind]}</span></button>)}</div>
        </section>)}
      </div>}
    </div>
  );
}
