import { aggregateOverview,getAllTracksSummary,getTrackByTrackMatrix,latestSnapshotsByFamily } from '../../stats/StatsAggregator';
import type { AllTracksFamilySummary,ChartSeries,FamilyStatsSnapshot,MatrixMetric,StatsMetric,StatsScope,StatsViewData } from '../../stats/StatsTypes';
import type { AIFamilyKind } from '../AIFamilyUI';
import { BarChart } from './BarChart';
import { LineChart } from './LineChart';
import { DEFAULT_UI_REFRESH_CONFIG } from '../UIRefreshConfig';

type Actions={onExport:(format:'json'|'csv')=>void;onClear:()=>void;onClearCrashPoints:()=>void;initialCrashPointVisibility:boolean;onCrashPointVisibility:(visible:boolean)=>void;onDisplayedFamiliesChange:(families:ReadonlySet<AIFamilyKind>)=>void};
type DescribedValue=[label:string,value:string|number,description:string];

const SCOPES:Array<[StatsScope,string]>=[['currentTrack','Current track'],['allTracks','All tracks']];
const METRICS:Array<[StatsMetric,string]>=[
  ['currentBestScore','Current episode best'],['currentTrackBestScore','Current track best'],['globalBestScore','Global best'],
  ['averageScore','Average score'],['averageProgress','Average progress'],['bestProgress','Best progress'],['lapCompletionRate','Lap completion rate'],
  ['currentEpisodeSurvivalRate','Current episode survival'],['currentEpisodeCrashCount','Current episode crashes'],['currentEpisodeStuckCount','Current episode stuck'],['completedLaps','Completed laps'],['generalizationScore','Generalization score'],
];
const MATRIX_METRICS:Array<[MatrixMetric,string]>=[['rank','Rank'],['normalizedScore','Normalized score'],['bestProgress','Best progress'],['completedLaps','Completed laps']];

export class StatisticsPanel{
  private scope:StatsScope='currentTrack';private metric:StatsMetric='currentTrackBestScore';private matrixMetric:MatrixMetric='rank';private selectedOnly=false;
  private enabled=new Set<AIFamilyKind>();private initialized=false;private line?:LineChart;private performanceLine?:LineChart;private bars?:BarChart;
  private lastKey='';private latest?:StatsViewData;private currentSelected:AIFamilyKind='qLearning';private displayedFamilyKey='';private nextVisibilityCheckAt=0;
  private readonly tooltip:HTMLDivElement;private tooltipAnchor?:HTMLElement;

