import { DQNBrain } from './DQNBrain';
import { DQNReplayBuffer } from './DQNReplayBuffer';
import type { DQNConfig, DQNTrainingSample } from './DQNTypes';

export class DQNTrainer {
  trainStepCount = 0;
  lastTargetUpdate = 0;

  constructor(
    private readonly onlineBrain: DQNBrain,
    private readonly targetBrain: DQNBrain,
    private readonly replayBuffer: DQNReplayBuffer,
  ) {}

  train(config: DQNConfig): void {
    if (this.replayBuffer.size < config.minReplaySize) return;

    for (let step = 0; step < config.trainStepsPerFrame; step += 1) {
      const transitions = this.replayBuffer.sample(config.batchSize);
      const batch: DQNTrainingSample[] = transitions.map((transition) => {
        const nextValues = this.targetBrain.predict(transition.nextState);
        const futureValue = transition.done ? 0 : Math.max(...nextValues);
        return {
          state: transition.state,
          action: transition.action,
          target: transition.reward + config.discountFactor * futureValue,
        };
      });

      this.onlineBrain.trainBatch(batch, config.learningRate);
      this.trainStepCount += 1;
      if (this.trainStepCount % config.targetUpdateInterval === 0) {
        this.targetBrain.copyWeightsFrom(this.onlineBrain);
        this.lastTargetUpdate = this.trainStepCount;
      }
    }
  }
}
