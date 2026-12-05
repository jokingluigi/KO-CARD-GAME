import assert from 'node:assert/strict';
import test from 'node:test';
import { finalSpriteSet, parseBattleSprite, reactSprite, selectSpriteFrame, withSpriteFrame, type BattleSprite } from '@workspace/cosmetics';
import { createInitialGameState } from '../game/engine/create-initial-game-state';
import { specialBattleMusic } from './quest-media';

const place = { scale: 1, x: 50, y: 35, flip: false, crop: false };
const frame = (name: string) => ({ url: `/api/storage/objects/uploads/cosmetics/${name}.png`, self: place, opponent: { ...place, flip: true } });

test('등장 포즈: 저장·읽기·표시가 모두 된다', () => {
  let sprite: BattleSprite = { version: 1, frames: {}, reactions: {} };
  sprite = withSpriteFrame(sprite, 'default', frame('default'));
  sprite = withSpriteFrame(sprite, 'entrance', frame('entrance'));
  assert.equal(sprite.reactions.ENTRANCE, 'entrance');
  const parsed = parseBattleSprite(JSON.stringify(sprite));
  assert.ok(parsed, '저장한 스프라이트를 다시 읽을 수 있어야 함');
  const final = finalSpriteSet(parsed!);
  assert.ok(final.frames.entrance, '정리 과정에서 등장 그림이 지워지면 안 됨');
  const shown = selectSpriteFrame(final, { awakened: false, low: false, reaction: 'ENTRANCE' });
  assert.equal(shown.url, frame('entrance').url);
  // 등장 그림이 없는 챔피언은 기본 그림을 쓴다.
  const plain = finalSpriteSet(withSpriteFrame({ version: 1, frames: {}, reactions: {} }, 'default', frame('default')));
  assert.equal(selectSpriteFrame(plain, { awakened: false, low: false, reaction: 'ENTRANCE' }).url, frame('default').url);
});

test('등장 포즈는 공격·피격 반응보다 우선하고 잠시 뒤 끝난다', () => {
  const now = 1000;
  const shown = reactSprite({ event: 'IDLE', until: 0 }, 'ENTRANCE', now);
  assert.equal(shown.event, 'ENTRANCE');
  assert.ok(shown.until > now && shown.until < now + 5000);
  assert.equal(reactSprite(shown, 'HIT', now + 10).event, 'ENTRANCE');
});

test('등장을 포함한 12가지 표정을 모두 저장할 수 있다', () => {
  const frames = Object.fromEntries(['default','attack','hurt','heavy_hurt','low','summon','surprised','victory','defeat','relief','awaken','entrance'].map(k => [k, frame(k)]));
  assert.ok(parseBattleSprite({ version: 1, frames, reactions: {} }));
});

function swapped(withMusic: boolean) {
  const state = createInitialGameState(); state.status = 'IN_PROGRESS';
  const p = state.players[1];
  p.champion = { ...p.champion!, id: 'rivera', presentationLines: withMusic ? { ENTRANCE_MUSIC: { name: 'theme', assetUrl: '/api/storage/objects/uploads/rivera.mp3', volume: 80 } } : {} };
  state.events.push({ type: 'CHAMPION_CHANGED', playerId: p.id, championId: 'rivera', reason: 'a → rivera' } as never);
  return state;
}

test('교체돼 들어온 챔피언의 등장 음악이 배경음악이 된다', () => {
  assert.deepEqual(specialBattleMusic(swapped(true)), { assetUrl: '/api/storage/objects/uploads/rivera.mp3', volume: 80 });
  assert.equal(specialBattleMusic(swapped(false)), null, '등장 음악이 없으면 기존 음악 유지');
  const gone = swapped(true); gone.players[1].champion = { ...gone.players[1].champion!, id: 'someone-else' };
  assert.equal(specialBattleMusic(gone), null, '다시 다른 챔피언으로 바뀌면 그 음악은 끝');
  const ended = swapped(true); ended.status = 'FINISHED';
  assert.equal(specialBattleMusic(ended), null);
});
