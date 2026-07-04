import type { AIFamilyKind,AIFamilySummary } from '../ui/AIFamilyUI';
import { DEFAULT_STATS_CONFIG,type StatsConfig } from './StatsConfig';
import { StatsHistory } from './StatsHistory';
import type { CrashEvent,FamilyRuntimeTelemetry,FamilyStatsSnapshot,PerformanceSnapshot,StatsExportData,StatsViewData,TrackRunInfo,TrackRunInput } from './StatsTypes';

export class StatsCollector{
  readonly history:StatsHistory;
  private performance:PerformanceSnapshot[]=[];private crashEvents:CrashEvent[]=[];private activeCrashKeys=new Set<string>();
  private lastSample=0;private sampleCount=0;private viewCache?:Omit<StatsViewData,'families'>;
  private sessionId=createId('session');private sessionStartedAt=Date.now();private currentTrackRun?:TrackRunInfo;
  private currentTrackBest=new Map<AIFamilyKind,number>();private sessionBest=new Map<AIFamilyKind,number>();private globalBest=new Map<AIFamilyKind,number>();
  constructor(readonly config:StatsConfig=DEFAULT_STATS_CONFIG){this.history=new StatsHistory(config.maxHistoryPoints);}

  startTrackRun(input:TrackRunInput):TrackRunInfo{this.currentTrackRun={...input,trackRunId:createId('track'),startedAt:Date.now()};this.currentTrackBest.clear();this.activeCrashKeys.clear();this.lastSample=Number.NEGATIVE_INFINITY;this.viewCache=undefined;return{...this.currentTrackRun};}
  getCurrentTrackRunId():string|undefined{return this.currentTrackRun?.trackRunId;}

  collect(now:number,families:AIFamilySummary[],telemetry:Partial<Record<AIFamilyKind,FamilyRuntimeTelemetry>>,force=false):boolean{
    if(!this.config.enableStats||(!force&&now-this.lastSample<this.config.sampleEveryMs)||!this.currentTrackRun)return false;this.lastSample=now;
    const timestamp=Date.now(),run=this.currentTrackRun,currentCrashKeys=new Set<string>();
    for(const family of families){
      const runtime=telemetry[family.kind]??emptyTelemetry(),current=finite(family.currentBestScore);
      const trackBest=Math.max(this.currentTrackBest.get(family.kind)??Number.NEGATIVE_INFINITY,current);this.currentTrackBest.set(family.kind,trackBest);
      const sessionBest=Math.max(this.sessionBest.get(family.kind)??Number.NEGATIVE_INFINITY,current);this.sessionBest.set(family.kind,sessionBest);
      const globalBest=Math.max(this.globalBest.get(family.kind)??Number.NEGATIVE_INFINITY,current,finite(family.bestScore));this.globalBest.set(family.kind,globalBest);
      const episode=runtime.currentEpisodeTermination,previous=runtime.currentTrackTerminationTotal;
      const completedLaps=episode.lapComplete,lengthScale=run.trackLength>0?run.trackLength/1000:1;
      const inactiveAgents=Math.max(0,family.totalAgents-family.activeAgents),currentEpisodeSurvivalRate=family.totalAgents?family.activeAgents/family.totalAgents:0;
      const snapshot:FamilyStatsSnapshot={timestamp,sessionId:this.sessionId,trackRunId:run.trackRunId,trackSeed:run.trackSeed,trackArchetype:run.trackArchetype,trackLength:run.trackLength,trackDifficulty:run.trackDifficulty,trackLengthCategory:run.trackLengthCategory,trackTemplate:run.trackArchetype??'',familyKind:family.kind,familyName:family.name,running:family.running,generationOrEpisode:family.generationValue,
        activeAgents:family.activeAgents,inactiveAgents,totalAgents:family.totalAgents,currentBestScore:current,currentTrackBestScore:trackBest,sessionBestScore:sessionBest,globalBestScore:globalBest,allTimeBestScore:globalBest,
        averageScore:finite(family.averageScore),normalizedCurrentBestScore:current/lengthScale,normalizedCurrentTrackBestScore:trackBest/lengthScale,normalizedAverageScore:finite(family.averageScore)/lengthScale,
        bestProgress:runtime.bestProgress,averageProgress:runtime.averageProgress,completedLaps,lapCompletionRate:family.totalAgents?completedLaps/family.totalAgents:0,
        currentEpisodeCrashCount:episode.offTrack,currentEpisodeStuckCount:episode.stuck,currentEpisodeTooSlowCount:episode.tooSlow,currentEpisodeLapCompleteCount:episode.lapComplete,currentEpisodeMaxStepsCount:episode.maxSteps,currentEpisodeInvalidStateCount:episode.invalidState,currentEpisodeInvalidOutputCount:episode.invalidOutput,currentEpisodeSurvivalRate,
        currentTrackCrashTotal:previous.offTrack+episode.offTrack,currentTrackStuckTotal:previous.stuck+episode.stuck,currentTrackTooSlowTotal:previous.tooSlow+episode.tooSlow,currentTrackLapCompleteTotal:previous.lapComplete+episode.lapComplete,
        crashCount:episode.offTrack,stuckCount:episode.stuck,tooSlowCount:episode.tooSlow,survivalRate:currentEpisodeSurvivalRate,
        averageSpeed:runtime.averageSpeed,bestSpeed:runtime.bestSpeed,elapsedOnTrackMs:timestamp-run.startedAt,elapsedInSessionMs:timestamp-this.sessionStartedAt,extra:family.statistics?{...family.statistics}:undefined};
      validateFamilyStatsSnapshot(snapshot);this.history.addSnapshot(snapshot);
      for(const point of runtime.crashPoints){const key=`${run.trackRunId}:${family.kind}:${family.generationValue}:${point.agentIndex}`;currentCrashKeys.add(key);if(!this.activeCrashKeys.has(key))this.addCrashEvent({timestamp,sessionId:this.sessionId,trackRunId:run.trackRunId,trackSeed:run.trackSeed,familyKind:family.kind,x:point.x,y:point.y,progress:point.progress,score:point.score});}
    }
    this.activeCrashKeys=currentCrashKeys;this.sampleCount+=1;this.viewCache=undefined;return true;
  }
  recordPerformance(snapshot:PerformanceSnapshot):void{if(!this.config.enablePerformanceStats)return;this.performance.push(snapshot);if(this.performance.length>this.config.maxPerformancePoints)this.performance.shift();}
  getViewData(families:AIFamilySummary[]):StatsViewData{this.viewCache??={snapshots:this.history.getAll(),performance:[...this.performance],crashEvents:[...this.crashEvents],sampleCount:this.sampleCount,sessionId:this.sessionId,currentTrackRun:this.currentTrackRun?{...this.currentTrackRun}:undefined};return{families,...this.viewCache};}
  exportData():StatsExportData{return{version:1,savedAt:new Date().toISOString(),sessionId:this.sessionId,currentTrackRun:this.currentTrackRun?{...this.currentTrackRun}:undefined,config:this.config,snapshots:this.history.getAll(),performance:[...this.performance],crashEvents:[...this.crashEvents]};}
  clearCrashEvents():void{this.crashEvents=[];this.activeCrashKeys.clear();this.viewCache=undefined;}
  getCrashEvents():readonly CrashEvent[]{return this.crashEvents;}
  clear():void{this.history.clear();this.performance=[];this.clearCrashEvents();this.lastSample=0;this.sampleCount=0;this.currentTrackBest.clear();this.sessionBest.clear();this.globalBest.clear();this.sessionId=createId('session');this.sessionStartedAt=Date.now();if(this.currentTrackRun)this.startTrackRun({trackSeed:this.currentTrackRun.trackSeed,trackArchetype:this.currentTrackRun.trackArchetype,trackLength:this.currentTrackRun.trackLength,trackDifficulty:this.currentTrackRun.trackDifficulty,trackLengthCategory:this.currentTrackRun.trackLengthCategory});this.viewCache=undefined;}
  private addCrashEvent(event:CrashEvent):void{this.crashEvents.push(event);while(this.crashEvents.length>1200)this.crashEvents.shift();}
}

