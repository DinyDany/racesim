import { GeneticGenome } from './GeneticGenome';
import type { GeneticConfig } from './GeneticTypes';

export type ScoredGenome = { genome: GeneticGenome; score: number };

export function createNextGeneticGeneration(
  population: ScoredGenome[], config: GeneticConfig,
): GeneticGenome[] {
  if (population.length === 0) return createRandomGeneticPopulation(config);
  const ranked = [...population].sort((a, b) => b.score - a.score);
  const eliteCount = Math.min(config.eliteCount, config.agentCount, ranked.length);
  const randomCount = Math.min(config.randomNewCount, config.agentCount - eliteCount);
  const target = config.agentCount - randomCount;
  const genomes = ranked.slice(0, eliteCount).map(({ genome }) => genome.clone());
  while (genomes.length < target) {
    const first = tournamentSelect(ranked, config.tournamentSize).genome;
    const second = tournamentSelect(ranked, config.tournamentSize).genome;
    const child = Math.random() < config.crossoverRate ? first.crossover(second) : first.clone();
    genomes.push(child.mutate(config));
  }
  while (genomes.length < config.agentCount) genomes.push(GeneticGenome.createRandom(config.geneCount));
  return genomes;
}

export function createRandomGeneticPopulation(config: GeneticConfig): GeneticGenome[] {
  return Array.from({ length: config.agentCount }, () => GeneticGenome.createRandom(config.geneCount));
}

function tournamentSelect(population: ScoredGenome[], tournamentSize: number): ScoredGenome {
  let winner = population[Math.floor(Math.random() * population.length)];
  for (let index = 1; index < tournamentSize; index += 1) {
    const candidate = population[Math.floor(Math.random() * population.length)];
    if (candidate.score > winner.score) winner = candidate;
  }
  return winner;
}
