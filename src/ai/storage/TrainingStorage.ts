import type { SerializedQLearningFamily } from '../q-learning/QLearningFamily';
import type { SerializedNeuralFamily } from '../neural/NeuralNetworkTypes';
import type { SerializedDQNFamily } from '../dqn/DQNTypes';
import type { SerializedDecisionTreeFamily } from '../decision-tree/DecisionTreeTypes';
import type { SerializedGeneticFamily } from '../genetic/GeneticTypes';
import type { SerializedNEATFamily } from '../neat/NEATTypes';
import type { TrackGenerationSettings } from '../../track/TrackGenerationSettings';

export type SavedTrainingData = {
  version: 1;
  savedAt: string;
  trackSeed?: string | number;
  trackSettings?: TrackGenerationSettings;
  qLearning?: SerializedQLearningFamily;
  neuralNetwork?: SerializedNeuralFamily;
  dqn?: SerializedDQNFamily;
  decisionTree?: SerializedDecisionTreeFamily;
  genetic?: SerializedGeneticFamily;
  neat?: SerializedNEATFamily;
};

export type TrainingStorageStatus = {
  hasSavedData: boolean;
  lastSavedAt: string | null;
  message: string;
  isError: boolean;
  containsQLearning: boolean;
  containsNeuralNetwork: boolean;
  containsDQN: boolean;
  containsDecisionTree: boolean;
  containsGenetic: boolean;
  containsNEAT: boolean;
};

const STORAGE_KEY = 'racelab.training.v1';

