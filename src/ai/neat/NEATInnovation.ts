import type { SerializedNEATInnovationState } from './NEATTypes';

export class NEATInnovation {
  private nextInnovation:number;
  private nextNodeId:number;
  private readonly connectionInnovations=new Map<string,number>();
  private readonly splitNodes=new Map<number,number>();

  constructor(nextNodeId=12,nextInnovation=0){this.nextNodeId=nextNodeId;this.nextInnovation=nextInnovation;}

  connection(fromNodeId:number,toNodeId:number):number{
    const key=`${fromNodeId}->${toNodeId}`;const existing=this.connectionInnovations.get(key);if(existing!==undefined)return existing;
    const innovation=this.nextInnovation++;this.connectionInnovations.set(key,innovation);return innovation;
  }

  nodeForSplit(connectionInnovation:number):number{
    const existing=this.splitNodes.get(connectionInnovation);if(existing!==undefined)return existing;
    const id=this.nextNodeId++;this.splitNodes.set(connectionInnovation,id);return id;
  }

  get innovationCount():number{return this.nextInnovation;}

  serialize():SerializedNEATInnovationState{return{nextInnovation:this.nextInnovation,nextNodeId:this.nextNodeId,connectionInnovations:[...this.connectionInnovations],splitNodes:[...this.splitNodes]};}

  static deserialize(data:SerializedNEATInnovationState):NEATInnovation{
    const tracker=new NEATInnovation(data.nextNodeId,data.nextInnovation);
    for(const [key,value] of data.connectionInnovations)tracker.connectionInnovations.set(key,value);
    for(const [key,value] of data.splitNodes??[])tracker.splitNodes.set(key,value);
    return tracker;
  }
}
