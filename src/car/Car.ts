import type { DriverController } from '../game/Input';
import { FAMILY_COLORS } from '../config/colors';
import { Vector2 } from '../math/Vector2';
import type { Track, TrackSample } from '../track/Track';
import { CarPhysics } from './CarPhysics';

export type CarState = {
  position: Vector2;
  angle: number;
  speed: number;
  crashed: boolean;
  progress: number;
};

export class Car {
  readonly state: CarState = {
    position: new Vector2(),
    angle: 0,
    speed: 0,
    crashed: false,
    progress: 0,
  };
  lastTrackSample!: TrackSample;

  private readonly physics = new CarPhysics();

  constructor(
    private readonly controller: DriverController,
    track: Track,
  ) {
    this.reset(track);
  }

  update(deltaTime: number, track: Track): void {
    const input = this.controller.getInput();
    this.physics.update(this.state, input, deltaTime);

    const forward = Vector2.fromAngle(this.state.angle);
    this.state.position.add(forward.scale(this.state.speed * deltaTime));

    this.lastTrackSample = track.sample(this.state.position);
    this.state.progress = this.lastTrackSample.progress;
    if (this.lastTrackSample.distance >= track.width / 2) this.state.crashed = true;
  }

  reset(track: Track): void {
    const start = track.getStartPose();
    this.state.position.copy(start.position);
    this.state.angle = start.angle;
    this.state.speed = 0;
    this.state.crashed = false;
    this.state.progress = 0;
    this.lastTrackSample = track.sample(this.state.position);
  }

  draw(context: CanvasRenderingContext2D): void {
    context.save();
    context.translate(this.state.position.x, this.state.position.y);
    context.rotate(this.state.angle);

    context.shadowColor = 'rgba(0, 0, 0, 0.45)';
    context.shadowBlur = 14;
    context.shadowOffsetY = 8;
    context.fillStyle = this.state.crashed ? FAMILY_COLORS.playerCrashed : FAMILY_COLORS.player;
    context.beginPath();
    context.roundRect(-27, -15, 54, 30, 9);
    context.fill();
    context.shadowColor = 'transparent';

    context.fillStyle = '#172524';
    context.beginPath();
    context.roundRect(-8, -12, 22, 24, 5);
    context.fill();

    context.fillStyle = '#bde8ee';
    context.fillRect(16, -10, 6, 7);
    context.fillRect(16, 3, 6, 7);
    context.fillStyle = '#d44d3f';
    context.fillRect(-24, -10, 4, 7);
    context.fillRect(-24, 3, 4, 7);

    context.fillStyle = '#111716';
    context.fillRect(-18, -18, 13, 5);
    context.fillRect(8, -18, 13, 5);
    context.fillRect(-18, 13, 13, 5);
    context.fillRect(8, 13, 13, 5);
    context.restore();
  }
}
