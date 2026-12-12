import assert from "node:assert/strict";
import test from "node:test";
import {
  combatTimeline,
  attackFrames,
  targetReactionFrames,
} from "./battle-vfx-model";
import { parseCombatPreferences, impactMultiplier } from "./combat-preferences";
test("contact, joint hitstop and directional recovery use one finite clock", () => {
  for (const [damage, finisher, min, max] of [
    // Hit-stop is spread wide on purpose: pokes barely pause, finishers freeze hard.
    [1, false, 40, 60],
    [4, false, 75, 95],
    [8, false, 115, 145],
    [15, true, 200, 260],
  ] as const) {
    const t = combatTimeline(99, damage, finisher),
      a = attackFrames(160, -200, t),
      target = targetReactionFrames(160, -200, damage, t);
    assert.ok(t.release - t.impact >= min && t.release - t.impact <= max);
    assert.equal(a[3].transform, a[4].transform);
    assert.equal(target[2].transform, target[3].transform);
    assert.equal(a[3].offset, target[2].offset);
    assert.equal(a[4].offset, target[3].offset);
    assert.ok(String(target[4].transform).includes("rotate("));
    assert.deepEqual(
      target.map((f) => f.offset),
      target.map((f) => f.offset).sort((a, b) => Number(a) - Number(b)),
    );
    assert.equal(
      target.at(-1)?.transform,
      "translate3d(0px,0px,0) scale(1) rotate(0deg)",
    );
  }
});
test("prevented damage is not amplified by printed attack and preferences tolerate invalid storage", () => {
  assert.equal(combatTimeline(99, 0).release, combatTimeline(99, 0).impact);
  const mitigated = combatTimeline(99, 1), ordinary = combatTimeline(1, 1);
  // Printed attack may add up to 15ms of anticipation, but never upgrades the hit.
  assert.equal(mitigated.duration, ordinary.duration);
  assert.equal(mitigated.release - mitigated.impact, ordinary.release - ordinary.impact);
  assert.ok(mitigated.impact >= ordinary.impact && mitigated.impact <= ordinary.impact + 15);
  assert.equal(parseCombatPreferences(null).intensity, "STRONG");
  assert.equal(parseCombatPreferences("invalid").quality, "HIGH");
  assert.equal(parseCombatPreferences("null").reducedMotion, false);
  assert.ok(impactMultiplier("STANDARD") < impactMultiplier("STRONG"));
  assert.ok(impactMultiplier("STRONG") < impactMultiplier("EXTREME"));
});

test('4차: 무게·스미어·체력 굴림 — 무거운 선수는 덜 밀리고, 스미어는 순서대로, 1 깎이면 굴리지 않는다', async () => {
  const { targetWeight, smearFrames } = await import('./battle-vfx-model');
  const { rollDuration } = await import('../lib/rolling-number');
  const t = combatTimeline(6, 6);
  const light = targetReactionFrames(0, -200, 6, t, false, targetWeight('CARD', 1));
  const heavy = targetReactionFrames(0, -200, 6, t, false, targetWeight('CARD', 12));
  const push = (f: Keyframe[]) => Math.abs(Number(String(f[4].transform).match(/translate3d\([^,]+,(-?[\d.]+)px/)?.[1]));
  assert.ok(push(light) > push(heavy));
  const s = smearFrames(0, -200, t, 6), offsets = s.map((f) => Number(f.offset));
  assert.deepEqual(offsets, [...offsets].sort((a, b) => a - b));
  assert.equal(s.at(-1)?.scale, '1 1');
  assert.equal(rollDuration(10, 9), 0);
  assert.ok(rollDuration(30, 22) > 0 && rollDuration(30, 0) <= 700);
});
