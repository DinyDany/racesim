import { aggregateOverview } from '../../stats/StatsAggregator';
import type { ChartSeries, FamilyStatsSnapshot, StatsMetric, StatsViewData } from '../../stats/StatsTypes';
import type { AIFamilyKind } from '../AIFamilyUI';
import { BarChart } from './BarChart';
import { LineChart } from './LineChart';
import { DEFAULT_UI_REFRESH_CONFIG } from '../UIRefreshConfig';

type Actions = {
  onExport: (format: 'json' | 'csv') => void;
  onClear: () => void;
  onClearCrashPoints: () => void;
  initialCrashPointVisibility: boolean;
  onCrashPointVisibility: (visible: boolean) => void;
  onCrashPointFamiliesChange: (families: ReadonlySet<AIFamilyKind>) => void;
};

type DescribedValue = [label: string, value: string | number, description: string];

const METRICS: Array<[StatsMetric, string]> = [
  ['currentBestScore', 'Current best'],
  ['allTimeBestScore', 'All-time best'],
  ['averageScore', 'Average score'],
  ['averageProgress', 'Average progress'],
  ['completedLaps', 'Completed laps'],
  ['survivalRate', 'Survival rate'],
  ['crashCount', 'Crash count'],
];

export class StatisticsPanel {
  private metric: StatsMetric = 'allTimeBestScore';
  private selectedOnly = false;
  private enabled = new Set<AIFamilyKind>();
  private initialized = false;
  private line?: LineChart;
  private performanceLine?: LineChart;
  private bars?: BarChart;
  private lastKey = '';
  private latest?: StatsViewData;
  private currentSelected: AIFamilyKind = 'qLearning';
  private displayedFamilyKey = '';
  private nextVisibilityCheckAt = 0;
  private readonly tooltip: HTMLDivElement;
  private tooltipAnchor?: HTMLElement;

  constructor(private readonly root: HTMLElement, private readonly actions: Actions) {
    root.innerHTML = `
      <div class="stats-controls">
        <label>Metric ${helpIcon('Selects which value is plotted in the learning curves and family comparison chart.')}<select data-stats-metric>${METRICS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
        <label class="stats-switch"><input type="checkbox" data-stats-selected/> Selected family only ${helpIcon('Limits every statistic and chart in this panel to the family selected in the AI Families panel.')}</label>
      </div>
      <div class="stats-family-caption">Displayed families ${helpIcon('Only checked families are included in the statistics and crash-point overlay.')}</div>
      <div class="stats-family-toggles" data-stats-families></div>
      <section>${sectionTitle('Overview', 'A compact summary calculated from the latest snapshot of every displayed family.')}<div class="stats-cards" data-stats-overview></div></section>
      <section>${sectionTitle('Learning curves', 'Shows the selected metric over time. Each color represents one displayed AI family.')}<canvas class="stats-chart" data-stats-line></canvas></section>
      <section>${sectionTitle('Family comparison', 'Compares the latest value of the selected metric across the displayed AI families.')}<canvas class="stats-chart" data-stats-bars></canvas></section>
      <section data-stats-neat-section hidden>${sectionTitle('NEAT diagnostics', 'Topology and speciation metrics for the NEAT population. These values describe structural evolution rather than driving score alone.')}<div class="stats-cards" data-stats-neat></div></section>
      <div class="stats-columns">
        <section>${sectionTitle('Survival / crashes', 'For each family, Active shows the percentage of agents that are still driving. Crashed and stuck are failed agents, while laps shows the number of completed circuits in the latest snapshot.')}<div class="stats-list" data-stats-survival></div><div class="stats-crash-controls"><span>Latest 1,200 crash points ${helpIcon('A rolling buffer keeps only the newest 1,200 crash events. The track overlay displays points that belong to the current track seed.')}</span><label class="stats-crash-visibility"><input type="checkbox" data-stats-show-crashes ${actions.initialCrashPointVisibility?'checked':''}/> SHOW ON TRACK</label><button data-stats-clear-crashes>CLEAR CRASH POINTS</button><small data-stats-crash-count>0 points</small></div></section>
        <section>${sectionTitle('Progress / distance', 'For each family, average and best show lap completion from 0–100%, while speed is the family’s mean current simulation speed.')}<div class="stats-list" data-stats-progress></div></section>
      </div>
      <section>${sectionTitle('Performance', 'Runtime measurements used to spot simulation, AI update, rendering, and memory bottlenecks.')}<div class="stats-cards" data-stats-performance></div><canvas class="stats-chart stats-chart--performance" data-stats-performance-chart></canvas></section>
      <div class="stats-export"><button data-stats-json>EXPORT JSON</button><button data-stats-csv>EXPORT CSV</button><button class="button--danger" data-stats-clear>CLEAR STATISTICS</button></div>`;

    this.tooltip = document.createElement('div');
    this.tooltip.className = 'stats-tooltip';
    this.tooltip.id = 'statistics-tooltip';
    this.tooltip.role = 'tooltip';
    this.tooltip.hidden = true;
    document.body.append(this.tooltip);
    this.bindTooltips();

    this.line = new LineChart(this.require<HTMLCanvasElement>('[data-stats-line]'));
    this.performanceLine = new LineChart(this.require<HTMLCanvasElement>('[data-stats-performance-chart]'));
    this.bars = new BarChart(this.require<HTMLCanvasElement>('[data-stats-bars]'));
    this.require<HTMLSelectElement>('[data-stats-metric]').addEventListener('change', (event) => {
      this.metric = (event.currentTarget as HTMLSelectElement).value as StatsMetric;
      this.invalidate();
    });
    this.require<HTMLInputElement>('[data-stats-selected]').addEventListener('change', (event) => {
      this.selectedOnly = (event.currentTarget as HTMLInputElement).checked;
      this.invalidate();
    });
    this.require('[data-stats-json]').addEventListener('click', () => actions.onExport('json'));
    this.require('[data-stats-csv]').addEventListener('click', () => actions.onExport('csv'));
    this.require('[data-stats-clear]').addEventListener('click', () => { actions.onClear(); this.invalidate(); });
    this.require('[data-stats-clear-crashes]').addEventListener('click', () => { actions.onClearCrashPoints(); this.lastKey = ''; });
    this.require<HTMLInputElement>('[data-stats-show-crashes]').addEventListener('change', (event) => actions.onCrashPointVisibility((event.currentTarget as HTMLInputElement).checked));
  }

