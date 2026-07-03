import type {
  NeuralInput,
  NeuralOutput,
  SerializedNeuralNetworkBrain,
} from './NeuralNetworkTypes';

export class NeuralNetworkBrain {
  private readonly weights: number[][][];
  private readonly biases: number[][];

  constructor(
    readonly layerSizes: number[],
    weights?: number[][][],
    biases?: number[][],
  ) {
    NeuralNetworkBrain.validateLayerSizes(layerSizes);
    this.layerSizes = [...layerSizes];
    this.weights = weights ? deepCopyWeights(weights) : this.createRandomWeights();
    this.biases = biases ? biases.map((layer) => [...layer]) : this.createRandomBiases();
    this.validateShape();
  }

  forward(input: NeuralInput): NeuralOutput {
    if (input.length !== this.layerSizes[0]) {
      throw new Error(`The neural network expects ${this.layerSizes[0]} inputs but received ${input.length}.`);
    }

    let activations = [...input];
    for (let layer = 0; layer < this.weights.length; layer += 1) {
      const nextActivations = new Array<number>(this.layerSizes[layer + 1]);
      for (let neuron = 0; neuron < nextActivations.length; neuron += 1) {
        let sum = this.biases[layer][neuron];
        const neuronWeights = this.weights[layer][neuron];
        for (let source = 0; source < activations.length; source += 1) {
          sum += neuronWeights[source] * activations[source];
        }
        nextActivations[neuron] = Math.tanh(sum);
      }
      activations = nextActivations;
    }

    return {
      throttle: activations[0],
      brake: activations[1],
      steering: activations[2],
    };
  }

  clone(): NeuralNetworkBrain {
    return NeuralNetworkBrain.deserialize(this.serialize());
  }

  mutate(rate: number, strength: number): this {
    for (const layer of this.weights) {
      for (const neuron of layer) {
        for (let index = 0; index < neuron.length; index += 1) {
          if (Math.random() < rate) neuron[index] += randomGaussian() * strength;
        }
      }
    }

    for (const layer of this.biases) {
      for (let index = 0; index < layer.length; index += 1) {
        if (Math.random() < rate) layer[index] += randomGaussian() * strength;
      }
    }
    return this;
  }

  crossover(other: NeuralNetworkBrain): NeuralNetworkBrain {
    if (!sameLayerSizes(this.layerSizes, other.layerSizes)) {
      throw new Error('Only neural networks with identical structures can be crossed.');
    }

    const otherData = other.serialize();
    const weights = this.weights.map((layer, layerIndex) =>
      layer.map((neuron, neuronIndex) =>
        neuron.map((value, weightIndex) =>
          Math.random() < 0.5
            ? value
            : otherData.weights[layerIndex][neuronIndex][weightIndex],
        ),
      ),
    );
    const biases = this.biases.map((layer, layerIndex) =>
      layer.map((value, neuronIndex) =>
        Math.random() < 0.5 ? value : otherData.biases[layerIndex][neuronIndex],
      ),
    );
    return new NeuralNetworkBrain(this.layerSizes, weights, biases);
  }

  serialize(): SerializedNeuralNetworkBrain {
    return {
      layerSizes: [...this.layerSizes],
      weights: deepCopyWeights(this.weights),
      biases: this.biases.map((layer) => [...layer]),
    };
  }

  static deserialize(data: SerializedNeuralNetworkBrain): NeuralNetworkBrain {
    if (!data || !Array.isArray(data.layerSizes) || !Array.isArray(data.weights) || !Array.isArray(data.biases)) {
      throw new Error('Invalid neural-network save format.');
    }
    return new NeuralNetworkBrain(data.layerSizes, data.weights, data.biases);
  }

  private createRandomWeights(): number[][][] {
    return this.layerSizes.slice(1).map((size, layerIndex) => {
      const inputSize = this.layerSizes[layerIndex];
      const scale = Math.sqrt(2 / (inputSize + size));
      return Array.from({ length: size }, () =>
        Array.from({ length: inputSize }, () => randomGaussian() * scale),
      );
    });
  }

  private createRandomBiases(): number[][] {
    return this.layerSizes.slice(1).map((size) => Array.from({ length: size }, () => 0));
  }

  private validateShape(): void {
    if (this.weights.length !== this.layerSizes.length - 1 || this.biases.length !== this.weights.length) {
      throw new Error('The neural network has an invalid layer count.');
    }

    for (let layer = 0; layer < this.weights.length; layer += 1) {
      const outputSize = this.layerSizes[layer + 1];
      const inputSize = this.layerSizes[layer];
      if (this.weights[layer].length !== outputSize || this.biases[layer].length !== outputSize) {
        throw new Error('The neural network has invalid neuron dimensions.');
      }
      for (const neuron of this.weights[layer]) {
        if (neuron.length !== inputSize || neuron.some((value) => !Number.isFinite(value))) {
          throw new Error('The neural network has an invalid weight matrix.');
        }
      }
      if (this.biases[layer].some((value) => !Number.isFinite(value))) {
        throw new Error('The neural network has an invalid bias value.');
      }
    }
  }

  private static validateLayerSizes(layerSizes: number[]): void {
    if (
      layerSizes.length < 2 ||
      layerSizes.some((size) => !Number.isInteger(size) || size <= 0) ||
      layerSizes[0] !== 8 ||
      layerSizes.at(-1) !== 3
    ) {
      throw new Error('The network structure requires 8 inputs and 3 outputs.');
    }
  }
}

function deepCopyWeights(weights: number[][][]): number[][][] {
  return weights.map((layer) => layer.map((neuron) => [...neuron]));
}

function sameLayerSizes(first: number[], second: number[]): boolean {
  return first.length === second.length && first.every((size, index) => size === second[index]);
}

function randomGaussian(): number {
  const first = Math.max(Number.EPSILON, Math.random());
  const second = Math.random();
  return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * second);
}
