import { Car } from '../../car/Car';
import type { DriverController, DriverInput } from '../../game/Input';
import type { Track } from '../../track/Track';
import { createNormalizedAIInput } from '../common/AIInput';
import { crossedFinishLine, wrappedProgressDelta } from '../common/AIProgress';
import { calculateReward } from '../common/AIReward';
import { GeneticController } from './GeneticController';
import { GeneticGenome } from './GeneticGenome';
import type { GeneticConfig } from './GeneticTypes';

const IDLE: DriverInput = { throttle: false, brake: false, steerLeft: false, steerRight: false };

export class GeneticAgent implements DriverController {
  readonly car: Car;
  active = false; lapCompleted = false; score = 0; bestProgress = 0; steps = 0; stuckSteps = 0;
  private input: DriverInput = IDLE;
  private previousProgress = 0; private lapProgress = 0; private progressDirection = 0; private decisionSteps = 0;

  constructor(readonly id: number, readonly genome: GeneticGenome, track: Track) {
    this.car = new Car(this, track);
  }
  getInput(): DriverInput { return this.input; }
  reset(track: Track, config: GeneticConfig): void {
    this.car.reset(track); this.active = true; this.lapCompleted = false; this.score = 0;
    this.bestProgress = 0; this.steps = 0; this.stuckSteps = 0;
    this.previousProgress = this.car.state.progress; this.lapProgress = 0;
    this.progressDirection = 0; this.decisionSteps = 0; this.chooseInput(track, config);
  }
  update(deltaTime: number, track: Track, config: GeneticConfig): void {
    if (!this.active) return;
    this.car.update(deltaTime, track); this.steps += 1; this.decisionSteps += 1;
    const previousProgress = this.previousProgress;
    const delta = wrappedProgressDelta(previousProgress, this.car.state.progress);
    this.previousProgress = this.car.state.progress; this.lapProgress += delta;
    this.progressDirection = Math.abs(delta) < 0.00001 ? 0 : Math.sign(delta);
    if (this.lapProgress > this.bestProgress + 0.001) { this.bestProgress = this.lapProgress; this.stuckSteps = 0; }
    else this.stuckSteps += 1;
    const offTrack = this.car.state.crashed;
    const stuck = this.stuckSteps >= config.stuckStepLimit;
    this.lapCompleted = crossedFinishLine(previousProgress, this.car.state.progress, this.lapProgress);
    const limit = this.steps >= config.maxStepsPerGeneration;
    this.score += calculateReward({ progressDelta: delta, speed: this.car.state.speed, onTrack: !offTrack,
      stuck, wrongDirection: delta < -0.00002, completedLap: this.lapCompleted }, config.reward);
    if (offTrack || stuck || this.lapCompleted || limit) { this.active = false; this.input = IDLE; return; }
    if (this.decisionSteps >= config.decisionInterval) { this.decisionSteps = 0; this.chooseInput(track, config); }
  }
  private chooseInput(track: Track, config: GeneticConfig): void {
    const vector = createNormalizedAIInput(this.car.state, track, this.car.lastTrackSample, this.progressDirection);
    this.input = GeneticController.getInput(vector, this.genome, config);
  }
}
