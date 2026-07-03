import { clamp } from '../../math/geometry';

export function wrappedProgressDelta(previous: number, current: number): number {
  let delta = current - previous;
  if (delta < -0.5) delta += 1;
  if (delta > 0.5) delta -= 1;
  return clamp(delta, -0.025, 0.025);
}

export function crossedFinishLine(
  previousProgress: number,
  currentProgress: number,
  accumulatedForwardProgress: number,
): boolean {
  const wrappedForward = previousProgress > 0.9 && currentProgress < 0.1;
  return wrappedForward && accumulatedForwardProgress > 0.8;
}
