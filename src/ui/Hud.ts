import type { CarState } from '../car/Car';
import type { QLearningStats } from '../ai/q-learning/QLearningFamily';
import type { NeuralNetworkStats } from '../ai/neural/NeuralNetworkTypes';
import type { TrainingStorageStatus } from '../ai/storage/TrainingStorage';
import type { DQNStats } from '../ai/dqn/DQNTypes';
import type { DecisionTreeStats } from '../ai/decision-tree/DecisionTreeTypes';
import type { GeneticStats } from '../ai/genetic/GeneticTypes';
import type { NEATStats } from '../ai/neat/NEATTypes';
import type { CameraFollowMode, CameraState } from '../game/Camera';
import { HudLayoutStorage, type HudPanelVisibility } from './HudLayoutStorage';
import { HudPanel } from './HudPanel';
import { applyScopedStatistics, createFamilySummaries, type AIFamilyAction, type AIFamilyKind, type AIFamilyPanelActionId, type AIFamilySummary } from './AIFamilyUI';
import { DEFAULT_AI_VISUALIZATION_MODE, type AIVisualizationMode } from './AIVisualizationSettings';
import type { StatsViewData } from '../stats/StatsTypes';
import { StatisticsPanel } from './statistics/StatisticsPanel';
import type { TrackDebugKey } from '../track/Track';
import type { TrackGenerationSettings } from '../track/TrackGenerationSettings';
import type { TrackSectorType } from '../track/TrackLayoutTypes';
import { DEFAULT_UI_REFRESH_CONFIG } from './UIRefreshConfig';

export type TrackHudState={template:string;seed:string;length:number;corners:number;checkpoints:number;longestStraight:number;difficulty:string;validation:string;lengthCategory:string;shapeProfile:string;sectors:TrackSectorType[];slowCorners:number;mediumCorners:number;fastCorners:number;hairpins:number;chicanes:number;esses:number;doubleApex:number;similarity:number;generationAttempts:number;settings:TrackGenerationSettings};

type HudActions = {
  onResetCar: () => void;
  onNewTrack: () => void;
  onSaveTraining: () => void;
  onLoadTraining: () => void;
  onExportTraining: () => void;
  onImportTraining: (file: File) => void;
  onClearTraining: () => void;
  onClearDQNReplay: () => void;
  onCameraMode: (mode: CameraFollowMode) => void;
  onToggleCameraFollow: () => void;
  onResetCamera: () => void;
  onResetCameraZoom: () => void;
  onViewBestDecisionTree: () => string;
  onViewBestGenetic: () => string;
  onViewBestNEAT: () => string;
  onGenerateFormulaTrack: () => void;
  onRegenerateTrack: () => void;
  onGenerateTrackSeed: (seed: string) => void;
  initialTrackDebug: Readonly<Record<TrackDebugKey,boolean>>;
  onTrackDebug: (key:TrackDebugKey, value:boolean) => void;
  onGenerateVeryDifferentTrack: () => void;
  onTrackSettingsChange: (settings:TrackGenerationSettings) => void;
  onFitTrack: () => void;
  onFamilyAction: (kind:AIFamilyKind, action:AIFamilyAction) => void;
  onAllFamilies: (action:'start'|'stop'|'reset'|'next') => void;
  onAIVisualization: (mode:AIVisualizationMode, selected:AIFamilyKind) => void;
  onExportStats: (format:'json'|'csv') => void;
  onClearStats: () => void;
  onClearCrashPoints: () => void;
  initialCrashPointVisibility: boolean;
  onCrashPointVisibility: (visible:boolean) => void;
  onDisplayedFamiliesChange: (families:ReadonlySet<AIFamilyKind>) => void;
};

export class Hud {
  private readonly speedValue: HTMLElement;
  private readonly statusValue: HTMLElement;
  private readonly statusText: HTMLElement;
  private readonly progressValue: HTMLElement;
  private readonly progressFill: HTMLElement;
  private readonly storageStatus: HTMLElement;
  private readonly storageTime: HTMLElement;
  private readonly storageMessage: HTMLElement;
  private readonly storageDQN: HTMLElement;
  private readonly storageQLearning: HTMLElement;
  private readonly storageNeuralNetwork: HTMLElement;
  private readonly cameraZoom: HTMLElement;
  private readonly cameraMode: HTMLElement;
  private readonly cameraTarget: HTMLElement;
  private readonly cameraModeSelect: HTMLSelectElement;
  private readonly storageDecisionTree: HTMLElement;
  private readonly storageGenetic: HTMLElement;
  private readonly storageNEAT: HTMLElement;
  private readonly trackValues: Record<string, HTMLElement>;
  private readonly trackSeedInput: HTMLInputElement;
  private readonly trackSettingsRoot: HTMLElement;
  private readonly panels: HudPanel[];
  private readonly summaryRoot: HTMLElement;
  private readonly detailsRoot: HTMLElement;
  private readonly panelMenu: HTMLElement;
  private readonly panelMenuToggle: HTMLButtonElement;
  private readonly panelMenuItems: HTMLElement;
  private readonly visualizationSelect: HTMLSelectElement;
  private readonly statisticsPanel: StatisticsPanel;
  private selectedFamily: AIFamilyKind = 'qLearning';
  private panelVisibility: HudPanelVisibility = {};
  private visualizationMode: AIVisualizationMode = DEFAULT_AI_VISUALIZATION_MODE;
  private latestFamilies: AIFamilySummary[] = [];
  private nextFamilySnapshotAt = 0;
  private forceFamilyRender = true;
  private lastFamilySummaryMarkup = '';
  private lastSelectedFamilyMarkup = '';
  private lastNEATStateRevision = -1;

