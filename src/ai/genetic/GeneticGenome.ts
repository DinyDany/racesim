import type { GeneticConfig, SerializedGeneticGenome } from './GeneticTypes';

export const GENETIC_GENE_NAMES = [
  'throttle bias', 'brake bias', 'steering bias', 'front danger brake weight',
  'left-front steering weight', 'right-front steering weight', 'left wall avoidance weight',
  'right wall avoidance weight', 'target speed', 'speed control weight',
  'track-angle steering weight', 'progress direction weight', 'center preference weight',
  'aggression', 'caution', 'reverse penalty avoidance',
] as const;

export class GeneticGenome {
  constructor(readonly genes: number[]) {
    if (genes.length < 16 || genes.some((gene) => !Number.isFinite(gene))) {
      throw new Error('A genetic genome requires at least 16 finite genes.');
    }
    this.genes = genes.map(clampGene);
  }

  static createRandom(geneCount = 16): GeneticGenome {
    return new GeneticGenome(Array.from({ length: geneCount }, () => Math.random() * 2 - 1));
  }

  clone(): GeneticGenome {
    return new GeneticGenome([...this.genes]);
  }

  mutate(config: GeneticConfig): this {
    for (let index = 0; index < this.genes.length; index += 1) {
      if (Math.random() < config.mutationRate) {
        this.genes[index] = clampGene(
          this.genes[index] + (Math.random() * 2 - 1) * config.mutationStrength,
        );
      }
      if (Math.random() < config.mutationRate * 0.03) {
        this.genes[index] = Math.random() * 2 - 1;
      }
    }
    return this;
  }

  crossover(other: GeneticGenome): GeneticGenome {
    if (this.genes.length !== other.genes.length) throw new Error('Genome gene counts do not match.');
    return new GeneticGenome(
      this.genes.map((gene, index) => Math.random() < 0.5 ? gene : other.genes[index]),
    );
  }

  toText(): string {
    return this.genes
      .map((gene, index) => `${GENETIC_GENE_NAMES[index] ?? `gene${index}`}: ${gene.toFixed(4)}`)
      .join('\n');
  }

  serialize(): SerializedGeneticGenome {
    return { genes: [...this.genes] };
  }

  static deserialize(data: SerializedGeneticGenome): GeneticGenome {
    if (!data || !Array.isArray(data.genes)) throw new Error('Invalid genetic genome.');
    return new GeneticGenome(data.genes);
  }
}

function clampGene(value: number): number {
  return Math.max(-1, Math.min(1, value));
}
