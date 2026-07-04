import type { AIRewardConfig } from '../common/AIReward';
import type { AgentEliminationConfig } from '../common/AgentElimination';

export type NEATNodeType = 'input' | 'hidden' | 'output' | 'bias';
export type NEATActivation = 'linear' | 'tanh' | 'sigmoid' | 'relu';

export type NodeGene = { id:number; type:NEATNodeType; activation:NEATActivation };
export type ConnectionGene = { fromNodeId:number; toNodeId:number; weight:number; enabled:boolean; innovation:number };
export type SerializedNEATGenome = { nodes:NodeGene[]; connections:ConnectionGene[] };

export type NEATAgentDoneReason = 'none'|'offTrack'|'stuck'|'tooSlow'|'maxAgentSteps'|'lapComplete'
  |'familyTimeout'|'manualNextGeneration'|'invalidOutput'|'invalidState';
export type NEATGenerationEndReason = 'none' | 'allAgentsDone' | 'familyTimeout' | 'manualNextGeneration';
export type NEATDoneReasonStats = {
  offTrack:number;stuck:number;tooSlow:number;maxAgentSteps:number;lapComplete:number;familyTimeout:number;
  manualNextGeneration:number;invalidOutput:number;invalidState:number;
};

export type NEATConfig = {
  agentCount:number;eliteCount:number;randomNewCount:number;
  weightMutationRate:number;weightMutationStrength:number;weightReplaceRate:number;
  addConnectionRate:number;addNodeRate:number;disableConnectionRate:number;enableConnectionRate:number;
  crossoverRate:number;compatibilityThreshold:number;excessCoeff:number;disjointCoeff:number;weightDiffCoeff:number;
  survivalRate:number;maxSpecies:number;maxNodes:number;maxConnections:number;
  maxStepsPerGeneration:number;maxStepsPerAgent:number;stuckStepLimit:number;decisionInterval:number;
  minProgressImprovement:number;minMovementDistance:number;lowSpeedThreshold:number;trackLengthStepMultiplier:number;
  debugGenerationEndLog:boolean;
  elimination:AgentEliminationConfig;
  throttleThreshold:number;brakeThreshold:number;steeringThreshold:number;reward:AIRewardConfig;
};

export type SerializedNEATInnovationState = {
  nextInnovation:number;nextNodeId:number;connectionInnovations:[string,number][];splitNodes:[number,number][];
};

export type SerializedNEATSpecies = {
  id:number;representative:SerializedNEATGenome;bestScore:number;averageScore:number;adjustedFitnessSum:number;staleness:number;
};

export type SerializedNEATFamily = {
  type:'neat-family';version:1;generation:number;bestScore:number;genomes:SerializedNEATGenome[];
  bestGenome?:SerializedNEATGenome;species?:SerializedNEATSpecies[];
  innovationState:SerializedNEATInnovationState;nextSpeciesId:number;config:NEATConfig;
  lastGenerationEndReason?:NEATGenerationEndReason;lastDoneReasonStats?:NEATDoneReasonStats;
};

export type NEATStats = {
  running:boolean;generation:number;activeAgents:number;totalAgents:number;currentBestScore:number;bestEverScore:number;averageScore:number;
  speciesCount:number;bestSpeciesScore:number;averageSpeciesScore:number;compatibilityThreshold:number;
  bestGenomeNodeCount:number;bestGenomeConnectionCount:number;enabledConnectionCount:number;innovationCounter:number;
  weightMutationRate:number;addNodeRate:number;addConnectionRate:number;crossoverRate:number;eliteCount:number;
  generationStep:number;dynamicMaxSteps:number;lastGenerationEndReason:NEATGenerationEndReason;
  doneReasonStats:NEATDoneReasonStats;stateRevision:number;
};
