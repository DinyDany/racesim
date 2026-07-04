import { DEFAULT_REWARD_CONFIG } from '../common/AIReward';
import { PATIENT_AGENT_ELIMINATION_CONFIG } from '../common/AgentElimination';
import type { DQNConfig } from './DQNTypes';

export const DEFAULT_DQN_CONFIG: DQNConfig = {
  agentCount: 100,
  replayBufferSize: 50_000,
  batchSize: 64,
  minReplaySize: 1_000,
  learningRate: 0.001,
  discountFactor: 0.95,
  epsilon: 1,
  epsilonMin: 0.05,
  epsilonDecay: 0.995,
  targetUpdateInterval: 500,
  trainStepsPerFrame: 1,
  trainInterval: 6,
  decisionInterval: 6,
  maxStepsPerEpisode: 7_500,
  stuckStepLimit: 220,
  layerSizes: [8, 32, 32, 9],
  serializeReplayBuffer: false,
  reward: DEFAULT_REWARD_CONFIG,
  elimination:PATIENT_AGENT_ELIMINATION_CONFIG,
};
