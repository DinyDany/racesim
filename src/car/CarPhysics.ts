import type { DriverInput } from '../game/Input';
import { clamp } from '../math/geometry';

export type MutableCarPhysicsState = {
  angle: number;
  speed: number;
  crashed: boolean;
};

export type CarPhysicsConfig = {
  acceleration: number;
  brakeForce: number;
  rollingResistance: number;
  offTrackResistance: number;
  maxForwardSpeed: number;
  steeringStrength: number;
};

const DEFAULT_CONFIG: CarPhysicsConfig = {
  acceleration: 260,
  brakeForce: 410,
  rollingResistance: 0.986,
  offTrackResistance: 0.91,
  maxForwardSpeed: 520,
  steeringStrength: 2.7,
};

export class CarPhysics {
  constructor(private readonly config: CarPhysicsConfig = DEFAULT_CONFIG) {}

  update(state: MutableCarPhysicsState, input: DriverInput, deltaTime: number): void {
    state.speed = Math.max(0, state.speed);

    if (state.crashed) {
      state.speed *= Math.pow(this.config.offTrackResistance, deltaTime * 60);
      if (state.speed < 1) state.speed = 0;
      return;
    }

    if (input.throttle) state.speed += this.config.acceleration * deltaTime;

    if (input.brake) state.speed = Math.max(0, state.speed - this.config.brakeForce * deltaTime);

    if (!input.throttle && !input.brake) {
      state.speed *= Math.pow(this.config.rollingResistance, deltaTime * 60);
      if (state.speed < 0.8) state.speed = 0;
    }

    state.speed = clamp(state.speed, 0, this.config.maxForwardSpeed);

    const steeringInput = Number(input.steerRight) - Number(input.steerLeft);
    const speedRatio = clamp(state.speed / 150, 0, 1);
    if (steeringInput !== 0 && speedRatio > 0) {
      state.angle += steeringInput * this.config.steeringStrength * speedRatio * deltaTime;
    }
  }
}
