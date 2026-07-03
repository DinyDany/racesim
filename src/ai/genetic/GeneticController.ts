import type { DriverInput } from '../../game/Input';
import { GeneticGenome } from './GeneticGenome';
import type { GeneticConfig } from './GeneticTypes';

export class GeneticController {
  static getInput(vector: number[], genome: GeneticGenome, config: GeneticConfig): DriverInput {
    const g = genome.genes;
    const [left, leftFront, front, rightFront, right, speed, trackAngle, progress] = vector;
    const frontDanger = 1 - front;
    const speedTarget = (g[8] + 1) / 2;
    const speedTooHigh = Math.max(0, speed - speedTarget);
    const aggression = (g[13] + 1) / 2;
    const caution = (g[14] + 1) / 2;
    const wrongDirection = progress < 0 ? 1 : 0;
    const centerOffset = right - left;

    const throttleScore =
      g[0] + aggression - frontDanger * caution - Math.abs(trackAngle) * caution -
      speedTooHigh * g[9] + Math.max(0, progress) * g[11];
    const brakeScore =
      g[1] + frontDanger * g[3] + speedTooHigh * g[9] +
      wrongDirection * Math.abs(g[15]);
    const steeringScore =
      g[2] + trackAngle * g[10] + (1 - leftFront) * g[4] -
      (1 - rightFront) * g[5] + (1 - left) * g[6] -
      (1 - right) * g[7] + centerOffset * g[12] - wrongDirection * trackAngle * g[15];

    return {
      throttle: throttleScore > config.throttleThreshold,
      brake: brakeScore > config.brakeThreshold,
      steerLeft: steeringScore < -config.steeringThreshold,
      steerRight: steeringScore > config.steeringThreshold,
    };
  }
}
