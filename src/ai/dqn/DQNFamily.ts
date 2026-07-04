import { FAMILY_COLORS } from '../../config/colors';
import type { Vector2 } from '../../math/Vector2';
import type { Track } from '../../track/Track';
import { DEFAULT_REWARD_CONFIG, type AIRewardConfig } from '../common/AIReward';
import { DQNAgent } from './DQNAgent';
import { DQNBrain } from './DQNBrain';
import { DEFAULT_DQN_CONFIG } from './DQNConfig';
import { DQNReplayBuffer } from './DQNReplayBuffer';
import { DQNTrainer } from './DQNTrainer';
import type { DQNConfig, DQNStats, SerializedDQNFamily } from './DQNTypes';
import { filterVisibleAgents, type AIVisualizationMode } from '../../ui/AIVisualizationSettings';
import { createRuntimeTelemetry, FamilyTerminationTracker } from '../common/AIStatsTelemetry';
import { PATIENT_AGENT_ELIMINATION_CONFIG, countAgentDoneReasons, mergeEliminationConfig, type AgentEliminationConfig } from '../common/AgentElimination';

type DQNConfigOverrides = Partial<Omit<DQNConfig, 'reward'|'elimination'>> & {
  reward?: Partial<AIRewardConfig>;
  elimination?:Partial<AgentEliminationConfig>;
};

export class DQNFamily {
  private config: DQNConfig;
  private onlineBrain: DQNBrain;
  private targetBrain: DQNBrain;
  private replayBuffer: DQNReplayBuffer;
  private trainer: DQNTrainer;
  private agents: DQNAgent[] = [];
  private running = false;
  private episode = 0;
  private epsilon: number;
  private bestEverScore = Number.NEGATIVE_INFINITY;
  private trainingTicks = 0;
  private readonly terminationTracker=new FamilyTerminationTracker();

  constructor(config: DQNConfigOverrides = {}) {
    this.config = createConfig(config);
    this.onlineBrain = new DQNBrain(this.config.layerSizes);
    this.targetBrain = this.onlineBrain.clone();
    this.replayBuffer = new DQNReplayBuffer(this.config.replayBufferSize);
    this.trainer = new DQNTrainer(this.onlineBrain, this.targetBrain, this.replayBuffer);
    this.terminationTracker.resetTrack();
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
    this.episode = 0;
    this.epsilon = this.config.epsilon;
    this.bestEverScore = Number.NEGATIVE_INFINITY;
    this.trainingTicks = 0;
    this.onlineBrain = new DQNBrain(this.config.layerSizes);
    this.targetBrain = this.onlineBrain.clone();
    this.replayBuffer = new DQNReplayBuffer(this.config.replayBufferSize);
    this.trainer = new DQNTrainer(this.onlineBrain, this.targetBrain, this.replayBuffer);
    this.terminationTracker.resetTrack();
  }

  clearReplayBuffer(): void {
    this.replayBuffer.clear();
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
      agent.update(
        deltaTime,
        track,
        this.onlineBrain,
        this.replayBuffer,
        this.epsilon,
        this.config,
      );
      if (agent.active) activeAgents += 1;
    }

    this.trainingTicks += 1;
    if (this.trainingTicks >= this.config.trainInterval) {
      this.trainingTicks = 0;
      this.trainer.train(this.config);
    }

