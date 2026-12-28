import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/**
 * body·html·#root 에 :has()를 쓰면, 화면 어디서든 조각 하나가 생기거나 사라질 때마다 화면 전체의 스타일을 다시 계산한다.
 * (2026-12-29: 공격 한 번에 30번 → 폰에서 눈에 보이는 끊김.) html에 data-* 표시를 달아 고르는 방식으로 바꿀 것.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cssFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? cssFiles(path.join(dir, e.name)) : e.name.endsWith('.css') ? [path.join(dir, e.name)] : []);

test('no stylesheet hangs :has() on the page root', () => {
  const bad: string[] = [];
  for (const file of cssFiles(root)) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/(?:^|[\s,}>+~])(?:html|body|:root|#root)(?:[.#[][^\s,{:]*)*:has\([^{]*/g)) bad.push(`${path.relative(root, file)}: ${m[0].trim().slice(0, 90)}`);
  }
  assert.deepEqual(bad, []);
});
