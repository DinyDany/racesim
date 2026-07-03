import type { AIFamilyKind, AIFamilySummary } from '../ui/AIFamilyUI';
import { DEFAULT_STATS_CONFIG, type StatsConfig } from './StatsConfig';
import { StatsHistory } from './StatsHistory';
import type { CrashEvent, FamilyRuntimeTelemetry, PerformanceSnapshot, StatsExportData, StatsViewData } from './StatsTypes';

export class StatsCollector {
  readonly history:StatsHistory;
  private performance:PerformanceSnapshot[]=[];
  private crashEvents:CrashEvent[]=[];
  private activeCrashKeys=new Set<string>();
  private lastSample=0;
  private sampleCount=0;
  private viewCache?:Omit<StatsViewData,'families'>;
  constructor(readonly config:StatsConfig=DEFAULT_STATS_CONFIG){this.history=new StatsHistory(config.maxHistoryPoints);}
  collect(now:number,families:AIFamilySummary[],telemetry:Partial<Record<AIFamilyKind,FamilyRuntimeTelemetry>>,trackSeed:string,trackTemplate:string,force=false):boolean{
    if(!this.config.enableStats||(!force&&now-this.lastSample<this.config.sampleEveryMs))return false;this.lastSample=now;
    const currentCrashKeys=new Set<string>();
    for(const family of families){const runtime=telemetry[family.kind]??emptyTelemetry();this.history.addSnapshot({timestamp:Date.now(),trackSeed,trackTemplate,familyKind:family.kind,familyName:family.name,running:family.running,generationOrEpisode:family.generationValue,activeAgents:family.activeAgents,totalAgents:family.totalAgents,currentBestScore:family.currentBestScore,allTimeBestScore:family.bestScore,averageScore:family.averageScore,bestProgress:runtime.bestProgress,averageProgress:runtime.averageProgress,completedLaps:runtime.lapCompleteCount,crashCount:runtime.crashCount,stuckCount:runtime.stuckCount,averageSpeed:runtime.averageSpeed,bestSpeed:runtime.bestSpeed,survivalRate:family.totalAgents?family.activeAgents/family.totalAgents:0,extra:family.statistics?{...family.statistics}:undefined});for(const point of runtime.crashPoints){const key=`${trackSeed}:${family.kind}:${family.generationValue}:${point.agentIndex}`;currentCrashKeys.add(key);if(!this.activeCrashKeys.has(key))this.addCrashEvent({timestamp:Date.now(),trackSeed,familyKind:family.kind,x:point.x,y:point.y,progress:point.progress,score:point.score});}}
    this.activeCrashKeys=currentCrashKeys;
    this.sampleCount+=1;
    this.viewCache=undefined;
    return true;
  }
  recordPerformance(snapshot:PerformanceSnapshot):void{if(!this.config.enablePerformanceStats)return;this.performance.push(snapshot);if(this.performance.length>this.config.maxPerformancePoints)this.performance.shift();}
  getViewData(families:AIFamilySummary[]):StatsViewData{this.viewCache??={snapshots:this.history.getAll(),performance:[...this.performance],crashEvents:[...this.crashEvents],sampleCount:this.sampleCount};return{families,...this.viewCache};}
  exportData(seed:string,template:string):StatsExportData{return{version:1,savedAt:new Date().toISOString(),trackSeed:seed,trackTemplate:template,config:this.config,snapshots:this.history.getAll(),performance:[...this.performance],crashEvents:[...this.crashEvents]};}
  clearCrashEvents():void{this.crashEvents=[];this.viewCache=undefined;}
  getCrashEvents():readonly CrashEvent[]{return this.crashEvents;}
  clear():void{this.history.clear();this.performance=[];this.clearCrashEvents();this.lastSample=0;this.sampleCount=0;this.viewCache=undefined;}
  private addCrashEvent(event:CrashEvent):void{this.crashEvents.push(event);while(this.crashEvents.length>1200)this.crashEvents.shift();}
}
function emptyTelemetry():FamilyRuntimeTelemetry{return{bestProgress:0,averageProgress:0,crashCount:0,stuckCount:0,lapCompleteCount:0,averageSpeed:0,bestSpeed:0,crashPoints:[]};}