    if (activeAgents === 0) {
      this.finishEpisode();
      this.beginEpisode(track);
    }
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
      context.fillStyle = highlighted ? FAMILY_COLORS.dqnBest : FAMILY_COLORS.dqn;
      context.beginPath();
      context.moveTo(14, 0);
      context.lineTo(-9, -7);
      context.lineTo(-5, 0);
      context.lineTo(-9, 7);
      context.closePath();
      context.fill();
      if (highlighted) {
        context.strokeStyle = FAMILY_COLORS.dqnBest;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(0, 0, 18, 0, Math.PI * 2);
        context.stroke();
      }
      context.restore();
    }
  }

  getStats(): DQNStats {
    let activeAgents = 0;
    let scoreSum = 0;
    let currentBestScore = Number.NEGATIVE_INFINITY;
    for (const agent of this.agents) {
      if (agent.active) activeAgents += 1;
      scoreSum += agent.score;
      currentBestScore = Math.max(currentBestScore, agent.score);
    }
    const hasAgents = this.agents.length > 0;
    return {
      running: this.running,
      episode: this.episode,
      activeAgents,
      totalAgents: this.config.agentCount,
      currentBestScore: hasAgents ? currentBestScore : 0,
      bestEverScore: hasAgents ? Math.max(this.bestEverScore, currentBestScore) : 0,
      averageScore: hasAgents ? scoreSum / this.agents.length : 0,
      epsilon: this.epsilon,
      replaySize: this.replayBuffer.size,
      trainStepCount: this.trainer.trainStepCount,
      lastTargetUpdate: this.trainer.lastTargetUpdate,
      learningRate: this.config.learningRate,
      batchSize: this.config.batchSize,
      doneReasonStats:countAgentDoneReasons(this.agents),
    };
  }

  getFollowTarget(): Vector2 | null {
    return this.getLeader()?.car.state.position ?? null;
  }
  getRuntimeTelemetry(){return createRuntimeTelemetry(this.agents,this.config.stuckStepLimit,this.terminationTracker.totals);}

  serialize(): SerializedDQNFamily {
    const currentBest = this.agents.reduce(
      (best, agent) => Math.max(best, agent.score),
      Number.NEGATIVE_INFINITY,
    );
    return {
      type: 'dqn-family',
      version: 1,
      episode: this.episode,
      bestScore: Number.isFinite(Math.max(this.bestEverScore, currentBest))
        ? Math.max(this.bestEverScore, currentBest)
        : 0,
      epsilon: this.epsilon,
      trainStepCount: this.trainer.trainStepCount,
      onlineBrain: this.onlineBrain.serialize(),
      targetBrain: this.targetBrain.serialize(),
      replayBuffer: this.config.serializeReplayBuffer
        ? this.replayBuffer.serialize()
        : undefined,
      config: {
        ...this.config,
        layerSizes: [...this.config.layerSizes],
        reward: { ...this.config.reward },
      },
    };
  }

  deserialize(data: SerializedDQNFamily, track: Track): void {
    if (data.type !== 'dqn-family' || data.version !== 1) {
      throw new Error('Unsupported DQN family save.');
    }
    this.config = createConfig(data.config);
    this.onlineBrain = DQNBrain.deserialize(data.onlineBrain);
    this.targetBrain = DQNBrain.deserialize(data.targetBrain);
    this.replayBuffer = new DQNReplayBuffer(this.config.replayBufferSize);
    if (data.replayBuffer) this.replayBuffer.deserialize(data.replayBuffer);
    this.trainer = new DQNTrainer(this.onlineBrain, this.targetBrain, this.replayBuffer);
    this.trainer.trainStepCount = Math.max(0, Math.floor(data.trainStepCount));
    this.trainer.lastTargetUpdate =
      Math.floor(this.trainer.trainStepCount / this.config.targetUpdateInterval) *
      this.config.targetUpdateInterval;
    this.episode = Math.max(0, Math.floor(data.episode));
    this.epsilon = Math.max(
      this.config.epsilonMin,
      Math.min(1, Number.isFinite(data.epsilon) ? data.epsilon : this.config.epsilon),
    );
    this.bestEverScore = Number.isFinite(data.bestScore) ? data.bestScore : 0;
    this.running = false;
    this.trainingTicks = 0;
    this.terminationTracker.resetTrack();
    if (this.episode > 0) this.prepareAgents(track);
    else this.agents = [];
  }

  private beginEpisode(track: Track): void {
    this.episode += 1;
    this.prepareAgents(track);
  }

  private prepareAgents(track: Track): void {
    if (this.agents.length !== this.config.agentCount) {
      this.agents = Array.from(
        { length: this.config.agentCount },
        (_, index) => new DQNAgent(index, track),
      );
    }
    for (const agent of this.agents) agent.reset(track, this.onlineBrain, this.epsilon);
  }

  private finishEpisode(): void {
    this.terminationTracker.completeEpisode(this.agents,this.config.stuckStepLimit);
    for (const agent of this.agents) {
      this.bestEverScore = Math.max(this.bestEverScore, agent.score);
    }
    this.epsilon = Math.max(this.config.epsilonMin, this.epsilon * this.config.epsilonDecay);
  }

  private getLeader(): DQNAgent | undefined {
    let leader: DQNAgent | undefined;
    for (const agent of this.agents) {
      if (agent.active && (!leader || agent.score > leader.score)) leader = agent;
    }
    return leader;
  }
}

function createConfig(overrides: DQNConfigOverrides): DQNConfig {
  return {
    ...DEFAULT_DQN_CONFIG,
    ...overrides,
    elimination:mergeEliminationConfig(PATIENT_AGENT_ELIMINATION_CONFIG,overrides.elimination),
    layerSizes: [...(overrides.layerSizes ?? DEFAULT_DQN_CONFIG.layerSizes)],
    reward: {
      ...DEFAULT_REWARD_CONFIG,
      ...overrides.reward,
    },
  };
}
