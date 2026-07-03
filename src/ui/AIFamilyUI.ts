import type { QLearningStats } from '../ai/q-learning/QLearningFamily';
import type { NeuralNetworkStats } from '../ai/neural/NeuralNetworkTypes';
import type { DQNStats } from '../ai/dqn/DQNTypes';
import type { DecisionTreeStats } from '../ai/decision-tree/DecisionTreeTypes';
import type { GeneticStats } from '../ai/genetic/GeneticTypes';
import type { NEATStats } from '../ai/neat/NEATTypes';
import { FAMILY_COLORS } from '../config/colors';

export type AIFamilyKind = 'qLearning' | 'neural' | 'dqn' | 'decisionTree' | 'genetic' | 'neat';
export type AIFamilyAction = 'start' | 'stop' | 'reset' | 'next';
export type AIFamilyPanelActionId = AIFamilyAction | 'clearReplay' | 'viewBestTree' | 'viewBestGenome' | 'viewBestNEATGenome';

export type AIFamilyPanelMetric = {
  label: string;
  value: string | number;
};

export type AIFamilyPanelSection = {
  title: string;
  metrics: AIFamilyPanelMetric[];
};

export type AIFamilyPanelAction = {
  id: AIFamilyPanelActionId;
  label: string;
  variant?: 'primary' | 'danger' | 'neutral';
  disabled?: boolean;
};

export type AIFamilySummary = {
  kind: AIFamilyKind;
  name: string;
  title: string;
  subtitle: string;
  type: string;
  running: boolean;
  generationLabel: string;
  generationValue: number;
  activeAgents: number;
  totalAgents: number;
  currentBestScore: number;
  bestScore: number;
  averageScore: number;
  color: string;
  sections: AIFamilyPanelSection[];
  actions: AIFamilyPanelAction[];
  statistics?: Record<string, string | number>;
};

