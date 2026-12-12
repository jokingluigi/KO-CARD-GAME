import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldAutoReloadAfterAssetFailure } from './screen-recovery';

test('업데이트 직후 화면 파일 실패는 한 번만 자동으로 새로 불러온다', () => {
  assert.equal(shouldAutoReloadAfterAssetFailure(100_000, null), true);
  assert.equal(shouldAutoReloadAfterAssetFailure(100_000, 90_000), false);
  assert.equal(shouldAutoReloadAfterAssetFailure(100_000, 60_000), true);
  assert.equal(shouldAutoReloadAfterAssetFailure(100_000, Number.NaN), true);
});
