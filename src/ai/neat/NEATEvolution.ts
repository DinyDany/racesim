import { NEATGenome } from './NEATGenome';
import { NEATInnovation } from './NEATInnovation';
import { NEATSpecies, speciatePopulation } from './NEATSpecies';
import type { NEATConfig } from './NEATTypes';

export type ScoredNEATGenome = { genome: NEATGenome; score: number };
export type NEATEvolutionResult = {
  genomes: NEATGenome[];
  species: NEATSpecies[];
  nextSpeciesId: number;
  speciesByGenome: number[];
  adjustedFitness: number[];
};

export function createInitialNEATPopulation(config: NEATConfig, innovation: NEATInnovation): NEATGenome[] {
  return Array.from({ length: config.agentCount }, () => NEATGenome.createInitialGenome(innovation));
}

export function createNextNEATGeneration(
  population: ScoredNEATGenome[],
  previousSpecies: NEATSpecies[],
  nextSpeciesId: number,
  config: NEATConfig,
  innovation: NEATInnovation,
): NEATEvolutionResult {
  if (!population.length) {
    return { genomes: createInitialNEATPopulation(config, innovation), species: [], nextSpeciesId, speciesByGenome: [], adjustedFitness: [] };
  }

  const genomes = population.map(item => item.genome);
  const scores = population.map(item => item.score);
  const result = speciatePopulation(genomes, scores, previousSpecies, nextSpeciesId, config);
  const speciesByGenome = Array(population.length).fill(-1);
  const adjustedFitness = Array(population.length).fill(0);
  for (const species of result.species) {
    species.adjustedFitnessSum = 0;
    for (const index of species.memberIndexes) {
      speciesByGenome[index] = species.id;
      adjustedFitness[index] = scores[index] / species.memberIndexes.length;
      species.adjustedFitnessSum += adjustedFitness[index];
    }
  }

  const ranked = population.map((item, index) => ({ ...item, index })).sort((a, b) => b.score - a.score);
  const eliteCount = Math.min(config.eliteCount, config.agentCount, ranked.length);
  const randomCount = Math.min(config.randomNewCount, config.agentCount - eliteCount);
  const target = config.agentCount - randomCount;
  const next = ranked.slice(0, eliteCount).map(item => item.genome.clone());

  for (const species of [...result.species].sort((a, b) => b.bestScore - a.bestScore)) {
    if (next.length >= target) break;
    const champion = species.memberIndexes.reduce((best, index) => scores[index] > scores[best] ? index : best);
    if (!ranked.slice(0, eliteCount).some(item => item.index === champion)) next.push(genomes[champion].clone());
  }

  while (next.length < target) {
    const species = weightedSpecies(result.species);
    if (!species) break;
    const members = species.memberIndexes
      .map(index => ({ index, score: scores[index] }))
      .sort((a, b) => b.score - a.score);
    const survivors = members.slice(0, Math.max(1, Math.ceil(members.length * config.survivalRate)));
    const first = rouletteMember(survivors, adjustedFitness);
    const second = rouletteMember(survivors, adjustedFitness);
    const child = Math.random() < config.crossoverRate
      ? genomes[first].crossover(genomes[second], scores[first], scores[second])
      : genomes[first].clone();
    child.mutate(config, innovation);
    next.push(child);
  }
  while (next.length < target) next.push(NEATGenome.createInitialGenome(innovation));
  while (next.length < config.agentCount) {
    const genome = NEATGenome.createInitialGenome(innovation);
    genome.mutate(config, innovation);
    next.push(genome);
  }

  return { genomes: next, species: result.species, nextSpeciesId: result.nextSpeciesId, speciesByGenome, adjustedFitness };
}

function weightedSpecies(species: NEATSpecies[]): NEATSpecies | undefined {
  if (!species.length) return undefined;
  const minimum = Math.min(...species.map(item => item.adjustedFitnessSum));
  const weight = (item: NEATSpecies): number => item.adjustedFitnessSum - minimum + 0.0001;
  const total = species.reduce((sum, item) => sum + weight(item), 0);
  let value = Math.random() * total;
  for (const item of species) {
    value -= weight(item);
    if (value <= 0) return item;
  }
  return species[species.length - 1];
}

function rouletteMember(members: { index: number; score: number }[], fitness: number[]): number {
  const minimum = Math.min(...members.map(member => fitness[member.index]));
  const weight = (index: number): number => fitness[index] - minimum + 0.0001;
  const total = members.reduce((sum, member) => sum + weight(member.index), 0);
  let value = Math.random() * total;
  for (const member of members) {
    value -= weight(member.index);
    if (value <= 0) return member.index;
  }
  return members[0].index;
}
