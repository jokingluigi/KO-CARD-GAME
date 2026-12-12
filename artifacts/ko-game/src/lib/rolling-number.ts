/** 체력 숫자가 굴러 내려가는 시간(ms). 1 이하로 바뀌면 굴리지 않는다. 크게 바뀔수록 조금 더 오래(최대 0.7초). */
export function rollDuration(from: number, to: number) {
  const steps = Math.abs(to - from);
  return steps <= 1 ? 0 : Math.min(700, 140 + steps * 45);
}
