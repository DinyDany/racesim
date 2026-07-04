import { Car } from '../../car/Car';
import type { DriverController, DriverInput } from '../../game/Input';
import type { Track } from '../../track/Track';
import { createNormalizedAIInput } from '../common/AIInput';
import { crossedFinishLine, wrappedProgressDelta } from '../common/AIProgress';
import { calculateReward } from '../common/AIReward';
import { DQNBrain } from './DQNBrain';
import { DQNReplayBuffer } from './DQNReplayBuffer';
import type { DQNConfig, DQNState } from './DQNTypes';
import { createSlowEliminationState, resetSlowEliminationState, updateSlowElimination, type AgentDoneReason } from '../common/AgentElimination';

const ACTION_COUNT = 9;
const IDLE_INPUT: DriverInput = {
  throttle: false,
  brake: false,
  steerLeft: false,
  steerRight: false,
};

export class DQNAgent implements DriverController {
  readonly car: Car;
  active = false;
  score = 0;
  bestProgress = 0;
  steps = 0;
  stuckSteps = 0;
  lapCompleted=false;doneReason:AgentDoneReason='none';

  private input: DriverInput = IDLE_INPUT;
  private state: DQNState = [];
  private action = 0;
  private previousProgress = 0;
  private lapProgress = 0;
  private progressDirection = 0;
  private accumulatedReward = 0;
  private decisionSteps = 0;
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

  reset(track: Track, brain: DQNBrain, epsilon: number): void {
    this.car.reset(track);
    this.active = true;
    this.score = 0;
    this.bestProgress = 0;
    this.steps = 0;
    this.stuckSteps = 0;
    this.previousProgress = this.car.state.progress;
    this.lapProgress = 0;
    this.progressDirection = 0;
    this.accumulatedReward = 0;
    this.decisionSteps = 0;
    this.lapCompleted=false;this.doneReason='none';resetSlowEliminationState(this.slowState,this.car.state.progress,this.car.state.position.x,this.car.state.position.y);
    this.state = this.observe(track);
    this.action = chooseAction(brain, this.state, epsilon);
    this.input = actionToDriverInput(this.action);
  }

  update(
    deltaTime: number,
    track: Track,
    brain: DQNBrain,
    replayBuffer: DQNReplayBuffer,
    epsilon: number,
    config: DQNConfig,
  ): void {
    if (!this.active) return;

    this.car.update(deltaTime, track);
    this.steps += 1;
    this.decisionSteps += 1;

    const previousProgress = this.previousProgress;
    const progressDelta = wrappedProgressDelta(previousProgress, this.car.state.progress);
    this.previousProgress = this.car.state.progress;
    this.lapProgress += progressDelta;
    this.progressDirection = Math.abs(progressDelta) < 0.00001 ? 0 : Math.sign(progressDelta);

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
    const done = offTrack || stuck || completedLap || reachedStepLimit || tooSlow;
    const reward = calculateReward(
      {
        progressDelta,
        speed: this.car.state.speed,
        onTrack: !offTrack,
        stuck,
        wrongDirection: progressDelta < -0.00002,
        completedLap,
      },
      config.reward,
    );
    this.score += reward;
    this.accumulatedReward += reward;

    if (done || this.decisionSteps >= config.decisionInterval) {
      const nextState = this.observe(track);
      replayBuffer.add({
        state: this.state,
        action: this.action,
        reward: this.accumulatedReward,
        nextState,
        done,
      });
      this.accumulatedReward = 0;
      this.decisionSteps = 0;

      if (done) {
        this.deactivate(offTrack?'offTrack':completedLap?'lapComplete':reachedStepLimit?'maxSteps':stuck?'stuck':'tooSlow');
        return;
      }

      this.state = nextState;
      this.action = chooseAction(brain, this.state, epsilon);
      this.input = actionToDriverInput(this.action);
    }
  }

  deactivate(reason:Exclude<AgentDoneReason,'none'>):void{if(!this.active)return;this.active=false;this.doneReason=reason;this.input=IDLE_INPUT;}

  private observe(track: Track): DQNState {
    return createNormalizedAIInput(
      this.car.state,
      track,
      this.car.lastTrackSample,
      this.progressDirection,
    );
  }
}

function chooseAction(brain: DQNBrain, state: DQNState, epsilon: number): number {
  if (Math.random() < epsilon) return Math.floor(Math.random() * ACTION_COUNT);
  const values = brain.predict(state);
  let bestValue = Number.NEGATIVE_INFINITY;
  const bestActions: number[] = [];
  for (let action = 0; action < values.length; action += 1) {
    if (values[action] > bestValue) {
      bestValue = values[action];
      bestActions.length = 0;
      bestActions.push(action);
    } else if (values[action] === bestValue) {
      bestActions.push(action);
    }
  }
  return bestActions[Math.floor(Math.random() * bestActions.length)];
}

function actionToDriverInput(action: number): DriverInput {
  return {
    throttle: action === 1 || action === 5 || action === 6,
    brake: action === 2 || action === 7 || action === 8,
    steerLeft: action === 3 || action === 5 || action === 7,
    steerRight: action === 4 || action === 6 || action === 8,
  };
}
