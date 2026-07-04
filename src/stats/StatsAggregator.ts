import type { AIFamilyKind } from '../ui/AIFamilyUI';
import type { AllTracksFamilySummary, FamilyStatsSnapshot, MatrixMetric, TrackByTrackMatrix } from './StatsTypes';

export type StatsOverview={bestFamily:string;bestScore:number;mostLaps:string;mostLapsCount:number;mostReliable:string;reliabilityScore:number|null;fastestLearner:string;totalActive:number;totalAgents:number};
type RunOutcome={familyKind:AIFamilyKind;familyName:string;laps:number;failures:number};
type FamilyOutcome=RunOutcome&{reliability:number};

export function aggregateOverview(latest:FamilyStatsSnapshot[],all:FamilyStatsSnapshot[]):StatsOverview{
  const best=[...latest].sort((a,b)=>b.currentTrackBestScore-a.currentTrackBestScore)[0];
  const outcomes=aggregateFamilyOutcomes(latest,all);
  const lapsWinner=[...outcomes].filter(item=>item.laps>0).sort((a,b)=>b.laps-a.laps)[0];
  const reliable=[...outcomes].filter(item=>item.laps>0).sort((a,b)=>b.reliability-a.reliability||(b.laps+b.failures)-(a.laps+a.failures))[0];
  let learner=best,delta=Number.NEGATIVE_INFINITY;
  for(const item of latest){const first=all.find(snapshot=>snapshot.familyKind===item.familyKind);const gain=item.currentTrackBestScore-(first?.currentTrackBestScore??item.currentTrackBestScore);if(gain>delta){delta=gain;learner=item;}}
  return{bestFamily:best?.familyName??'—',bestScore:best?.currentTrackBestScore??0,mostLaps:lapsWinner?.familyName??'—',mostLapsCount:lapsWinner?.laps??0,mostReliable:reliable?.familyName??'—',reliabilityScore:reliable?.reliability??null,fastestLearner:learner?.familyName??'—',totalActive:latest.reduce((sum,item)=>sum+item.activeAgents,0),totalAgents:latest.reduce((sum,item)=>sum+item.totalAgents,0)};
}

export function latestSnapshotsByFamily(items:FamilyStatsSnapshot[]):FamilyStatsSnapshot[]{
  const latest=new Map<AIFamilyKind,FamilyStatsSnapshot>();for(const item of items)latest.set(item.familyKind,item);return[...latest.values()];
}

export function getAllTracksSummary(items:FamilyStatsSnapshot[]):AllTracksFamilySummary[]{
  const runs=latestByTrackAndFamily(items);const ranks=rankRuns(runs);const families=new Map<AIFamilyKind,{name:string;values:FamilyStatsSnapshot[];ranks:number[];wins:number}>();
  for(const [trackRunId,members]of runs){for(const item of members.values()){const bucket=families.get(item.familyKind)??{name:item.familyName,values:[],ranks:[],wins:0};bucket.values.push(item);const rank=ranks.get(trackRunId)?.get(item.familyKind)??members.size;bucket.ranks.push(rank);if(rank===1)bucket.wins+=1;families.set(item.familyKind,bucket);}}
  return[...families].map(([familyKind,bucket])=>{
    const scores=bucket.values.map(normalizedTrackBest);const mean=average(scores);const consistency=consistencyScore(scores);
    return{familyKind,familyName:bucket.name,trackCount:bucket.values.length,tracksWithLapCompleted:bucket.values.filter(item=>item.completedLaps>0).length,wins:bucket.wins,averageRank:average(bucket.ranks),averageNormalizedScore:mean,averageBestProgress:average(bucket.values.map(item=>item.bestProgress)),averageLapCompletionRate:average(bucket.values.map(item=>item.lapCompletionRate)),averageSurvivalRate:average(bucket.values.map(item=>item.survivalRate)),consistencyScore:consistency,generalizationScore:scores.length>=2?mean*consistency:undefined};
  }).sort((a,b)=>(b.generalizationScore??b.averageNormalizedScore)-(a.generalizationScore??a.averageNormalizedScore));
}

