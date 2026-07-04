import { DEFAULT_REWARD_CONFIG } from '../common/AIReward';
import { DEFAULT_AGENT_ELIMINATION_CONFIG } from '../common/AgentElimination';
import type { GeneticConfig } from './GeneticTypes';

export const DEFAULT_GENETIC_CONFIG: GeneticConfig = {
  agentCount: 100,
  geneCount: 16,
  eliteCount: 8,
  randomNewCount: 8,
  tournamentSize: 5,
  mutationRate: 0.12,
  mutationStrength: 0.25,
  crossoverRate: 0.75,
  decisionInterval: 6,
  maxStepsPerGeneration: 7_500,
  stuckStepLimit: 220,
  throttleThreshold: 0.2,
  brakeThreshold: 0.35,
  steeringThreshold: 0.15,
  reward: DEFAULT_REWARD_CONFIG,
  elimination:DEFAULT_AGENT_ELIMINATION_CONFIG,
};
