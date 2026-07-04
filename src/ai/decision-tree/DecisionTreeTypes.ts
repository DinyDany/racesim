import type { AIRewardConfig } from '../common/AIReward';
import type { AgentDoneReasonStats, AgentEliminationConfig } from '../common/AgentElimination';

export type DecisionNode = {
  type: 'decision';
  featureIndex: number;
  threshold: number;
  left: DecisionTreeNode;
  right: DecisionTreeNode;
};

export type ActionLeafNode = {
  type: 'leaf';
  action: number;
};

export type DecisionTreeNode = DecisionNode | ActionLeafNode;
export type SerializedDecisionTreeNode = DecisionTreeNode;

export type SerializedDecisionTreeBrain = {
  root: SerializedDecisionTreeNode;
};

export type DecisionTreeConfig = {
  agentCount: number;
  eliteCount: number;
  randomNewCount: number;
  maxDepth: number;
  minDepth: number;
  leafProbability: number;
  featureCount: number;
  actionCount: number;
  mutationRate: number;
  mutationStrength: number;
  crossoverRate: number;
  subtreeMutationRate: number;
  thresholdMutationStrength: number;
  parentPoolRate: number;
  decisionInterval: number;
  maxStepsPerGeneration: number;
  stuckStepLimit: number;
  reward: AIRewardConfig;
  elimination:AgentEliminationConfig;
};

export type DecisionTreeStats = {
  running: boolean;
  generation: number;
  activeAgents: number;
  totalAgents: number;
  currentBestScore: number;
  bestEverScore: number;
  averageScore: number;
  maxTreeDepth: number;
  averageTreeDepth: number;
  bestTreeDepth: number;
  bestTreeNodeCount: number;
  mutationRate: number;
  crossoverRate: number;
  eliteCount: number;
  doneReasonStats:AgentDoneReasonStats;
};

export type SerializedDecisionTreeFamily = {
  type: 'decision-tree-family';
  version: 1;
  generation: number;
  bestScore: number;
  trees: SerializedDecisionTreeBrain[];
  bestTree?: SerializedDecisionTreeBrain;
  config: DecisionTreeConfig;
};