  update(data: StatsViewData, selected: AIFamilyKind): void {
    this.latest = data;
    this.currentSelected = selected;
    if (!this.initialized) {
      for (const family of data.families) this.enabled.add(family.kind);
      this.initialized = true;
    }
    this.notifyDisplayedFamilies(selected);
    const key = `${data.sampleCount}:${data.crashEvents.length}:${this.metric}:${this.selectedOnly}:${selected}:${[...this.enabled].join(',')}`;
    if (key === this.lastKey) return;
    const now=performance.now();
    if(now<this.nextVisibilityCheckAt)return;
    this.nextVisibilityCheckAt=now+DEFAULT_UI_REFRESH_CONFIG.statisticsPanelRefreshMs;
    if(!this.isVisible())return;
    this.lastKey = key;

    const families = data.families.filter((family) => (!this.selectedOnly || family.kind === selected) && this.enabled.has(family.kind));
    const kinds = new Set(families.map((family) => family.kind));
    const snapshots = data.snapshots.filter((item) => kinds.has(item.familyKind));
    const latest = families.map((family) => latestFor(data.snapshots, family.kind)).filter((item): item is FamilyStatsSnapshot => Boolean(item));
    this.renderFamilyToggles(data, selected);

    const overview = aggregateOverview(latest, data.snapshots);
    const overviewValues: DescribedValue[] = [
      ['Best family', overview.bestFamily, 'The family with the highest all-time best score among the currently displayed families.'],
      ['All-time best', Math.round(overview.bestScore).toLocaleString('en-US'), 'The highest score recorded by any displayed family, rounded to a whole number.'],
      ['Most laps', overview.mostLapsCount > 0 ? `${overview.mostLaps} · ${overview.mostLapsCount}` : '—', 'The family with the most completed laps across the retained training history. This remains empty until at least one lap is completed.'],
      ['Most reliable', overview.reliabilityScore === null ? '—' : `${overview.mostReliable} · ${percent(overview.reliabilityScore)}`, 'Long-term reliability based on completed laps compared with crashes and stuck agents across retained episodes and generations. Small samples are balanced to avoid misleading winners.'],
      ['Fastest learner', overview.fastestLearner, 'The family whose all-time best score improved the most since its first recorded snapshot.'],
      ['Active AI', `${overview.totalActive} / ${overview.totalAgents}`, 'The number of currently active agents divided by the total agents in the displayed families.'],
    ];
    this.require('[data-stats-overview]').innerHTML = overviewValues.map(card).join('');

    const series: ChartSeries[] = families.map((family) => ({
      label: family.name,
      color: family.color,
      points: snapshots.filter((item) => item.familyKind === family.kind).map((item) => ({ x: item.timestamp, y: Number(item[this.metric]) || 0 })),
    }));
    this.line?.draw(series);
    this.bars?.draw(latest.map((item) => ({
      label: item.familyName,
      value: Number(item[this.metric]) || 0,
      color: data.families.find((family) => family.kind === item.familyKind)?.color ?? '#fff',
    })));

    const neatFamily = families.find(family => family.kind === 'neat');
    const neatSection = this.require<HTMLElement>('[data-stats-neat-section]');
    neatSection.hidden = !neatFamily;
    if (neatFamily) {
      const diagnostics = neatFamily.sections
        .filter(section => section.title === 'Species' || section.title === 'Genome' || section.title === 'Evolution' || section.title === 'Generation End')
        .flatMap(section => section.metrics)
        .filter(item => ['Species count', 'Best nodes', 'Connections', 'Enabled connections', 'Innovation counter', 'Weight mutation', 'Add node', 'Add connection',
          'Reason', 'Off track', 'Stuck', 'Max steps', 'Lap complete', 'Family timeout', 'Manual next', 'Invalid output', 'Invalid state'].includes(item.label));
      this.require('[data-stats-neat]').innerHTML = diagnostics.map(item => card([
        item.label,
        item.value,
        `Current NEAT ${item.label.toLowerCase()} value from the latest family snapshot.`,
      ])).join('');
    }

    this.require('[data-stats-survival]').innerHTML = latest.map((item) => row(
      item.familyName,
      `${Math.round(item.survivalRate * 100)}% active · ${item.crashCount} crashed · ${item.stuckCount} stuck · ${item.completedLaps} laps`,
    )).join('') || empty();
    this.require('[data-stats-crash-count]').textContent = `${data.crashEvents.length} points`;
    this.require('[data-stats-progress]').innerHTML = latest.map((item) => row(
      item.familyName,
      `average ${percent(item.averageProgress)} · best ${percent(item.bestProgress)} · speed ${Math.round(item.averageSpeed)}`,
    )).join('') || empty();

    const perf = data.performance.at(-1);
    const performanceValues: DescribedValue[] = [
      ['FPS', perf ? perf.fps.toFixed(0) : '—', 'Frames rendered per second. Higher is smoother; around 60 FPS is the usual target.'],
      ['Frame time', perf ? `${perf.frameTime.toFixed(1)} ms` : '—', 'Total time required for one frame. At 60 FPS the available budget is about 16.7 ms.'],
      ['Update', perf ? `${perf.updateTime.toFixed(1)} ms` : '—', 'CPU time spent updating the simulation during the latest measured frame.'],
      ['AI update', perf ? `${perf.aiUpdateTime.toFixed(1)} ms` : '—', 'CPU time spent specifically on AI decisions and training updates.'],
      ['Render', perf ? `${perf.renderTime.toFixed(1)} ms` : '—', 'CPU time spent drawing the track, cars, effects, and overlays.'],
      ['Active / rendered AI', perf ? `${perf.activeAgents} / ${perf.renderedAgents}` : '—', 'The number of agents still running compared with the number currently drawn on the canvas.'],
      ['Visualization', perf ? visualizationLabel(perf.renderedMode) : '—', 'The active filter that decides which AI cars are visible on the canvas.'],
      ['Memory', perf?.memoryMb ? `${perf.memoryMb.toFixed(1)} MB` : 'unavailable', 'Approximate JavaScript heap usage when the browser exposes memory statistics.'],
    ];
    this.require('[data-stats-performance]').innerHTML = performanceValues.map(card).join('');
    this.performanceLine?.draw([
      { label: 'FPS', color: '#6ee7a2', points: data.performance.map((item) => ({ x: item.timestamp, y: item.fps })) },
      { label: 'Frame ms', color: '#ffca69', points: data.performance.map((item) => ({ x: item.timestamp, y: item.frameTime })) },
    ]);
  }

