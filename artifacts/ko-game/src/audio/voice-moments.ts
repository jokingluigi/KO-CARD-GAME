/**
 * 대사 목소리가 나올 '박자' 알림판.
 * - 등장: 레전더리 카드가 '쿵' 내려꽂히는 순간 / 쓰러짐: 공격이 실제로 닿는 순간
 * 연출이 시작될 때 "몇 ms 뒤"를 적어 두면, 목소리를 트는 쪽이 남은 시간만큼 기다린다. 적힌 게 없으면 바로 말한다.
 */
const moments = new Map<string, number>();
const MAX_WAIT = 2600;
const clock = () => (typeof performance === "undefined" ? Date.now() : performance.now());

export function noteVoiceMoment(instanceId: string | null | undefined, inMs: number, now = clock()) {
  if (!instanceId || !Number.isFinite(inMs) || inMs <= 0) return;
  moments.delete(instanceId);
  moments.set(instanceId, now + Math.min(MAX_WAIT, inMs));
  if (moments.size > 24) moments.delete(moments.keys().next().value!);
}

/** 이 카드가 말하기까지 남은 시간(ms) */
export function voiceWait(instanceId: string, now = clock()) {
  const at = moments.get(instanceId);
  if (at === undefined) return 0;
  return Math.max(0, Math.min(MAX_WAIT, at - now));
}