  constructor(
    root: HTMLElement,
    actions: HudActions,
  ) {
    root.innerHTML = `
      <div class="hud__brand">
        <span class="hud__eyebrow">AI RACING SANDBOX</span>
        <strong>RaceLab <i>01</i></strong>
      </div>

      <div class="ui-toolbar">
        <button type="button" class="panel-menu-toggle" data-panel-menu-toggle aria-expanded="false" aria-controls="panel-menu"><span aria-hidden="true">☰</span> PANELS</button>
        <div class="panel-menu" id="panel-menu" data-panel-menu hidden>
          <strong>HUD PANELS</strong>
          <div class="panel-menu__items" data-panel-menu-items></div>
        </div>
      </div>

      <div class="hud__family-summary panel"><div data-family-summary></div></div>
      <div class="hud__family-details panel"><div data-family-details></div></div>
      <div class="hud__statistics panel"><div data-statistics-root></div></div>

      <div class="hud__telemetry panel">
        <div class="metric metric--speed">
          <span>SPEED</span>
          <strong><b data-speed>0</b> <small>km/h</small></strong>
        </div>
        <div class="metric">
          <span>STATUS</span>
          <strong class="status status--ok" data-status><i></i><span data-status-text>ON TRACK</span></strong>
        </div>
        <div class="metric metric--progress">
          <span>PROGRESS</span>
          <strong data-progress>0%</strong>
          <div class="progress-track"><i data-progress-fill></i></div>
        </div>
        <div class="hud__actions">
          <button type="button" data-reset><span>↺</span> RESET CAR</button>
          <button type="button" class="button--primary" data-new-track><span>✦</span> NEW TRACK</button>
        </div>
      </div>

      <div class="hud__controls panel">
        <span class="panel__label">CONTROLS</span>
        <div class="key-row">
          <div class="key-cluster">
            <kbd>W</kbd>
            <span><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span>
          </div>
          <div class="key-description"><b>DRIVING</b><small>or arrow keys</small></div>
        </div>
        <div class="shortcut"><kbd>SPACE</kbd><span>Reset car</span></div>
        <div class="shortcut"><kbd>R</kbd><span>New random track</span></div>
      </div>

      <div class="hud__camera panel">
        <div class="camera-summary">
          <div><span>ZOOM</span><b data-camera-zoom>1.00×</b></div>
          <div><span>MODE</span><b data-camera-mode>FOLLOW</b></div>
          <div><span>TARGET</span><b data-camera-target>Player</b></div>
        </div>
        <label class="camera-mode-select">
          <span>FOLLOW TARGET</span>
          <select data-camera-mode-select>
            <option value="followPlayer">Player</option>
            <option value="followBestQLearning">Best Q-learning</option>
            <option value="followBestNeural">Best neural network</option>
            <option value="followBestDQN">Best DQN</option>
            <option value="followBestDecisionTree">Best decision tree</option>
            <option value="followBestGenetic">Best genetic algorithm</option>
            <option value="followBestNEAT">Best NEAT</option>
            <option value="freeCamera">Free camera</option>
          </select>
        </label>
        <div class="camera-actions">
          <button type="button" data-camera-toggle>FREE / FOLLOW</button>
          <button type="button" data-camera-reset>RESET CAMERA</button>
          <button type="button" data-camera-zoom-reset>RESET ZOOM</button>
          <button type="button" data-camera-fit>FIT TRACK</button>
          <button type="button" class="button--danger" data-layout-reset>RESET UI LAYOUT</button>
        </div>
        <small>Wheel: zoom · right/middle drag: pan · I/J/K/L: move · F: follow · C: reset</small>
      </div>

      <div class="hud__track panel">
        <section class="track-section track-section--summary"><h3 class="track-section-header">TRACK SUMMARY</h3><div class="track-section-content track-stats track-stats--compact"><span>ARCHETYPE <b data-track-template>—</b></span><span>SEED <b data-track-seed>—</b></span><span>LENGTH <b data-track-length>0</b></span><span>DIFFICULTY <b data-track-difficulty>—</b></span></div></section>
        <section class="track-section"><h3 class="track-section-header">TRACK ACTIONS</h3><div class="track-section-content track-actions"><button type="button" data-track-new>NEW FORMULA TRACK</button><button type="button" data-track-regenerate>SAME SEED</button><button type="button" class="track-different" data-track-very-different>GENERATE VERY DIFFERENT TRACK</button></div></section>
        <section class="track-section"><h3 class="track-section-header">SEED CONTROLS</h3><div class="track-section-content track-seed-controls"><input data-track-seed-input placeholder="Track seed"/><button type="button" data-track-from-seed>GENERATE FROM SEED</button></div></section>
        <details class="track-section track-advanced"><summary class="track-section-header">ADVANCED TRACK DETAILS</summary><div class="track-section-content track-stats"><span>LENGTH CATEGORY <b data-track-length-category>—</b></span><span>SHAPE PROFILE <b data-track-shape-profile>—</b></span><span>SECTORS <b data-track-sectors>—</b></span><span>CORNERS <b data-track-corners>0</b></span><span>SLOW / MEDIUM / FAST <b data-track-corner-mix>0 / 0 / 0</b></span><span>HAIRPINS <b data-track-hairpins>0</b></span><span>CHICANES <b data-track-chicanes>0</b></span><span>ESSES <b data-track-esses>0</b></span><span>DOUBLE APEX <b data-track-double-apex>0</b></span><span>CHECKPOINTS <b data-track-checkpoints>0</b></span><span>LONGEST STRAIGHT <b data-track-straight>0</b></span><span>SIMILARITY <b data-track-similarity>0%</b></span><span>ATTEMPTS <b data-track-attempts>0</b></span><span>VALIDATION <b data-track-validation>—</b></span></div></details>
        <details class="track-section track-generation-settings"><summary class="track-section-header">GENERATION SETTINGS</summary><div class="track-section-content" data-track-settings><label>Style<select data-track-setting="style"><option value="random">Random</option><option value="highSpeed">High speed</option><option value="technical">Technical</option><option value="balanced">Balanced</option><option value="street">Street</option><option value="training">Training</option><option value="endurance">Endurance</option></select></label><label>Length<select data-track-setting="length"><option value="random">Random</option><option value="short">Short</option><option value="medium">Medium</option><option value="long">Long</option></select></label><label>Complexity<select data-track-setting="complexity"><option value="simple">Simple</option><option value="medium">Medium</option><option value="complex">Complex</option></select></label><label><input type="checkbox" data-track-setting="allowChicanes" checked/> Chicanes</label><label><input type="checkbox" data-track-setting="allowHairpins" checked/> Hairpins</label><label><input type="checkbox" data-track-setting="allowEsses" checked/> Esses</label><label><input type="checkbox" data-track-setting="avoidSimilar" checked/> Avoid similar tracks</label></div></details>
        <details class="track-section track-debug-section"><summary class="track-section-header">DEBUG OVERLAYS</summary><div class="track-section-content track-debug"><label><input type="checkbox" data-track-debug="centerLine" ${actions.initialTrackDebug.centerLine?'checked':''}/> Centerline</label><label><input type="checkbox" data-track-debug="checkpoints" ${actions.initialTrackDebug.checkpoints?'checked':''}/> Checkpoints</label><label><input type="checkbox" data-track-debug="nodes" ${actions.initialTrackDebug.nodes?'checked':''}/> Nodes</label><label><input type="checkbox" data-track-debug="segmentTypes" ${actions.initialTrackDebug.segmentTypes?'checked':''}/> Segment types</label><label><input type="checkbox" data-track-debug="cornerTypes" ${actions.initialTrackDebug.cornerTypes?'checked':''}/> Corner types</label><label><input type="checkbox" data-track-debug="apexes" ${actions.initialTrackDebug.apexes?'checked':''}/> Apex points</label><label><input type="checkbox" data-track-debug="validation" ${actions.initialTrackDebug.validation?'checked':''}/> Validation</label></div></details>
      </div>

      <div class="hud__storage panel">
        <div class="storage-header">
          <div><span class="panel__label">TRAINING STORAGE</span><b data-storage-status>NO SAVE</b></div>
          <i data-storage-indicator></i>
        </div>
        <span class="storage-time" data-storage-time>—</span>
        <span class="storage-message" data-storage-message>No saved training</span>
        <span class="storage-q-learning" data-storage-q-learning>Q-learning data: none</span>
        <span class="storage-neural" data-storage-neural>Neural network data: none</span>
        <span class="storage-dqn" data-storage-dqn>DQN data: none</span>
        <span class="storage-tree" data-storage-tree>Decision tree data: none</span>
        <span class="storage-genetic" data-storage-genetic>Genetic data: none</span>
        <span class="storage-neat" data-storage-neat>NEAT data: none</span>
        <div class="storage-actions">
          <button type="button" data-training-save>SAVE</button>
          <button type="button" data-training-load>LOAD</button>
          <button type="button" data-training-export>EXPORT JSON</button>
          <button type="button" data-training-import-button>IMPORT JSON</button>
          <button type="button" class="button--danger" data-training-clear>CLEAR</button>
        </div>
        <input type="file" accept="application/json,.json" hidden data-training-import />
      </div>

      <dialog class="tree-dialog" data-tree-dialog>
        <header><strong>BEST DECISION TREE</strong><button type="button" data-tree-dialog-close>×</button></header>
        <textarea readonly spellcheck="false" data-tree-text></textarea>
      </dialog>
      <dialog class="tree-dialog" data-genetic-dialog><header><strong>BEST GENOME</strong><button type="button" data-genetic-dialog-close>×</button></header><textarea readonly spellcheck="false" data-genetic-text></textarea></dialog>
      <dialog class="tree-dialog" data-neat-dialog><header><strong>BEST NEAT GENOME</strong><button type="button" data-neat-dialog-close>×</button></header><textarea readonly spellcheck="false" data-neat-text></textarea></dialog>

      <div class="bottom-action-bar">
        <button type="button" data-bottom-car-reset>↺ CAR</button><button type="button" data-bottom-track>✦ TRACK</button>
        <button type="button" data-all-action="start">▶ START ALL</button><button type="button" data-all-action="stop">■ STOP ALL</button><button type="button" data-all-action="reset">↺ RESET ALL</button><button type="button" data-all-action="next" title="Advance every family to its next episode or generation">⏭ NEXT ALL</button>
        <select data-ai-visualization><option value="showBestOnly">Best only</option><option value="showTop10" selected>Top 10</option><option value="showTop25">Top 25</option><option value="showSelectedFamilyOnly">Selected family</option><option value="hideAI">Hide AI</option></select>
      </div>

    `;

    this.speedValue = Hud.requireElement(root, '[data-speed]');
    this.statusValue = Hud.requireElement(root, '[data-status]');
    this.statusText = Hud.requireElement(root, '[data-status-text]');
    this.progressValue = Hud.requireElement(root, '[data-progress]');
    this.progressFill = Hud.requireElement(root, '[data-progress-fill]');
    this.storageStatus = Hud.requireElement(root, '[data-storage-status]');
    this.storageTime = Hud.requireElement(root, '[data-storage-time]');
    this.storageMessage = Hud.requireElement(root, '[data-storage-message]');
    this.storageQLearning = Hud.requireElement(root, '[data-storage-q-learning]');
    this.storageNeuralNetwork = Hud.requireElement(root, '[data-storage-neural]');
    this.storageDQN = Hud.requireElement(root, '[data-storage-dqn]');
    this.cameraZoom = Hud.requireElement(root, '[data-camera-zoom]');
    this.cameraMode = Hud.requireElement(root, '[data-camera-mode]');
    this.cameraTarget = Hud.requireElement(root, '[data-camera-target]');
    this.cameraModeSelect = Hud.requireElement(root, '[data-camera-mode-select]');
    this.storageDecisionTree = Hud.requireElement(root, '[data-storage-tree]');
    this.storageGenetic = Hud.requireElement(root, '[data-storage-genetic]');
    this.storageNEAT = Hud.requireElement(root, '[data-storage-neat]');
    this.trackValues = Object.fromEntries(['template','seed','length','corners','checkpoints','straight','difficulty','validation','length-category','shape-profile','sectors','corner-mix','hairpins','chicanes','esses','double-apex','similarity','attempts'].map(key=>[key,Hud.requireElement(root,`[data-track-${key}]`)]));
    this.trackSeedInput = Hud.requireElement(root, '[data-track-seed-input]');
    this.trackSettingsRoot = Hud.requireElement(root,'[data-track-settings]');
    this.summaryRoot = Hud.requireElement(root,'[data-family-summary]');
    this.detailsRoot = Hud.requireElement(root,'[data-family-details]');
    this.panelMenu = Hud.requireElement(root,'[data-panel-menu]');
    this.panelMenuToggle = Hud.requireElement(root,'[data-panel-menu-toggle]');
    this.panelMenuItems = Hud.requireElement(root,'[data-panel-menu-items]');
    this.visualizationSelect = Hud.requireElement(root,'[data-ai-visualization]');
    this.statisticsPanel = new StatisticsPanel(Hud.requireElement(root,'[data-statistics-root]'),{onExport:actions.onExportStats,onClear:actions.onClearStats,onClearCrashPoints:actions.onClearCrashPoints,initialCrashPointVisibility:actions.initialCrashPointVisibility,onCrashPointVisibility:actions.onCrashPointVisibility,onDisplayedFamiliesChange:actions.onDisplayedFamiliesChange});

    Hud.requireElement<HTMLButtonElement>(root, '[data-reset]').addEventListener('click', actions.onResetCar);
    Hud.requireElement<HTMLButtonElement>(root, '[data-new-track]').addEventListener(
      'click',
      actions.onNewTrack,
    );
    Hud.requireElement<HTMLButtonElement>(root, '[data-training-save]').addEventListener(
      'click',
      actions.onSaveTraining,
    );
    Hud.requireElement<HTMLButtonElement>(root, '[data-training-load]').addEventListener(
      'click',
      actions.onLoadTraining,
    );
    Hud.requireElement<HTMLButtonElement>(root, '[data-training-export]').addEventListener(
      'click',
      actions.onExportTraining,
    );
    Hud.requireElement<HTMLButtonElement>(root, '[data-training-clear]').addEventListener(
      'click',
      actions.onClearTraining,
    );
    const importInput = Hud.requireElement<HTMLInputElement>(root, '[data-training-import]');
    Hud.requireElement<HTMLButtonElement>(root, '[data-training-import-button]').addEventListener(
      'click',
      () => importInput.click(),
    );
    importInput.addEventListener('change', () => {
      const file = importInput.files?.[0];
      if (file) actions.onImportTraining(file);
      importInput.value = '';
    });
    this.cameraModeSelect.addEventListener('change', () => {
      actions.onCameraMode(this.cameraModeSelect.value as CameraFollowMode);
    });
    Hud.requireElement<HTMLButtonElement>(root, '[data-camera-toggle]').addEventListener(
      'click',
      actions.onToggleCameraFollow,
    );
    Hud.requireElement<HTMLButtonElement>(root, '[data-camera-reset]').addEventListener(
      'click',
      actions.onResetCamera,
    );
    Hud.requireElement<HTMLButtonElement>(root, '[data-camera-zoom-reset]').addEventListener(
      'click',
      actions.onResetCameraZoom,
    );
    Hud.requireElement<HTMLButtonElement>(root,'[data-camera-fit]').addEventListener('click',actions.onFitTrack);
    const treeDialog = Hud.requireElement<HTMLDialogElement>(root, '[data-tree-dialog]');
    const treeText = Hud.requireElement<HTMLTextAreaElement>(root, '[data-tree-text]');
    Hud.requireElement<HTMLButtonElement>(root, '[data-tree-dialog-close]').addEventListener(
      'click',
      () => treeDialog.close(),
    );
    const geneticDialog = Hud.requireElement<HTMLDialogElement>(root, '[data-genetic-dialog]');
    const geneticText = Hud.requireElement<HTMLTextAreaElement>(root, '[data-genetic-text]');
    Hud.requireElement<HTMLButtonElement>(root, '[data-genetic-dialog-close]').addEventListener('click', () => geneticDialog.close());
    const neatDialog = Hud.requireElement<HTMLDialogElement>(root, '[data-neat-dialog]');
    const neatText = Hud.requireElement<HTMLTextAreaElement>(root, '[data-neat-text]');
    Hud.requireElement<HTMLButtonElement>(root, '[data-neat-dialog-close]').addEventListener('click', () => neatDialog.close());
    this.detailsRoot.addEventListener('click',(event)=>{
      const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-family-panel-action]');
      if(!button||button.disabled)return;
      const action=button.dataset.familyPanelAction as AIFamilyPanelActionId;
      if(action==='start'||action==='stop'||action==='reset'||action==='next')actions.onFamilyAction(this.selectedFamily,action);
      else if(action==='clearReplay')actions.onClearDQNReplay();
      else if(action==='viewBestTree'){treeText.value=actions.onViewBestDecisionTree();treeDialog.showModal();}
      else if(action==='viewBestGenome'){geneticText.value=actions.onViewBestGenetic();geneticDialog.showModal();}
      else if(action==='viewBestNEATGenome'){neatText.value=actions.onViewBestNEAT();neatDialog.showModal();}
      this.forceFamilyRender=true;
    });
    Hud.requireElement<HTMLButtonElement>(root,'[data-track-new]').addEventListener('click',actions.onGenerateFormulaTrack);
    Hud.requireElement<HTMLButtonElement>(root,'[data-track-regenerate]').addEventListener('click',actions.onRegenerateTrack);
    Hud.requireElement<HTMLButtonElement>(root,'[data-track-from-seed]').addEventListener('click',()=>actions.onGenerateTrackSeed(this.trackSeedInput.value));
    Hud.requireElement<HTMLButtonElement>(root,'[data-track-very-different]').addEventListener('click',actions.onGenerateVeryDifferentTrack);
    root.querySelectorAll<HTMLInputElement>('[data-track-debug]').forEach(input=>input.addEventListener('change',()=>actions.onTrackDebug(input.dataset.trackDebug as TrackDebugKey,input.checked)));
    this.trackSettingsRoot.querySelectorAll<HTMLInputElement|HTMLSelectElement>('[data-track-setting]').forEach(input=>input.addEventListener('change',()=>actions.onTrackSettingsChange(this.readTrackSettings())));
    this.visualizationSelect.addEventListener('change',()=>{this.visualizationMode=this.visualizationSelect.value as AIVisualizationMode;actions.onAIVisualization(this.visualizationMode,this.selectedFamily);});
    this.summaryRoot.addEventListener('pointerdown',(event)=>{const target=(event.target as HTMLElement).closest<HTMLElement>('[data-family-kind]');if(!target)return;this.selectedFamily=target.dataset.familyKind as AIFamilyKind;actions.onAIVisualization(this.visualizationMode,this.selectedFamily);this.renderFamilySummary();this.renderSelectedFamily();});
    Hud.requireElement(root,'[data-bottom-car-reset]').addEventListener('click',actions.onResetCar);
    Hud.requireElement(root,'[data-bottom-track]').addEventListener('click',actions.onGenerateFormulaTrack);
    root.querySelectorAll<HTMLElement>('[data-all-action]').forEach(button=>button.addEventListener('click',()=>{actions.onAllFamilies(button.dataset.allAction as 'start'|'stop'|'reset'|'next');this.forceFamilyRender=true;}));

