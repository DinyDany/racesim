import type { CarState } from '../../car/Car';
import { Vector2 } from '../../math/Vector2';
import type { Track, TrackSample } from '../../track/Track';
import type { AISensorReadings } from './AIState';

export type NormalizedAISensorReadings = {
  leftFront: number;
  front: number;
  rightFront: number;
  left: number;
  right: number;
};

type SensorDefinition = {
  name: keyof AISensorReadings;
  angleOffset: number;
};

const SENSOR_DEFINITIONS: SensorDefinition[] = [
  { name: 'leftFront', angleOffset: -Math.PI / 4 },
  { name: 'front', angleOffset: 0 },
  { name: 'rightFront', angleOffset: Math.PI / 4 },
  { name: 'left', angleOffset: -Math.PI / 2 },
  { name: 'right', angleOffset: Math.PI / 2 },
];

const MAX_SENSOR_DISTANCE = 240;
const RAY_STEP = 20;
const LOCAL_SEGMENT_RADIUS = 20;

export function readAISensors(
  state: CarState,
  track: Track,
  trackSample: TrackSample,
): AISensorReadings {
  const normalized = readNormalizedAISensors(state, track, trackSample);
  return {
    leftFront: categorizeDistance(normalized.leftFront),
    front: categorizeDistance(normalized.front),
    rightFront: categorizeDistance(normalized.rightFront),
    left: categorizeDistance(normalized.left),
    right: categorizeDistance(normalized.right),
  };
}

export function readNormalizedAISensors(
  state: CarState,
  track: Track,
  trackSample: TrackSample,
): NormalizedAISensorReadings {
  const readings: NormalizedAISensorReadings = {
    leftFront: 0,
    front: 0,
    rightFront: 0,
    left: 0,
    right: 0,
  };

  for (const sensor of SENSOR_DEFINITIONS) {
    const distance = raycastTrackEdge(
      state.position,
      state.angle + sensor.angleOffset,
      track,
      trackSample.segmentIndex,
    );
    readings[sensor.name] = distance / MAX_SENSOR_DISTANCE;
  }

  return readings;
}

function raycastTrackEdge(
  origin: Vector2,
  angle: number,
  track: Track,
  nearbySegment: number,
): number {
  const direction = Vector2.fromAngle(angle);

  for (let distance = RAY_STEP; distance <= MAX_SENSOR_DISTANCE; distance += RAY_STEP) {
    const point = new Vector2(
      origin.x + direction.x * distance,
      origin.y + direction.y * distance,
    );
    const sample = track.sampleNearby(point, nearbySegment, LOCAL_SEGMENT_RADIUS);
    if (sample.distance >= track.width / 2) return distance;
  }

  return MAX_SENSOR_DISTANCE;
}

function categorizeDistance(ratio: number): number {
  if (ratio <= 0.2) return 0;
  if (ratio <= 0.42) return 1;
  if (ratio <= 0.7) return 2;
  return 3;
}