  private renderFamilyToggles(data: StatsViewData, selected: AIFamilyKind): void {
    const container = this.require('[data-stats-families]');
    container.innerHTML = data.families.map((family) => `<label style="--family-color:${family.color}"><input type="checkbox" data-stats-family="${family.kind}" ${this.enabled.has(family.kind) ? 'checked' : ''} ${this.selectedOnly && family.kind !== selected ? 'disabled' : ''}/>${family.name}</label>`).join('');
    container.querySelectorAll<HTMLInputElement>('[data-stats-family]').forEach((input) => input.addEventListener('change', () => {
      const kind = input.dataset.statsFamily as AIFamilyKind;
      if (input.checked) this.enabled.add(kind); else this.enabled.delete(kind);
      this.invalidate();
    }));
  }

  private invalidate(): void {
    this.lastKey = '';
    this.nextVisibilityCheckAt=0;
    if (this.latest) this.update(this.latest, this.currentSelected);
  }

  private isVisible():boolean {
    const panel=this.root.closest<HTMLElement>('.panel');
    return Boolean(panel&&panel.style.display!=='none'&&!panel.classList.contains('panel--collapsed'));
  }

  private notifyDisplayedFamilies(selected:AIFamilyKind):void {
    const families=[...this.enabled].filter((kind)=>!this.selectedOnly||kind===selected);
    const key=[...families].sort().join(',');
    if(key===this.displayedFamilyKey)return;
    this.displayedFamilyKey=key;
    this.actions.onCrashPointFamiliesChange(new Set(families));
  }

