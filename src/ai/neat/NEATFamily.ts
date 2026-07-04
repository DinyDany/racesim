import { FAMILY_COLORS } from '../../config/colors';
import type { Vector2 } from '../../math/Vector2';
import type { Track } from '../../track/Track';
import { filterVisibleAgents, type AIVisualizationMode } from '../../ui/AIVisualizationSettings';
import { createRuntimeTelemetry, FamilyTerminationTracker } from '../common/AIStatsTelemetry';
import { DEFAULT_REWARD_CONFIG, type AIRewardConfig } from '../common/AIReward';
import { NEATAgent } from './NEATAgent';
import { DEFAULT_NEAT_CONFIG } from './NEATConfig';
import { createInitialNEATPopulation, createNextNEATGeneration, type ScoredNEATGenome } from './NEATEvolution';
import { NEATGenome } from './NEATGenome';
import { NEATInnovation } from './NEATInnovation';
import { NEATSpecies, speciatePopulation } from './NEATSpecies';
import type { NEATConfig, NEATDoneReasonStats, NEATGenerationEndReason, NEATStats, SerializedNEATFamily } from './NEATTypes';
import { PATIENT_AGENT_ELIMINATION_CONFIG, mergeEliminationConfig, type AgentEliminationConfig } from '../common/AgentElimination';

type Overrides = Partial<Omit<NEATConfig, 'reward'|'elimination'>> & { reward?: Partial<AIRewardConfig>;elimination?:Partial<AgentEliminationConfig> };

export class NEATFamily {
  private config: NEATConfig;
  private agents: NEATAgent[] = [];
  private running = false;
  private generation = 0;
  private bestEverScore = Number.NEGATIVE_INFINITY;
  private bestGenome: NEATGenome | null = null;
  private species: NEATSpecies[] = [];
  private innovation = new NEATInnovation();
  private nextSpeciesId = 1;
  private generationStep = 0;
  private currentDynamicMaxSteps = 0;
  private lastGenerationEndReason: NEATGenerationEndReason = 'none';
  private lastDoneReasonStats: NEATDoneReasonStats = emptyDoneReasonStats();
  private stateRevision = 0;
  private readonly terminationTracker=new FamilyTerminationTracker();

  constructor(config: Overrides = {}) { this.config = createConfig(config); }

  start(track: Track): void {
    if (this.generation === 0) this.begin(track, createInitialNEATPopulation(this.config, this.innovation));
    else if (this.agents.every(agent => !agent.active)) this.endGeneration(track, 'allAgentsDone');
    this.running = true;
    this.stateRevision += 1;
  }

  stop(): void { this.running = false; this.stateRevision += 1; }

  reset(): void {
    this.running = false; this.agents = []; this.generation = 0;
    this.bestEverScore = Number.NEGATIVE_INFINITY; this.bestGenome = null;
    this.species = []; this.innovation = new NEATInnovation(); this.nextSpeciesId = 1;
    this.generationStep = 0; this.currentDynamicMaxSteps = 0; this.lastGenerationEndReason = 'none'; this.lastDoneReasonStats = emptyDoneReasonStats();
    this.terminationTracker.resetTrack();
    this.stateRevision += 1;
  }

  nextGeneration(track: Track): void {
    if (this.generation === 0) this.begin(track, createInitialNEATPopulation(this.config, this.innovation));
    else this.endGeneration(track, 'manualNextGeneration');
  }

  handleTrackChange(track: Track): void {
    if (!this.generation) return;
    this.terminationTracker.resetTrack();
    this.capture(this.population());
    this.generationStep = 0; this.currentDynamicMaxSteps = this.dynamicMaxSteps(track); this.prepare(track, this.agents.map(agent => agent.genome.clone())); this.stateRevision += 1;
  }

  update(deltaTime: number, track: Track): void {
    if (!this.running) return;
    this.generationStep += 1;
    this.currentDynamicMaxSteps = this.dynamicMaxSteps(track);
    if (this.generationStep >= this.currentDynamicMaxSteps) { this.endGeneration(track, 'familyTimeout'); return; }
    let active = 0;
    for (const agent of this.agents) { agent.update(deltaTime, track, this.config); if (agent.active) active += 1; }
    if (!active) this.endGeneration(track, 'allAgentsDone');
  }

