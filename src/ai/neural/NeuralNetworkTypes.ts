import type { AIRewardConfig } from '../common/AIReward';
import type { AgentEliminationConfig, AgentDoneReasonStats } from '../common/AgentElimination';

export type NeuralInput = number[];

export type NeuralOutput = {
  throttle: number;
  brake: number;
  steering: number;
};

export type SerializedNeuralNetworkBrain = {
  layerSizes: number[];
  weights: number[][][];
  biases: number[][];
};

export type NeuralNetworkConfig = {
  agentCount: number;
  eliteCount: number;
  randomNewCount: number;
  mutationRate: number;
  mutationStrength: number;
  crossoverRate: number;
  parentPoolRate: number;
  maxStepsPerGeneration: number;
  stuckStepLimit: number;
  decisionInterval: number;
  layerSizes: number[];
  reward: AIRewardConfig;
  elimination: AgentEliminationConfig;
};

export type SerializedNeuralFamily = {
  type: 'neural-network-family';
  version: 1;
  generation: number;
  bestScore: number;
  bestBrain: SerializedNeuralNetworkBrain | null;
  brains: SerializedNeuralNetworkBrain[];
  config: NeuralNetworkConfig;
};

export type NeuralNetworkStats = {
  running: boolean;
  generation: number;
  activeAgents: number;
  totalAgents: number;
  currentBestScore: number;
  bestEverScore: number;
  averageScore: number;
  mutationRate: number;
  mutationStrength: number;
  eliteCount: number;
  crossoverRate: number;
  networkShape: string;
  doneReasonStats: AgentDoneReasonStats;
};
