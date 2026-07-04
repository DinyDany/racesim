import type { StatsExportData } from './StatsTypes';

const CSV_FIELDS=['timestamp','sessionId','trackRunId','trackSeed','trackArchetype','trackLength','trackDifficulty','trackLengthCategory','familyKind','generationOrEpisode','activeAgents','inactiveAgents','totalAgents','currentBestScore','currentTrackBestScore','sessionBestScore','globalBestScore','averageScore','normalizedCurrentBestScore','normalizedCurrentTrackBestScore','normalizedAverageScore','averageProgress','bestProgress','completedLaps','lapCompletionRate','currentEpisodeCrashCount','currentEpisodeStuckCount','currentEpisodeTooSlowCount','currentEpisodeLapCompleteCount','currentEpisodeMaxStepsCount','currentEpisodeInvalidStateCount','currentEpisodeInvalidOutputCount','currentEpisodeSurvivalRate','currentTrackCrashTotal','currentTrackStuckTotal','currentTrackTooSlowTotal','currentTrackLapCompleteTotal','crashCount','stuckCount','tooSlowCount','survivalRate','elapsedOnTrackMs','elapsedInSessionMs'] as const;

export class StatsExport{
  static json(data:StatsExportData):void{download(JSON.stringify(data,null,2),'racelab-stats.json','application/json');}
  static csv(data:StatsExportData):void{const rows=data.snapshots.map(snapshot=>CSV_FIELDS.map(field=>csv(snapshot[field])).join(','));download([CSV_FIELDS.join(','),...rows].join('\n'),'racelab-stats.csv','text/csv');}
}
function csv(value:unknown):string{const text=value===undefined?'':String(value);return/[",\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;}
function download(content:string,name:string,type:string):void{const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);}
