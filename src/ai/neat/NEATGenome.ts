import { clamp } from '../../math/geometry';
import { NEATInnovation } from './NEATInnovation';
import type { ConnectionGene, NEATActivation, NEATConfig, NodeGene, SerializedNEATGenome } from './NEATTypes';

const INPUT_COUNT=8;
const BIAS_ID=8;
const OUTPUT_IDS=[9,10,11] as const;
const FEATURE_NAMES=['leftSensor','leftFrontSensor','frontSensor','rightFrontSensor','rightSensor','speed','trackAngle','progressDirection'];
const OUTPUT_NAMES=['throttle','brake','steering'];

export class NEATGenome {
  private topologyCache?:number[];

  constructor(readonly nodes:NodeGene[],readonly connections:ConnectionGene[]){}

  static createInitialGenome(innovation:NEATInnovation):NEATGenome{
    const nodes:NodeGene[]=[];
    for(let id=0;id<INPUT_COUNT;id+=1)nodes.push({id,type:'input',activation:'linear'});
    nodes.push({id:BIAS_ID,type:'bias',activation:'linear'});
    for(const id of OUTPUT_IDS)nodes.push({id,type:'output',activation:'tanh'});
    const connections:ConnectionGene[]=[];
    for(let from=0;from<=BIAS_ID;from+=1)for(const to of OUTPUT_IDS)connections.push({fromNodeId:from,toNodeId:to,weight:randomWeight(),enabled:true,innovation:innovation.connection(from,to)});
    return new NEATGenome(nodes,connections);
  }

  clone():NEATGenome{return new NEATGenome(this.nodes.map(node=>({...node})),this.connections.map(connection=>({...connection})));}

  evaluate(inputVector:number[]):number[]{
    const values=new Map<number,number>();
    for(let index=0;index<INPUT_COUNT;index+=1)values.set(index,clamp(inputVector[index]??0,-1,1));
    values.set(BIAS_ID,1);
    const incoming=new Map<number,ConnectionGene[]>();
    for(const connection of this.connections)if(connection.enabled){const list=incoming.get(connection.toNodeId)??[];list.push(connection);incoming.set(connection.toNodeId,list);}
    for(const id of this.topologicalOrder()){
      const node=this.nodes.find(item=>item.id===id);if(!node||node.type==='input'||node.type==='bias')continue;
      let sum=0;for(const connection of incoming.get(id)??[])sum+=(values.get(connection.fromNodeId)??0)*connection.weight;
      values.set(id,activate(sum,node.activation));
    }
    return OUTPUT_IDS.map(id=>clamp(values.get(id)??0,-1,1));
  }

  mutate(config:NEATConfig,innovation:NEATInnovation):void{
    this.mutateWeights(config);
    if(Math.random()<config.addConnectionRate)this.addConnectionMutation(config,innovation);
    if(Math.random()<config.addNodeRate)this.addNodeMutation(config,innovation);
    if(Math.random()<config.disableConnectionRate)this.enableDisableConnectionMutation(false);
    if(Math.random()<config.enableConnectionRate)this.enableDisableConnectionMutation(true);
  }

  mutateWeights(config:NEATConfig):void{
    for(const connection of this.connections)if(Math.random()<config.weightMutationRate){
      connection.weight=Math.random()<config.weightReplaceRate?randomWeight():clamp(connection.weight+(Math.random()*2-1)*config.weightMutationStrength,-5,5);
    }
  }

  addConnectionMutation(config:NEATConfig,innovation:NEATInnovation):boolean{
    if(this.connections.length>=config.maxConnections)return false;
    const fromCandidates=this.nodes.filter(node=>node.type!=='output');
    const toCandidates=this.nodes.filter(node=>node.type==='hidden'||node.type==='output');
    for(let attempt=0;attempt<40;attempt+=1){
      const from=pick(fromCandidates),to=pick(toCandidates);if(!from||!to||from.id===to.id)continue;
      if(this.connections.some(connection=>connection.fromNodeId===from.id&&connection.toNodeId===to.id))continue;
      if(this.wouldCreateCycle(from.id,to.id))continue;
      this.connections.push({fromNodeId:from.id,toNodeId:to.id,weight:randomWeight(),enabled:true,innovation:innovation.connection(from.id,to.id)});
      this.invalidateTopology();return true;
    }
    return false;
  }

