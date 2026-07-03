import type {
  DQNState,
  DQNTrainingSample,
  SerializedDQNBrain,
} from './DQNTypes';

type ForwardCache = {
  activations: number[][];
  preActivations: number[][];
};

export class DQNBrain {
  private readonly weights: number[][][];
  private readonly biases: number[][];

  constructor(
    readonly layerSizes: number[] = [8, 32, 32, 9],
    weights?: number[][][],
    biases?: number[][],
  ) {
    validateLayerSizes(layerSizes);
    this.layerSizes = [...layerSizes];
    this.weights = weights ? copyWeights(weights) : this.createRandomWeights();
    this.biases = biases ? biases.map((layer) => [...layer]) : this.createBiases();
    this.validateShape();
  }

  predict(state: DQNState): number[] {
    return this.forward(state).activations.at(-1) ?? [];
  }

  trainBatch(batch: DQNTrainingSample[], learningRate: number): number {
    if (batch.length === 0) return 0;
    const weightGradients = this.weights.map((layer) =>
      layer.map((neuron) => neuron.map(() => 0)),
    );
    const biasGradients = this.biases.map((layer) => layer.map(() => 0));
    let loss = 0;

    for (const sample of batch) {
      const cache = this.forward(sample.state);
      const output = cache.activations.at(-1)!;
      const error = output[sample.action] - sample.target;
      loss += error * error;

      let deltas = output.map((_, index) =>
        index === sample.action ? clampGradient(error) : 0,
      );

      for (let layer = this.weights.length - 1; layer >= 0; layer -= 1) {
        const previousActivations = cache.activations[layer];
        for (let neuron = 0; neuron < deltas.length; neuron += 1) {
          biasGradients[layer][neuron] += deltas[neuron];
          for (let source = 0; source < previousActivations.length; source += 1) {
            weightGradients[layer][neuron][source] +=
              deltas[neuron] * previousActivations[source];
          }
        }

        if (layer > 0) {
          const previousDeltas = new Array<number>(this.layerSizes[layer]).fill(0);
          for (let source = 0; source < previousDeltas.length; source += 1) {
            let gradient = 0;
            for (let neuron = 0; neuron < deltas.length; neuron += 1) {
              gradient += this.weights[layer][neuron][source] * deltas[neuron];
            }
            previousDeltas[source] =
              cache.preActivations[layer - 1][source] > 0 ? gradient : 0;
          }
          deltas = previousDeltas;
        }
      }
    }

    const scale = learningRate / batch.length;
    for (let layer = 0; layer < this.weights.length; layer += 1) {
      for (let neuron = 0; neuron < this.weights[layer].length; neuron += 1) {
        this.biases[layer][neuron] -= biasGradients[layer][neuron] * scale;
        for (let source = 0; source < this.weights[layer][neuron].length; source += 1) {
          this.weights[layer][neuron][source] -=
            weightGradients[layer][neuron][source] * scale;
        }
      }
    }

    return loss / batch.length;
  }

  clone(): DQNBrain {
    return DQNBrain.deserialize(this.serialize());
  }

  copyWeightsFrom(other: DQNBrain): void {
    if (!sameSizes(this.layerSizes, other.layerSizes)) {
      throw new Error('DQN network structures do not match.');
    }
    const data = other.serialize();
    for (let layer = 0; layer < this.weights.length; layer += 1) {
      for (let neuron = 0; neuron < this.weights[layer].length; neuron += 1) {
        this.biases[layer][neuron] = data.biases[layer][neuron];
        this.weights[layer][neuron].splice(
          0,
          this.weights[layer][neuron].length,
          ...data.weights[layer][neuron],
        );
      }
    }
  }

  serialize(): SerializedDQNBrain {
    return {
      layerSizes: [...this.layerSizes],
      weights: copyWeights(this.weights),
      biases: this.biases.map((layer) => [...layer]),
    };
  }

  static deserialize(data: SerializedDQNBrain): DQNBrain {
    if (!data || !Array.isArray(data.layerSizes) || !Array.isArray(data.weights) || !Array.isArray(data.biases)) {
      throw new Error('Invalid DQN network save.');
    }
    return new DQNBrain(data.layerSizes, data.weights, data.biases);
  }

  private forward(state: DQNState): ForwardCache {
    if (state.length !== this.layerSizes[0]) {
      throw new Error(`The DQN network expects ${this.layerSizes[0]} inputs.`);
    }
    const activations: number[][] = [[...state]];
    const preActivations: number[][] = [];

    for (let layer = 0; layer < this.weights.length; layer += 1) {
      const previous = activations[layer];
      const sums = this.biases[layer].map((bias, neuron) => {
        let sum = bias;
        for (let source = 0; source < previous.length; source += 1) {
          sum += this.weights[layer][neuron][source] * previous[source];
        }
        return sum;
      });
      preActivations.push(sums);
      const isOutputLayer = layer === this.weights.length - 1;
      activations.push(isOutputLayer ? sums : sums.map((value) => Math.max(0, value)));
    }

    return { activations, preActivations };
  }

  private createRandomWeights(): number[][][] {
    return this.layerSizes.slice(1).map((size, layerIndex) => {
      const inputSize = this.layerSizes[layerIndex];
      const scale = Math.sqrt(2 / inputSize);
      return Array.from({ length: size }, () =>
        Array.from({ length: inputSize }, () => randomGaussian() * scale),
      );
    });
  }

  private createBiases(): number[][] {
    return this.layerSizes.slice(1).map((size) => new Array<number>(size).fill(0));
  }

  private validateShape(): void {
    if (this.weights.length !== this.layerSizes.length - 1 || this.biases.length !== this.weights.length) {
      throw new Error('The DQN network has an invalid layer count.');
    }
    for (let layer = 0; layer < this.weights.length; layer += 1) {
      if (
        this.weights[layer].length !== this.layerSizes[layer + 1] ||
        this.biases[layer].length !== this.layerSizes[layer + 1]
      ) {
        throw new Error('The DQN network has invalid neuron dimensions.');
      }
      for (const neuron of this.weights[layer]) {
        if (neuron.length !== this.layerSizes[layer] || neuron.some((value) => !Number.isFinite(value))) {
          throw new Error('The DQN weight matrix is invalid.');
        }
      }
    }
  }
}

function validateLayerSizes(sizes: number[]): void {
  if (sizes.length < 2 || sizes[0] !== 8 || sizes.at(-1) !== 9 || sizes.some((size) => size <= 0)) {
    throw new Error('The DQN network requires 8 inputs and 9 outputs.');
  }
}

function copyWeights(weights: number[][][]): number[][][] {
  return weights.map((layer) => layer.map((neuron) => [...neuron]));
}

function sameSizes(first: number[], second: number[]): boolean {
  return first.length === second.length && first.every((size, index) => size === second[index]);
}

function clampGradient(value: number): number {
  return Math.max(-10, Math.min(10, value));
}

function randomGaussian(): number {
  const first = Math.max(Number.EPSILON, Math.random());
  return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * Math.random());
}
