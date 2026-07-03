import type { CarState } from '../../car/Car';
import { normalizeAngle } from '../../math/geometry';
import type { Track, TrackSample } from '../../track/Track';

export type AISensorReadings = {
  leftFront: number;
  front: number;
  rightFront: number;
  left: number;
  right: number;
};

export type AIObservation = {
  key: string;
  forwardGood: boolean;
  relativeTrackAngle: number;
};

export function createAIObservation(
  state: CarState,
  track: Track,
  trackSample: TrackSample,
  sensors: AISensorReadings,
): AIObservation {
  const targetAngle = track.getDirectionAhead(trackSample.segmentIndex);
  const relativeTrackAngle = normalizeAngle(targetAngle - state.angle);
  const speedCategory = categorizeSpeed(state.speed);
  const angleCategory = categorizeAngle(relativeTrackAngle);
  const forwardGood = Math.cos(relativeTrackAngle) > 0;

  return {
    key: [
      `front=${sensors.front}`,
      `leftFront=${sensors.leftFront}`,
      `rightFront=${sensors.rightFront}`,
      `left=${sensors.left}`,
      `right=${sensors.right}`,
      `speed=${speedCategory}`,
      `angle=${angleCategory}`,
      `forward=${Number(forwardGood)}`,
    ].join(','),
    forwardGood,
    relativeTrackAngle,
  };
}

function categorizeSpeed(speed: number): number {
  if (speed < -5) return 0;
  if (speed < 70) return 1;
  if (speed < 230) return 2;
  return 3;
}

function categorizeAngle(angle: number): number {
  if (angle < -0.75) return 0;
  if (angle < -0.2) return 1;
  if (angle <= 0.2) return 2;
  if (angle <= 0.75) return 3;
  return 4;
}