function emptyTelemetry():FamilyRuntimeTelemetry{const empty={offTrack:0,stuck:0,tooSlow:0,lapComplete:0,maxSteps:0,invalidState:0,invalidOutput:0};return{bestProgress:0,averageProgress:0,currentEpisodeTermination:{...empty},currentTrackTerminationTotal:{...empty},averageSpeed:0,bestSpeed:0,crashPoints:[]};}
function finite(value:number):number{return Number.isFinite(value)?value:0;}
function createId(prefix:string):string{return`${prefix}-${Date.now().toString(36)}-${typeof crypto!=='undefined'&&'randomUUID'in crypto?crypto.randomUUID().slice(0,8):Math.random().toString(36).slice(2,10)}`;}

const warnedSnapshots=new Set<string>();
function validateFamilyStatsSnapshot(snapshot:FamilyStatsSnapshot):void{
  if(!(import.meta as ImportMeta&{env?:{DEV?:boolean}}).env?.DEV)return;
  const episodeDone=snapshot.currentEpisodeCrashCount+snapshot.currentEpisodeStuckCount+snapshot.currentEpisodeTooSlowCount+snapshot.currentEpisodeLapCompleteCount+snapshot.currentEpisodeMaxStepsCount+snapshot.currentEpisodeInvalidStateCount+snapshot.currentEpisodeInvalidOutputCount;
  const issues:string[]=[];
  if(snapshot.activeAgents+snapshot.inactiveAgents!==snapshot.totalAgents)issues.push('active + inactive does not equal total');
  if(episodeDone>snapshot.inactiveAgents)issues.push('episode termination total exceeds inactive agents');
  if(snapshot.currentEpisodeSurvivalRate<0||snapshot.currentEpisodeSurvivalRate>1)issues.push('episode survival is outside 0..1');
  if(!issues.length)return;
  const key=`${snapshot.trackRunId}:${snapshot.familyKind}:${snapshot.generationOrEpisode}:${issues.join('|')}`;
  if(warnedSnapshots.has(key))return;warnedSnapshots.add(key);console.warn(`Invalid statistics snapshot for ${snapshot.familyName}: ${issues.join(', ')}`,snapshot);
}
