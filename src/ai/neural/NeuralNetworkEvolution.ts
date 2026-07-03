import { NeuralNetworkBrain } from './NeuralNetworkBrain';
import type { NeuralNetworkConfig } from './NeuralNetworkTypes';

export type ScoredBrain = {
  brain: NeuralNetworkBrain;
  score: number;
};

export function createNextGeneration(
  population: ScoredBrain[],
  config: NeuralNetworkConfig,
): NeuralNetworkBrain[] {
  if (population.length === 0) return createRandomPopulation(config);

  const ranked = [...population].sort((first, second) => second.score - first.score);
  const eliteCount = Math.min(config.eliteCount, config.agentCount, ranked.length);
  const randomCount = Math.min(config.randomNewCount, config.agentCount - eliteCount);
  const childTarget = config.agentCount - randomCount;
  const parentPoolSize = Math.max(
    2,
    Math.min(ranked.length, Math.ceil(ranked.length * config.parentPoolRate)),
  );
  const brains = ranked.slice(0, eliteCount).map(({ brain }) => brain.clone());

  while (brains.length < childTarget) {
    const firstParent = ranked[Math.floor(Math.random() * parentPoolSize)].brain;
    const secondParent = ranked[Math.floor(Math.random() * parentPoolSize)].brain;
    const child =
      Math.random() < config.crossoverRate
        ? firstParent.crossover(secondParent)
        : firstParent.clone();
    child.mutate(config.mutationRate, config.mutationStrength);
    brains.push(child);
  }

  while (brains.length < config.agentCount) {
    brains.push(new NeuralNetworkBrain(config.layerSizes));
  }

  return brains;
}

export function createRandomPopulation(config: NeuralNetworkConfig): NeuralNetworkBrain[] {
  return Array.from(
    { length: config.agentCount },
    () => new NeuralNetworkBrain(config.layerSizes),
  );
}