  constructor(private readonly root:HTMLElement,private readonly actions:Actions){
    root.innerHTML=`
      <div class="stats-controls stats-controls--scope">
        <label>Scope ${helpIcon('Limits every card, chart, comparison, and matrix to the selected measurement scope.')}<select data-stats-scope>${SCOPES.map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label>
        <label>Metric ${helpIcon('Selects the value plotted in learning curves and family comparison. Too slow remains a termination statistic, not a main metric.')}<select data-stats-metric>${METRICS.map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label>
        <label class="stats-switch"><input type="checkbox" data-stats-selected/> Selected family only ${helpIcon('Limits statistics to the family selected in AI Families.')}</label>
      </div>
      <div class="stats-family-caption">Displayed families ${helpIcon('Only checked families are included in statistics and the crash-point overlay.')}</div><div class="stats-family-toggles" data-stats-families></div>
      <section>${sectionTitle('Overview','Scope-aware summary. Current track records never inherit easier-track scores.')}<div class="stats-cards" data-stats-overview></div></section>
      <section>${sectionTitle('Learning curves','Shows the selected metric over time. Use the wheel to zoom, drag to pan, and double-click to reset.')}<div class="stats-chart-tools"><span>Wheel: zoom · drag: pan · double-click: reset</span><button type="button" data-stats-line-reset>RESET ZOOM</button></div><canvas class="stats-chart" data-stats-line></canvas></section>
      <section>${sectionTitle('Family comparison','Compares the selected metric across displayed families. All-tracks values use track-level aggregates where appropriate.')}<canvas class="stats-chart" data-stats-bars></canvas></section>
      <section>${sectionTitle('All tracks summary','Track-normalized family performance, ranking, wins, consistency, and generalization.')}<div class="stats-list" data-stats-all-tracks></div></section>
      <section>${sectionTitle('Track-by-track matrix','Families are rows and measurement runs are columns; this is a comparison matrix, not a track-run list.')}
        <label class="stats-matrix-control">Matrix metric <select data-stats-matrix-metric>${MATRIX_METRICS.map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label><div class="stats-matrix-wrap" data-stats-matrix></div></section>
      <section>${sectionTitle('Generalization','Combines average normalized score with consistency across at least two tracks.')}<div class="stats-list" data-stats-generalization></div></section>
      <div class="stats-columns"><section>${sectionTitle('Survival / crashes','Crashed, stuck, and too slow remain separate termination categories.')}<div class="stats-list" data-stats-survival></div><div class="stats-crash-controls"><span>Latest 1,200 crash points ${helpIcon('The overlay only displays events from the current track run.')}</span><label class="stats-crash-visibility"><input type="checkbox" data-stats-show-crashes ${actions.initialCrashPointVisibility?'checked':''}/> SHOW ON TRACK</label><button data-stats-clear-crashes>CLEAR CRASH POINTS</button><small data-stats-crash-count>0 points</small></div></section>
      <section>${sectionTitle('Progress / distance','Average and best lap progress plus current simulation speed.')}<div class="stats-list" data-stats-progress></div></section></div>
      <section>${sectionTitle('Performance','Runtime measurements for simulation, AI update, rendering, and memory.')}<div class="stats-cards" data-stats-performance></div><canvas class="stats-chart stats-chart--performance" data-stats-performance-chart></canvas></section>
      <div class="stats-export"><button data-stats-json>EXPORT JSON</button><button data-stats-csv>EXPORT CSV</button><button class="button--danger" data-stats-clear>CLEAR STATISTICS</button></div>`;

    this.tooltip=document.createElement('div');this.tooltip.className='stats-tooltip';this.tooltip.id='statistics-tooltip';this.tooltip.role='tooltip';this.tooltip.hidden=true;document.body.append(this.tooltip);this.bindTooltips();
    this.line=new LineChart(this.require<HTMLCanvasElement>('[data-stats-line]'),true);this.performanceLine=new LineChart(this.require<HTMLCanvasElement>('[data-stats-performance-chart]'));this.bars=new BarChart(this.require<HTMLCanvasElement>('[data-stats-bars]'));this.require('[data-stats-line-reset]').addEventListener('click',()=>this.line?.resetZoom());
    const metricSelect=this.require<HTMLSelectElement>('[data-stats-metric]');metricSelect.value=this.metric;metricSelect.addEventListener('change',event=>{this.metric=(event.currentTarget as HTMLSelectElement).value as StatsMetric;this.line?.resetZoom();this.invalidate();});
    const scopeSelect=this.require<HTMLSelectElement>('[data-stats-scope]');scopeSelect.value=this.scope;scopeSelect.addEventListener('change',event=>{this.scope=(event.currentTarget as HTMLSelectElement).value as StatsScope;this.line?.resetZoom();this.invalidate();});
    const matrixSelect=this.require<HTMLSelectElement>('[data-stats-matrix-metric]');matrixSelect.value=this.matrixMetric;matrixSelect.addEventListener('change',event=>{this.matrixMetric=(event.currentTarget as HTMLSelectElement).value as MatrixMetric;this.invalidate();});
    this.require<HTMLInputElement>('[data-stats-selected]').addEventListener('change',event=>{this.selectedOnly=(event.currentTarget as HTMLInputElement).checked;this.invalidate();});
    this.require('[data-stats-json]').addEventListener('click',()=>actions.onExport('json'));this.require('[data-stats-csv]').addEventListener('click',()=>actions.onExport('csv'));this.require('[data-stats-clear]').addEventListener('click',()=>{actions.onClear();this.invalidate();});
    this.require('[data-stats-clear-crashes]').addEventListener('click',()=>{actions.onClearCrashPoints();this.lastKey='';});this.require<HTMLInputElement>('[data-stats-show-crashes]').addEventListener('change',event=>actions.onCrashPointVisibility((event.currentTarget as HTMLInputElement).checked));
  }

