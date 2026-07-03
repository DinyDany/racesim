import type { AIFamilyKind, AIFamilySummary } from '../ui/AIFamilyUI';
import type { AIVisualizationMode } from '../ui/AIVisualizationSettings';
import type { StatsConfig } from './StatsConfig';

export type CrashPointSample={agentIndex:number;x:number;y:number;progress:number;score:number};
export type FamilyRuntimeTelemetry={bestProgress:number;averageProgress:number;crashCount:number;stuckCount:number;lapCompleteCount:number;averageSpeed:number;bestSpeed:number;crashPoints:CrashPointSample[]};
export type FamilyStatsSnapshot={timestamp:number;trackSeed:string;trackTemplate:string;familyKind:AIFamilyKind;familyName:string;running:boolean;generationOrEpisode:number;activeAgents:number;totalAgents:number;currentBestScore:number;allTimeBestScore:number;averageScore:number;bestProgress:number;averageProgress:number;completedLaps:number;crashCount:number;stuckCount:number;averageSpeed:number;bestSpeed:number;survivalRate:number;extra?:Record<string,string|number>};
export type CrashEvent={timestamp:number;trackSeed:string;familyKind:AIFamilyKind;x:number;y:number;progress:number;score:number};
export type PerformanceSnapshot={timestamp:number;fps:number;frameTime:number;updateTime:number;aiUpdateTime:number;renderTime:number;activeAgents:number;renderedAgents:number;renderedMode:AIVisualizationMode;memoryMb?:number};
export type StatsMetric='currentBestScore'|'allTimeBestScore'|'averageScore'|'averageProgress'|'completedLaps'|'survivalRate'|'crashCount';
export type ChartSeries={label:string;color:string;points:Array<{x:number;y:number}>};
export type StatsExportData={version:1;savedAt:string;trackSeed:string;trackTemplate:string;config:StatsConfig;snapshots:FamilyStatsSnapshot[];performance:PerformanceSnapshot[];crashEvents:CrashEvent[]};
export type StatsViewData={families:AIFamilySummary[];snapshots:FamilyStatsSnapshot[];performance:PerformanceSnapshot[];crashEvents:CrashEvent[];sampleCount:number};
