import { Car } from '../../car/Car';
import type { DriverController, DriverInput } from '../../game/Input';
import { clamp } from '../../math/geometry';
import { Vector2 } from '../../math/Vector2';
import type { Track } from '../../track/Track';
import { createNormalizedAIInput } from '../common/AIInput';
import { crossedFinishLine, wrappedProgressDelta } from '../common/AIProgress';
import { calculateReward } from '../common/AIReward';
import { NEATBrain } from './NEATBrain';
import type { NEATGenome } from './NEATGenome';
import type { NEATAgentDoneReason, NEATConfig } from './NEATTypes';
import { createSlowEliminationState, resetSlowEliminationState, updateSlowElimination } from '../common/AgentElimination';

const IDLE: DriverInput = { throttle: false, brake: false, steerLeft: false, steerRight: false };

export class NEATAgent implements DriverController {
  readonly car: Car;
  readonly brain: NEATBrain;
  active = false; lapCompleted = false; score = 0; adjustedFitness = 0; speciesId = -1;
  bestProgress = 0; previousProgress = 0; steps = 0; stuckSteps = 0;
  doneReason: NEATAgentDoneReason = 'none';
  private input: DriverInput = IDLE;
  private lapProgress = 0; private progressDirection = 0; private decisionSteps = 0;
  private movementAnchor = new Vector2();
  private readonly slowState=createSlowEliminationState(0,0,0);

  constructor(readonly id: number, readonly genome: NEATGenome, track: Track) {
    this.brain = new NEATBrain(genome);
    this.car = new Car(this, track);
  }

  getInput(): DriverInput { return this.input; }

  reset(track: Track, config: NEATConfig): void {
    this.car.reset(track); this.active = true; this.lapCompleted = false; this.score = 0; this.adjustedFitness = 0;
    this.bestProgress = 0; this.steps = 0; this.stuckSteps = 0; this.previousProgress = this.car.state.progress;
    this.doneReason = 'none'; this.movementAnchor.copy(this.car.state.position);
    resetSlowEliminationState(this.slowState,this.car.state.progress,this.car.state.position.x,this.car.state.position.y);
    this.lapProgress = 0; this.progressDirection = 0; this.decisionSteps = 0; this.chooseInput(track, config);
  }

  update(deltaTime: number, track: Track, config: NEATConfig): void {
    if (!this.active) return;
    if (!this.hasValidState()) { this.score -= config.reward.offTrackPenalty * 2; this.deactivate('invalidState'); return; }
    this.car.update(deltaTime, track); this.steps += 1; this.decisionSteps += 1;
    if (!this.hasValidState()) { this.score -= config.reward.offTrackPenalty * 2; this.deactivate('invalidState'); return; }
    const previousProgress = this.previousProgress;
    const delta = wrappedProgressDelta(previousProgress, this.car.state.progress);
    this.previousProgress = this.car.state.progress; this.lapProgress += delta;
    this.progressDirection = clamp(delta * 800, -1, 1);
    this.updateStuckCounter(config);
    const offTrack = this.car.state.crashed;
    const stuck = this.stuckSteps >= config.stuckStepLimit;
    this.lapCompleted = crossedFinishLine(previousProgress, this.car.state.progress, this.lapProgress);
    const dynamicAgentLimit = Math.max(config.maxStepsPerAgent, Math.ceil(track.length * config.trackLengthStepMultiplier));
    const limit = this.steps >= dynamicAgentLimit;
    this.score += calculateReward({ progressDelta: delta, speed: this.car.state.speed, onTrack: !offTrack,
      stuck, wrongDirection: delta < -0.00002, completedLap: this.lapCompleted }, config.reward);
    if (offTrack) { this.deactivate('offTrack'); return; }
    if (this.lapCompleted) { this.deactivate('lapComplete'); return; }
    if (limit) { this.deactivate('maxAgentSteps'); return; }
    if (stuck) { this.deactivate('stuck'); return; }
    if(updateSlowElimination({state:this.slowState,config:config.elimination,stepCount:this.steps,progress:this.car.state.progress,x:this.car.state.position.x,y:this.car.state.position.y,normalizedSpeed:this.car.state.speed/520})==='tooSlow'){this.deactivate('tooSlow');return;}
    if (this.decisionSteps >= config.decisionInterval) { this.decisionSteps = 0; this.chooseInput(track, config); }
  }

  deactivate(reason: Exclude<NEATAgentDoneReason, 'none'>): void {
    if (!this.active) return;
    this.active = false; this.doneReason = reason; this.input = IDLE;
  }

  private chooseInput(track: Track, config: NEATConfig): void {
    const vector = createNormalizedAIInput(this.car.state, track, this.car.lastTrackSample, this.progressDirection);
    const output: unknown = this.brain.forward(vector);
    if (!isValidOutput(output)) {
      this.score -= config.reward.offTrackPenalty * 2;
      this.deactivate('invalidOutput');
      return;
    }
    const [throttle, brake, steering] = output;
    this.input = {
      throttle: throttle > config.throttleThreshold,
      brake: brake > config.brakeThreshold,
      steerLeft: steering < -config.steeringThreshold,
      steerRight: steering > config.steeringThreshold,
    };
  }

  private updateStuckCounter(config: NEATConfig): void {
    if (this.lapProgress > this.bestProgress + config.minProgressImprovement) {
      this.bestProgress = this.lapProgress; this.stuckSteps = 0; this.movementAnchor.copy(this.car.state.position); return;
    }
    const movement = Vector2.distance(this.movementAnchor, this.car.state.position);
    const movedMeaningfully = movement >= config.minMovementDistance;
    const normalizedSpeed = Math.abs(this.car.state.speed) / 520;
    if (movedMeaningfully) {
      this.movementAnchor.copy(this.car.state.position);
      this.stuckSteps += normalizedSpeed <= config.lowSpeedThreshold ? 0.1 : 0.05;
    } else this.stuckSteps += normalizedSpeed <= config.lowSpeedThreshold ? 1 : 0.25;
  }

  private hasValidState(): boolean {
    const state = this.car.state;
    return Number.isFinite(state.position.x) && Number.isFinite(state.position.y) && Number.isFinite(state.speed)
      && Number.isFinite(state.angle) && Number.isFinite(state.progress);
  }
}

function isValidOutput(output: unknown): output is [number, number, number] {
  return Array.isArray(output) && output.length === 3 && output.every(value => typeof value === 'number' && Number.isFinite(value));
}