    const savedLayout = HudLayoutStorage.load();
    const panelDefinitions: Array<[string, string, string, boolean?]> = [
      ['player', '.hud__telemetry', 'PLAYER STATUS'],
      ['storage', '.hud__storage', 'TRAINING STORAGE', true],
      ['controls', '.hud__controls', 'CONTROLS / HELP', true],
      ['camera', '.hud__camera', 'CAMERA CONTROLS'],
      ['track', '.hud__track', 'FORMULA TRACK'],
      ['ai-summary','.hud__family-summary','AI FAMILIES'],
      ['family-details','.hud__family-details','SELECTED FAMILY'],
      ['statistics','.hud__statistics','STATISTICS',true],
    ];
    this.panels = panelDefinitions.map(([id, selector, title, defaultCollapsed]) =>
      new HudPanel(
        id,
        Hud.requireElement(root, selector),
        title,
        savedLayout[id],
        () => this.savePanelLayout(),
        defaultCollapsed,
      ),
    );
    const savedVisibility = HudLayoutStorage.loadVisibility();
    this.panelVisibility = Object.fromEntries(
      panelDefinitions.map(([id]) => [id, savedVisibility[id] ?? DEFAULT_VISIBLE_PANELS.has(id)]),
    );
    this.applyPanelVisibility();
    this.renderPanelMenu(panelDefinitions.map(([id, , title]) => ({ id, title })));
    this.panelMenuToggle.addEventListener('click', () => this.setPanelMenuOpen(this.panelMenu.hidden));
    this.panelMenuItems.addEventListener('change', (event) => {
      const input = (event.target as HTMLElement).closest<HTMLInputElement>('[data-panel-visibility]');
      if (!input) return;
      this.panelVisibility[input.dataset.panelVisibility ?? ''] = input.checked;
      this.applyPanelVisibility();
      HudLayoutStorage.saveVisibility(this.panelVisibility);
    });
    document.addEventListener('pointerdown', (event) => {
      if (!(event.target as HTMLElement).closest('.ui-toolbar')) this.setPanelMenuOpen(false);
    });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') this.setPanelMenuOpen(false); });
    Hud.requireElement<HTMLButtonElement>(root, '[data-layout-reset]').addEventListener(
      'click',
      () => this.resetPanelLayout(),
    );
    actions.onAIVisualization(this.visualizationMode,this.selectedFamily);
  }

  update(
    state: CarState,
    qLearning: QLearningStats,
    neural: NeuralNetworkStats,
    dqn: DQNStats,
    decisionTree: DecisionTreeStats,
    genetic: GeneticStats,
    neat: NEATStats,
    track: TrackHudState,
    camera: CameraState,
    storage: TrainingStorageStatus,
    stats: StatsViewData,
  ): void {
    if(neat.stateRevision!==this.lastNEATStateRevision){this.lastNEATStateRevision=neat.stateRevision;this.forceFamilyRender=true;}
    this.statisticsPanel.update(stats,this.selectedFamily);
    const displayedSpeed = Math.round(Math.abs(state.speed) * 0.32);
    const progress = Math.max(0, Math.min(100, state.progress * 100));

    this.speedValue.textContent = displayedSpeed.toString();
    this.progressValue.textContent = `${progress.toFixed(1)}%`;
    this.progressFill.style.width = `${progress}%`;
    this.statusValue.className = `status ${state.crashed ? 'status--crashed' : 'status--ok'}`;
    this.statusText.textContent = state.crashed ? 'OFF TRACK' : 'ON TRACK';

    this.trackValues.template.textContent=track.template; this.trackValues.seed.textContent=track.seed;
    this.trackValues.length.textContent=`${Math.round(track.length)} px`; this.trackValues.corners.textContent=track.corners.toString();
    this.trackValues.checkpoints.textContent=track.checkpoints.toString(); this.trackValues.straight.textContent=`${Math.round(track.longestStraight)} px`;
    this.trackValues.difficulty.textContent=track.difficulty; this.trackValues.validation.textContent=track.validation;
    this.trackValues['length-category'].textContent=Hud.lengthCategoryLabel(track.lengthCategory);this.trackValues['shape-profile'].textContent=Hud.shapeProfileLabel(track.shapeProfile);this.trackValues.sectors.textContent=track.sectors.map(Hud.sectorLabel).join(' · ');this.trackValues['corner-mix'].textContent=`${track.slowCorners} / ${track.mediumCorners} / ${track.fastCorners}`;this.trackValues.hairpins.textContent=track.hairpins.toString();this.trackValues.chicanes.textContent=track.chicanes.toString();this.trackValues.esses.textContent=track.esses.toString();this.trackValues['double-apex'].textContent=track.doubleApex.toString();this.trackValues.similarity.textContent=`${Math.round(track.similarity*100)}%`;this.trackValues.attempts.textContent=track.generationAttempts.toString();
    this.syncTrackSettings(track.settings);
    if (document.activeElement !== this.trackSeedInput) this.trackSeedInput.value=track.seed;

    this.cameraZoom.textContent = `${camera.zoom.toFixed(2)}×`;
    this.cameraMode.textContent = camera.followMode === 'freeCamera' ? 'FREE' : 'FOLLOW';
    this.cameraTarget.textContent = camera.followTarget;
    this.cameraModeSelect.value = camera.followMode;

    this.storageStatus.textContent = storage.hasSavedData ? 'SAVE AVAILABLE' : 'NO SAVE';
    this.storageTime.textContent = storage.lastSavedAt
      ? new Date(storage.lastSavedAt).toLocaleString('hu-HU')
      : '—';
    this.storageMessage.textContent = storage.message;
    this.storageMessage.className = `storage-message${storage.isError ? ' storage-message--error' : ''}`;
    this.storageQLearning.textContent = `Q-learning data: ${storage.containsQLearning ? 'yes' : 'none'}`;
    this.storageNeuralNetwork.textContent = `Neural network data: ${storage.containsNeuralNetwork ? 'yes' : 'none'}`;
    this.storageDQN.textContent = `DQN data: ${storage.containsDQN ? 'yes' : 'none'}`;
    this.storageDecisionTree.textContent = `Decision tree data: ${storage.containsDecisionTree ? 'yes' : 'none'}`;
    this.storageGenetic.textContent = `Genetic data: ${storage.containsGenetic ? 'yes' : 'none'}`;
    this.storageNEAT.textContent = `NEAT data: ${storage.containsNEAT ? 'yes' : 'none'}`;
    const storageIndicator = this.storageStatus.parentElement?.nextElementSibling;
    storageIndicator?.classList.toggle('storage-indicator--saved', storage.hasSavedData);
    const now = performance.now();
    if (this.forceFamilyRender || now >= this.nextFamilySnapshotAt) {
      this.latestFamilies=applyScopedStatistics(createFamilySummaries(qLearning,neural,dqn,decisionTree,genetic,neat),stats.snapshots,stats.currentTrackRun?.trackRunId);
      if(this.forceFamilyRender||!this.summaryRoot.matches(':hover'))this.renderFamilySummary();
      if(this.forceFamilyRender||!this.detailsRoot.matches(':hover'))this.renderSelectedFamily();
      this.nextFamilySnapshotAt=now+Math.min(DEFAULT_UI_REFRESH_CONFIG.familyPanelRefreshMs,DEFAULT_UI_REFRESH_CONFIG.selectedFamilyPanelRefreshMs);
      this.forceFamilyRender=false;
    }
  }

  private renderFamilySummary(): void {
    if (!this.latestFamilies.length) return;
    const markup=`<div class="family-table family-table--summary"><div class="family-table__head"><span>Family</span><span>State</span><span>Gen./Ep.</span><span>Active</span><span>Episode best</span><span>Global best</span></div>${this.latestFamilies.map(f=>`<button type="button" class="family-row${f.kind===this.selectedFamily?' family-row--selected':''}" data-family-kind="${f.kind}"><span><i style="background:${f.color}"></i>${f.name}</span><b class="${f.running?'is-running':''}">${f.running?'RUN':'STOP'}</b><span>${f.generationValue}</span><span>${f.activeAgents}/${f.totalAgents}</span><span>${Hud.formatScore(f.currentBestScore)}</span><span>${Hud.formatScore(f.bestScore)}</span></button>`).join('')}</div>`;
    if(markup===this.lastFamilySummaryMarkup)return;
    this.lastFamilySummaryMarkup=markup;
    this.summaryRoot.innerHTML=markup;
  }

  private renderSelectedFamily():void {
    if(!this.latestFamilies.length)return;
    const selected=this.latestFamilies.find(f=>f.kind===this.selectedFamily)??this.latestFamilies[0];
    const markup=`<div class="selected-family-card" style="--selected-family-color:${selected.color}"><div class="selected-family-title"><i></i><div><b>${selected.title}</b><small>${selected.subtitle}</small></div><strong class="${selected.running?'is-running':''}">${selected.running?'RUNNING':'STOPPED'}</strong></div><div class="selected-family-sections">${selected.sections.map(section=>`<section><h4>${section.title}</h4><div class="selected-metrics">${section.metrics.map(item=>`<span>${item.label}<b>${item.value}</b></span>`).join('')}</div></section>`).join('')}</div><div class="selected-family-actions">${selected.actions.map(action=>`<button type="button" data-family-panel-action="${action.id}" class="${action.variant==='primary'?'selected-action--primary':action.variant==='danger'?'button--danger':''}" ${action.disabled?'disabled':''}>${action.label}</button>`).join('')}</div></div>`;
    if(markup===this.lastSelectedFamilyMarkup)return;
    this.lastSelectedFamilyMarkup=markup;
    this.detailsRoot.innerHTML=markup;
  }

  private applyPanelVisibility(): void {
    for (const panel of this.panels) panel.setVisible(this.panelVisibility[panel.id] ?? false);
  }

  private renderPanelMenu(items:Array<{id:string;title:string}>):void {
    this.panelMenuItems.innerHTML=items.map(({id,title})=>`<label><input type="checkbox" data-panel-visibility="${id}" ${this.panelVisibility[id]?'checked':''}/><span>${title}</span></label>`).join('');
  }

  private setPanelMenuOpen(open:boolean):void {
    this.panelMenu.hidden=!open;
    this.panelMenuToggle.setAttribute('aria-expanded',String(open));
  }

  private savePanelLayout(): void {
    HudLayoutStorage.save(
      Object.fromEntries(this.panels.map((panel) => [panel.id, panel.getState()])),
    );
  }

  private resetPanelLayout(): void {
    HudLayoutStorage.clear();
    for (const panel of this.panels) panel.reset();
    this.panelVisibility=Object.fromEntries(this.panels.map(panel=>[panel.id,DEFAULT_VISIBLE_PANELS.has(panel.id)]));
    this.applyPanelVisibility();
    this.panelMenuItems.querySelectorAll<HTMLInputElement>('[data-panel-visibility]').forEach(input=>{input.checked=this.panelVisibility[input.dataset.panelVisibility??'']??false;});
    this.savePanelLayout();
    HudLayoutStorage.saveVisibility(this.panelVisibility);
  }

  private static formatScore(value: number): string {
    return Math.round(value).toLocaleString('en-US');
  }

  private readTrackSettings():TrackGenerationSettings{return{style:this.requireTrackSetting<HTMLSelectElement>('style').value as TrackGenerationSettings['style'],length:this.requireTrackSetting<HTMLSelectElement>('length').value as TrackGenerationSettings['length'],complexity:this.requireTrackSetting<HTMLSelectElement>('complexity').value as TrackGenerationSettings['complexity'],allowChicanes:this.requireTrackSetting<HTMLInputElement>('allowChicanes').checked,allowHairpins:this.requireTrackSetting<HTMLInputElement>('allowHairpins').checked,allowEsses:this.requireTrackSetting<HTMLInputElement>('allowEsses').checked,avoidSimilar:this.requireTrackSetting<HTMLInputElement>('avoidSimilar').checked};}
  private syncTrackSettings(settings:TrackGenerationSettings):void{for(const key of ['style','length','complexity'] as const){const select=this.requireTrackSetting<HTMLSelectElement>(key);if(document.activeElement!==select)select.value=settings[key];}for(const key of ['allowChicanes','allowHairpins','allowEsses','avoidSimilar'] as const)this.requireTrackSetting<HTMLInputElement>(key).checked=settings[key];}
  private requireTrackSetting<T extends HTMLInputElement|HTMLSelectElement>(key:keyof TrackGenerationSettings):T{const element=this.trackSettingsRoot.querySelector<T>(`[data-track-setting="${key}"]`);if(!element)throw new Error(`Missing track setting: ${key}`);return element;}
  private static lengthCategoryLabel(value:string):string{return({short:'Short',medium:'Medium',long:'Long',extraLong:'Extra long'} as Record<string,string>)[value]??value;}
  private static shapeProfileLabel(value:string):string{return({wide:'Wide',tall:'Tall',square:'Square',diagonal:'Diagonal',compact:'Compact',long:'Long'} as Record<string,string>)[value]??value;}
  private static sectorLabel(value:TrackSectorType):string{return({highSpeedSector:'High speed',technicalSector:'Technical',mixedSector:'Mixed',hairpinSector:'Hairpin',chicaneSector:'Chicane',flowingSector:'Flowing',streetLikeSector:'Street-like',stopAndGoSector:'Stop and go'} as Record<TrackSectorType,string>)[value];}

  private static requireElement<T extends HTMLElement = HTMLElement>(
    root: HTMLElement,
    selector: string,
  ): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing HUD element: ${selector}`);
    return element;
  }
}

const DEFAULT_VISIBLE_PANELS=new Set(['player','camera','track','ai-summary','family-details']);
