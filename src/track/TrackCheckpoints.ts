import { Vector2 } from '../math/Vector2';
import type { TrackCheckpoint } from './TrackLayoutTypes';

export class TrackCheckpoints {
  static generate(points: Vector2[], width: number, spacing: number): TrackCheckpoint[] {
    const cumulative = [0];
    for (let i = 0; i < points.length; i += 1) cumulative.push(cumulative[i] + Vector2.distance(points[i], points[(i+1)%points.length]));
    const total = cumulative.at(-1)!; const result: TrackCheckpoint[] = [];
    for (let distance = 0, index = 0; distance < total; distance += spacing, index += 1) {
      let segment = 0; while (segment < points.length - 1 && cumulative[segment + 1] < distance) segment += 1;
      const next = (segment + 1) % points.length; const segmentLength = cumulative[segment + 1] - cumulative[segment];
      const t = segmentLength ? (distance - cumulative[segment]) / segmentLength : 0;
      const position = new Vector2(points[segment].x + (points[next].x-points[segment].x)*t, points[segment].y + (points[next].y-points[segment].y)*t);
      result.push({ index, position, angle: Math.atan2(points[next].y-points[segment].y, points[next].x-points[segment].x), width, progress: distance/total });
    }
    return result;
  }
}
