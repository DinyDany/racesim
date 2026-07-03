import type { FamilyRuntimeTelemetry } from '../../stats/StatsTypes';

type TelemetryAgent={active:boolean;bestProgress:number;stuckSteps:number;lapCompleted?:boolean;score:number;car:{state:{crashed:boolean;speed:number;position:{x:number;y:number}}}};
export function createRuntimeTelemetry(agents:TelemetryAgent[],stuckLimit:number):FamilyRuntimeTelemetry{
  if(!agents.length)return{bestProgress:0,averageProgress:0,crashCount:0,stuckCount:0,lapCompleteCount:0,averageSpeed:0,bestSpeed:0,crashPoints:[]};
  let crashes=0,stuck=0,laps=0,progress=0,bestProgress=0,speed=0,bestSpeed=0;
  const crashPoints:FamilyRuntimeTelemetry['crashPoints']=[];
  agents.forEach((agent,agentIndex)=>{const value=Math.max(0,agent.bestProgress);progress+=value;bestProgress=Math.max(bestProgress,value);const velocity=Math.abs(agent.car.state.speed);speed+=velocity;bestSpeed=Math.max(bestSpeed,velocity);if(!agent.active&&agent.car.state.crashed){crashes+=1;crashPoints.push({agentIndex,x:agent.car.state.position.x,y:agent.car.state.position.y,progress:value,score:agent.score});}else if(!agent.active&&(agent.lapCompleted||value>.8))laps+=1;else if(!agent.active&&agent.stuckSteps>=stuckLimit)stuck+=1;});
  return{bestProgress,averageProgress:progress/agents.length,crashCount:crashes,stuckCount:stuck,lapCompleteCount:laps,averageSpeed:speed/agents.length,bestSpeed,crashPoints};
}
