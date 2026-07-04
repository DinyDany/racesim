import type { Track } from '../../track/Track';
import { FAMILY_COLORS } from '../../config/colors';
import type { Vector2 } from '../../math/Vector2';
import { DEFAULT_REWARD_CONFIG, type AIRewardConfig } from '../common/AIReward';
import {
  Q_ACTION_COUNT,
  QLearningAgent,
  type QLearningAgentConfig,
} from './QLearningAgent';
import { QTable, type SerializedQTable } from './QTable';
import { filterVisibleAgents, type AIVisualizationMode } from '../../ui/AIVisualizationSettings';
import { createRuntimeTelemetry, FamilyTerminationTracker } from '../common/AIStatsTelemetry';
import { PATIENT_AGENT_ELIMINATION_CONFIG, countAgentDoneReasons, mergeEliminationConfig, type AgentDoneReasonStats, type AgentEliminationConfig } from '../common/AgentElimination';

export type QLearningConfig = QLearningAgentConfig & {
  epsilon: number;
  epsilonMin: number;
  epsilonDecay: number;
  elimination: AgentEliminationConfig;
  agentCount: number;
};

export type QLearningStats = {
  running: boolean;
  episode: number;
  activeAgents: number;
  totalAgents: number;
  bestEverScore: number;
  currentBestScore: number;
  averageScore: number;
  epsilon: number;
  stateCount: number;
  learningRate: number;
  discountFactor: number;
  epsilonDecay: number;
  doneReasonStats:AgentDoneReasonStats;
};

export type SerializedQLearningFamily = {
  type: 'q-learning-family';
  version: 1;
  episode: number;
  epsilon: number;
  bestScore: number;
  qTable: SerializedQTable;
  config: QLearningConfig;
};

export const DEFAULT_Q_LEARNING_CONFIG: QLearningConfig = {
  learningRate: 0.12,
  discountFactor: 0.92,
  epsilon: 1,
  epsilonMin: 0.05,
  epsilonDecay: 0.995,
  agentCount: 100,
  maxStepsPerEpisode: 7500,
  decisionInterval: 6,
  stuckStepLimit: 420,
  elimination: PATIENT_AGENT_ELIMINATION_CONFIG,
  reward: DEFAULT_REWARD_CONFIG,
};

export class QLearningFamily {
  private readonly table = new QTable(Q_ACTION_COUNT);
  private config: QLearningConfig;
  private agents: QLearningAgent[] = [];
  private running = false;
  private episode = 0;
  private epsilon: number;
  private bestEverScore = Number.NEGATIVE_INFINITY;
  private readonly terminationTracker=new FamilyTerminationTracker();

  constructor(config: Partial<Omit<QLearningConfig, 'reward'|'elimination'>> & { reward?: Partial<AIRewardConfig>;elimination?:Partial<AgentEliminationConfig> } = {}) {
    this.config = createConfig(config);
    this.epsilon = this.config.epsilon;
  }

  start(track: Track): void {
    if (this.episode === 0 || this.agents.every((agent) => !agent.active)) {
      this.beginEpisode(track);
    }
    this.running = true;
  }

  stop(): void {
    this.running = false;
  }

  reset(): void {
    this.running = false;
    this.agents = [];
    this.table.clear();
    this.episode = 0;
    this.epsilon = this.config.epsilon;
    this.bestEverScore = Number.NEGATIVE_INFINITY;
    this.terminationTracker.resetTrack();
  }

  nextEpisode(track: Track): void {
    if (this.episode > 0) {for(const agent of this.agents)if(agent.active)agent.deactivate('manualNextGeneration');this.finishEpisode();}
    this.beginEpisode(track);
  }

  handleTrackChange(track: Track): void {
    if (this.episode === 0) return;
    for(const agent of this.agents)if(agent.active)agent.deactivate('manualNextGeneration');
    this.finishEpisode();
    this.terminationTracker.resetTrack();
    this.beginEpisode(track);
  }

  update(deltaTime: number, track: Track): void {
    if (!this.running) return;

    let activeAgents = 0;
    for (const agent of this.agents) {
      agent.update(deltaTime, track, this.table, this.epsilon, this.config);
      if (agent.active) activeAgents += 1;
    }

    if (activeAgents === 0) {
      this.finishEpisode();
      this.beginEpisode(track);
    }
  }

  draw(context: CanvasRenderingContext2D, mode: AIVisualizationMode = 'showTop10', selected = true): void {
    if (this.episode === 0) return;

    let leader: QLearningAgent | undefined;
    for (const agent of this.agents) {
      if (agent.active && (!leader || agent.score > leader.score)) leader = agent;
    }

    for (const agent of filterVisibleAgents(this.agents, mode, selected)) {
      this.drawAgent(context, agent, agent === leader);
    }
  }