export class TrainingStorage {
  static createStatus(): TrainingStorageStatus {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyStatus('No saved training');
      const data = TrainingStorage.parse(raw);
      return {
        hasSavedData: true,
        lastSavedAt: data.savedAt,
        message: 'Saved training available',
        isError: false,
        containsQLearning: Boolean(data.qLearning),
        containsNeuralNetwork: Boolean(data.neuralNetwork),
        containsDQN: Boolean(data.dqn),
        containsDecisionTree: Boolean(data.decisionTree),
        containsGenetic: Boolean(data.genetic),
        containsNEAT: Boolean(data.neat),
      };
    } catch {
      return {
        hasSavedData: true,
        lastSavedAt: null,
        message: 'The local save is corrupted',
        isError: true,
        containsQLearning: false,
        containsNeuralNetwork: false,
        containsDQN: false,
        containsDecisionTree: false,
        containsGenetic: false,
        containsNEAT: false,
      };
    }
  }

  static saveToLocalStorage(data: SavedTrainingData): TrainingStorageStatus {
    TrainingStorage.validate(data);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return {
      hasSavedData: true,
      lastSavedAt: data.savedAt,
      message: 'Training saved',
      isError: false,
      containsQLearning: Boolean(data.qLearning),
      containsNeuralNetwork: Boolean(data.neuralNetwork),
      containsDQN: Boolean(data.dqn),
      containsDecisionTree: Boolean(data.decisionTree),
      containsGenetic: Boolean(data.genetic),
      containsNEAT: Boolean(data.neat),
    };
  }

  static loadFromLocalStorage(): SavedTrainingData {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) throw new Error('No local training data is available.');
    return TrainingStorage.parse(raw);
  }

  static exportToJsonFile(data: SavedTrainingData): void {
    TrainingStorage.validate(data);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `racelab-training-${data.savedAt.replace(/[:.]/g, '-')}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  static async importFromJsonFile(file: File): Promise<SavedTrainingData> {
    return TrainingStorage.parse(await file.text());
  }

  static clearSavedTraining(): TrainingStorageStatus {
    localStorage.removeItem(STORAGE_KEY);
    return emptyStatus('Local save cleared');
  }

  private static parse(raw: string): SavedTrainingData {
    const data: unknown = JSON.parse(raw);
    TrainingStorage.validate(data);
    return data;
  }

  private static validate(data: unknown): asserts data is SavedTrainingData {
    if (
      !data ||
      typeof data !== 'object' ||
      !('version' in data) ||
      data.version !== 1 ||
      !('savedAt' in data) ||
      typeof data.savedAt !== 'string' ||
      Number.isNaN(Date.parse(data.savedAt))
    ) {
      throw new Error('Unsupported or corrupted RaceLab save file.');
    }
    validateFamily(data, 'qLearning', 'q-learning-family', 'qTable');
    validateFamily(data, 'neuralNetwork', 'neural-network-family', 'brains');
    validateFamily(data, 'dqn', 'dqn-family', 'onlineBrain');
    validateFamily(data, 'decisionTree', 'decision-tree-family', 'trees');
    validateFamily(data, 'genetic', 'genetic-family', 'genomes');
    if ('neat' in data && data.neat !== undefined) validateNEAT(data.neat);
  }
}

function validateFamily(
  data: object,
  key: keyof SavedTrainingData,
  expectedType: string,
  requiredField: string,
): void {
  if (!(key in data) || (data as Record<string, unknown>)[key] === undefined) return;
  const value = (data as Record<string, unknown>)[key];
  if (!value || typeof value !== 'object') throw new Error(`The ${key} save data is corrupted.`);
  const family = value as Record<string, unknown>;
  if (family.type !== expectedType || family.version !== 1 || !(requiredField in family)) {
    throw new Error(`Unsupported or corrupted ${key} save data.`);
  }
}

function validateNEAT(value: unknown): void {
  if (!value || typeof value !== 'object') throw new Error('The NEAT save data is corrupted.');
  const data = value as Record<string, unknown>;
  if (data.type !== 'neat-family' || data.version !== 1 || !Array.isArray(data.genomes)) {
    throw new Error('Unsupported NEAT save data.');
  }
  if (!isFiniteNumber(data.generation) || !isFiniteNumber(data.bestScore) || !isFiniteNumber(data.nextSpeciesId)) {
    throw new Error('The NEAT family metadata is corrupted.');
  }
  for (const genome of data.genomes) validateNEATGenome(genome);
  if (data.bestGenome !== undefined) validateNEATGenome(data.bestGenome);
  const innovation = data.innovationState as Record<string, unknown> | undefined;
  if (!innovation || !isFiniteNumber(innovation.nextInnovation) || !isFiniteNumber(innovation.nextNodeId)
    || !isPairArray(innovation.connectionInnovations) || (innovation.splitNodes !== undefined && !isPairArray(innovation.splitNodes))) {
    throw new Error('The NEAT innovation state is corrupted.');
  }
  if (!data.config || typeof data.config !== 'object') throw new Error('The NEAT configuration is missing.');
  if (data.species !== undefined && !Array.isArray(data.species)) throw new Error('The NEAT species data is corrupted.');
  if (data.lastGenerationEndReason !== undefined
    && !['none', 'allAgentsDone', 'familyTimeout', 'manualNextGeneration'].includes(String(data.lastGenerationEndReason))) {
    throw new Error('The NEAT generation end reason is corrupted.');
  }
  if (data.lastDoneReasonStats !== undefined) {
    if (!data.lastDoneReasonStats || typeof data.lastDoneReasonStats !== 'object'
      || !Object.values(data.lastDoneReasonStats).every(isFiniteNumber)) {
      throw new Error('The NEAT termination statistics are corrupted.');
    }
  }
}

function validateNEATGenome(value: unknown): void {
  if (!value || typeof value !== 'object') throw new Error('A NEAT genome is corrupted.');
  const genome = value as Record<string, unknown>;
  if (!Array.isArray(genome.nodes) || !Array.isArray(genome.connections)) throw new Error('A NEAT genome is incomplete.');
  for (const value of genome.nodes) {
    const node = value as Record<string, unknown>;
    if (!node || !isFiniteNumber(node.id) || !['input', 'hidden', 'output', 'bias'].includes(String(node.type))
      || !['linear', 'tanh', 'sigmoid', 'relu'].includes(String(node.activation))) throw new Error('A NEAT node gene is corrupted.');
  }
  for (const value of genome.connections) {
    const connection = value as Record<string, unknown>;
    if (!connection || !isFiniteNumber(connection.fromNodeId) || !isFiniteNumber(connection.toNodeId)
      || !isFiniteNumber(connection.weight) || typeof connection.enabled !== 'boolean' || !isFiniteNumber(connection.innovation)) {
      throw new Error('A NEAT connection gene is corrupted.');
    }
  }
}

function isFiniteNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }
function isPairArray(value: unknown): boolean {
  return Array.isArray(value) && value.every(item => Array.isArray(item) && item.length === 2
    && (typeof item[0] === 'string' || isFiniteNumber(item[0])) && isFiniteNumber(item[1]));
}

function emptyStatus(message: string): TrainingStorageStatus {
  return {
    hasSavedData: false,
    lastSavedAt: null,
    message,
    isError: false,
    containsQLearning: false,
    containsNeuralNetwork: false,
    containsDQN: false,
    containsDecisionTree: false,
    containsGenetic: false,
    containsNEAT: false,
  };
}
