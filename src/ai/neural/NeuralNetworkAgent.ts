import { Car } from '../../car/Car';
import type { DriverController, DriverInput } from '../../game/Input';
import { clamp } from '../../math/geometry';
import type { Track } from '../../track/Track';
import { crossedFinishLine, wrappedProgressDelta } from '../common/AIProgress';
import { calculateReward } from '../common/AIReward';
import { createNormalizedAIInput } from '../common/AIInput';
import { NeuralNetworkBrain } from './NeuralNetworkBrain';
import type { NeuralInput, NeuralNetworkConfig, NeuralOutput } from './NeuralNetworkTypes';
import { createSlowEliminationState, resetSlowEliminationState, updateSlowElimination, type AgentDoneReason } from '../common/AgentElimination';

const IDLE_INPUT: DriverInput = {
  throttle: false,
  brake: false,
  steerLeft: false,
  steerRight: false,
};

export class NeuralNetworkAgent implements DriverController {
  readonly car: Car;
  active = false;
  score = 0;
  bestProgress = 0;
  steps = 0;
  stuckSteps = 0;
  lapCompleted=false;doneReason:AgentDoneReason='none';

  private input: DriverInput = IDLE_INPUT;
  private previousProgress = 0;
  private lapProgress = 0;
  private decisionSteps = 0;
  private progressDirection = 0;
  private readonly slowState=createSlowEliminationState(0,0,0);

  constructor(
    readonly id: number,
    readonly brain: NeuralNetworkBrain,
    track: Track,
  ) {
    this.car = new Car(this, track);
  }

  getInput(): DriverInput {
    return this.input;
  }

  reset(track: Track): void {
    this.car.reset(track);
    this.active = true;
    this.score = 0;
    this.bestProgress = 0;
    this.steps = 0;
    this.stuckSteps = 0;
    this.previousProgress = this.car.state.progress;
    this.lapProgress = 0;
    this.decisionSteps = 0;
    this.progressDirection = 0;
    this.lapCompleted=false;this.doneReason='none';resetSlowEliminationState(this.slowState,this.car.state.progress,this.car.state.position.x,this.car.state.position.y);
    this.chooseInput(track);
  }

  update(deltaTime: number, track: Track, config: NeuralNetworkConfig): void {
    if (!this.active) return;

    this.car.update(deltaTime, track);
    this.steps += 1;
    this.decisionSteps += 1;

    const previousProgress = this.previousProgress;
    const progressDelta = wrappedProgressDelta(previousProgress, this.car.state.progress);
    this.previousProgress = this.car.state.progress;
    this.lapProgress += progressDelta;
    this.progressDirection = clamp(progressDelta * 800, -1, 1);

    if (this.lapProgress > this.bestProgress + 0.001) {
      this.bestProgress = this.lapProgress;
      this.stuckSteps = 0;
    } else {
      this.stuckSteps += 1;
    }

    const offTrack = this.car.state.crashed;
    const stuck = this.stuckSteps >= config.stuckStepLimit;
    const completedLap = crossedFinishLine(
      previousProgress,
      this.car.state.progress,
      this.lapProgress,
    );
    this.lapCompleted=completedLap;
    const reachedStepLimit = this.steps >= config.maxStepsPerGeneration;
    const wrongDirection = progressDelta < -0.00002;
    this.score += calculateReward(
      {
        progressDelta,
        speed: this.car.state.speed,
        onTrack: !offTrack,
        stuck,
        wrongDirection,
        completedLap,
      },
      config.reward,
    );

    if (offTrack || completedLap || reachedStepLimit || stuck) {
      this.deactivate(offTrack?'offTrack':completedLap?'lapComplete':reachedStepLimit?'maxSteps':'stuck');
      return;
    }
    if(updateSlowElimination({state:this.slowState,config:config.elimination,stepCount:this.steps,progress:this.car.state.progress,x:this.car.state.position.x,y:this.car.state.position.y,normalizedSpeed:this.car.state.speed/520})==='tooSlow'){this.deactivate('tooSlow');return;}

    if (this.decisionSteps >= config.decisionInterval) {
      this.decisionSteps = 0;
      this.chooseInput(track);
    }
  }

  deactivate(reason:Exclude<AgentDoneReason,'none'>):void{if(!this.active)return;this.active=false;this.doneReason=reason;this.input=IDLE_INPUT;}

  private chooseInput(track: Track): void {
    const output = this.brain.forward(this.createInput(track));
    this.input = neuralOutputToDriverInput(output);
  }

  private createInput(track: Track): NeuralInput {
    return createNormalizedAIInput(
      this.car.state,
      track,
      this.car.lastTrackSample,
      this.progressDirection,
    );
  }
}

function neuralOutputToDriverInput(output: NeuralOutput): DriverInput {
  return {
    throttle: output.throttle > 0.3,
    brake: output.brake > 0.3,
    steerLeft: output.steering < -0.25,
    steerRight: output.steering > 0.25,
  };
}
