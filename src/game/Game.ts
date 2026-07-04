import { Car } from '../car/Car';
import { QLearningFamily } from '../ai/q-learning/QLearningFamily';
import { NeuralNetworkFamily } from '../ai/neural/NeuralNetworkFamily';
import { DQNFamily } from '../ai/dqn/DQNFamily';
import { DecisionTreeFamily } from '../ai/decision-tree/DecisionTreeFamily';
import { GeneticFamily } from '../ai/genetic/GeneticFamily';
import { NEATFamily } from '../ai/neat/NEATFamily';
import {
  TrainingStorage,
  type SavedTrainingData,
  type TrainingStorageStatus,
} from '../ai/storage/TrainingStorage';
import { Track } from '../track/Track';
import { Hud } from '../ui/Hud';
import { Camera } from './Camera';
import { Vector2 } from '../math/Vector2';
import type { AIFamilyAction, AIFamilyKind } from '../ui/AIFamilyUI';
import { DEFAULT_AI_VISUALIZATION_MODE, type AIVisualizationMode } from '../ui/AIVisualizationSettings';
import { HumanDriverController, KeyboardInput } from './Input';
import { StatsCollector } from '../stats/StatsCollector';
import { StatsExport } from '../stats/StatsExport';
import { createFamilySummaries } from '../ui/AIFamilyUI';
import { FAMILY_COLORS } from '../config/colors';
import { TrackDiversity } from '../track/TrackDiversity';
import { DEFAULT_FORMULA_TRACK_CONFIG } from '../track/TrackLayoutTypes';
import { DEFAULT_TRACK_GENERATION_SETTINGS, type TrackGenerationSettings } from '../track/TrackGenerationSettings';
import { UISettingsStorage } from '../ui/UISettingsStorage';

const FIXED_TIME_STEP = 1 / 120;
const MAX_FRAME_TIME = 0.1;