export function createFamilySummaries(
  q: QLearningStats,
  neural: NeuralNetworkStats,
  dqn: DQNStats,
  tree: DecisionTreeStats,
  genetic: GeneticStats,
  neat: NEATStats,
): AIFamilySummary[] {
  return [
    createSummary({
      kind: 'qLearning', name: 'Q-learning', title: 'Q-learning Family', subtitle: 'Shared Q-table', type: 'Tabular reinforcement learning',
      running: q.running, generationLabel: 'Episode', generationValue: q.episode, activeAgents: q.activeAgents, totalAgents: q.totalAgents,
      currentBestScore: q.currentBestScore, bestScore: q.bestEverScore, averageScore: q.averageScore, color: FAMILY_COLORS.qLearning,
      sections: [
        coreSection('Episode', q.episode, q.activeAgents, q.totalAgents, q.currentBestScore, q.bestEverScore, q.averageScore, [['Epsilon', q.epsilon.toFixed(3)]]),
        { title: 'Learning', metrics: metrics(['Known states', q.stateCount.toLocaleString('en-US')], ['Learning rate', q.learningRate], ['Discount factor', q.discountFactor], ['Epsilon decay', q.epsilonDecay]) },
        { title: 'Q-table', metrics: [metric(['Actions', 9]), metric(['Storage', 'Shared across all agents'])] },
      ],
      actions: commonActions(q.running, 'NEXT EPISODE'),
    }),
    createSummary({
      kind: 'neural', name: 'Neural network', title: 'Neural Network Family', subtitle: 'Neuroevolution', type: 'Neuroevolution',
      running: neural.running, generationLabel: 'Generation', generationValue: neural.generation, activeAgents: neural.activeAgents, totalAgents: neural.totalAgents,
      currentBestScore: neural.currentBestScore, bestScore: neural.bestEverScore, averageScore: neural.averageScore, color: FAMILY_COLORS.neural,
      sections: [
        coreSection('Generation', neural.generation, neural.activeAgents, neural.totalAgents, neural.currentBestScore, neural.bestEverScore, neural.averageScore),
        { title: 'Evolution', metrics: metrics(['Mutation rate', percent(neural.mutationRate)], ['Mutation strength', neural.mutationStrength.toFixed(2)], ['Crossover rate', percent(neural.crossoverRate)], ['Elite count', neural.eliteCount]) },
        { title: 'Network', metrics: [metric(['Network shape', neural.networkShape]), metric(['Evolution strategy', 'Elite + crossover + mutation'])] },
      ],
      actions: commonActions(neural.running, 'NEXT GENERATION'),
    }),
    createSummary({
      kind: 'dqn', name: 'DQN', title: 'Deep Q-Network Family', subtitle: 'Online + Target Network', type: 'Deep reinforcement learning',
      running: dqn.running, generationLabel: 'Episode', generationValue: dqn.episode, activeAgents: dqn.activeAgents, totalAgents: dqn.totalAgents,
      currentBestScore: dqn.currentBestScore, bestScore: dqn.bestEverScore, averageScore: dqn.averageScore, color: FAMILY_COLORS.dqn,
      sections: [
        coreSection('Episode', dqn.episode, dqn.activeAgents, dqn.totalAgents, dqn.currentBestScore, dqn.bestEverScore, dqn.averageScore, [['Epsilon', dqn.epsilon.toFixed(3)]]),
        { title: 'Training', metrics: metrics(['Replay buffer', dqn.replaySize.toLocaleString('en-US')], ['Training steps', dqn.trainStepCount.toLocaleString('en-US')], ['Target update', dqn.lastTargetUpdate.toLocaleString('en-US')], ['Learning rate', dqn.learningRate], ['Batch size', dqn.batchSize]) },
        { title: 'Network', metrics: [metric(['Network shape', '8–32–32–9']), metric(['Target network', 'Enabled'])] },
      ],
      actions: [...commonActions(dqn.running, 'NEXT EPISODE'), { id: 'clearReplay', label: 'CLEAR REPLAY', variant: 'danger' }],
    }),
    createSummary({
      kind: 'decisionTree', name: 'Decision tree', title: 'Decision Tree Family', subtitle: 'Evolutionary Rule Trees', type: 'Evolutionary rules',
      running: tree.running, generationLabel: 'Generation', generationValue: tree.generation, activeAgents: tree.activeAgents, totalAgents: tree.totalAgents,
      currentBestScore: tree.currentBestScore, bestScore: tree.bestEverScore, averageScore: tree.averageScore, color: FAMILY_COLORS.decisionTree,
      sections: [
        coreSection('Generation', tree.generation, tree.activeAgents, tree.totalAgents, tree.currentBestScore, tree.bestEverScore, tree.averageScore),
        { title: 'Tree', metrics: metrics(['Max depth', tree.maxTreeDepth], ['Average depth', tree.averageTreeDepth.toFixed(1)], ['Best tree depth', tree.bestTreeDepth], ['Best node count', tree.bestTreeNodeCount]) },
        { title: 'Evolution', metrics: metrics(['Mutation rate', percent(tree.mutationRate)], ['Crossover rate', percent(tree.crossoverRate)], ['Elite count', tree.eliteCount]) },
      ],
      actions: [...commonActions(tree.running, 'NEXT GENERATION'), { id: 'viewBestTree', label: 'VIEW BEST TREE' }],
    }),
    createSummary({
      kind: 'genetic', name: 'Genetic algorithm', title: 'Genetic Algorithm Family', subtitle: 'Direct Parameter Genome', type: 'Parameter evolution',
      running: genetic.running, generationLabel: 'Generation', generationValue: genetic.generation, activeAgents: genetic.activeAgents, totalAgents: genetic.totalAgents,
      currentBestScore: genetic.currentBestScore, bestScore: genetic.bestEverScore, averageScore: genetic.averageScore, color: FAMILY_COLORS.genetic,
      sections: [
        coreSection('Generation', genetic.generation, genetic.activeAgents, genetic.totalAgents, genetic.currentBestScore, genetic.bestEverScore, genetic.averageScore),
        { title: 'Evolution', metrics: metrics(['Mutation rate', percent(genetic.mutationRate)], ['Mutation strength', genetic.mutationStrength.toFixed(2)], ['Crossover rate', percent(genetic.crossoverRate)], ['Elite count', genetic.eliteCount], ['Tournament size', genetic.tournamentSize]) },
        { title: 'Genome', metrics: [metric(['Gene count', genetic.geneCount]), metric(['Controller', 'Direct parameter control'])] },
      ],
      actions: [...commonActions(genetic.running, 'NEXT GENERATION'), { id: 'viewBestGenome', label: 'VIEW BEST GENOME' }],
    }),
    createSummary({
      kind: 'neat', name: 'NEAT', title: 'NEAT Family', subtitle: 'Augmenting Topology Evolution', type: 'Neuroevolution of augmenting topologies',
      running: neat.running, generationLabel: 'Generation', generationValue: neat.generation, activeAgents: neat.activeAgents, totalAgents: neat.totalAgents,
      currentBestScore: neat.currentBestScore, bestScore: neat.bestEverScore, averageScore: neat.averageScore, color: FAMILY_COLORS.neat,
      sections: [
        coreSection('Generation', neat.generation, neat.activeAgents, neat.totalAgents, neat.currentBestScore, neat.bestEverScore, neat.averageScore),
        { title: 'Species', metrics: metrics(['Species count', neat.speciesCount], ['Best species score', score(neat.bestSpeciesScore)], ['Average species score', score(neat.averageSpeciesScore)], ['Compatibility threshold', neat.compatibilityThreshold.toFixed(2)]) },
        { title: 'Genome', metrics: metrics(['Best nodes', neat.bestGenomeNodeCount], ['Connections', neat.bestGenomeConnectionCount], ['Enabled connections', neat.enabledConnectionCount], ['Innovation counter', neat.innovationCounter]) },
        { title: 'Evolution', metrics: metrics(['Weight mutation', percent(neat.weightMutationRate)], ['Add node', percent(neat.addNodeRate)], ['Add connection', percent(neat.addConnectionRate)], ['Crossover rate', percent(neat.crossoverRate)], ['Elite count', neat.eliteCount]) },
        { title: 'Generation End', metrics: metrics(
          ['Reason', neat.lastGenerationEndReason], ['Generation step', `${neat.generationStep} / ${neat.dynamicMaxSteps}`],
          ['Off track', neat.doneReasonStats.offTrack], ['Stuck', neat.doneReasonStats.stuck],
          ['Max steps', neat.doneReasonStats.maxAgentSteps], ['Lap complete', neat.doneReasonStats.lapComplete],
          ['Family timeout', neat.doneReasonStats.familyTimeout], ['Manual next', neat.doneReasonStats.manualNextGeneration],
          ['Invalid output', neat.doneReasonStats.invalidOutput], ['Invalid state', neat.doneReasonStats.invalidState],
        ) },
      ],
      actions: [...commonActions(neat.running, 'NEXT GENERATION'), { id: 'viewBestNEATGenome', label: 'VIEW BEST NEAT GENOME' }],
      statistics: {
        lastGenerationEndReason: neat.lastGenerationEndReason,
        offTrackCount: neat.doneReasonStats.offTrack, stuckCount: neat.doneReasonStats.stuck,
        maxAgentStepsCount: neat.doneReasonStats.maxAgentSteps, lapCompleteCount: neat.doneReasonStats.lapComplete,
        familyTimeoutCount: neat.doneReasonStats.familyTimeout, manualNextGenerationCount: neat.doneReasonStats.manualNextGeneration,
        invalidOutputCount: neat.doneReasonStats.invalidOutput, invalidStateCount: neat.doneReasonStats.invalidState,
        speciesCount: neat.speciesCount, bestGenomeNodeCount: neat.bestGenomeNodeCount,
        bestGenomeConnectionCount: neat.bestGenomeConnectionCount, enabledConnectionCount: neat.enabledConnectionCount,
        innovationCounter: neat.innovationCounter, addNodeRate: neat.addNodeRate,
        addConnectionRate: neat.addConnectionRate, weightMutationRate: neat.weightMutationRate,
      },
    }),
  ];
}

