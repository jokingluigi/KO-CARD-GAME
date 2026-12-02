/** Batch all reads/writes by phase, yielding between phases when a frame is busy. */
type Phase = () => void;
type Job = { key: object; phases: Phase[]; cancelled: boolean };
const queue = new Map<object, Job>();
const latest = new Map<object, Job>();
let frame = 0,
  running = false;
let batch: Job[] = [],
  phaseIndex = 0;
const FRAME_BUDGET_MS = 8;
function flush(budget = FRAME_BUDGET_MS) {
  frame = 0;
  const started = performance.now();
  running = true;
  try {
    while (batch.length || queue.size) {
      if (!batch.length) {
        batch = [...queue.values()];
        queue.clear();
        phaseIndex = 0;
      }
      let remaining = false;
      for (const job of batch) {
        if (job.cancelled) continue;
        const phase = job.phases[phaseIndex];
        if (phase) {
          try {
            phase();
          } catch (error) {
            console.error(error);
          }
        }
        if (phaseIndex + 1 < job.phases.length) remaining = true;
      }
      phaseIndex++;
      if (!remaining) {
        for (const job of batch)
          if (latest.get(job.key) === job) latest.delete(job.key);
        batch = [];
      }
      // Finish a whole phase before yielding: no card's read sees another card's
      // unfinished write. Input/paint can run before the next fitting round.
      if (
        performance.now() - started >= budget &&
        (batch.length || queue.size)
      ) {
        frame = requestAnimationFrame(() => flush());
        return;
      }
    }
  } finally {
    running = false;
  }
}
export function scheduleLayoutJob(key: object, phases: Phase[]) {
  const old = latest.get(key);
  if (old) old.cancelled = true;
  const job = { key, phases, cancelled: false };
  latest.set(key, job);
  queue.set(key, job);
  if (!frame && !running) frame = requestAnimationFrame(() => flush());
}
export function cancelLayoutJob(key: object) {
  const job = latest.get(key);
  if (job) job.cancelled = true;
  latest.delete(key);
  queue.delete(key);
}
/** Tests can synchronously drain the queue without waiting for animation frames. */
export function flushLayoutJobs() {
  if (frame) cancelAnimationFrame(frame);
  flush(Infinity);
}
