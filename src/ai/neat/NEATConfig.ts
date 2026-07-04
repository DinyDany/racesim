import { DEFAULT_REWARD_CONFIG } from '../common/AIReward';
import type { NEATConfig } from './NEATTypes';
import { PATIENT_AGENT_ELIMINATION_CONFIG } from '../common/AgentElimination';

export const DEFAULT_NEAT_CONFIG:NEATConfig={
  agentCount:100,eliteCount:6,randomNewCount:6,
  weightMutationRate:.8,weightMutationStrength:.4,weightReplaceRate:.08,
  addConnectionRate:.08,addNodeRate:.04,disableConnectionRate:.01,enableConnectionRate:.02,
  crossoverRate:.75,compatibilityThreshold:3,excessCoeff:1,disjointCoeff:1,weightDiffCoeff:.4,
  survivalRate:.35,maxSpecies:20,maxNodes:80,maxConnections:300,
  maxStepsPerGeneration:6000,maxStepsPerAgent:6000,stuckStepLimit:500,decisionInterval:6,
  minProgressImprovement:.0005,minMovementDistance:8,lowSpeedThreshold:.25,trackLengthStepMultiplier:.75,
  debugGenerationEndLog:false,
  elimination:PATIENT_AGENT_ELIMINATION_CONFIG,
  throttleThreshold:.3,brakeThreshold:.3,steeringThreshold:.25,reward:DEFAULT_REWARD_CONFIG,
};
