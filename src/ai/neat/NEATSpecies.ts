import { NEATGenome } from './NEATGenome';
import type { NEATConfig, SerializedNEATSpecies } from './NEATTypes';

export class NEATSpecies {
  memberIndexes: number[] = [];

  constructor(
    readonly id: number,
    public representative: NEATGenome,
    public bestScore = Number.NEGATIVE_INFINITY,
    public averageScore = 0,
    public adjustedFitnessSum = 0,
    public staleness = 0,
  ) {}

  serialize(): SerializedNEATSpecies {
    return {
      id: this.id,
      representative: this.representative.serialize(),
      bestScore: Number.isFinite(this.bestScore) ? this.bestScore : 0,
      averageScore: this.averageScore,
      adjustedFitnessSum: this.adjustedFitnessSum,
      staleness: this.staleness,
    };
  }

  static deserialize(data: SerializedNEATSpecies): NEATSpecies {
    return new NEATSpecies(
      data.id,
      NEATGenome.deserialize(data.representative),
      data.bestScore,
      data.averageScore,
      data.adjustedFitnessSum,
      data.staleness,
    );
  }
}

export function speciatePopulation(
  genomes: NEATGenome[],
  scores: number[],
  previous: NEATSpecies[],
  nextSpeciesId: number,
  config: NEATConfig,
): { species: NEATSpecies[]; nextSpeciesId: number } {
  const species = previous.map(item => new NEATSpecies(
    item.id,
    item.representative.clone(),
    item.bestScore,
    item.averageScore,
    0,
    item.staleness,
  ));

  genomes.forEach((genome, genomeIndex) => {
    let match = species
      .map(item => ({ item, distance: genome.compatibilityDistance(item.representative, config) }))
      .filter(candidate => candidate.distance < config.compatibilityThreshold)
      .sort((a, b) => a.distance - b.distance)[0]?.item;

    if (!match && species.length < config.maxSpecies) {
      match = new NEATSpecies(nextSpeciesId, genome.clone());
      nextSpeciesId += 1;
      species.push(match);
    }
    if (!match && species.length) {
      match = species.reduce((best, item) =>
        genome.compatibilityDistance(item.representative, config) < genome.compatibilityDistance(best.representative, config) ? item : best,
      );
    }
    match?.memberIndexes.push(genomeIndex);
  });

  const populated = species.filter(item => item.memberIndexes.length > 0);
  for (const item of populated) {
    const memberScores = item.memberIndexes.map(index => scores[index] ?? 0);
    const currentBest = Math.max(...memberScores);
    item.averageScore = memberScores.reduce((sum, score) => sum + score, 0) / memberScores.length;
    item.staleness = currentBest > item.bestScore ? 0 : item.staleness + 1;
    item.bestScore = Math.max(item.bestScore, currentBest);
    const representativeIndex = item.memberIndexes.reduce((bestIndex, index) =>
      (scores[index] ?? 0) > (scores[bestIndex] ?? 0) ? index : bestIndex,
    );
    item.representative = genomes[representativeIndex].clone();
  }
  return { species: populated, nextSpeciesId };
}
