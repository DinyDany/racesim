import { DecisionTreeBrain } from './DecisionTreeBrain';
import type { DecisionTreeConfig } from './DecisionTreeTypes';

export type ScoredDecisionTree = { brain: DecisionTreeBrain; score: number };

export function createNextDecisionTreeGeneration(
  population: ScoredDecisionTree[],
  config: DecisionTreeConfig,
): DecisionTreeBrain[] {
  if (population.length === 0) return createRandomDecisionTreePopulation(config);
  const ranked = [...population].sort((first, second) => second.score - first.score);
  const eliteCount = Math.min(config.eliteCount, config.agentCount, ranked.length);
  const randomCount = Math.min(config.randomNewCount, config.agentCount - eliteCount);
  const childTarget = config.agentCount - randomCount;
  const parentPoolSize = Math.max(
    2,
    Math.min(ranked.length, Math.ceil(ranked.length * config.parentPoolRate)),
  );
  const trees = ranked.slice(0, eliteCount).map(({ brain }) => brain.clone());

  while (trees.length < childTarget) {
    const first = ranked[Math.floor(Math.random() * parentPoolSize)].brain;
    const second = ranked[Math.floor(Math.random() * parentPoolSize)].brain;
    const child = Math.random() < config.crossoverRate
      ? first.crossover(second, config)
      : first.clone();
    child.mutate(config);
    trees.push(child);
  }
  while (trees.length < config.agentCount) trees.push(DecisionTreeBrain.random(config));
  return trees;
}

export function createRandomDecisionTreePopulation(config: DecisionTreeConfig): DecisionTreeBrain[] {
  return Array.from({ length: config.agentCount }, () => DecisionTreeBrain.random(config));
}