  private bindTooltips():void {
    const findIcon=(target:EventTarget|null):HTMLElement|undefined=>target instanceof Element
      ? target.closest<HTMLElement>('.stats-help') ?? undefined
      : undefined;
    const showFromPointer=(event:PointerEvent):void=>{
      const icon=findIcon(event.target);
      if(icon&&this.root.contains(icon)){this.showTooltip(icon);return;}
      this.hideTooltip();
    };
    this.root.addEventListener('pointerover',showFromPointer);
    this.root.addEventListener('pointermove',showFromPointer);
    this.root.addEventListener('pointerleave',()=>this.hideTooltip());
    this.root.addEventListener('focusin',(event)=>{const icon=findIcon(event.target);if(icon)this.showTooltip(icon);});
    this.root.addEventListener('focusout',()=>this.hideTooltip());
    this.root.addEventListener('scroll',()=>this.hideTooltip(),true);
  }

  private showTooltip(icon:HTMLElement):void {
    const description=icon.dataset.tooltip;
    if(!description)return;
    if(this.tooltipAnchor!==icon)this.tooltipAnchor?.removeAttribute('aria-describedby');
    this.tooltipAnchor=icon;
    this.tooltip.textContent=description;
    this.tooltip.hidden=false;
    icon.setAttribute('aria-describedby',this.tooltip.id);
    const anchor=icon.getBoundingClientRect();
    const bounds=this.tooltip.getBoundingClientRect();
    const margin=12;
    let left=anchor.left;
    if(left+bounds.width>window.innerWidth-margin)left=anchor.right-bounds.width;
    left=Math.max(margin,Math.min(left,window.innerWidth-bounds.width-margin));
    let top=anchor.bottom+8;
    if(top+bounds.height>window.innerHeight-margin)top=anchor.top-bounds.height-8;
    top=Math.max(margin,Math.min(top,window.innerHeight-bounds.height-margin));
    this.tooltip.style.left=`${Math.round(left)}px`;
    this.tooltip.style.top=`${Math.round(top)}px`;
  }

  private hideTooltip():void {
    this.tooltipAnchor?.removeAttribute('aria-describedby');
    this.tooltipAnchor=undefined;
    this.tooltip.hidden=true;
  }

  private require<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing statistics element: ${selector}`);
    return element;
  }
}

function latestFor(items: FamilyStatsSnapshot[], kind: AIFamilyKind): FamilyStatsSnapshot | undefined {
  for (let index = items.length - 1; index >= 0; index -= 1) if (items[index].familyKind === kind) return items[index];
  return undefined;
}

function percent(value: number): string { return `${(value * 100).toFixed(1)}%`; }
function card([label, value, description]: DescribedValue): string { return `<span><small>${label}${helpIcon(description)}</small><b>${value}</b></span>`; }
function row(label: string, value: string): string { return `<div><b>${label}</b><span>${value}</span></div>`; }
function sectionTitle(label: string, description: string): string { return `<h3>${label}${helpIcon(description)}</h3>`; }
function helpIcon(description: string): string { return `<span class="stats-help" tabindex="0" role="img" aria-label="Help: ${escapeAttribute(description)}" data-tooltip="${escapeAttribute(description)}">?</span>`; }
function escapeAttribute(value: string): string { return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'); }
function empty(): string { return '<div class="stats-empty">Not enough data yet</div>'; }
function visualizationLabel(mode: string): string { return ({ showAll: 'All agents', showBestOnly: 'Best only', showTop10: 'Top 10', showTop25: 'Top 25', showActiveOnly: 'Active only', hideAI: 'AI hidden', showSelectedFamilyOnly: 'Selected family' } as Record<string, string>)[mode] ?? mode; }
