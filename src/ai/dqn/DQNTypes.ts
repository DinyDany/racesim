import type { AIRewardConfig } from '../common/AIReward';
import type { AgentDoneReasonStats, AgentEliminationConfig } from '../common/AgentElimination';

export type DQNState = number[];

export type DQNTransition = {
  state: DQNState;
  action: number;
  reward: number;
  nextState: DQNState;
  done: boolean;
};

export type DQNTrainingSample = {
  state: DQNState;
  action: number;
  target: number;
};

export type SerializedDQNBrain = {
  layerSizes: number[];
  weights: number[][][];
  biases: number[][];
};

export type SerializedDQNReplayBuffer = {
  capacity: number;
  transitions: DQNTransition[];
};

export type DQNConfig = {
  agentCount: number;
  replayBufferSize: number;
  batchSize: number;
  minReplaySize: number;
  learningRate: number;
  discountFactor: number;
  epsilon: number;
  epsilonMin: number;
  epsilonDecay: number;
  targetUpdateInterval: number;
  trainStepsPerFrame: number;
  trainInterval: number;
  decisionInterval: number;
  maxStepsPerEpisode: number;
  stuckStepLimit: number;
  layerSizes: number[];
  serializeReplayBuffer: boolean;
  reward: AIRewardConfig;
  elimination:AgentEliminationConfig;
};

export type DQNStats = {
  running: boolean;
  episode: number;
  activeAgents: number;
  totalAgents: number;
  currentBestScore: number;
  bestEverScore: number;
  averageScore: number;
  epsilon: number;
  replaySize: number;
  trainStepCount: number;
  lastTargetUpdate: number;
  learningRate: number;
  batchSize: number;
  doneReasonStats:AgentDoneReasonStats;
};

export type SerializedDQNFamily = {
  type: 'dqn-family';
  version: 1;
  episode: number;
  bestScore: number;
  epsilon: number;
  trainStepCount: number;
  onlineBrain: SerializedDQNBrain;
  targetBrain: SerializedDQNBrain;
  replayBuffer?: SerializedDQNReplayBuffer;
  config: DQNConfig;
};
