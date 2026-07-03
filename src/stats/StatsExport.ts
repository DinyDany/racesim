import type { StatsExportData } from './StatsTypes';

export class StatsExport {
  static json(data:StatsExportData):void{download(JSON.stringify(data,null,2),'racelab-stats.json','application/json');}
  static csv(data:StatsExportData):void{const header='timestamp,trackSeed,family,generationOrEpisode,active,total,currentBest,best,average,averageProgress,bestProgress,crashes,stuck,laps,survivalRate';const rows=data.snapshots.map(s=>[s.timestamp,s.trackSeed,s.familyKind,s.generationOrEpisode,s.activeAgents,s.totalAgents,s.currentBestScore,s.allTimeBestScore,s.averageScore,s.averageProgress,s.bestProgress,s.crashCount,s.stuckCount,s.completedLaps,s.survivalRate].join(','));download([header,...rows].join('\n'),'racelab-stats.csv','text/csv');}
}
function download(content:string,name:string,type:string):void{const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);}