  getStats(): QLearningStats {
    let activeAgents = 0;
    let scoreSum = 0;
    let currentBestScore = Number.NEGATIVE_INFINITY;

    for (const agent of this.agents) {
      if (agent.active) activeAgents += 1;
      scoreSum += agent.score;
      currentBestScore = Math.max(currentBestScore, agent.score);
    }

    return {
      running: this.running,
      episode: this.episode,
      activeAgents,
      totalAgents: this.config.agentCount,
      bestEverScore:
        this.agents.length === 0 ? 0 : Math.max(this.bestEverScore, currentBestScore),
      currentBestScore: this.agents.length === 0 ? 0 : currentBestScore,
      averageScore: this.agents.length === 0 ? 0 : scoreSum / this.agents.length,
      epsilon: this.epsilon,
      stateCount: this.table.stateCount,
      learningRate: this.config.learningRate,
      discountFactor: this.config.discountFactor,
      epsilonDecay: this.config.epsilonDecay,
      doneReasonStats:countAgentDoneReasons(this.agents),
    };
  }

  getFollowTarget(): Vector2 | null {
    let leader: QLearningAgent | undefined;
    for (const agent of this.agents) {
      if (agent.active && (!leader || agent.score > leader.score)) leader = agent;
    }
    return leader?.car.state.position ?? null;
  }
  getRuntimeTelemetry(){return createRuntimeTelemetry(this.agents,this.config.stuckStepLimit,this.terminationTracker.totals);}

  serialize(): SerializedQLearningFamily {
    const currentBest = this.agents.reduce(
      (best, agent) => Math.max(best, agent.score),
      Number.NEGATIVE_INFINITY,
    );
    return {
      type: 'q-learning-family',
      version: 1,
      episode: this.episode,
      epsilon: this.epsilon,
      bestScore: Number.isFinite(Math.max(this.bestEverScore, currentBest))
        ? Math.max(this.bestEverScore, currentBest)
        : 0,
      qTable: this.table.serialize(),
      config: {
        ...this.config,
        reward: { ...this.config.reward },
      },
    };
  }

  deserialize(data: SerializedQLearningFamily, track: Track): void {
    if (data.type !== 'q-learning-family' || data.version !== 1) {
      throw new Error('Unsupported Q-learning family save.');
    }

    this.config = createConfig(data.config);
    this.table.deserialize(data.qTable);
    this.episode = Math.max(0, Math.floor(data.episode));
    this.epsilon = Math.max(
      this.config.epsilonMin,
      Math.min(1, Number.isFinite(data.epsilon) ? data.epsilon : this.config.epsilon),
    );
    this.bestEverScore = Number.isFinite(data.bestScore) ? data.bestScore : 0;
    this.running = false;
    this.terminationTracker.resetTrack();

    if (this.episode > 0) {
      this.prepareAgents(track);
    } else {
      this.agents = [];
    }
  }

  private beginEpisode(track: Track): void {
    this.episode += 1;

    this.prepareAgents(track);
  }

  private prepareAgents(track: Track): void {

    if (this.agents.length !== this.config.agentCount) {
      this.agents = Array.from(
        { length: this.config.agentCount },
        (_, index) => new QLearningAgent(index, track),
      );
    }

    for (const agent of this.agents) agent.reset(track, this.table, this.epsilon);
  }

  private finishEpisode(): void {
    this.terminationTracker.completeEpisode(this.agents,this.config.stuckStepLimit);
    for (const agent of this.agents) {
      this.bestEverScore = Math.max(this.bestEverScore, agent.score);
    }
    this.epsilon = Math.max(this.config.epsilonMin, this.epsilon * this.config.epsilonDecay);
  }

  private drawAgent(
    context: CanvasRenderingContext2D,
    agent: QLearningAgent,
    highlighted: boolean,
  ): void {
    const { position, angle } = agent.car.state;
    context.save();
    context.translate(position.x, position.y);
    context.rotate(angle);
    context.globalAlpha = highlighted ? 0.95 : 0.24;
    context.fillStyle = highlighted ? FAMILY_COLORS.qLearningBest : FAMILY_COLORS.qLearning;
    context.beginPath();
    context.moveTo(14, 0);
    context.lineTo(-9, -7);
    context.lineTo(-6, 0);
    context.lineTo(-9, 7);
    context.closePath();
    context.fill();

    if (highlighted) {
      context.strokeStyle = FAMILY_COLORS.qLearningBest;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, 18, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }
}

function createConfig(
  overrides: Partial<Omit<QLearningConfig, 'reward'|'elimination'>> & { reward?: Partial<AIRewardConfig>;elimination?:Partial<AgentEliminationConfig> },
): QLearningConfig {
  return {
    ...DEFAULT_Q_LEARNING_CONFIG,
    ...overrides,
    elimination:mergeEliminationConfig(PATIENT_AGENT_ELIMINATION_CONFIG,overrides.elimination),
    reward: {
      ...DEFAULT_REWARD_CONFIG,
      ...overrides.reward,
    },
  };
}