export class Game {
  private readonly context: CanvasRenderingContext2D;
  private readonly keyboard = new KeyboardInput();
  private readonly controller = new HumanDriverController(this.keyboard);
  private readonly camera = new Camera();
  private readonly qLearning = new QLearningFamily();
  private readonly neuralNetwork = new NeuralNetworkFamily();
  private readonly dqn = new DQNFamily();
  private readonly decisionTree = new DecisionTreeFamily();
  private readonly genetic = new GeneticFamily();
  private readonly neat = new NEATFamily();
  private readonly hud: Hud;
  private trackSettings:TrackGenerationSettings={...DEFAULT_TRACK_GENERATION_SETTINGS};
  private readonly trackDiversity=new TrackDiversity(DEFAULT_FORMULA_TRACK_CONFIG.recentTrackMemorySize);
  private uiSettings=UISettingsStorage.load();
  private track = new Track(undefined,this.trackSettings);
  private readonly car = new Car(this.controller, this.track);
  private previousTime = performance.now();
  private accumulator = 0;
  private viewportWidth = window.innerWidth;
  private viewportHeight = window.innerHeight;
  private storageStatus: TrainingStorageStatus = TrainingStorage.createStatus();
  private cameraPanning = false;
  private lastPointerPosition = new Vector2();
  private selectedFamily: AIFamilyKind = 'qLearning';
  private aiVisualization: AIVisualizationMode = DEFAULT_AI_VISUALIZATION_MODE;
  private readonly statsCollector = new StatsCollector();
  private showCrashMarkers=this.uiSettings.showCrashPointsOnTrack;
  private displayedFamilies=new Set<AIFamilyKind>(['qLearning','neural','dqn','decisionTree','genetic','neat']);
  private lastNEATStateRevision = -1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    hudRoot: HTMLElement,
  ) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser does not support the Canvas 2D context.');
    this.context = context;
    this.applyTrackDebugSettings();
    this.rememberTrack(this.track);
    this.startStatsTrackRun();
    this.camera.reset(this.car.state.position);
    this.hud = new Hud(hudRoot, {
      onResetCar: () => this.resetCar(),
      onNewTrack: () => this.generateTrack(),
      onSaveTraining: () => this.saveTraining(),
      onLoadTraining: () => this.loadTraining(),
      onExportTraining: () => this.exportTraining(),
      onImportTraining: (file) => void this.importTraining(file),
      onClearTraining: () => this.clearTraining(),
      onClearDQNReplay: () => this.dqn.clearReplayBuffer(),
      onCameraMode: (mode) => this.camera.setFollowMode(mode),
      onToggleCameraFollow: () => this.camera.toggleFollow(),
      onResetCamera: () => this.camera.reset(this.car.state.position),
      onResetCameraZoom: () => this.camera.resetZoom(),
      onViewBestDecisionTree: () => this.decisionTree.getBestTreeText(),
      onViewBestGenetic: () => this.genetic.getBestGenomeText(),
      onViewBestNEAT: () => this.neat.getBestGenomeText(),
      onGenerateFormulaTrack: () => this.generateTrack(),
      onRegenerateTrack: () => this.generateTrack(this.track.seed),
      onGenerateTrackSeed: (seed) => this.generateTrack(seed),
      onGenerateVeryDifferentTrack: () => this.generateTrack(undefined,true),
      onTrackSettingsChange: (settings) => { this.trackSettings=settings; },
      initialTrackDebug: this.uiSettings.trackDebug,
      onTrackDebug: (key, value) => { this.track.debug[key]=value;this.uiSettings.trackDebug[key]=value;UISettingsStorage.save(this.uiSettings); },
      onFitTrack: () => this.fitTrackToView(),
      onFamilyAction: (kind, action) => this.controlFamily(kind,action),
      onAllFamilies: (action) => this.controlAllFamilies(action),
      onAIVisualization: (mode, selected) => { this.aiVisualization=mode; this.selectedFamily=selected; },
      onExportStats: (format) => { const data=this.statsCollector.exportData();if(format==='json')StatsExport.json(data);else StatsExport.csv(data); },
      onClearStats: () => this.statsCollector.clear(),
      onClearCrashPoints: () => this.statsCollector.clearCrashEvents(),
      initialCrashPointVisibility: this.uiSettings.showCrashPointsOnTrack,
      onCrashPointVisibility: (visible) => { this.showCrashMarkers=visible;this.uiSettings.showCrashPointsOnTrack=visible;UISettingsStorage.save(this.uiSettings); },
      onDisplayedFamiliesChange: (families) => { this.displayedFamilies=new Set(families); },
    });

    window.addEventListener('resize', this.resize);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    this.resize();
    this.updateHud();
  }

  start(): void {
    this.previousTime = performance.now();
    requestAnimationFrame(this.frame);
  }

  private readonly frame = (time: number): void => {
    const frameTime = Math.min((time - this.previousTime) / 1000, MAX_FRAME_TIME);
    this.previousTime = time;
    this.accumulator += frameTime;

    const updateStarted=performance.now();let aiUpdateTime=0;
    this.handleCommands();
    while (this.accumulator >= FIXED_TIME_STEP) {
      this.car.update(FIXED_TIME_STEP, this.track);
      const aiStarted=performance.now();
      this.qLearning.update(FIXED_TIME_STEP, this.track);
      this.neuralNetwork.update(FIXED_TIME_STEP, this.track);
      this.dqn.update(FIXED_TIME_STEP, this.track);
      this.decisionTree.update(FIXED_TIME_STEP, this.track);
      this.genetic.update(FIXED_TIME_STEP, this.track);
      this.neat.update(FIXED_TIME_STEP, this.track);
      aiUpdateTime+=performance.now()-aiStarted;
      this.updateCameraControls(FIXED_TIME_STEP);
      this.camera.update(FIXED_TIME_STEP, this.resolveCameraTarget());
      this.accumulator -= FIXED_TIME_STEP;
    }

    const updateTime=performance.now()-updateStarted;
    this.updateHud();
    const renderStarted=performance.now();
    this.draw();
    const renderTime=performance.now()-renderStarted;
    const familyKinds:AIFamilyKind[]=['qLearning','neural','dqn','decisionTree','genetic','neat'];
    const familyStats=[this.qLearning.getStats(),this.neuralNetwork.getStats(),this.dqn.getStats(),this.decisionTree.getStats(),this.genetic.getStats(),this.neat.getStats()];
    const activeAgents=familyStats.reduce((sum,item)=>sum+item.activeAgents,0);
    const selectedIndex=familyKinds.indexOf(this.selectedFamily),selectedActive=this.displayedFamilies.has(this.selectedFamily)?familyStats[selectedIndex]?.activeAgents??0:0;
    const perFamilyLimit=this.aiVisualization==='showBestOnly'?1:this.aiVisualization==='showTop10'?10:this.aiVisualization==='showTop25'?25:Number.POSITIVE_INFINITY;
    const renderedAgents=this.aiVisualization==='hideAI'?0:this.aiVisualization==='showSelectedFamilyOnly'?selectedActive:familyStats.reduce((sum,item,index)=>sum+(this.displayedFamilies.has(familyKinds[index])?Math.min(item.activeAgents,perFamilyLimit):0),0);
    const memory=(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory;
    this.statsCollector.recordPerformance({timestamp:Date.now(),fps:frameTime>0?1/frameTime:0,frameTime:frameTime*1000,updateTime,aiUpdateTime,renderTime,activeAgents,renderedAgents,renderedMode:this.aiVisualization,memoryMb:memory?memory.usedJSHeapSize/1048576:undefined});
    requestAnimationFrame(this.frame);
  };

  private handleCommands(): void {
    if (this.keyboard.consumePress('Space')) this.resetCar();
    if (this.keyboard.consumePress('KeyR')) this.generateTrack();
    if (this.keyboard.consumePress('KeyF')) this.camera.toggleFollow();
    if (this.keyboard.consumePress('KeyC')) this.camera.reset(this.car.state.position);
    if (this.keyboard.consumePress('Equal') || this.keyboard.consumePress('NumpadAdd')) {
      this.camera.setZoom(this.camera.zoom * 1.15);
    }
    if (this.keyboard.consumePress('Minus') || this.keyboard.consumePress('NumpadSubtract')) {
      this.camera.setZoom(this.camera.zoom / 1.15);
    }
  }

  private resetCar(): void {
    this.car.reset(this.track);
    if (this.camera.followMode === 'followPlayer') this.camera.position.copy(this.car.state.position);
    this.accumulator = 0;
  }

  private generateTrack(seed?: string | number,veryDifferent=false): void {
    let selected:Track|undefined,selectedScore=Infinity;const attempts=seed===undefined&&this.trackSettings.avoidSimilar?(veryDifferent?32:12):1;const threshold=veryDifferent?.58:DEFAULT_FORMULA_TRACK_CONFIG.maxSimilarityScore;
    for(let attempt=0;attempt<attempts;attempt+=1){const candidate=new Track(seed,this.trackSettings);const signature=this.trackDiversity.createSignature(candidate.centerLine,candidate.segmentTypes,candidate.template);const score=this.trackDiversity.similarity(signature);if(score<selectedScore){selected=candidate;selectedScore=score;}if(score<=threshold)break;}
    this.track=selected??new Track(seed,this.trackSettings);this.applyTrackDebugSettings();this.track.setSimilarityScore(Number.isFinite(selectedScore)?selectedScore:0);this.rememberTrack(this.track);
    this.startStatsTrackRun();
    this.resetCar();
    this.qLearning.handleTrackChange(this.track);
    this.neuralNetwork.handleTrackChange(this.track);
    this.dqn.handleTrackChange(this.track);
    this.decisionTree.handleTrackChange(this.track);
    this.genetic.handleTrackChange(this.track);
    this.neat.handleTrackChange(this.track);
  }

  private rememberTrack(track:Track):void{const signature=this.trackDiversity.createSignature(track.centerLine,track.segmentTypes,track.template);track.setSimilarityScore(this.trackDiversity.similarity(signature));this.trackDiversity.remember(signature);}

  private startStatsTrackRun():void{this.statsCollector.startTrackRun({trackSeed:this.track.seed,trackArchetype:this.track.metadata.templateName,trackLength:this.track.length,trackDifficulty:this.track.difficulty,trackLengthCategory:this.track.metadata.lengthCategory});}

  private applyTrackDebugSettings():void{for(const key of Object.keys(this.uiSettings.trackDebug) as Array<keyof typeof this.track.debug>)this.track.debug[key]=this.uiSettings.trackDebug[key];}

  private draw(): void {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    this.context.clearRect(0, 0, this.viewportWidth, this.viewportHeight);
    this.drawBackdrop();

    this.context.save();
    this.camera.apply(this.context, this.viewportWidth, this.viewportHeight);
    this.drawGroundDetails();
    this.track.draw(this.context);
    if(this.showCrashMarkers)this.drawCrashMarkers();
    if(this.displayedFamilies.has('qLearning'))this.qLearning.draw(this.context,this.aiVisualization,this.selectedFamily==='qLearning');
    if(this.displayedFamilies.has('neural'))this.neuralNetwork.draw(this.context,this.aiVisualization,this.selectedFamily==='neural');
    if(this.displayedFamilies.has('dqn'))this.dqn.draw(this.context,this.aiVisualization,this.selectedFamily==='dqn');
    if(this.displayedFamilies.has('decisionTree'))this.decisionTree.draw(this.context,this.aiVisualization,this.selectedFamily==='decisionTree');
    if(this.displayedFamilies.has('genetic'))this.genetic.draw(this.context,this.aiVisualization,this.selectedFamily==='genetic');
    if(this.displayedFamilies.has('neat'))this.neat.draw(this.context,this.aiVisualization,this.selectedFamily==='neat');
    this.car.draw(this.context);
    this.context.restore();

    if (this.car.state.crashed) this.drawCrashMessage();
  }

  private drawBackdrop(): void {
    const gradient = this.context.createRadialGradient(
      this.viewportWidth / 2,
      this.viewportHeight / 2,
      80,
      this.viewportWidth / 2,
      this.viewportHeight / 2,
      Math.max(this.viewportWidth, this.viewportHeight),
    );
    gradient.addColorStop(0, '#183b2c');
    gradient.addColorStop(1, '#091a15');
    this.context.fillStyle = gradient;
    this.context.fillRect(0, 0, this.viewportWidth, this.viewportHeight);
  }

  private drawGroundDetails(): void {
    const halfWidth = this.viewportWidth / this.camera.zoom / 2 + 160;
    const halfHeight = this.viewportHeight / this.camera.zoom / 2 + 160;
    const spacing = 90;
    const minimumX = Math.floor((this.camera.position.x - halfWidth) / spacing) * spacing;
    const maximumX = this.camera.position.x + halfWidth;
    const minimumY = Math.floor((this.camera.position.y - halfHeight) / spacing) * spacing;
    const maximumY = this.camera.position.y + halfHeight;

    this.context.fillStyle = 'rgba(101, 159, 102, 0.16)';
    for (let x = minimumX; x <= maximumX; x += spacing) {
      for (let y = minimumY; y <= maximumY; y += spacing) {
        this.context.beginPath();
        this.context.arc(x, y, 2.2, 0, Math.PI * 2);
        this.context.fill();
      }
    }
  }

  private drawCrashMessage(): void {
    this.context.save();
    this.context.textAlign = 'center';
    this.context.fillStyle = 'rgba(8, 15, 13, 0.82)';
    this.context.beginPath();
    this.context.roundRect(this.viewportWidth / 2 - 155, 54, 310, 58, 15);
    this.context.fill();
    this.context.fillStyle = '#ff796f';
    this.context.font = '700 16px system-ui, sans-serif';
    this.context.fillText('YOU LEFT THE TRACK', this.viewportWidth / 2, 79);
    this.context.fillStyle = '#d7dfda';
    this.context.font = '500 12px system-ui, sans-serif';
    this.context.fillText('SPACE – return to the start', this.viewportWidth / 2, 99);
    this.context.restore();
  }

  private drawCrashMarkers():void{
    const size=7/this.camera.zoom;this.context.save();this.context.lineWidth=2/this.camera.zoom;this.context.globalAlpha=.82;
    const trackRunId=this.statsCollector.getCurrentTrackRunId();for(const event of this.statsCollector.getCrashEvents()){if(event.trackRunId!==trackRunId||!this.displayedFamilies.has(event.familyKind))continue;this.context.strokeStyle=FAMILY_COLORS[event.familyKind];this.context.beginPath();this.context.moveTo(event.x-size,event.y-size);this.context.lineTo(event.x+size,event.y+size);this.context.moveTo(event.x+size,event.y-size);this.context.lineTo(event.x-size,event.y+size);this.context.stroke();}
    this.context.restore();
  }

  private updateHud(): void {
    const q=this.qLearning.getStats(),neural=this.neuralNetwork.getStats(),dqn=this.dqn.getStats(),tree=this.decisionTree.getStats(),genetic=this.genetic.getStats(),neat=this.neat.getStats();
    const families=createFamilySummaries(q,neural,dqn,tree,genetic,neat);
    const neatStateChanged=neat.stateRevision!==this.lastNEATStateRevision;this.lastNEATStateRevision=neat.stateRevision;
    this.statsCollector.collect(performance.now(),families,{qLearning:this.qLearning.getRuntimeTelemetry(),neural:this.neuralNetwork.getRuntimeTelemetry(),dqn:this.dqn.getRuntimeTelemetry(),decisionTree:this.decisionTree.getRuntimeTelemetry(),genetic:this.genetic.getRuntimeTelemetry(),neat:this.neat.getRuntimeTelemetry()},neatStateChanged);
    this.hud.update(
      this.car.state,
      q,
      neural,
      dqn,
      tree,
      genetic,
      neat,
      { template:this.track.metadata.templateName, seed:this.track.seed, length:this.track.length, corners:this.track.cornerCount,
        checkpoints:this.track.checkpoints.length, longestStraight:this.track.longestStraight,difficulty:this.track.difficulty,
        validation:this.track.validation.valid?`OK (${this.track.generationAttempts})`:this.track.validation.issues.join(', '),lengthCategory:this.track.metadata.lengthCategory,
        shapeProfile:this.track.metadata.shapeProfile,sectors:this.track.metadata.sectorTypes,slowCorners:this.track.metadata.slowCornerCount,
        mediumCorners:this.track.metadata.mediumCornerCount,fastCorners:this.track.metadata.fastCornerCount,hairpins:this.track.metadata.hairpinCount,
        chicanes:this.track.metadata.chicaneCount,esses:this.track.metadata.essesCount,doubleApex:this.track.metadata.doubleApexCount,
        similarity:this.track.metadata.similarityScore,generationAttempts:this.track.generationAttempts,settings:this.trackSettings },
      this.camera.getState(),
      this.storageStatus,
      this.statsCollector.getViewData(families),
    );
  }

  private createTrainingData(): SavedTrainingData {
    return {
      version: 1,
      savedAt: new Date().toISOString(),
      trackSeed: this.track.seed,
      trackSettings: this.trackSettings,
      qLearning: this.qLearning.serialize(),
      neuralNetwork: this.neuralNetwork.serialize(),
      dqn: this.dqn.serialize(),
      decisionTree: this.decisionTree.serialize(),
      genetic: this.genetic.serialize(),
      neat: this.neat.serialize(),
    };
  }

  private saveTraining(): void {
    try {
      this.storageStatus = TrainingStorage.saveToLocalStorage(this.createTrainingData());
    } catch (error) {
      this.reportStorageError(error);
    }
  }

  private loadTraining(): void {
    try {
      const data = TrainingStorage.loadFromLocalStorage();
      this.applyTrainingData(data);
      this.storageStatus = {
        hasSavedData: true,
        lastSavedAt: data.savedAt,
        message: 'Training loaded – ready to start',
        isError: false,
        containsQLearning: Boolean(data.qLearning),
        containsNeuralNetwork: Boolean(data.neuralNetwork),
        containsDQN: Boolean(data.dqn),
        containsDecisionTree: Boolean(data.decisionTree),
        containsGenetic: Boolean(data.genetic),
        containsNEAT: Boolean(data.neat),
      };
    } catch (error) {
      this.reportStorageError(error);
    }
  }

  private exportTraining(): void {
    try {
      TrainingStorage.exportToJsonFile(this.createTrainingData());
      this.storageStatus = {
        ...this.storageStatus,
        message: 'JSON export completed',
        isError: false,
      };
    } catch (error) {
      this.reportStorageError(error);
    }
  }

  private async importTraining(file: File): Promise<void> {
    try {
      const data = await TrainingStorage.importFromJsonFile(file);
      this.applyTrainingData(data);
      this.storageStatus = {
        hasSavedData: this.storageStatus.hasSavedData,
        lastSavedAt: data.savedAt,
        message: 'JSON imported – ready to start',
        isError: false,
        containsQLearning: Boolean(data.qLearning),
        containsNeuralNetwork: Boolean(data.neuralNetwork),
        containsDQN: Boolean(data.dqn),
        containsDecisionTree: Boolean(data.decisionTree),
        containsGenetic: Boolean(data.genetic),
        containsNEAT: Boolean(data.neat),
      };
    } catch (error) {
      this.reportStorageError(error);
    }
  }

  private clearTraining(): void {
    try {
      this.storageStatus = TrainingStorage.clearSavedTraining();
    } catch (error) {
      this.reportStorageError(error);
    }
  }

  private applyTrainingData(data: SavedTrainingData): void {
    if(data.trackSettings)this.trackSettings={...DEFAULT_TRACK_GENERATION_SETTINGS,...data.trackSettings};
    if(data.trackSeed!==undefined)this.generateTrack(data.trackSeed);
    if (data.qLearning) this.qLearning.deserialize(data.qLearning, this.track);
    if (data.neuralNetwork) this.neuralNetwork.deserialize(data.neuralNetwork, this.track);
    if (data.dqn) this.dqn.deserialize(data.dqn, this.track);
    if (data.decisionTree) this.decisionTree.deserialize(data.decisionTree, this.track);
    if (data.genetic) this.genetic.deserialize(data.genetic, this.track);
    if (data.neat) this.neat.deserialize(data.neat, this.track);
  }

  private reportStorageError(error: unknown): void {
    this.storageStatus = {
      ...this.storageStatus,
      message: error instanceof Error ? error.message : 'Unknown storage error',
      isError: true,
    };
  }

  private fitTrackToView(): void { const bounds=this.track.getBounds(); this.camera.fitBounds(bounds.min,bounds.max,this.viewportWidth,this.viewportHeight); }

  private controlFamily(kind:AIFamilyKind,action:AIFamilyAction):void {
    const family={qLearning:this.qLearning,neural:this.neuralNetwork,dqn:this.dqn,decisionTree:this.decisionTree,genetic:this.genetic,neat:this.neat}[kind];
    if(action==='start') family.start(this.track); else if(action==='stop') family.stop(); else if(action==='reset') family.reset();
    else if(kind==='qLearning') this.qLearning.nextEpisode(this.track); else if(kind==='dqn') this.dqn.nextEpisode(this.track);
    else if(kind==='neural') this.neuralNetwork.nextGeneration(this.track); else if(kind==='decisionTree') this.decisionTree.nextGeneration(this.track); else if(kind==='genetic') this.genetic.nextGeneration(this.track); else this.neat.nextGeneration(this.track);
  }

  private controlAllFamilies(action:'start'|'stop'|'reset'|'next'):void {
    for(const kind of ['qLearning','neural','dqn','decisionTree','genetic','neat'] as AIFamilyKind[]) this.controlFamily(kind,action);
  }

  private updateCameraControls(deltaTime: number): void {
    const cameraSpeed = 620 * deltaTime / this.camera.zoom;
    let deltaX = 0;
    let deltaY = 0;
    if (this.keyboard.isDown('KeyJ')) deltaX -= cameraSpeed;
    if (this.keyboard.isDown('KeyL')) deltaX += cameraSpeed;
    if (this.keyboard.isDown('KeyI')) deltaY -= cameraSpeed;
    if (this.keyboard.isDown('KeyK')) deltaY += cameraSpeed;
    if (deltaX !== 0 || deltaY !== 0) this.camera.pan(deltaX, deltaY);
  }

  private resolveCameraTarget(): Vector2 {
    switch (this.camera.followMode) {
      case 'followPlayer':
      case 'freeCamera':
        return this.car.state.position;
      case 'followBestQLearning':
        return this.qLearning.getFollowTarget() ?? this.car.state.position;
      case 'followBestNeural':
        return this.neuralNetwork.getFollowTarget() ?? this.car.state.position;
      case 'followBestDQN':
        return this.dqn.getFollowTarget() ?? this.car.state.position;
      case 'followBestDecisionTree':
        return this.decisionTree.getFollowTarget() ?? this.car.state.position;
      case 'followBestGenetic':
        return this.genetic.getFollowTarget() ?? this.car.state.position;
      case 'followBestNEAT':
        return this.neat.getFollowTarget() ?? this.car.state.position;
    }
  }

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const anchor = new Vector2(event.clientX, event.clientY);
    this.camera.setZoom(
      this.camera.zoom * Math.exp(-event.deltaY * 0.0012),
      anchor,
      this.viewportWidth,
      this.viewportHeight,
    );
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 1 && event.button !== 2) return;
    event.preventDefault();
    this.cameraPanning = true;
    this.lastPointerPosition = new Vector2(event.clientX, event.clientY);
    this.canvas.setPointerCapture(event.pointerId);
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.cameraPanning) return;
    this.camera.panScreen(
      event.clientX - this.lastPointerPosition.x,
      event.clientY - this.lastPointerPosition.y,
    );
    this.lastPointerPosition.x = event.clientX;
    this.lastPointerPosition.y = event.clientY;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (!this.cameraPanning) return;
    this.cameraPanning = false;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
  };

  private readonly resize = (): void => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.canvas.width = Math.floor(this.viewportWidth * pixelRatio);
    this.canvas.height = Math.floor(this.viewportHeight * pixelRatio);
    this.canvas.style.width = `${this.viewportWidth}px`;
    this.canvas.style.height = `${this.viewportHeight}px`;
  };
}