  draw(context: CanvasRenderingContext2D, mode: AIVisualizationMode = 'showTop10', selected = true): void {
    const leader = this.leader();
    for (const agent of filterVisibleAgents(this.agents, mode, selected)) {
      const { position, angle } = agent.car.state; const best = agent === leader;
      context.save(); context.translate(position.x, position.y); context.rotate(angle);
      context.globalAlpha = best ? 0.98 : 0.25;
      context.fillStyle = best ? FAMILY_COLORS.neatBest : FAMILY_COLORS.neat;
      context.beginPath(); context.moveTo(14, 0); context.lineTo(-8, -8); context.lineTo(-2, 0); context.lineTo(-8, 8); context.closePath(); context.fill();
      if (best) { context.strokeStyle = FAMILY_COLORS.neatBest; context.lineWidth = 2; context.beginPath(); context.arc(0, 0, 18, 0, Math.PI * 2); context.stroke(); }
      context.restore();
    }
  }

  getStats(): NEATStats {
    let active = 0, sum = 0, current = Number.NEGATIVE_INFINITY;
    for (const agent of this.agents) { if (agent.active) active += 1; sum += agent.score; current = Math.max(current, agent.score); }
    const has = this.agents.length > 0;
    const displayedGenome = this.currentBestGenome();
    const currentDoneReasonStats=countDoneReasons(this.agents);
    return {
      running: this.running, generation: this.generation, activeAgents: active, totalAgents: this.config.agentCount,
      currentBestScore: has ? current : 0, bestEverScore: has ? Math.max(this.bestEverScore, current) : 0,
      averageScore: has ? sum / this.agents.length : 0, speciesCount: this.species.length,
      bestSpeciesScore: this.species.length ? Math.max(...this.species.map(item => item.bestScore)) : 0,
      averageSpeciesScore: this.species.length ? this.species.reduce((total, item) => total + item.averageScore, 0) / this.species.length : 0,
      compatibilityThreshold: this.config.compatibilityThreshold,
      bestGenomeNodeCount: displayedGenome?.getNodeCount() ?? 0,
      bestGenomeConnectionCount: displayedGenome?.getConnectionCount() ?? 0,
      enabledConnectionCount: displayedGenome?.getEnabledConnectionCount() ?? 0,
      innovationCounter: this.innovation.innovationCount,
      weightMutationRate: this.config.weightMutationRate, addNodeRate: this.config.addNodeRate,
      addConnectionRate: this.config.addConnectionRate, crossoverRate: this.config.crossoverRate, eliteCount: this.config.eliteCount,
      generationStep: this.generationStep, dynamicMaxSteps: this.currentDynamicMaxSteps, lastGenerationEndReason: this.lastGenerationEndReason,
      doneReasonStats: currentDoneReasonStats, stateRevision: this.stateRevision,
    };
  }

  getFollowTarget(): Vector2 | null { return this.leader()?.car.state.position ?? null; }
  getRuntimeTelemetry() { return createRuntimeTelemetry(this.agents, this.config.stuckStepLimit,this.terminationTracker.totals); }

  getBestGenomeText(): string {
    const genome = this.currentBestGenome();
    const score = Math.max(this.bestEverScore, ...this.agents.map(agent => agent.score));
    return genome ? `Best score: ${Number.isFinite(score) ? score.toFixed(2) : '0.00'}\n\n${genome.toText()}` : 'No evaluated NEAT genome is available yet.';
  }

  serialize(): SerializedNEATFamily {
    this.capture(this.population());
    return {
      type: 'neat-family', version: 1, generation: this.generation,
      bestScore: Number.isFinite(this.bestEverScore) ? this.bestEverScore : 0,
      genomes: this.agents.map(agent => agent.genome.serialize()), bestGenome: this.bestGenome?.serialize(),
      species: this.species.map(item => item.serialize()), innovationState: this.innovation.serialize(),
      nextSpeciesId: this.nextSpeciesId, config: { ...this.config, reward: { ...this.config.reward } },
      lastGenerationEndReason: this.lastGenerationEndReason, lastDoneReasonStats: { ...this.lastDoneReasonStats },
    };
  }

  deserialize(data: SerializedNEATFamily, track: Track): void {
    if (data.type !== 'neat-family' || data.version !== 1) throw new Error('Unsupported NEAT-family save.');
    this.config = createConfig(data.config); this.innovation = NEATInnovation.deserialize(data.innovationState);
    this.nextSpeciesId = Math.max(1, Math.floor(data.nextSpeciesId));
    this.species = (data.species ?? []).map(NEATSpecies.deserialize);
    this.bestGenome = data.bestGenome ? NEATGenome.deserialize(data.bestGenome) : null;
    this.bestEverScore = data.bestScore; this.generation = Math.max(0, Math.floor(data.generation)); this.running = false;
    this.lastGenerationEndReason = data.lastGenerationEndReason ?? 'none';
    this.lastDoneReasonStats = { ...emptyDoneReasonStats(), ...data.lastDoneReasonStats };
    this.terminationTracker.resetTrack();
    this.generationStep = 0; this.currentDynamicMaxSteps = this.dynamicMaxSteps(track); this.stateRevision += 1;
    const genomes = data.genomes.map(NEATGenome.deserialize);
    if (genomes.length) { this.config.agentCount = genomes.length; this.prepare(track, genomes); } else this.agents = [];
  }

