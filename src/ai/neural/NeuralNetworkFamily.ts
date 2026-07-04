import { FAMILY_COLORS } from '../../config/colors';
import type { Track } from '../../track/Track';
import type { Vector2 } from '../../math/Vector2';
import { DEFAULT_REWARD_CONFIG, type AIRewardConfig } from '../common/AIReward';
import { NeuralNetworkAgent } from './NeuralNetworkAgent';
import { NeuralNetworkBrain } from './NeuralNetworkBrain';
import {
  createNextGeneration,
  createRandomPopulation,
  type ScoredBrain,
} from './NeuralNetworkEvolution';
import type {
  NeuralNetworkConfig,
  NeuralNetworkStats,
  SerializedNeuralFamily,
} from './NeuralNetworkTypes';
import { filterVisibleAgents, type AIVisualizationMode } from '../../ui/AIVisualizationSettings';
import { createRuntimeTelemetry, FamilyTerminationTracker } from '../common/AIStatsTelemetry';
import { DEFAULT_AGENT_ELIMINATION_CONFIG, countAgentDoneReasons, mergeEliminationConfig, type AgentEliminationConfig } from '../common/AgentElimination';

export const DEFAULT_NEURAL_CONFIG: NeuralNetworkConfig = {
  agentCount: 100,
  eliteCount: 8,
  randomNewCount: 6,
  mutationRate: 0.08,
  mutationStrength: 0.35,
  crossoverRate: 0.65,
  parentPoolRate: 0.25,
  maxStepsPerGeneration: 7500,
  stuckStepLimit: 220,
  decisionInterval: 6,
  layerSizes: [8, 12, 8, 3],
  reward: DEFAULT_REWARD_CONFIG,
  elimination: DEFAULT_AGENT_ELIMINATION_CONFIG,
};

type NeuralConfigOverrides = Partial<Omit<NeuralNetworkConfig, 'reward'|'elimination'>> & {
  reward?: Partial<AIRewardConfig>;
  elimination?:Partial<AgentEliminationConfig>;
};

export class NeuralNetworkFamily {
  private config: NeuralNetworkConfig;
  private agents: NeuralNetworkAgent[] = [];
  private running = false;
  private generation = 0;
  private bestEverScore = Number.NEGATIVE_INFINITY;
  private bestBrain: NeuralNetworkBrain | null = null;
  private readonly terminationTracker=new FamilyTerminationTracker();

  constructor(config: NeuralConfigOverrides = {}) {
    this.config = createConfig(config);
  }

