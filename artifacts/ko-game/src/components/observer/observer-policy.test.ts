import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultObserverConfig,
  parseObserverConfig,
} from "@workspace/cosmetics";
import { ObserverPolicy } from "./observer-policy";
test("같은 광역 묶음과 사건은 한 번, 피니셔는 낮은 반응을 교체한다", () => {
  const p = new ObserverPolicy(),
    c = defaultObserverConfig();
  p.offer(
    { gameId: "g", key: "1", group: "aoe", kind: "startled", major: true },
    0,
    c,
  );
  p.offer(
    { gameId: "g", key: "2", group: "aoe", kind: "startled", major: true },
    1,
    c,
  );
  assert.equal(p.pending?.key, "1");
  p.offer({ gameId: "g", key: "3", kind: "impressed", major: true }, 2, c);
  assert.equal(p.take(180, c)?.kind, "impressed");
  p.offer({ gameId: "g", key: "3", kind: "impressed", major: true }, 13000, c);
  assert.equal(p.pending, null);
});
test("큰 사건은 횟수 제한 없이 12초 간격을 지킨다", () => {
  const p = new ObserverPolicy(),
    c = defaultObserverConfig();
  for (let i = 0; i < 8; i++) {
    p.offer(
      { gameId: "g", key: String(i), kind: "impressed", major: true },
      i * 12000,
      c,
    );
    assert.ok(p.take(i * 12000, c));
  }
  p.offer(
    { gameId: "g", key: "early", kind: "startled", major: true },
    85000,
    c,
  );
  assert.equal(p.take(85000, c), null);
});
test("오래된 후보·꺼진 반응은 표시하지 않으며 빈 원고는 표정만 표시한다", () => {
  const p = new ObserverPolicy(),
    c = defaultObserverConfig();
  p.offer({ gameId: "g", key: "1", kind: "observe" }, 0, c);
  assert.equal(p.take(2000, c), null);
  c.reactions.startled.enabled = false;
  p.offer({ gameId: "g", key: "2", kind: "startled" }, 3000, c);
  assert.equal(p.pending, null);
  c.reactions.impressed.lines = [];
  p.offer({ gameId: "g", key: "3", kind: "impressed", major: true }, 3000, c);
  const r = p.take(3001, c);
  assert.equal(r?.line, "");
  assert.equal(r?.duration, 1600);
});
test("일반 반응은 5회를 넘어 20회까지 나오며 35초 간격은 지킨다", () => {
  const p = new ObserverPolicy(),
    c = defaultObserverConfig();
  for (let i = 0; i < 20; i++) {
    const now = i * 35000;
    if (i > 0) {
      p.offer(
        { gameId: "g", key: `early-${i}`, kind: "intrigued" },
        now - 1,
        c,
      );
      assert.equal(
        p.take(now - 1, c),
        null,
        "35초 전에는 일반 반응을 표시하지 않는다",
      );
    }
    p.offer(
      {
        gameId: "g",
        key: `reaction-${i}`,
        kind: i % 2 ? "skeptical" : "intrigued",
      },
      now,
      c,
    );
    assert.ok(p.take(now, c), `${i + 1}번째 일반 반응도 표시한다`);
  }
  p.offer(
    { gameId: "g", key: "major-after-20", kind: "impressed", major: true },
    19 * 35000 + 12000,
    c,
  );
  assert.ok(
    p.take(19 * 35000 + 12000, c),
    "일반 반응 이후에도 큰 사건의 12초 간격을 적용한다",
  );
});
test("관리자 자료는 잘못된 원고·빈도·그림 참조를 거부한다", () => {
  const c = defaultObserverConfig();
  assert.deepEqual(parseObserverConfig(c), c);
  assert.equal(parseObserverConfig({ ...c, majorInterval: 1 }), null);
  assert.equal(parseObserverConfig({ ...c, name: "x".repeat(25) }), null);
  c.reactions.observe.imageId = "https://foreign.invalid/x";
  assert.equal(parseObserverConfig(c), null);
  c.reactions.observe.imageId = null;
  c.reactions.observe.lines = ["x".repeat(61)];
  assert.equal(parseObserverConfig(c), null);
});
