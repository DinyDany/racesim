import type { AIRewardConfig } from '../common/AIReward';
import type { AgentDoneReasonStats, AgentEliminationConfig } from '../common/AgentElimination';

export type SerializedGeneticGenome = { genes: number[] };

export type GeneticConfig = {
  agentCount: number;
  geneCount: number;
  eliteCount: number;
  randomNewCount: number;
  tournamentSize: number;
  mutationRate: number;
  mutationStrength: number;
  crossoverRate: number;
  decisionInterval: number;
  maxStepsPerGeneration: number;
  stuckStepLimit: number;
  throttleThreshold: number;
  brakeThreshold: number;
  steeringThreshold: number;
  reward: AIRewardConfig;
  elimination:AgentEliminationConfig;
};

export type GeneticStats = {
  running: boolean;
  generation: number;
  activeAgents: number;
  totalAgents: number;
  currentBestScore: number;
  bestEverScore: number;
  averageScore: number;
  eliteCount: number;
  mutationRate: number;
  mutationStrength: number;
  crossoverRate: number;
  tournamentSize: number;
  geneCount: number;
  doneReasonStats:AgentDoneReasonStats;
};

export type SerializedGeneticFamily = {
  type: 'genetic-family';
  version: 1;
  generation: number;
  bestScore: number;
  genomes: SerializedGeneticGenome[];
  bestGenome?: SerializedGeneticGenome;
  config: GeneticConfig;
};
