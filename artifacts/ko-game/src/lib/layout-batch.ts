/**
 * 레이아웃 읽기/쓰기 묶음 처리.
 *
 * 카드마다 "글자 크기 초기화(쓰기) → 크기 재기(읽기) → 결과 적용(쓰기)"를 따로 하면
 * 카드 수만큼 레이아웃이 강제로 다시 계산된다(레이아웃 스래싱). 전투에서 카드 여러 장이
 * 한꺼번에 나타날 때 렉의 큰 원인이었다.
 *
 * 여기서는 한 프레임 동안 들어온 작업을 모아, 단계(phase)별로 모든 작업을 한 번에 실행한다.
 * 0단계를 모든 카드에, 그다음 1단계를 모든 카드에… 따라서 읽기 단계가 몇 번이든
 * 카드 수와 관계없이 레이아웃 계산은 단계 수만큼만 일어난다.
 * 관례: 각 작업의 단계는 읽기/쓰기를 섞지 않는다.
 */
type Phase = () => void;

const queue = new Map<object, Phase[]>();
let frame = 0;

function flush() {
  frame = 0;
  const jobs = [...queue.values()];
  queue.clear();
  let phases = 0;
  for (const job of jobs) phases = Math.max(phases, job.length);
  for (let index = 0; index < phases; index++) {
    for (const job of jobs) {
      const phase = job[index];
      if (!phase) continue;
      try {
        phase();
      } catch (error) {
        // 한 카드의 실패가 다른 카드의 맞춤을 막지 않게 한다.
        console.error(error);
      }
    }
  }
}

/** 같은 key의 작업은 마지막 것만 남는다. */
export function scheduleLayoutJob(key: object, phases: Phase[]) {
  queue.set(key, phases);
  if (!frame) frame = requestAnimationFrame(flush);
}

export function cancelLayoutJob(key: object) {
  queue.delete(key);
}

/** 테스트용: 대기 중인 작업을 지금 실행한다. */
export function flushLayoutJobs() {
  if (frame) cancelAnimationFrame(frame);
  flush();
}
