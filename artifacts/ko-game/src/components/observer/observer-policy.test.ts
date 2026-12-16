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
test("큰 사건은 12초 간격이며 일반 반응 다섯 번 제한과 독립적이다", () => {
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
test("일반 반응은 35초 간격과 경기당 5회 상한을 적용한다", () => {
  const p = new ObserverPolicy(),
    c = defaultObserverConfig();
  for (let i = 0; i < 5; i++) {
    p.offer({ gameId: "g", key: String(i), kind: "observe" }, i * 35000, c);
    assert.ok(p.take(i * 35000, c));
  }
  p.offer({ gameId: "g", key: "six", kind: "observe" }, 200000, c);
  assert.equal(p.take(200000, c), null);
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
