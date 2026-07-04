import type { AIFamilyKind } from '../ui/AIFamilyUI';
import type { ChartSeries, FamilyStatsSnapshot, StatsMetric, StatsScope, StatsScopeContext } from './StatsTypes';

export class StatsHistory {
  private snapshots:FamilyStatsSnapshot[]=[];
  constructor(private readonly maxPoints:number){}

  addSnapshot(snapshot:FamilyStatsSnapshot):void{
    this.snapshots.push(snapshot);let familyCount=0;
    for(const item of this.snapshots)if(item.familyKind===snapshot.familyKind)familyCount+=1;
    if(familyCount>this.maxPoints){const oldest=this.snapshots.findIndex(item=>item.familyKind===snapshot.familyKind);if(oldest>=0)this.snapshots.splice(oldest,1);}
  }
  getAll():FamilyStatsSnapshot[]{return[...this.snapshots];}
  getSnapshotsForFamily(kind:AIFamilyKind,items:FamilyStatsSnapshot[]=this.snapshots):FamilyStatsSnapshot[]{return items.filter(item=>item.familyKind===kind);}
  getLatest(kind:AIFamilyKind,items:FamilyStatsSnapshot[]=this.snapshots):FamilyStatsSnapshot|undefined{for(let index=items.length-1;index>=0;index-=1)if(items[index].familyKind===kind)return items[index];return undefined;}
  getSnapshotsByScope(scope:StatsScope,context:StatsScopeContext):FamilyStatsSnapshot[]{
    switch(scope){
      case'currentTrack':return context.trackRunId?this.getCurrentTrackSnapshots(context.trackRunId):[];
      case'allTracks':return this.getAllTracksSnapshots();
    }
  }
  getCurrentTrackSnapshots(trackRunId:string):FamilyStatsSnapshot[]{return this.snapshots.filter(item=>item.trackRunId===trackRunId);}
  getAllTracksSnapshots():FamilyStatsSnapshot[]{return[...this.snapshots];}
  getFamilyTrackBest(kind:AIFamilyKind,trackRunId:string):number{const values=this.snapshots.filter(item=>item.familyKind===kind&&item.trackRunId===trackRunId).map(item=>item.currentTrackBestScore);return values.length?Math.max(...values):0;}
  getFamilyGlobalBest(kind:AIFamilyKind):number{const values=this.snapshots.filter(item=>item.familyKind===kind).map(item=>item.globalBestScore);return values.length?Math.max(...values):0;}
  getSeries(kind:AIFamilyKind,metric:StatsMetric,label:string,color:string,items:FamilyStatsSnapshot[]=this.snapshots):ChartSeries{return{label,color,points:this.getSnapshotsForFamily(kind,items).map(item=>({x:item.timestamp,y:snapshotMetric(item,metric)}))};}
  getNormalizedSeries(kind:AIFamilyKind,items:FamilyStatsSnapshot[]=this.snapshots):ChartSeries{return{label:kind,color:'#fff',points:this.getSnapshotsForFamily(kind,items).map(item=>({x:item.timestamp,y:item.normalizedCurrentBestScore}))};}
  clear():void{this.snapshots=[];}
}

function snapshotMetric(snapshot:FamilyStatsSnapshot,metric:StatsMetric):number{
  return metric==='generalizationScore'?0:Number(snapshot[metric])||0;
}
