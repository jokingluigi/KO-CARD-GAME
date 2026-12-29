import { audioManager } from '../../audio/audio-manager';
import { VENDOR } from './kit';

/** 레전더리·챔피언 고유 연출이 자주 쓰는 소리. 손이나 판에 그런 카드가 보이면 한 번만 미리 받아 둔다(약 1.1MB) → 첫 등장부터 그림과 딱 맞게 난다. */
const NAMES = ['legendary-riser', 'legendary-slam', 'champion-riser', 'champion-slam', 'summon-bass-massive', 'summon-bass-champion', 'champion-glass-shatter', 'heartbeat', 'dodge-whoosh', 'slice', 'cloth', 'glass-tick', 'metal-hit', 'wood-hit', 'soft-hit',
  'field', 'boom-deep', 'boom-crunch', 'silence-smear', 'coin-tick', 'coins', 'scratch', 'low-toll', 'stat-up', 'tension-drums', 'aim-tension', 'crowd-stomp-clap', 'crowd-cheer', 'crowd-roar', 'fire-launch', 'magic-launch', 'shadow-launch', 'boss-siren', 'w-glass', 'w-fist'];
let done = false;
export function preloadLegendSounds() {
  if (done) return;
  done = true;
  try { audioManager.preloadImpactBuffers(NAMES.map((name) => VENDOR(`ko-mix/${name}.mp3`))); } catch { /* 소리 */ }
}