  addNodeMutation(config:NEATConfig,innovation:NEATInnovation):boolean{
    if(this.nodes.length>=config.maxNodes||this.connections.length+2>config.maxConnections)return false;
    const candidates=this.connections.filter(connection=>connection.enabled);const connection=pick(candidates);if(!connection)return false;
    connection.enabled=false;
    const nodeId=innovation.nodeForSplit(connection.innovation);
    if(!this.nodes.some(node=>node.id===nodeId))this.nodes.push({id:nodeId,type:'hidden',activation:'tanh'});
    this.addOrEnableConnection(connection.fromNodeId,nodeId,1,innovation);
    this.addOrEnableConnection(nodeId,connection.toNodeId,connection.weight,innovation);
    this.invalidateTopology();return true;
  }

  enableDisableConnectionMutation(enable:boolean):boolean{
    const candidates=this.connections.filter(connection=>connection.enabled!==enable);shuffle(candidates);
    for(const connection of candidates){
      if(enable&&this.wouldCreateCycle(connection.fromNodeId,connection.toNodeId))continue;
      connection.enabled=enable;this.invalidateTopology();return true;
    }
    return false;
  }

  crossover(other:NEATGenome,fitnessA:number,fitnessB:number):NEATGenome{
    const equal=Math.abs(fitnessA-fitnessB)<1e-9;const fitter=fitnessA>=fitnessB?this:other;
    const a=new Map(this.connections.map(gene=>[gene.innovation,gene]));const b=new Map(other.connections.map(gene=>[gene.innovation,gene]));
    const innovations=[...new Set([...a.keys(),...b.keys()])].sort((x,y)=>x-y);const inherited:ConnectionGene[]=[];
    for(const innovation of innovations){const geneA=a.get(innovation),geneB=b.get(innovation);let chosen:ConnectionGene|undefined;
      if(geneA&&geneB){chosen=Math.random()<.5?geneA:geneB;chosen={...chosen,enabled:geneA.enabled&&geneB.enabled?true:Math.random()>=.75};}
      else if(equal){if(Math.random()<.5)chosen={...(geneA??geneB)!};}
      else {const fitterGene=new Map(fitter.connections.map(gene=>[gene.innovation,gene])).get(innovation);if(fitterGene)chosen={...fitterGene};}
      if(chosen)inherited.push(chosen);
    }
    const nodeSources=new Map<number,NodeGene>();for(const node of [...this.nodes,...other.nodes])nodeSources.set(node.id,node);
    const required=new Set<number>([...Array(INPUT_COUNT).keys(),BIAS_ID,...OUTPUT_IDS]);for(const gene of inherited){required.add(gene.fromNodeId);required.add(gene.toNodeId);}
    const nodes=[...required].map(id=>nodeSources.get(id)).filter((node):node is NodeGene=>Boolean(node)).map(node=>({...node}));
    const child=new NEATGenome(nodes,inherited);child.disableCycles();return child;
  }

  compatibilityDistance(other:NEATGenome,config:NEATConfig):number{
    const a=new Map(this.connections.map(gene=>[gene.innovation,gene]));const b=new Map(other.connections.map(gene=>[gene.innovation,gene]));
    const maxA=Math.max(-1,...a.keys()),maxB=Math.max(-1,...b.keys());let excess=0,disjoint=0,matching=0,weightDifference=0;
    for(const innovation of new Set([...a.keys(),...b.keys()])){const geneA=a.get(innovation),geneB=b.get(innovation);if(geneA&&geneB){matching+=1;weightDifference+=Math.abs(geneA.weight-geneB.weight);}else if((geneA&&innovation>maxB)||(geneB&&innovation>maxA))excess+=1;else disjoint+=1;}
    const normalizer=Math.max(1,this.connections.length,other.connections.length);
    return config.excessCoeff*excess/normalizer+config.disjointCoeff*disjoint/normalizer+config.weightDiffCoeff*(matching?weightDifference/matching:0);
  }