export function getTrackByTrackMatrix(items:FamilyStatsSnapshot[],metric:MatrixMetric):TrackByTrackMatrix{
  const runs=latestByTrackAndFamily(items),ranks=rankRuns(runs);const familyNames=new Map<AIFamilyKind,string>();
  for(const members of runs.values())for(const item of members.values())familyNames.set(item.familyKind,item.familyName);
  const columns=[...runs].map(([trackRunId,members],index)=>{const sample=[...members.values()][0];const seed=(sample?.trackSeed??trackRunId).slice(0,8);return{trackRunId,label:`T${index+1} · ${seed}`};});
  const rows=[...familyNames].map(([familyKind,familyName])=>{const values:Record<string,number|undefined>={};for(const[trackRunId,members]of runs){const item=members.get(familyKind);values[trackRunId]=!item?undefined:metric==='rank'?ranks.get(trackRunId)?.get(familyKind):metric==='normalizedScore'?normalizedTrackBest(item):metric==='bestProgress'?item.bestProgress:item.completedLaps;}return{familyKind,familyName,values};});
  return{columns,rows,metric};
}

export function getGeneralizationScores(items:FamilyStatsSnapshot[]):Map<AIFamilyKind,number|undefined>{return new Map(getAllTracksSummary(items).map(item=>[item.familyKind,item.generalizationScore]));}

function latestByTrackAndFamily(items:FamilyStatsSnapshot[]):Map<string,Map<AIFamilyKind,FamilyStatsSnapshot>>{
  const runs=new Map<string,Map<AIFamilyKind,FamilyStatsSnapshot>>();for(const item of items){const run=runs.get(item.trackRunId)??new Map();run.set(item.familyKind,item);runs.set(item.trackRunId,run);}return runs;
}
function rankRuns(runs:Map<string,Map<AIFamilyKind,FamilyStatsSnapshot>>):Map<string,Map<AIFamilyKind,number>>{const result=new Map<string,Map<AIFamilyKind,number>>();for(const[id,members]of runs){const ranked=[...members.values()].sort((a,b)=>normalizedTrackBest(b)-normalizedTrackBest(a));result.set(id,new Map(ranked.map((item,index)=>[item.familyKind,index+1])));}return result;}
function normalizedTrackBest(item:FamilyStatsSnapshot):number{return item.normalizedCurrentTrackBestScore;}
function consistencyScore(values:number[]):number{if(values.length<2)return 0;const mean=average(values),std=Math.sqrt(average(values.map(value=>(value-mean)**2)));return clamp(1-std/Math.max(Math.abs(mean),1),0,1);}
function average(values:number[]):number{return values.length?values.reduce((sum,value)=>sum+value,0)/values.length:0;}
function clamp(value:number,min:number,max:number):number{return Math.max(min,Math.min(max,value));}

function aggregateFamilyOutcomes(latest:FamilyStatsSnapshot[],all:FamilyStatsSnapshot[]):FamilyOutcome[]{
  const displayed=new Set(latest.map(item=>item.familyKind)),runs=new Map<string,RunOutcome>();
  for(const snapshot of all){if(!displayed.has(snapshot.familyKind))continue;const key=`${snapshot.trackRunId}:${snapshot.familyKind}:${snapshot.generationOrEpisode}`;const outcome=runs.get(key)??{familyKind:snapshot.familyKind,familyName:snapshot.familyName,laps:0,failures:0};outcome.laps=Math.max(outcome.laps,snapshot.completedLaps);outcome.failures=Math.max(outcome.failures,snapshot.crashCount+snapshot.stuckCount+snapshot.tooSlowCount);runs.set(key,outcome);}
  const families=new Map<AIFamilyKind,RunOutcome>();for(const run of runs.values()){const outcome=families.get(run.familyKind)??{...run,laps:0,failures:0};outcome.laps+=run.laps;outcome.failures+=run.failures;families.set(run.familyKind,outcome);}return[...families.values()].map(outcome=>({...outcome,reliability:(outcome.laps+1)/(outcome.laps+outcome.failures+2)}));
}
