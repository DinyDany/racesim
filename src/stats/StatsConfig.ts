export type StatsConfig = { sampleEveryMs:number; maxHistoryPoints:number; enableStats:boolean; enablePerformanceStats:boolean; maxPerformancePoints:number };
export const DEFAULT_STATS_CONFIG:StatsConfig={sampleEveryMs:1000,maxHistoryPoints:2000,enableStats:true,enablePerformanceStats:true,maxPerformancePoints:300};