  update(data:StatsViewData,selected:AIFamilyKind):void{
    this.latest=data;this.currentSelected=selected;if(!this.initialized){for(const family of data.families)this.enabled.add(family.kind);this.initialized=true;}this.notifyDisplayedFamilies(selected);
    const key=`${data.sampleCount}:${data.crashEvents.length}:${data.currentTrackRun?.trackRunId}:${this.scope}:${this.metric}:${this.matrixMetric}:${this.selectedOnly}:${selected}:${[...this.enabled].join(',')}`;if(key===this.lastKey)return;
    const now=performance.now();if(now<this.nextVisibilityCheckAt)return;this.nextVisibilityCheckAt=now+DEFAULT_UI_REFRESH_CONFIG.statisticsPanelRefreshMs;if(!this.isVisible())return;this.lastKey=key;
    const families=data.families.filter(family=>(!this.selectedOnly||family.kind===selected)&&this.enabled.has(family.kind)),kinds=new Set(families.map(family=>family.kind));
    const scopeSnapshots=filterByScope(data,this.scope).filter(item=>kinds.has(item.familyKind));const latest=latestSnapshotsByFamily(scopeSnapshots);this.renderFamilyToggles(data,selected);
    const allTracksSummary=getAllTracksSummary(scopeSnapshots),summaryMap=new Map(allTracksSummary.map(item=>[item.familyKind,item]));
    this.renderOverview(data,latest,scopeSnapshots,allTracksSummary);

    const series:ChartSeries[]=families.map(family=>({label:family.name,color:family.color,points:this.metric==='generalizationScore'
      ? generalizationPoints(scopeSnapshots.filter(item=>item.familyKind===family.kind),summaryMap.get(family.kind)?.generalizationScore)
      : scopeSnapshots.filter(item=>item.familyKind===family.kind).map(item=>({x:item.timestamp,y:snapshotMetric(item,this.metric)}))}));
    this.line?.draw(series);
    this.bars?.draw(families.map(family=>{const item=latest.find(snapshot=>snapshot.familyKind===family.kind),summary=summaryMap.get(family.kind);return{label:family.name,value:comparisonValue(item,summary,this.metric,this.scope),color:family.color};}));

    this.require('[data-stats-all-tracks]').innerHTML=allTracksSummary.map(item=>row(item.familyName,`${item.trackCount} tracks · ${item.tracksWithLapCompleted} with laps · ${item.wins} wins · rank ${item.averageRank.toFixed(2)} · normalized ${formatNumber(item.averageNormalizedScore)}`)).join('')||empty('Not enough scope data yet');
    this.renderMatrix(scopeSnapshots);
    this.require('[data-stats-generalization]').innerHTML=allTracksSummary.map(item=>row(item.familyName,item.generalizationScore===undefined?`${item.trackCount} track · not enough data`:`${item.trackCount} tracks · consistency ${percent(item.consistencyScore)} · score ${formatNumber(item.generalizationScore)}`)).join('')||empty('Not enough tracks yet');
    this.require('[data-stats-survival]').innerHTML=latest.map(item=>row(item.familyName,`episode: ${percent(item.currentEpisodeSurvivalRate)} surviving · ${item.currentEpisodeCrashCount} crashed · ${item.currentEpisodeStuckCount} stuck · ${item.currentEpisodeTooSlowCount} too slow · track totals: ${item.currentTrackCrashTotal} crashed · ${item.currentTrackStuckTotal} stuck · ${item.currentTrackTooSlowTotal} too slow`)).join('')||empty();
    this.require('[data-stats-crash-count]').textContent=`${filterCrashEvents(data,this.scope).length} points`;
    this.require('[data-stats-progress]').innerHTML=latest.map(item=>row(item.familyName,`average ${percent(item.averageProgress)} · best ${percent(item.bestProgress)} · speed ${Math.round(item.averageSpeed)}`)).join('')||empty();
    this.renderPerformance(data);
  }

