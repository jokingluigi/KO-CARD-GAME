/** Same quarter-pixel choices as the old linear fitter, logarithmic layout reads. */
export function fitFontSize(
  base: number,
  floor: number,
  fits: (size: number) => boolean,
) {
  if (fits(base)) return base;
  const steps = Math.max(0, Math.ceil((base - floor) / 0.25));
  let low = 1,
    high = steps;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (fits(Math.max(floor, base - mid * 0.25))) high = mid;
    else low = mid + 1;
  }
  return Math.max(floor, base - low * 0.25);
}
