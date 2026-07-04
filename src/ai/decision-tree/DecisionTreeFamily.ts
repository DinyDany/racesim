import { FAMILY_COLORS } from '../../config/colors';
import type { Vector2 } from '../../math/Vector2';
import type { Track } from '../../track/Track';
import { DEFAULT_REWARD_CONFIG, type AIRewardConfig } from '../common/AIReward';
import { DecisionTreeAgent } from './DecisionTreeAgent';
import { DecisionTreeBrain } from './DecisionTreeBrain';
import { DEFAULT_DECISION_TREE_CONFIG } from './DecisionTreeConfig';
import {
  createNextDecisionTreeGeneration,
  createRandomDecisionTreePopulation,
  type ScoredDecisionTree,
} from './DecisionTreeEvolution';
import type {
  DecisionTreeConfig,
  DecisionTreeStats,
  SerializedDecisionTreeFamily,
} from './DecisionTreeTypes';
import { filterVisibleAgents, type AIVisualizationMode } from '../../ui/AIVisualizationSettings';
import { createRuntimeTelemetry, FamilyTerminationTracker } from '../common/AIStatsTelemetry';
import { DEFAULT_AGENT_ELIMINATION_CONFIG, countAgentDoneReasons, mergeEliminationConfig, type AgentEliminationConfig } from '../common/AgentElimination';

type ConfigOverrides = Partial<Omit<DecisionTreeConfig, 'reward'|'elimination'>> & {
  reward?: Partial<AIRewardConfig>;
  elimination?:Partial<AgentEliminationConfig>;
};

export class DecisionTreeFamily {
  private config: DecisionTreeConfig;
  private agents: DecisionTreeAgent[] = [];
  private running = false;
  private generation = 0;
  private bestEverScore = Number.NEGATIVE_INFINITY;
  private bestTree: DecisionTreeBrain | null = null;
  private maxTreeDepth = 0;
  private averageTreeDepth = 0;
  private readonly terminationTracker=new FamilyTerminationTracker();

  constructor(config: ConfigOverrides = {}) {
    this.config = createConfig(config);
  }

  start(track: Track): void {
    if (this.generation === 0 || this.agents.every((agent) => !agent.active)) {
      this.beginGeneration(track, createRandomDecisionTreePopulation(this.config));
    }
    this.running = true;
  }

  stop(): void {
    this.running = false;
  }

  reset(): void {
    this.running = false;
    this.agents = [];
    this.generation = 0;
    this.bestEverScore = Number.NEGATIVE_INFINITY;
    this.bestTree = null;
    this.maxTreeDepth = 0;
    this.averageTreeDepth = 0;
    this.terminationTracker.resetTrack();
  }

  nextGeneration(track: Track): void {
    if (this.generation === 0) {
      this.beginGeneration(track, createRandomDecisionTreePopulation(this.config));
    } else {
      for(const agent of this.agents)if(agent.active)agent.deactivate('manualNextGeneration');this.evolveGeneration(track);
    }
  }

  handleTrackChange(track: Track): void {
    if (this.generation === 0) return;
    for(const agent of this.agents)if(agent.active)agent.deactivate('manualNextGeneration');
    this.terminationTracker.resetTrack();
    this.captureBest(this.getPopulation());
    this.beginGeneration(track, this.agents.map((agent) => agent.brain.clone()));
  }

  update(deltaTime: number, track: Track): void {
    if (!this.running) return;
    let activeAgents = 0;
    for (const agent of this.agents) {
      agent.update(deltaTime, track, this.config);
      if (agent.active) activeAgents += 1;
    }
    if (activeAgents === 0) this.evolveGeneration(track);
  }

  draw(context: CanvasRenderingContext2D, mode: AIVisualizationMode = 'showTop10', selected = true): void {
    const leader = this.getLeader();
    for (const agent of filterVisibleAgents(this.agents, mode, selected)) {
      const { position, angle } = agent.car.state;
      const highlighted = agent === leader;
      context.save();
      context.translate(position.x, position.y);
      context.rotate(angle);
      context.globalAlpha = highlighted ? 0.95 : 0.24;
      context.fillStyle = highlighted
        ? FAMILY_COLORS.decisionTreeBest
        : FAMILY_COLORS.decisionTree;
      context.beginPath();
      context.moveTo(14, 0);
      context.lineTo(-8, -8);
      context.lineTo(-3, 0);
      context.lineTo(-8, 8);
      context.closePath();
      context.fill();
      if (highlighted) {
        context.strokeStyle = FAMILY_COLORS.decisionTreeBest;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(0, 0, 18, 0, Math.PI * 2);
        context.stroke();
      }
      context.restore();
    }
  }