  private renderOverview(data:StatsViewData,latest:FamilyStatsSnapshot[],snapshots:FamilyStatsSnapshot[],summary:AllTracksFamilySummary[]):void{
    if(!snapshots.length){this.require('[data-stats-overview]').innerHTML=empty('Not enough data yet');return;}
    const overview=aggregateOverview(latest,snapshots),bestNormalized=[...latest].sort((a,b)=>normalizedTrackBest(b)-normalizedTrackBest(a))[0],bestSummary=[...summary].sort((a,b)=>b.averageNormalizedScore-a.averageNormalizedScore)[0],general=[...summary].filter(item=>item.generalizationScore!==undefined).sort((a,b)=>(b.generalizationScore??0)-(a.generalizationScore??0))[0];
    const values:DescribedValue[]=this.scope==='currentTrack'&&data.currentTrackRun?[
      ['Track seed',data.currentTrackRun.trackSeed,'Seed of the current measurement run.'],['Archetype',data.currentTrackRun.trackArchetype??'—','Generated track archetype.'],['Track length',`${Math.round(data.currentTrackRun.trackLength).toLocaleString('en-US')} px`,'Centerline length used for score normalization.'],['Difficulty',data.currentTrackRun.trackDifficulty??'—','Generated track difficulty.'],['Elapsed',duration(latest[0]?.elapsedOnTrackMs??0),'Elapsed time in the current track run.'],['Best family',overview.bestFamily,'Highest current-track best score among displayed families.'],['Current track best',formatNumber(overview.bestScore),'Best score limited to this track run.'],['Best normalized',bestNormalized?`${bestNormalized.familyName} · ${formatNumber(normalizedTrackBest(bestNormalized))}`:'—','Best track-run record per 1000 px of track.']
    ]:[
      ['Tracks measured',new Set(snapshots.map(item=>item.trackRunId)).size,'Distinct measurement runs in this scope.'],['Best family',bestSummary?.familyName??'—','Highest average normalized score across tracks in scope.'],['Best normalized',formatNumber(bestSummary?.averageNormalizedScore??0),'Average track-best score per 1000 px.'],['Generalization',general?`${general.familyName} · ${formatNumber(general.generalizationScore??0)}`:'Not enough data','Average normalized score multiplied by consistency.'],['Most laps',overview.mostLapsCount?`${overview.mostLaps} · ${overview.mostLapsCount}`:'—','Most completed laps in scope.'],['Most reliable',overview.reliabilityScore===null?'—':`${overview.mostReliable} · ${percent(overview.reliabilityScore)}`,'Lap success relative to failures.'],['Active AI',`${overview.totalActive} / ${overview.totalAgents}`,'Active agents in latest scoped snapshots.'],['Session elapsed',duration(latest[0]?.elapsedInSessionMs??0),'Elapsed time in the current statistics session.']
    ];this.require('[data-stats-overview]').innerHTML=values.map(card).join('');
  }

