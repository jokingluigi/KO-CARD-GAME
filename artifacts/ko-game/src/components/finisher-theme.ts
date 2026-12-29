import { findByCardName } from '../lib/card-name-lookup';
/**
 * 피니셔 도입부(카드가 날아와 꽂히고 → 깨지는 연출)의 카드별 개성 (2026-12-26)
 * 예전에는 14장이 전부 '금빛 빛살 + 금색 번개 + 바닥 고리'로 똑같았다. 시간표·효과음은 그대로 두고 색·배경 장치·날아오는 길·떠다니는 조각만 카드마다 다르게 한다.
 * 그리는 방식은 persona-cutin.css 의 [data-back] · [data-enter] · [data-bit] (transform·opacity 애니메이션만).
 */
export type FinisherTheme = {
  /** 주색 · 밝은 색 · 불티 색 ("r,g,b") */
  main: string; hot: string; ember: string;
  /** 배경 가운데 · 중간 색 */
  bg: [string, string];
  /** 카드 뒤 장치 */
  back: 'burst' | 'beam' | 'pulse' | 'tide' | 'speed' | 'spot' | 'fog' | 'vortex' | 'scan' | 'suit' | 'splat';
  /** 카드가 들어오는 길 */
  enter: 'spin' | 'drop' | 'punch' | 'rise' | 'flip';
  /** 떠다니는 조각 */
  bit: 'ember' | 'star' | 'bubble' | 'paper' | 'shard' | 'none';
  bolts?: boolean; circle?: boolean;
};
const GOLD: FinisherTheme = { main: '226,194,122', hot: '255,244,216', ember: '255,150,60', bg: ['#3a2412', '#1a110a'], back: 'burst', enter: 'spin', bit: 'ember' };
export const FINISHER_THEMES: Record<string, FinisherTheme> = {
  '대폭주': { main: '214,44,40', hot: '255,214,200', ember: '255,70,50', bg: ['#3d0a0c', '#180506'], back: 'pulse', enter: 'spin', bit: 'ember' },
  '파괴의 강림': { main: '176,26,40', hot: '255,200,196', ember: '224,50,60', bg: ['#2e060c', '#120306'], back: 'vortex', enter: 'drop', bit: 'shard', bolts: true, circle: true },
  '뇌진탕 펀치': { main: '214,206,190', hot: '255,252,244', ember: '236,200,140', bg: ['#2b2723', '#12100e'], back: 'speed', enter: 'punch', bit: 'none' },
  '라 토마티나': { main: '232,84,40', hot: '255,226,200', ember: '255,120,50', bg: ['#40140a', '#1a0805'], back: 'splat', enter: 'spin', bit: 'paper' },
  '라스트 서퍼': { main: '158,84,214', hot: '236,214,255', ember: '224,60,130', bg: ['#260f3a', '#0f0618'], back: 'tide', enter: 'rise', bit: 'bubble' },
  '세븐 스타 래리어트': { main: '240,206,120', hot: '255,250,228', ember: '255,226,150', bg: ['#1c2136', '#0b0d18'], back: 'burst', enter: 'punch', bit: 'star' },
  '어셈블!!!': { main: '236,184,90', hot: '255,244,220', ember: '230,70,96', bg: ['#341420', '#16090f'], back: 'spot', enter: 'drop', bit: 'paper' },
  '엘리트 호출': { main: '122,170,190', hot: '226,244,250', ember: '220,70,60', bg: ['#10242c', '#070f13'], back: 'scan', enter: 'drop', bit: 'none' },
  '궁극의 언데드': { main: '112,196,84', hot: '224,255,204', ember: '150,226,90', bg: ['#12280f', '#081207'], back: 'fog', enter: 'rise', bit: 'ember', circle: true },
  '마지막 희망': { main: '240,214,150', hot: '255,252,238', ember: '255,226,160', bg: ['#38301f', '#17130c'], back: 'beam', enter: 'drop', bit: 'star' },
  '보디가드 호출': { main: '196,186,164', hot: '255,252,240', ember: '226,194,122', bg: ['#1f1d1a', '#0c0b0a'], back: 'spot', enter: 'flip', bit: 'none' },
  '흉내내기': { main: '170,96,206', hot: '244,222,255', ember: '226,194,122', bg: ['#2a1236', '#110716'], back: 'suit', enter: 'flip', bit: 'paper' },
  '전설의 드래곤': { main: '204,52,36', hot: '255,218,196', ember: '255,96,40', bg: ['#34100a', '#140604'], back: 'fog', enter: 'drop', bit: 'ember', bolts: true },
  '프로젝트 P': { main: '206,60,64', hot: '255,226,222', ember: '150,214,214', bg: ['#0f2224', '#070f10'], back: 'pulse', enter: 'rise', bit: 'bubble' },
};
export const finisherTheme = (name: string): FinisherTheme => findByCardName(FINISHER_THEMES, name) ?? GOLD;
