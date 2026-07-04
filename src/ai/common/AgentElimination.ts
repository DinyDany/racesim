import { wrappedProgressDelta } from './AIProgress';

export type AgentDoneReason = 'none' | 'offTrack' | 'stuck' | 'tooSlow' | 'maxSteps' | 'lapComplete'
  | 'familyTimeout' | 'manualNextGeneration' | 'invalidOutput' | 'invalidState';

export type AgentDoneReasonStats = {
  offTrack:number;stuck:number;tooSlow:number;maxSteps:number;lapComplete:number;
  familyTimeout:number;manualNextGeneration:number;invalidOutput:number;invalidState:number;
};

export type SlowEliminationState = {
  slowCounter:number;verySlowCounter:number;lastSlowCheckStep:number;
  lastSlowCheckProgress:number;lastSlowCheckX:number;lastSlowCheckY:number;
};

export type AgentEliminationConfig = {
  enableTooSlowElimination:boolean;
  slowSpeedThreshold:number;verySlowSpeedThreshold:number;slowProgressMinDelta:number;
  slowGraceSteps:number;slowStepLimit:number;verySlowStepLimit:number;slowCheckInterval:number;
  minDistanceMovedForReset:number;resetSlowCounterOnProgress:boolean;resetSlowCounterOnMeaningfulMovement:boolean;
};

export const DEFAULT_AGENT_ELIMINATION_CONFIG:AgentEliminationConfig={
  enableTooSlowElimination:true,
  slowSpeedThreshold:.35,verySlowSpeedThreshold:.18,slowProgressMinDelta:.00035,
  slowGraceSteps:180,slowStepLimit:420,verySlowStepLimit:240,slowCheckInterval:10,
  minDistanceMovedForReset:12,resetSlowCounterOnProgress:true,resetSlowCounterOnMeaningfulMovement:true,
};

export const PATIENT_AGENT_ELIMINATION_CONFIG:AgentEliminationConfig={
  ...DEFAULT_AGENT_ELIMINATION_CONFIG,slowGraceSteps:220,slowStepLimit:500,
};

export function createSlowEliminationState(progress:number,x:number,y:number):SlowEliminationState{
  return{slowCounter:0,verySlowCounter:0,lastSlowCheckStep:0,lastSlowCheckProgress:progress,lastSlowCheckX:x,lastSlowCheckY:y};
}

export function resetSlowEliminationState(state:SlowEliminationState,progress:number,x:number,y:number):void{
  state.slowCounter=0;state.verySlowCounter=0;state.lastSlowCheckStep=0;
  state.lastSlowCheckProgress=progress;state.lastSlowCheckX=x;state.lastSlowCheckY=y;
}

export function updateSlowElimination(params:{
  state:SlowEliminationState;config:AgentEliminationConfig;stepCount:number;progress:number;x:number;y:number;normalizedSpeed:number;
}):'none'|'tooSlow'{
  const{state,config,stepCount,progress,x,y}=params;
  if(!config.enableTooSlowElimination)return'none';
  if(stepCount<config.slowGraceSteps){
    if(stepCount-state.lastSlowCheckStep>=config.slowCheckInterval){state.lastSlowCheckStep=stepCount;state.lastSlowCheckProgress=progress;state.lastSlowCheckX=x;state.lastSlowCheckY=y;}
    return'none';
  }
  if(stepCount-state.lastSlowCheckStep<config.slowCheckInterval)return'none';
  const elapsed=Math.max(config.slowCheckInterval,stepCount-state.lastSlowCheckStep);
  const progressDelta=wrappedProgressDelta(state.lastSlowCheckProgress,progress);
  const distanceMoved=Math.hypot(x-state.lastSlowCheckX,y-state.lastSlowCheckY);
  const speed=Math.abs(params.normalizedSpeed);
  state.lastSlowCheckStep=stepCount;state.lastSlowCheckProgress=progress;state.lastSlowCheckX=x;state.lastSlowCheckY=y;

  if(progressDelta>config.slowProgressMinDelta){
    if(config.resetSlowCounterOnProgress){state.slowCounter=0;state.verySlowCounter=0;}
    return'none';
  }
  const meaningfulMovement=distanceMoved>=config.minDistanceMovedForReset&&progressDelta>=0;
  if(meaningfulMovement&&config.resetSlowCounterOnMeaningfulMovement){
    state.slowCounter=Math.max(0,state.slowCounter-elapsed);
    state.verySlowCounter=Math.max(0,state.verySlowCounter-elapsed);
  }
  if(speed<config.slowSpeedThreshold){state.slowCounter+=elapsed;}else state.slowCounter=Math.max(0,state.slowCounter-elapsed);
  if(speed<config.verySlowSpeedThreshold){state.verySlowCounter+=elapsed;}else state.verySlowCounter=Math.max(0,state.verySlowCounter-elapsed);
  return state.slowCounter>=config.slowStepLimit||state.verySlowCounter>=config.verySlowStepLimit?'tooSlow':'none';
}

export function emptyAgentDoneReasonStats():AgentDoneReasonStats{
  return{offTrack:0,stuck:0,tooSlow:0,maxSteps:0,lapComplete:0,familyTimeout:0,manualNextGeneration:0,invalidOutput:0,invalidState:0};
}

export function countAgentDoneReasons(agents:ReadonlyArray<{doneReason:AgentDoneReason}>):AgentDoneReasonStats{
  const stats=emptyAgentDoneReasonStats();
  for(const agent of agents){const reason=agent.doneReason;if(reason!=='none')stats[reason]+=1;}
  return stats;
}

export function mergeEliminationConfig(base:AgentEliminationConfig,overrides?:Partial<AgentEliminationConfig>):AgentEliminationConfig{
  return{...base,...overrides};
}