  private renderMatrix(snapshots:FamilyStatsSnapshot[]):void{const matrix=getTrackByTrackMatrix(snapshots,this.matrixMetric),root=this.require('[data-stats-matrix]');if(matrix.columns.length<2){root.innerHTML=empty('Need at least 2 tracks');return;}root.innerHTML=`<table class="stats-matrix"><thead><tr><th>Family</th>${matrix.columns.map(column=>`<th title="${escapeAttribute(column.trackRunId)}">${escapeHtml(column.label)}</th>`).join('')}</tr></thead><tbody>${matrix.rows.map(row=>`<tr><th>${escapeHtml(row.familyName)}</th>${matrix.columns.map(column=>`<td>${matrixValue(row.values[column.trackRunId],this.matrixMetric)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;}
  private renderPerformance(data:StatsViewData):void{const perf=data.performance.at(-1),values:DescribedValue[]=[['FPS',perf?perf.fps.toFixed(0):'—','Frames rendered per second.'],['Frame time',perf?`${perf.frameTime.toFixed(1)} ms`:'—','Total frame duration.'],['Update',perf?`${perf.updateTime.toFixed(1)} ms`:'—','Simulation update CPU time.'],['AI update',perf?`${perf.aiUpdateTime.toFixed(1)} ms`:'—','AI update CPU time.'],['Render',perf?`${perf.renderTime.toFixed(1)} ms`:'—','Canvas rendering CPU time.'],['Active / rendered AI',perf?`${perf.activeAgents} / ${perf.renderedAgents}`:'—','Active compared with rendered agents.'],['Visualization',perf?visualizationLabel(perf.renderedMode):'—','Current AI drawing filter.'],['Memory',perf?.memoryMb?`${perf.memoryMb.toFixed(1)} MB`:'unavailable','Approximate JavaScript heap usage.']];this.require('[data-stats-performance]').innerHTML=values.map(card).join('');this.performanceLine?.draw([{label:'FPS',color:'#6ee7a2',points:data.performance.map(item=>({x:item.timestamp,y:item.fps}))},{label:'Frame ms',color:'#ffca69',points:data.performance.map(item=>({x:item.timestamp,y:item.frameTime}))}]);}
  private renderFamilyToggles(data:StatsViewData,selected:AIFamilyKind):void{const container=this.require('[data-stats-families]');container.innerHTML=data.families.map(family=>`<label style="--family-color:${family.color}"><input type="checkbox" data-stats-family="${family.kind}" ${this.enabled.has(family.kind)?'checked':''} ${this.selectedOnly&&family.kind!==selected?'disabled':''}/>${family.name}</label>`).join('');container.querySelectorAll<HTMLInputElement>('[data-stats-family]').forEach(input=>input.addEventListener('change',()=>{const kind=input.dataset.statsFamily as AIFamilyKind;if(input.checked)this.enabled.add(kind);else this.enabled.delete(kind);this.invalidate();}));}
  private invalidate():void{this.lastKey='';this.nextVisibilityCheckAt=0;if(this.latest)this.update(this.latest,this.currentSelected);}
  private isVisible():boolean{const panel=this.root.closest<HTMLElement>('.panel');return Boolean(panel&&panel.style.display!=='none'&&!panel.classList.contains('panel--collapsed'));}
  private notifyDisplayedFamilies(selected:AIFamilyKind):void{const families=[...this.enabled].filter(kind=>!this.selectedOnly||kind===selected),key=[...families].sort().join(',');if(key===this.displayedFamilyKey)return;this.displayedFamilyKey=key;this.actions.onDisplayedFamiliesChange(new Set(families));}
  private bindTooltips():void{const find=(target:EventTarget|null):HTMLElement|undefined=>target instanceof Element?target.closest<HTMLElement>('.stats-help')??undefined:undefined;const show=(event:PointerEvent):void=>{const icon=find(event.target);if(icon&&this.root.contains(icon)){this.showTooltip(icon);return;}this.hideTooltip();};this.root.addEventListener('pointerover',show);this.root.addEventListener('pointermove',show);this.root.addEventListener('pointerleave',()=>this.hideTooltip());this.root.addEventListener('focusin',event=>{const icon=find(event.target);if(icon)this.showTooltip(icon);});this.root.addEventListener('focusout',()=>this.hideTooltip());this.root.addEventListener('scroll',()=>this.hideTooltip(),true);}
  private showTooltip(icon:HTMLElement):void{const description=icon.dataset.tooltip;if(!description)return;if(this.tooltipAnchor!==icon)this.tooltipAnchor?.removeAttribute('aria-describedby');this.tooltipAnchor=icon;this.tooltip.textContent=description;this.tooltip.hidden=false;icon.setAttribute('aria-describedby',this.tooltip.id);const anchor=icon.getBoundingClientRect(),bounds=this.tooltip.getBoundingClientRect(),margin=12;let left=anchor.left;if(left+bounds.width>window.innerWidth-margin)left=anchor.right-bounds.width;left=Math.max(margin,Math.min(left,window.innerWidth-bounds.width-margin));let top=anchor.bottom+8;if(top+bounds.height>window.innerHeight-margin)top=anchor.top-bounds.height-8;this.tooltip.style.left=`${Math.round(left)}px`;this.tooltip.style.top=`${Math.round(Math.max(margin,Math.min(top,window.innerHeight-bounds.height-margin)))}px`;}
  private hideTooltip():void{this.tooltipAnchor?.removeAttribute('aria-describedby');this.tooltipAnchor=undefined;this.tooltip.hidden=true;}
  private require<T extends HTMLElement=HTMLElement>(selector:string):T{const element=this.root.querySelector<T>(selector);if(!element)throw new Error(`Missing statistics element: ${selector}`);return element;}
}

function filterByScope(data:StatsViewData,scope:StatsScope):FamilyStatsSnapshot[]{switch(scope){case'currentTrack':return data.currentTrackRun?data.snapshots.filter(item=>item.trackRunId===data.currentTrackRun?.trackRunId):[];case'allTracks':return data.snapshots;}}
function filterCrashEvents(data:StatsViewData,scope:StatsScope){switch(scope){case'currentTrack':return data.currentTrackRun?data.crashEvents.filter(item=>item.trackRunId===data.currentTrackRun?.trackRunId):[];case'allTracks':return data.crashEvents;}}
function snapshotMetric(item:FamilyStatsSnapshot,metric:StatsMetric):number{return metric==='generalizationScore'?0:Number(item[metric])||0;}
function normalizedTrackBest(item:FamilyStatsSnapshot):number{return item.trackLength>0?item.currentTrackBestScore/(item.trackLength/1000):item.currentTrackBestScore;}
function comparisonValue(item:FamilyStatsSnapshot|undefined,summary:AllTracksFamilySummary|undefined,metric:StatsMetric,scope:StatsScope):number{if(metric==='generalizationScore')return summary?.generalizationScore??0;if(scope==='allTracks'){if(metric==='bestProgress')return summary?.averageBestProgress??0;if(metric==='lapCompletionRate')return summary?.averageLapCompletionRate??0;if(metric==='currentEpisodeSurvivalRate')return summary?.averageSurvivalRate??0;}return item?snapshotMetric(item,metric):0;}
function generalizationPoints(items:FamilyStatsSnapshot[],value:number|undefined){if(value===undefined||!items.length)return[];return[{x:items.at(-1)!.timestamp,y:value}];}
function matrixValue(value:number|undefined,metric:MatrixMetric):string{if(value===undefined)return'—';if(metric==='bestProgress')return percent(value);if(metric==='normalizedScore')return formatNumber(value);return Math.round(value).toString();}
function duration(ms:number):string{const seconds=Math.max(0,Math.floor(ms/1000)),minutes=Math.floor(seconds/60);return`${minutes}:${String(seconds%60).padStart(2,'0')}`;}
function percent(value:number):string{return`${(value*100).toFixed(1)}%`;}
function formatNumber(value:number):string{return Math.round(value).toLocaleString('en-US');}
function card([label,value,description]:DescribedValue):string{return`<span><small>${label}${helpIcon(description)}</small><b>${value}</b></span>`;}
function row(label:string,value:string):string{return`<div><b>${escapeHtml(label)}</b><span>${escapeHtml(value)}</span></div>`;}
function sectionTitle(label:string,description:string):string{return`<h3>${label}${helpIcon(description)}</h3>`;}
function helpIcon(description:string):string{return`<span class="stats-help" tabindex="0" role="img" aria-label="Help: ${escapeAttribute(description)}" data-tooltip="${escapeAttribute(description)}">?</span>`;}
function escapeAttribute(value:string):string{return escapeHtml(value).replaceAll('"','&quot;');}
function escapeHtml(value:string):string{return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');}
function empty(message='Not enough data yet'):string{return`<div class="stats-empty">${escapeHtml(message)}</div>`;}
function visualizationLabel(mode:string):string{return({showBestOnly:'Best only',showTop10:'Top 10',showTop25:'Top 25',showActiveOnly:'Active only',hideAI:'AI hidden',showSelectedFamilyOnly:'Selected family'}as Record<string,string>)[mode]??mode;}
