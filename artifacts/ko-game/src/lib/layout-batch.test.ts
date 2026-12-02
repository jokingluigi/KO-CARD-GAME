import test from "node:test";
import assert from "node:assert/strict";

test("layout-batch: 모든 작업의 같은 단계를 모아 순서대로 실행한다(읽기/쓰기 교차 방지)", async () => {
  const frames: FrameRequestCallback[] = [];
  (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; };
  (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = () => {};
  const { scheduleLayoutJob, cancelLayoutJob } = await import("./layout-batch");
  const log: string[] = [];
  const a = {}, b = {}, c = {};
  scheduleLayoutJob(a, [() => log.push("a0"), () => log.push("a1"), () => log.push("a2")]);
  scheduleLayoutJob(b, [() => log.push("b0"), () => log.push("b1")]);
  scheduleLayoutJob(c, [() => log.push("c0")]);
  cancelLayoutJob(c);
  // 같은 key로 다시 예약하면 마지막 것만 남는다
  scheduleLayoutJob(b, [() => log.push("B0"), () => log.push("B1")]);
  assert.equal(frames.length, 1, "한 프레임에 한 번만 예약");
  frames[0]!(0);
  assert.deepEqual(log, ["a0", "B0", "a1", "B1", "a2"]);
});

test("layout-batch: 한 작업이 실패해도 다른 작업은 계속된다", async () => {
  const frames: FrameRequestCallback[] = [];
  (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; };
  const { scheduleLayoutJob } = await import("./layout-batch");
  const log: string[] = [];
  const original = console.error; console.error = () => {};
  scheduleLayoutJob({}, [() => { throw new Error("x"); }]);
  scheduleLayoutJob({}, [() => log.push("ok")]);
  frames.at(-1)!(0);
  console.error = original;
  assert.deepEqual(log, ["ok"]);
});

test("layout-batch yields between phases and cancels stale active jobs", async () => {
  const frames: FrameRequestCallback[] = [], log: string[] = [];
  globalThis.requestAnimationFrame = cb => { frames.push(cb); return frames.length; };
  globalThis.cancelAnimationFrame = () => {};
  const { scheduleLayoutJob, cancelLayoutJob, flushLayoutJobs } = await import("./layout-batch");
  const clock = performance.now; let time = 0;
  Object.defineProperty(performance, 'now', { configurable: true, value: () => time });
  try {
    const a={}, b={};
    scheduleLayoutJob(a,[()=>{log.push('a0');time+=10;},()=>log.push('stale')]);
    scheduleLayoutJob(b,[()=>log.push('b0'),()=>log.push('b1')]);
    frames.shift()!(0);
    assert.deepEqual(log,['a0','b0'],'whole write phase completes before yielding');
    assert.equal(frames.length,1);
    cancelLayoutJob(a); frames.shift()!(0);
    assert.deepEqual(log,['a0','b0','b1']);
    scheduleLayoutJob(a,[()=>log.push('new')]); flushLayoutJobs();
    assert.equal(log.at(-1),'new');
  } finally { Object.defineProperty(performance, 'now', { configurable: true, value: clock }); }
});
