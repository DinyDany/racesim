import { Car } from '../../car/Car';
import type { DriverController, DriverInput } from '../../game/Input';
import type { Track } from '../../track/Track';
import { crossedFinishLine, wrappedProgressDelta } from '../common/AIProgress';
import { calculateReward, type AIRewardConfig } from '../common/AIReward';
import { readAISensors } from '../common/AISensors';
import { createAIObservation } from '../common/AIState';
import type { QTable } from './QTable';
import { createSlowEliminationState, resetSlowEliminationState, updateSlowElimination, type AgentDoneReason, type AgentEliminationConfig } from '../common/AgentElimination';

export const Q_ACTION_COUNT = 9;

export type QLearningAgentConfig = {
  learningRate: number;
  discountFactor: number;
  maxStepsPerEpisode: number;
  decisionInterval: number;
  stuckStepLimit: number;
  elimination: AgentEliminationConfig;
  reward: AIRewardConfig;
};

const IDLE_INPUT: DriverInput = {
  throttle: false,
  brake: false,
  steerLeft: false,
  steerRight: false,
};

export class QLearningAgent implements DriverController {
  readonly car: Car;
  active = false;
  score = 0;
  bestProgress = 0;
  steps = 0;
  stuckSteps = 0;
  lapCompleted=false;
  doneReason:AgentDoneReason='none';

  private input: DriverInput = IDLE_INPUT;
  private stateKey = '';
  private action = 0;
  private decisionSteps = 0;
  private accumulatedReward = 0;
  private previousProgress = 0;
  private lapProgress = 0;
  private readonly slowState=createSlowEliminationState(0,0,0);

  constructor(
    readonly id: number,
    track: Track,
  ) {
    this.car = new Car(this, track);
  }

  getInput(): DriverInput {
    return this.input;
  }

  reset(track: Track, table: QTable, epsilon: number): void {
    this.car.reset(track);
    this.active = true;
    this.score = 0;
    this.bestProgress = 0;
    this.steps = 0;
    this.stuckSteps = 0;
    this.decisionSteps = 0;
    this.accumulatedReward = 0;
    this.previousProgress = this.car.state.progress;
    this.lapProgress = 0;
    this.lapCompleted=false;this.doneReason='none';resetSlowEliminationState(this.slowState,this.car.state.progress,this.car.state.position.x,this.car.state.position.y);

    const observation = this.observe(track);
    this.stateKey = observation.key;
    this.action = table.chooseAction(this.stateKey, epsilon);
    this.input = actionToDriverInput(this.action);
  }

  update(
    deltaTime: number,
    track: Track,
    table: QTable,
    epsilon: number,
    config: QLearningAgentConfig,
  ): void {
    if (!this.active) return;

    this.car.update(deltaTime, track);
    this.steps += 1;
    this.decisionSteps += 1;

    const previousProgress = this.previousProgress;
    const progressDelta = wrappedProgressDelta(previousProgress, this.car.state.progress);
    this.previousProgress = this.car.state.progress;
    this.lapProgress += progressDelta;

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
    const reachedStepLimit = this.steps >= config.maxStepsPerEpisode;
    const tooSlow=!offTrack&&!completedLap&&!reachedStepLimit&&!stuck&&updateSlowElimination({state:this.slowState,config:config.elimination,stepCount:this.steps,progress:this.car.state.progress,x:this.car.state.position.x,y:this.car.state.position.y,normalizedSpeed:this.car.state.speed/520})==='tooSlow';
    const terminal = offTrack || stuck || completedLap || reachedStepLimit || tooSlow;
    const wrongDirection = progressDelta < -0.00002;
    const reward = calculateReward(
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

    this.score += reward;
    this.accumulatedReward += reward;

    if (terminal || this.decisionSteps >= config.decisionInterval) {
      const nextStateKey = this.observe(track).key;
      table.update(
        this.stateKey,
        this.action,
        this.accumulatedReward,
        nextStateKey,
        terminal,
        config.learningRate,
        config.discountFactor,
      );

      this.accumulatedReward = 0;
      this.decisionSteps = 0;

      if (terminal) {
        this.deactivate(offTrack?'offTrack':completedLap?'lapComplete':reachedStepLimit?'maxSteps':stuck?'stuck':'tooSlow');
        return;
      }

      this.stateKey = nextStateKey;
      this.action = table.chooseAction(this.stateKey, epsilon);
      this.input = actionToDriverInput(this.action);
    }
  }

  deactivate(reason:Exclude<AgentDoneReason,'none'>):void{if(!this.active)return;this.active=false;this.doneReason=reason;this.input=IDLE_INPUT;}

  private observe(track: Track) {
    const sensors = readAISensors(this.car.state, track, this.car.lastTrackSample);
    return createAIObservation(this.car.state, track, this.car.lastTrackSample, sensors);
  }
}

function actionToDriverInput(action: number): DriverInput {
  return {
    throttle: action === 1 || action === 5 || action === 6,
    brake: action === 2 || action === 7 || action === 8,
    steerLeft: action === 3 || action === 5 || action === 7,
    steerRight: action === 4 || action === 6 || action === 8,
  };
}
