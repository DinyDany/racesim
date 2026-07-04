import { DEFAULT_REWARD_CONFIG } from '../common/AIReward';
import { DEFAULT_AGENT_ELIMINATION_CONFIG } from '../common/AgentElimination';
import type { DecisionTreeConfig } from './DecisionTreeTypes';

export const DEFAULT_DECISION_TREE_CONFIG: DecisionTreeConfig = {
  agentCount: 100,
  eliteCount: 8,
  randomNewCount: 8,
  maxDepth: 5,
  minDepth: 2,
  leafProbability: 0.28,
  featureCount: 8,
  actionCount: 9,
  mutationRate: 0.12,
  mutationStrength: 0.25,
  crossoverRate: 0.7,
  subtreeMutationRate: 0.08,
  thresholdMutationStrength: 0.2,
  parentPoolRate: 0.25,
  decisionInterval: 6,
  maxStepsPerGeneration: 7_500,
  stuckStepLimit: 220,
  reward: DEFAULT_REWARD_CONFIG,
  elimination:DEFAULT_AGENT_ELIMINATION_CONFIG,
};