  getStats(): DecisionTreeStats {
    let activeAgents = 0;
    let scoreSum = 0;
    let currentBestScore = Number.NEGATIVE_INFINITY;
    let currentBest: DecisionTreeAgent | undefined;
    for (const agent of this.agents) {
      if (agent.active) activeAgents += 1;
      scoreSum += agent.score;
      if (agent.score > currentBestScore) {
        currentBestScore = agent.score;
        currentBest = agent;
      }
    }
    const bestForDebug =
      currentBest && currentBestScore > this.bestEverScore
        ? currentBest.brain
        : (this.bestTree ?? currentBest?.brain);
    const hasAgents = this.agents.length > 0;
    return {
      running: this.running,
      generation: this.generation,
      activeAgents,
      totalAgents: this.config.agentCount,
      currentBestScore: hasAgents ? currentBestScore : 0,
      bestEverScore: hasAgents ? Math.max(this.bestEverScore, currentBestScore) : 0,
      averageScore: hasAgents ? scoreSum / this.agents.length : 0,
      maxTreeDepth: this.maxTreeDepth,
      averageTreeDepth: this.averageTreeDepth,
      bestTreeDepth: bestForDebug?.getDepth() ?? 0,
      bestTreeNodeCount: bestForDebug?.getNodeCount() ?? 0,
      mutationRate: this.config.mutationRate,
      crossoverRate: this.config.crossoverRate,
      eliteCount: this.config.eliteCount,
      doneReasonStats:countAgentDoneReasons(this.agents),
    };
  }

  getFollowTarget(): Vector2 | null {
    return this.getLeader()?.car.state.position ?? null;
  }
  getRuntimeTelemetry(){return createRuntimeTelemetry(this.agents,this.config.stuckStepLimit,this.terminationTracker.totals);}

  getBestTreeText(): string {
    let candidate = this.bestTree;
    let score = this.bestEverScore;
    for (const agent of this.agents) {
      if (agent.score > score) {
        score = agent.score;
        candidate = agent.brain;
      }
    }
    return candidate?.toText() ?? 'No evaluated decision tree is available yet.';
  }

  serialize(): SerializedDecisionTreeFamily {
    let serializedBest = this.bestTree;
    let serializedScore = this.bestEverScore;
    for (const agent of this.agents) {
      if (agent.score > serializedScore) {
        serializedScore = agent.score;
        serializedBest = agent.brain;
      }
    }
    return {
      type: 'decision-tree-family',
      version: 1,
      generation: this.generation,
      bestScore: Number.isFinite(serializedScore) ? serializedScore : 0,
      trees: this.agents.map((agent) => agent.brain.serialize()),
      bestTree: serializedBest?.serialize(),
      config: { ...this.config, reward: { ...this.config.reward } },
    };
  }

  deserialize(data: SerializedDecisionTreeFamily, track: Track): void {
    if (data.type !== 'decision-tree-family' || data.version !== 1) {
      throw new Error('Unsupported decision-tree family save.');
    }
    this.config = createConfig(data.config);
    const trees = data.trees.map((tree) => DecisionTreeBrain.deserialize(tree));
    this.bestTree = data.bestTree ? DecisionTreeBrain.deserialize(data.bestTree) : null;
    this.bestEverScore = Number.isFinite(data.bestScore) ? data.bestScore : 0;
    this.generation = Math.max(0, Math.floor(data.generation));
    this.running = false;
    this.terminationTracker.resetTrack();
    if (trees.length > 0) {
      this.config.agentCount = trees.length;
      this.prepareAgents(track, trees);
    } else {
      this.agents = [];
      this.updateTreeMetrics([]);
    }
  }

  private evolveGeneration(track: Track): void {
    this.terminationTracker.completeEpisode(this.agents,this.config.stuckStepLimit);
    const population = this.getPopulation();
    this.captureBest(population);
    this.beginGeneration(track, createNextDecisionTreeGeneration(population, this.config));
  }

  private getPopulation(): ScoredDecisionTree[] {
    return this.agents.map((agent) => ({ brain: agent.brain, score: agent.score }));
  }

  private captureBest(population: ScoredDecisionTree[]): void {
    for (const candidate of population) {
      if (candidate.score > this.bestEverScore) {
        this.bestEverScore = candidate.score;
        this.bestTree = candidate.brain.clone();
      }
    }
  }

  private beginGeneration(track: Track, trees: DecisionTreeBrain[]): void {
    this.generation += 1;
    this.prepareAgents(track, trees);
  }

  private prepareAgents(track: Track, trees: DecisionTreeBrain[]): void {
    this.agents = trees.map((tree, index) => new DecisionTreeAgent(index, tree, track));
    for (const agent of this.agents) agent.reset(track);
    this.updateTreeMetrics(trees);
  }

  private updateTreeMetrics(trees: DecisionTreeBrain[]): void {
    if (trees.length === 0) {
      this.maxTreeDepth = 0;
      this.averageTreeDepth = 0;
      return;
    }
    const depths = trees.map((tree) => tree.getDepth());
    this.maxTreeDepth = Math.max(...depths);
    this.averageTreeDepth = depths.reduce((sum, depth) => sum + depth, 0) / depths.length;
  }

  private getLeader(): DecisionTreeAgent | undefined {
    let leader: DecisionTreeAgent | undefined;
    for (const agent of this.agents) {
      if (agent.active && (!leader || agent.score > leader.score)) leader = agent;
    }
    return leader;
  }
}

function createConfig(overrides: ConfigOverrides): DecisionTreeConfig {
  return {
    ...DEFAULT_DECISION_TREE_CONFIG,
    ...overrides,
    elimination:mergeEliminationConfig(DEFAULT_AGENT_ELIMINATION_CONFIG,overrides.elimination),
    reward: { ...DEFAULT_REWARD_CONFIG, ...overrides.reward },
  };
}
