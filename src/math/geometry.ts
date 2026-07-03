import { Vector2 } from './Vector2';

export type SegmentProjection = {
  point: Vector2;
  t: number;
  distanceSquared: number;
};

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function normalizeAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function projectPointToSegment(
  point: Vector2,
  start: Vector2,
  end: Vector2,
): SegmentProjection {
  const segment = Vector2.subtract(end, start);
  const lengthSquared = Vector2.dot(segment, segment);
  const toPoint = Vector2.subtract(point, start);
  const t = lengthSquared === 0 ? 0 : clamp(Vector2.dot(toPoint, segment) / lengthSquared, 0, 1);
  const projected = new Vector2(start.x + segment.x * t, start.y + segment.y * t);
  const dx = point.x - projected.x;
  const dy = point.y - projected.y;

  return {
    point: projected,
    t,
    distanceSquared: dx * dx + dy * dy,
  };
}

export function catmullRomClosed(controlPoints: Vector2[], samplesPerSegment: number): Vector2[] {
  const result: Vector2[] = [];
  const count = controlPoints.length;

  for (let index = 0; index < count; index += 1) {
    const p0 = controlPoints[(index - 1 + count) % count];
    const p1 = controlPoints[index];
    const p2 = controlPoints[(index + 1) % count];
    const p3 = controlPoints[(index + 2) % count];

    for (let sample = 0; sample < samplesPerSegment; sample += 1) {
      const t = sample / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      result.push(
        new Vector2(
          0.5 *
            (2 * p1.x +
              (-p0.x + p2.x) * t +
              (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
              (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          0.5 *
            (2 * p1.y +
              (-p0.y + p2.y) * t +
              (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
              (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
        ),
      );
    }
  }

  return result;
}
