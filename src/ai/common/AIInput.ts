import type { CarState } from '../../car/Car';
import { clamp, normalizeAngle } from '../../math/geometry';
import type { Track, TrackSample } from '../../track/Track';
import { readNormalizedAISensors } from './AISensors';

export function createNormalizedAIInput(
  state: CarState,
  track: Track,
  trackSample: TrackSample,
  progressDirection: number,
): number[] {
  const sensors = readNormalizedAISensors(state, track, trackSample);
  const trackAngle = track.getDirectionAhead(trackSample.segmentIndex);
  const relativeAngle = normalizeAngle(trackAngle - state.angle) / Math.PI;

  return [
    sensors.left,
    sensors.leftFront,
    sensors.front,
    sensors.rightFront,
    sensors.right,
    clamp(state.speed / 520, -1, 1),
    clamp(relativeAngle, -1, 1),
    clamp(progressDirection, -1, 1),
  ];
}
