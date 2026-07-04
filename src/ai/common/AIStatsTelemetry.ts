import type { FamilyRuntimeTelemetry, TerminationStats } from '../../stats/StatsTypes';

type TelemetryAgent={active:boolean;bestProgress:number;stuckSteps:number;lapCompleted?:boolean;doneReason?:string;score:number;car:{state:{crashed:boolean;speed:number;position:{x:number;y:number}}}};
export function createRuntimeTelemetry(agents:TelemetryAgent[],stuckLimit:number,currentTrackTerminationTotal:TerminationStats=emptyTerminationStats()):FamilyRuntimeTelemetry{
  if(!agents.length)return{bestProgress:0,averageProgress:0,currentEpisodeTermination:emptyTerminationStats(),currentTrackTerminationTotal:{...currentTrackTerminationTotal},averageSpeed:0,bestSpeed:0,crashPoints:[]};
  let progress=0,bestProgress=0,speed=0,bestSpeed=0;
  const currentEpisodeTermination=terminationStatsFromAgents(agents,stuckLimit);
  const crashPoints:FamilyRuntimeTelemetry['crashPoints']=[];
  agents.forEach((agent,agentIndex)=>{const value=Math.max(0,agent.bestProgress);progress+=value;bestProgress=Math.max(bestProgress,value);const velocity=Math.abs(agent.car.state.speed);speed+=velocity;bestSpeed=Math.max(bestSpeed,velocity);if(!agent.active&&(agent.doneReason==='offTrack'||(!agent.doneReason&&agent.car.state.crashed)))crashPoints.push({agentIndex,x:agent.car.state.position.x,y:agent.car.state.position.y,progress:value,score:agent.score});});
  return{bestProgress,averageProgress:progress/agents.length,currentEpisodeTermination,currentTrackTerminationTotal:{...currentTrackTerminationTotal},averageSpeed:speed/agents.length,bestSpeed,crashPoints};
}

export class FamilyTerminationTracker{
  private trackTotals=emptyTerminationStats();
  completeEpisode(agents:TelemetryAgent[],stuckLimit:number):void{addTerminationStats(this.trackTotals,terminationStatsFromAgents(agents,stuckLimit));}
  resetTrack():void{this.trackTotals=emptyTerminationStats();}
  get totals():TerminationStats{return{...this.trackTotals};}
}

export function emptyTerminationStats():TerminationStats{return{offTrack:0,stuck:0,tooSlow:0,lapComplete:0,maxSteps:0,invalidState:0,invalidOutput:0};}
function addTerminationStats(target:TerminationStats,value:TerminationStats):void{for(const key of Object.keys(target)as Array<keyof TerminationStats>)target[key]+=value[key];}
function terminationStatsFromAgents(agents:TelemetryAgent[],stuckLimit:number):TerminationStats{
  const result=emptyTerminationStats();
  for(const agent of agents){if(agent.active)continue;const reason=agent.doneReason;
    if(reason==='offTrack'||(!reason&&agent.car.state.crashed))result.offTrack+=1;
    else if(reason==='lapComplete'||(!reason&&(agent.lapCompleted||agent.bestProgress>.8)))result.lapComplete+=1;
    else if(reason==='tooSlow')result.tooSlow+=1;
    else if(reason==='stuck'||(!reason&&agent.stuckSteps>=stuckLimit))result.stuck+=1;
    else if(reason==='maxSteps'||reason==='maxAgentSteps')result.maxSteps+=1;
    else if(reason==='invalidState')result.invalidState+=1;
    else if(reason==='invalidOutput')result.invalidOutput+=1;
  }
  return result;
}
