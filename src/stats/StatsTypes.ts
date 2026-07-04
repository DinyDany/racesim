import type { AIFamilyKind, AIFamilySummary } from '../ui/AIFamilyUI';
import type { AIVisualizationMode } from '../ui/AIVisualizationSettings';
import type { StatsConfig } from './StatsConfig';

export type StatsScope='currentTrack'|'allTracks';
export type MatrixMetric='rank'|'normalizedScore'|'bestProgress'|'completedLaps';
export type TrackRunInfo={trackRunId:string;trackSeed:string;trackArchetype?:string;trackLength:number;trackDifficulty?:string;trackLengthCategory?:string;startedAt:number};
export type TrackRunInput=Omit<TrackRunInfo,'trackRunId'|'startedAt'>;
export type StatsScopeContext={trackRunId?:string};

export type CrashPointSample={agentIndex:number;x:number;y:number;progress:number;score:number};
export type TerminationStats={offTrack:number;stuck:number;tooSlow:number;lapComplete:number;maxSteps:number;invalidState:number;invalidOutput:number};
export type FamilyRuntimeTelemetry={bestProgress:number;averageProgress:number;currentEpisodeTermination:TerminationStats;currentTrackTerminationTotal:TerminationStats;averageSpeed:number;bestSpeed:number;crashPoints:CrashPointSample[]};
export type FamilyStatsSnapshot={
  timestamp:number;sessionId:string;
  trackRunId:string;trackSeed:string;trackArchetype?:string;trackLength:number;trackDifficulty?:string;trackLengthCategory?:string;
  trackTemplate:string;familyKind:AIFamilyKind;familyName:string;running:boolean;generationOrEpisode:number;
  activeAgents:number;inactiveAgents:number;totalAgents:number;currentBestScore:number;currentTrackBestScore:number;sessionBestScore:number;globalBestScore:number;
  /** Backwards-compatible alias for globalBestScore. */ allTimeBestScore:number;
  averageScore:number;normalizedCurrentBestScore:number;normalizedCurrentTrackBestScore:number;normalizedAverageScore:number;
  bestProgress:number;averageProgress:number;completedLaps:number;lapCompletionRate:number;
  currentEpisodeCrashCount:number;currentEpisodeStuckCount:number;currentEpisodeTooSlowCount:number;currentEpisodeLapCompleteCount:number;
  currentEpisodeMaxStepsCount:number;currentEpisodeInvalidStateCount:number;currentEpisodeInvalidOutputCount:number;currentEpisodeSurvivalRate:number;
  currentTrackCrashTotal:number;currentTrackStuckTotal:number;currentTrackTooSlowTotal:number;currentTrackLapCompleteTotal:number;
  /** Backwards-compatible current-episode aliases. */ crashCount:number;stuckCount:number;tooSlowCount:number;survivalRate:number;
  averageSpeed:number;bestSpeed:number;
  elapsedOnTrackMs:number;elapsedInSessionMs:number;extra?:Record<string,string|number|boolean>;
};
export type CrashEvent={timestamp:number;sessionId:string;trackRunId:string;trackSeed:string;familyKind:AIFamilyKind;x:number;y:number;progress:number;score:number};
export type PerformanceSnapshot={timestamp:number;fps:number;frameTime:number;updateTime:number;aiUpdateTime:number;renderTime:number;activeAgents:number;renderedAgents:number;renderedMode:AIVisualizationMode;memoryMb?:number};
export type StatsMetric='currentBestScore'|'currentTrackBestScore'|'globalBestScore'|'averageScore'|'averageProgress'|'bestProgress'|'lapCompletionRate'|'currentEpisodeSurvivalRate'|'currentEpisodeCrashCount'|'currentEpisodeStuckCount'|'completedLaps'|'generalizationScore';
export type ChartSeries={label:string;color:string;points:Array<{x:number;y:number}>};

export type AllTracksFamilySummary={familyKind:AIFamilyKind;familyName:string;trackCount:number;tracksWithLapCompleted:number;wins:number;averageRank:number;averageNormalizedScore:number;averageBestProgress:number;averageLapCompletionRate:number;averageSurvivalRate:number;consistencyScore:number;generalizationScore?:number};
export type TrackMatrixColumn={trackRunId:string;label:string};
export type TrackMatrixRow={familyKind:AIFamilyKind;familyName:string;values:Record<string,number|undefined>};
export type TrackByTrackMatrix={columns:TrackMatrixColumn[];rows:TrackMatrixRow[];metric:MatrixMetric};

export type StatsExportData={version:1;savedAt:string;sessionId:string;currentTrackRun?:TrackRunInfo;config:StatsConfig;snapshots:FamilyStatsSnapshot[];performance:PerformanceSnapshot[];crashEvents:CrashEvent[]};
export type StatsViewData={families:AIFamilySummary[];snapshots:FamilyStatsSnapshot[];performance:PerformanceSnapshot[];crashEvents:CrashEvent[];sampleCount:number;sessionId:string;currentTrackRun?:TrackRunInfo};
