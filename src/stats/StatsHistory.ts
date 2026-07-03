import type { AIFamilyKind } from '../ui/AIFamilyUI';
import type { ChartSeries, FamilyStatsSnapshot, StatsMetric } from './StatsTypes';

export class StatsHistory {
  private snapshots:FamilyStatsSnapshot[]=[];
  constructor(private readonly maxPoints:number){}
  addSnapshot(snapshot:FamilyStatsSnapshot):void{this.snapshots.push(snapshot);let familyCount=0;for(const item of this.snapshots)if(item.familyKind===snapshot.familyKind)familyCount+=1;if(familyCount>this.maxPoints){const oldest=this.snapshots.findIndex(item=>item.familyKind===snapshot.familyKind);if(oldest>=0)this.snapshots.splice(oldest,1);}}
  getAll():FamilyStatsSnapshot[]{return [...this.snapshots];}
  getSnapshotsForFamily(kind:AIFamilyKind):FamilyStatsSnapshot[]{return this.snapshots.filter(item=>item.familyKind===kind);}
  getLatest(kind:AIFamilyKind):FamilyStatsSnapshot|undefined{for(let index=this.snapshots.length-1;index>=0;index-=1){if(this.snapshots[index].familyKind===kind)return this.snapshots[index];}return undefined;}
  getSeries(kind:AIFamilyKind,metric:StatsMetric,label:string,color:string):ChartSeries{return{label,color,points:this.getSnapshotsForFamily(kind).map(item=>({x:item.timestamp,y:Number(item[metric])||0}))};}
  clear():void{this.snapshots=[];}
}