function createSummary(summary: AIFamilySummary): AIFamilySummary { return summary; }

function coreSection(
  generationLabel: string,
  generation: number,
  active: number,
  total: number,
  currentBest: number,
  allTimeBest: number,
  average: number,
  extra: Array<[string, string | number]> = [],
): AIFamilyPanelSection {
  return {
    title: 'Core',
    metrics: metrics(
      [generationLabel, generation],
      ['Active cars', `${active} / ${total}`],
      ['Current best', score(currentBest)],
      ['All-time best', score(allTimeBest)],
      ['Average score', score(average)],
      ...extra,
    ),
  };
}

function commonActions(running: boolean, nextLabel: string): AIFamilyPanelAction[] {
  return [
    { id: 'start', label: 'START', variant: 'primary', disabled: running },
    { id: 'stop', label: 'STOP', disabled: !running },
    { id: 'reset', label: 'RESET' },
    { id: 'next', label: nextLabel },
  ];
}

function metric([label, value]: [string, string | number]): AIFamilyPanelMetric { return { label, value }; }
function metrics(...items: Array<[string, string | number]>): AIFamilyPanelMetric[] { return items.map(metric); }
function score(value: number): string { return Math.round(value).toLocaleString('en-US'); }
function percent(value: number): string { return `${Math.round(value * 100)}%`; }