  start(track: Track): void {
    if (this.generation === 0 || this.agents.every((agent) => !agent.active)) {
      this.beginGeneration(track, createRandomPopulation(this.config));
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
    this.bestBrain = null;
    this.terminationTracker.resetTrack();
  }

  nextGeneration(track: Track): void {
    if (this.generation === 0) {
      this.beginGeneration(track, createRandomPopulation(this.config));
      return;
    }
    for(const agent of this.agents)if(agent.active)agent.deactivate('manualNextGeneration');this.evolveGeneration(track);
  }

  handleTrackChange(track: Track): void {
    if (this.generation === 0) return;
    for(const agent of this.agents)if(agent.active)agent.deactivate('manualNextGeneration');
    this.terminationTracker.resetTrack();
    this.captureBest(this.getScoredPopulation());
    const brains = this.agents.map((agent) => agent.brain.clone());
    this.beginGeneration(track, brains);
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
    if (this.generation === 0) return;

    let leader: NeuralNetworkAgent | undefined;
    for (const agent of this.agents) {
      if (agent.active && (!leader || agent.score > leader.score)) leader = agent;
    }

    for (const agent of filterVisibleAgents(this.agents, mode, selected)) this.drawAgent(context, agent, agent === leader);
  }

  getStats(): NeuralNetworkStats {
    let activeAgents = 0;
    let scoreSum = 0;
    let currentBestScore = Number.NEGATIVE_INFINITY;

    for (const agent of this.agents) {
      if (agent.active) activeAgents += 1;
      scoreSum += agent.score;
      currentBestScore = Math.max(currentBestScore, agent.score);
    }

    const hasPopulation = this.agents.length > 0;
    return {
      running: this.running,
      generation: this.generation,
      activeAgents,
      totalAgents: this.config.agentCount,
      currentBestScore: hasPopulation ? currentBestScore : 0,
      bestEverScore: hasPopulation
        ? Math.max(this.bestEverScore, currentBestScore)
        : 0,
      averageScore: hasPopulation ? scoreSum / this.agents.length : 0,
      mutationRate: this.config.mutationRate,
      mutationStrength: this.config.mutationStrength,
      eliteCount: this.config.eliteCount,
      crossoverRate: this.config.crossoverRate,
      networkShape: this.config.layerSizes.join('–'),
      doneReasonStats:countAgentDoneReasons(this.agents),
    };
  }

  getFollowTarget(): Vector2 | null {
    let leader: NeuralNetworkAgent | undefined;
    for (const agent of this.agents) {
      if (agent.active && (!leader || agent.score > leader.score)) leader = agent;
    }
    return leader?.car.state.position ?? null;
  }
  getRuntimeTelemetry(){return createRuntimeTelemetry(this.agents,this.config.stuckStepLimit,this.terminationTracker.totals);}

  serialize(): SerializedNeuralFamily {
    let serializedBestScore = this.bestEverScore;
    let serializedBestBrain = this.bestBrain;
    for (const agent of this.agents) {
      if (agent.score > serializedBestScore) {
        serializedBestScore = agent.score;
        serializedBestBrain = agent.brain;
      }
    }

    return {
      type: 'neural-network-family',
      version: 1,
      generation: this.generation,
      bestScore: Number.isFinite(serializedBestScore) ? serializedBestScore : 0,
      bestBrain: serializedBestBrain?.serialize() ?? null,
      brains: this.agents.map((agent) => agent.brain.serialize()),
      config: {
        ...this.config,
        layerSizes: [...this.config.layerSizes],
        reward: { ...this.config.reward },
      },
    };
  }

  deserialize(data: SerializedNeuralFamily, track: Track): void {
    if (data.type !== 'neural-network-family' || data.version !== 1) {
      throw new Error('Unsupported neural-family save.');
    }

    this.config = createConfig(data.config);
    const brains = data.brains.map((brain) => NeuralNetworkBrain.deserialize(brain));
    this.bestBrain = data.bestBrain ? NeuralNetworkBrain.deserialize(data.bestBrain) : null;
    this.bestEverScore = data.bestScore;
    this.generation = Math.max(0, Math.floor(data.generation));
    this.running = false;
    this.terminationTracker.resetTrack();

    if (brains.length > 0) {
      this.config.agentCount = brains.length;
      this.prepareAgents(track, brains);
    } else {
      this.agents = [];
    }
  }

  private evolveGeneration(track: Track): void {
    this.terminationTracker.completeEpisode(this.agents,this.config.stuckStepLimit);
    const population = this.getScoredPopulation();
    this.captureBest(population);
    this.beginGeneration(track, createNextGeneration(population, this.config));
  }

  private getScoredPopulation(): ScoredBrain[] {
    return this.agents.map((agent) => ({
      brain: agent.brain,
      score: agent.score,
    }));
  }

  private captureBest(population: ScoredBrain[]): void {
    for (const candidate of population) {
      if (candidate.score > this.bestEverScore) {
        this.bestEverScore = candidate.score;
        this.bestBrain = candidate.brain.clone();
      }
    }
  }

  private beginGeneration(track: Track, brains: NeuralNetworkBrain[]): void {
    this.generation += 1;
    this.prepareAgents(track, brains);
  }

  private prepareAgents(track: Track, brains: NeuralNetworkBrain[]): void {
    this.agents = brains.map((brain, index) => new NeuralNetworkAgent(index, brain, track));
    for (const agent of this.agents) agent.reset(track);
  }

  private drawAgent(
    context: CanvasRenderingContext2D,
    agent: NeuralNetworkAgent,
    highlighted: boolean,
  ): void {
    const { position, angle } = agent.car.state;
    context.save();
    context.translate(position.x, position.y);
    context.rotate(angle);
    context.globalAlpha = highlighted ? 0.95 : 0.24;
    context.fillStyle = highlighted ? FAMILY_COLORS.neuralBest : FAMILY_COLORS.neural;
    context.beginPath();
    context.moveTo(14, 0);
    context.lineTo(-8, -8);
    context.lineTo(-4, 0);
    context.lineTo(-8, 8);
    context.closePath();
    context.fill();

    if (highlighted) {
      context.strokeStyle = FAMILY_COLORS.neuralBest;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, 18, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }
}

function createConfig(overrides: NeuralConfigOverrides): NeuralNetworkConfig {
  return {
    ...DEFAULT_NEURAL_CONFIG,
    ...overrides,
    elimination:mergeEliminationConfig(DEFAULT_AGENT_ELIMINATION_CONFIG,overrides.elimination),
    layerSizes: [...(overrides.layerSizes ?? DEFAULT_NEURAL_CONFIG.layerSizes)],
    reward: {
      ...DEFAULT_REWARD_CONFIG,
      ...overrides.reward,
    },
  };
}