  serialize():SerializedNEATGenome{return{nodes:this.nodes.map(node=>({...node})),connections:this.connections.map(connection=>({...connection}))};}
  static deserialize(data:SerializedNEATGenome):NEATGenome{return new NEATGenome(data.nodes.map(node=>({...node})),data.connections.map(connection=>({...connection})));}
  getNodeCount():number{return this.nodes.length;}
  getConnectionCount():number{return this.connections.length;}
  getEnabledConnectionCount():number{return this.connections.filter(connection=>connection.enabled).length;}

  toText():string{
    const nodeLines=[...this.nodes].sort((a,b)=>a.id-b.id).map(node=>`${node.type} ${node.id} ${nodeName(node)} activation=${node.activation}`);
    const connectionLines=[...this.connections].sort((a,b)=>a.innovation-b.innovation).map(connection=>`${connection.fromNodeId} -> ${connection.toNodeId} weight=${connection.weight.toFixed(4)} enabled=${connection.enabled} innovation=${connection.innovation}`);
    return`Nodes:\n${nodeLines.join('\n')}\n\nConnections:\n${connectionLines.join('\n')}`;
  }

  private addOrEnableConnection(from:number,to:number,weight:number,innovation:NEATInnovation):void{
    const existing=this.connections.find(connection=>connection.fromNodeId===from&&connection.toNodeId===to);
    if(existing){existing.enabled=true;existing.weight=weight;return;}
    this.connections.push({fromNodeId:from,toNodeId:to,weight,enabled:true,innovation:innovation.connection(from,to)});
  }

  private topologicalOrder():number[]{
    if(this.topologyCache)return this.topologyCache;
    const indegree=new Map(this.nodes.map(node=>[node.id,0]));const outgoing=new Map<number,number[]>();
    for(const connection of this.connections)if(connection.enabled){indegree.set(connection.toNodeId,(indegree.get(connection.toNodeId)??0)+1);const list=outgoing.get(connection.fromNodeId)??[];list.push(connection.toNodeId);outgoing.set(connection.fromNodeId,list);}
    const queue=this.nodes.filter(node=>(indegree.get(node.id)??0)===0).map(node=>node.id);const order:number[]=[];
    while(queue.length){const id=queue.shift()!;order.push(id);for(const target of outgoing.get(id)??[]){const next=(indegree.get(target)??1)-1;indegree.set(target,next);if(next===0)queue.push(target);}}
    this.topologyCache=order.length===this.nodes.length?order:this.nodes.map(node=>node.id);return this.topologyCache;
  }

  private wouldCreateCycle(from:number,to:number):boolean{
    if(from===to)return true;const stack=[to],visited=new Set<number>();
    while(stack.length){const current=stack.pop()!;if(current===from)return true;if(visited.has(current))continue;visited.add(current);
      for(const connection of this.connections)if(connection.enabled&&connection.fromNodeId===current)stack.push(connection.toNodeId);}
    return false;
  }

  private disableCycles():void{
    const enabled=this.connections.filter(connection=>connection.enabled);for(const connection of enabled){connection.enabled=false;if(!this.wouldCreateCycle(connection.fromNodeId,connection.toNodeId))connection.enabled=true;}
    this.invalidateTopology();
  }

  private invalidateTopology():void{this.topologyCache=undefined;}
}

function activate(value:number,activation:NEATActivation):number{switch(activation){case'linear':return value;case'tanh':return Math.tanh(value);case'sigmoid':return 2/(1+Math.exp(-value))-1;case'relu':return Math.max(0,value);}}
function randomWeight():number{return Math.random()*2-1;}
function pick<T>(items:T[]):T|undefined{return items[Math.floor(Math.random()*items.length)];}
function shuffle<T>(items:T[]):void{for(let index=items.length-1;index>0;index-=1){const swap=Math.floor(Math.random()*(index+1));[items[index],items[swap]]=[items[swap],items[index]];}}
function nodeName(node:NodeGene):string{if(node.type==='input')return FEATURE_NAMES[node.id]??'';if(node.type==='output')return OUTPUT_NAMES[node.id-OUTPUT_IDS[0]]??'';return node.type==='bias'?'bias':'tanh';}
