import { FAMILY_COLORS } from '../../config/colors';
import type { Vector2 } from '../../math/Vector2';
import type { Track } from '../../track/Track';
import { DEFAULT_REWARD_CONFIG, type AIRewardConfig } from '../common/AIReward';
import { GeneticAgent } from './GeneticAgent';
import { DEFAULT_GENETIC_CONFIG } from './GeneticConfig';
import { createNextGeneticGeneration, createRandomGeneticPopulation, type ScoredGenome } from './GeneticEvolution';
import { GeneticGenome } from './GeneticGenome';
import type { GeneticConfig, GeneticStats, SerializedGeneticFamily } from './GeneticTypes';
import { filterVisibleAgents, type AIVisualizationMode } from '../../ui/AIVisualizationSettings';
import { createRuntimeTelemetry, FamilyTerminationTracker } from '../common/AIStatsTelemetry';
import { DEFAULT_AGENT_ELIMINATION_CONFIG, countAgentDoneReasons, mergeEliminationConfig, type AgentEliminationConfig } from '../common/AgentElimination';

type Overrides = Partial<Omit<GeneticConfig, 'reward'|'elimination'>> & { reward?: Partial<AIRewardConfig>;elimination?:Partial<AgentEliminationConfig> };

export class GeneticFamily {
  private config: GeneticConfig; private agents: GeneticAgent[] = []; private running = false;
  private generation = 0; private bestEverScore = Number.NEGATIVE_INFINITY; private bestGenome: GeneticGenome | null = null;
  private readonly terminationTracker=new FamilyTerminationTracker();
  constructor(config: Overrides = {}) { this.config = createConfig(config); }
  start(track: Track): void { if (this.generation === 0 || this.agents.every(a => !a.active)) this.begin(track, createRandomGeneticPopulation(this.config)); this.running = true; }
  stop(): void { this.running = false; }
  reset(): void { this.running = false; this.agents = []; this.generation = 0; this.bestEverScore = Number.NEGATIVE_INFINITY; this.bestGenome = null;this.terminationTracker.resetTrack(); }
  nextGeneration(track: Track): void { if(this.generation===0)this.begin(track,createRandomGeneticPopulation(this.config));else{for(const agent of this.agents)if(agent.active)agent.deactivate('manualNextGeneration');this.evolve(track);} }
  handleTrackChange(track: Track): void { if (!this.generation) return;for(const agent of this.agents)if(agent.active)agent.deactivate('manualNextGeneration');this.capture(this.population());this.terminationTracker.resetTrack(); this.begin(track, this.agents.map(a => a.genome.clone())); }
  update(dt: number, track: Track): void { if (!this.running) return; let active = 0; for (const agent of this.agents) { agent.update(dt, track, this.config); if (agent.active) active += 1; } if (!active) this.evolve(track); }
  draw(context: CanvasRenderingContext2D, mode: AIVisualizationMode = 'showTop10', selected = true): void {
    const leader = this.leader();
    for (const agent of filterVisibleAgents(this.agents, mode, selected)) { const { position, angle } = agent.car.state; const best = agent === leader;
      context.save(); context.translate(position.x, position.y); context.rotate(angle); context.globalAlpha = best ? 0.95 : 0.24;
      context.fillStyle = best ? FAMILY_COLORS.geneticBest : FAMILY_COLORS.genetic; context.beginPath();
      context.moveTo(14, 0); context.lineTo(-8, -8); context.lineTo(-2, 0); context.lineTo(-8, 8); context.closePath(); context.fill();
      if (best) { context.strokeStyle = FAMILY_COLORS.geneticBest; context.lineWidth = 2; context.beginPath(); context.arc(0, 0, 18, 0, Math.PI * 2); context.stroke(); } context.restore(); }
  }
  getStats(): GeneticStats {
    let active = 0, sum = 0, current = Number.NEGATIVE_INFINITY;
    for (const agent of this.agents) { if (agent.active) active += 1; sum += agent.score; current = Math.max(current, agent.score); }
    const has = this.agents.length > 0;
    return { running: this.running, generation: this.generation, activeAgents: active, totalAgents: this.config.agentCount,
      currentBestScore: has ? current : 0, bestEverScore: has ? Math.max(this.bestEverScore, current) : 0,
      averageScore: has ? sum / this.agents.length : 0, eliteCount: this.config.eliteCount,
      mutationRate: this.config.mutationRate, mutationStrength: this.config.mutationStrength,
      crossoverRate: this.config.crossoverRate, tournamentSize: this.config.tournamentSize, geneCount: this.config.geneCount,
      doneReasonStats:countAgentDoneReasons(this.agents) };
  }
  getFollowTarget(): Vector2 | null { return this.leader()?.car.state.position ?? null; }
  getRuntimeTelemetry(){return createRuntimeTelemetry(this.agents,this.config.stuckStepLimit,this.terminationTracker.totals);}
  getBestGenomeText(): string { let genome = this.bestGenome, score = this.bestEverScore; for (const a of this.agents) if (a.score > score) { score = a.score; genome = a.genome; } return genome ? `best score: ${score.toFixed(2)}\n\n${genome.toText()}` : 'No evaluated genome is available yet.'; }
  serialize(): SerializedGeneticFamily {
    let genome = this.bestGenome, score = this.bestEverScore; for (const a of this.agents) if (a.score > score) { score = a.score; genome = a.genome; }
    return { type: 'genetic-family', version: 1, generation: this.generation, bestScore: Number.isFinite(score) ? score : 0,
      genomes: this.agents.map(a => a.genome.serialize()), bestGenome: genome?.serialize(), config: { ...this.config, reward: { ...this.config.reward } } };
  }
  deserialize(data: SerializedGeneticFamily, track: Track): void {
    if (data.type !== 'genetic-family' || data.version !== 1) throw new Error('Unsupported genetic-family save.');
    this.config = createConfig(data.config); const genomes = data.genomes.map(GeneticGenome.deserialize);
    this.bestGenome = data.bestGenome ? GeneticGenome.deserialize(data.bestGenome) : null; this.bestEverScore = data.bestScore;
    this.generation = Math.max(0, Math.floor(data.generation)); this.running = false;this.terminationTracker.resetTrack();
    if (genomes.length) { this.config.agentCount = genomes.length; this.prepare(track, genomes); } else this.agents = [];
  }
  private evolve(track: Track): void { this.terminationTracker.completeEpisode(this.agents,this.config.stuckStepLimit);const pop = this.population(); this.capture(pop); this.begin(track, createNextGeneticGeneration(pop, this.config)); }
  private population(): ScoredGenome[] { return this.agents.map(a => ({ genome: a.genome, score: a.score })); }
  private capture(pop: ScoredGenome[]): void { for (const item of pop) if (item.score > this.bestEverScore) { this.bestEverScore = item.score; this.bestGenome = item.genome.clone(); } }
  private begin(track: Track, genomes: GeneticGenome[]): void { this.generation += 1; this.prepare(track, genomes); }
  private prepare(track: Track, genomes: GeneticGenome[]): void { this.agents = genomes.map((g, i) => new GeneticAgent(i, g, track)); for (const a of this.agents) a.reset(track, this.config); }
  private leader(): GeneticAgent | undefined { let leader: GeneticAgent | undefined; for (const a of this.agents) if (a.active && (!leader || a.score > leader.score)) leader = a; return leader; }
}

function createConfig(overrides: Overrides): GeneticConfig { return { ...DEFAULT_GENETIC_CONFIG, ...overrides, elimination:mergeEliminationConfig(DEFAULT_AGENT_ELIMINATION_CONFIG,overrides.elimination), reward: { ...DEFAULT_REWARD_CONFIG, ...overrides.reward } }; }