  private evolve(track: Track): void {
    const population = this.population(); this.capture(population);
    const result = createNextNEATGeneration(population, this.species, this.nextSpeciesId, this.config, this.innovation);
    this.species = result.species; this.nextSpeciesId = result.nextSpeciesId;
    population.forEach((_, index) => { const agent = this.agents[index]; if (agent) { agent.speciesId = result.speciesByGenome[index]; agent.adjustedFitness = result.adjustedFitness[index]; } });
    this.begin(track, result.genomes);
  }

  private endGeneration(track: Track, reason: Exclude<NEATGenerationEndReason, 'none'>): void {
    const activeBeforeEnd = this.agents.filter(agent => agent.active).length;
    if (reason === 'familyTimeout' || reason === 'manualNextGeneration') {
      for (const agent of this.agents) if (agent.active) agent.deactivate(reason);
    }
    this.lastGenerationEndReason = reason;
    this.lastDoneReasonStats = countDoneReasons(this.agents);
    this.terminationTracker.completeEpisode(this.agents,this.config.stuckStepLimit);
    if (this.config.debugGenerationEndLog) console.info(
      `NEAT generation ${this.generation} ended: reason=${reason} activeBeforeEnd=${activeBeforeEnd}`,
      { ...this.lastDoneReasonStats, bestScore: Math.max(...this.agents.map(agent => agent.score)) },
    );
    this.evolve(track);
  }

  private population(): ScoredNEATGenome[] { return this.agents.map(agent => ({ genome: agent.genome, score: agent.score })); }

  private capture(population: ScoredNEATGenome[]): void {
    for (const item of population) if (item.score > this.bestEverScore) { this.bestEverScore = item.score; this.bestGenome = item.genome.clone(); }
  }

  private begin(track: Track, genomes: NEATGenome[]): void {
    this.generation += 1; this.generationStep = 0; this.currentDynamicMaxSteps = this.dynamicMaxSteps(track); this.prepare(track, genomes); this.stateRevision += 1;
  }

  private prepare(track: Track, genomes: NEATGenome[]): void {
    if (!this.species.length && genomes.length) {
      const initial = speciatePopulation(genomes, genomes.map(() => 0), [], this.nextSpeciesId, this.config);
      this.species = initial.species; this.nextSpeciesId = initial.nextSpeciesId;
    }
    this.agents = genomes.map((genome, index) => new NEATAgent(index, genome, track));
    for (const agent of this.agents) {
      const match = this.species
        .map(species => ({ species, distance: agent.genome.compatibilityDistance(species.representative, this.config) }))
        .sort((a, b) => a.distance - b.distance)[0];
      agent.speciesId = match && match.distance <= this.config.compatibilityThreshold ? match.species.id : -1;
      agent.reset(track, this.config);
    }
  }

  private currentBestGenome(): NEATGenome | null {
    let genome = this.bestGenome; let score = this.bestEverScore;
    for (const agent of this.agents) if (agent.score > score) { score = agent.score; genome = agent.genome; }
    return genome;
  }

  private leader(): NEATAgent | undefined {
    let leader: NEATAgent | undefined;
    for (const agent of this.agents) if (agent.active && (!leader || agent.score > leader.score)) leader = agent;
    return leader;
  }

  private dynamicMaxSteps(track: Track): number {
    return Math.max(this.config.maxStepsPerGeneration, Math.ceil(track.length * this.config.trackLengthStepMultiplier));
  }
}

function createConfig(overrides: Overrides): NEATConfig {
  return { ...DEFAULT_NEAT_CONFIG, ...overrides, elimination:mergeEliminationConfig(PATIENT_AGENT_ELIMINATION_CONFIG,overrides.elimination), reward: { ...DEFAULT_REWARD_CONFIG, ...overrides.reward } };
}

function emptyDoneReasonStats(): NEATDoneReasonStats {
  return { offTrack:0, stuck:0, tooSlow:0, maxAgentSteps:0, lapComplete:0, familyTimeout:0, manualNextGeneration:0, invalidOutput:0, invalidState:0 };
}

function countDoneReasons(agents: NEATAgent[]): NEATDoneReasonStats {
  const result = emptyDoneReasonStats();
  for (const agent of agents) { const reason = agent.doneReason; if (reason !== 'none') result[reason] += 1; }
  return result;
}
