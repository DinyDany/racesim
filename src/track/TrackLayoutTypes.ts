import type { Vector2 } from '../math/Vector2';
import type { TrackGenerationSettings } from './TrackGenerationSettings';

export type FormulaTrackTemplate=
  'balancedGrandPrix'|'highSpeedGrandPrix'|'technicalGrandPrix'|'stopAndGoCircuit'|
  'flowingCircuit'|'streetCircuitStyle'|'desertGrandPrixStyle'|'classicEuropeanStyle'|
  'modernTilkeStyle'|'compactTrainingCircuit'|'enduranceStyleCircuit'|'chicaneHeavyCircuit'|
  'doubleHairpinCircuit'|'asymmetricGrandPrix'|'sweepingTriangleCircuit'|'mixedElevationStyle';

export type TrackSectorType='highSpeedSector'|'technicalSector'|'mixedSector'|'hairpinSector'|'chicaneSector'|'flowingSector'|'streetLikeSector'|'stopAndGoSector';
export type TrackShapeProfile='wide'|'tall'|'square'|'diagonal'|'compact'|'long';
export type TrackLengthCategory='short'|'medium'|'long'|'extraLong';
export type CornerCategory='straight'|'slow'|'medium'|'fast'|'hairpin'|'chicane'|'esses'|'doubleApex';
export type TurnDirection='left'|'right';
export type TrackSegmentType=
  'mainStraight'|'straight'|'longStraight'|'shortStraight'|'brakingStraight'|
  'fastLeft'|'fastRight'|'mediumLeft'|'mediumRight'|'slowLeft'|'slowRight'|
  'hairpinLeft'|'hairpinRight'|'chicaneLeftRight'|'chicaneRightLeft'|
  'essesLeftRight'|'essesRightLeft'|'doubleApexLeft'|'doubleApexRight'|
  'tighteningCorner'|'openingCorner'|'finalCorner';

export type TrackSegment={
  type:TrackSegmentType;category:CornerCategory;direction?:TurnDirection;length:number;curvature:number;
  angleDelta:number;radius:number;difficulty:number;recommendedSpeed:number;width:number;sectorIndex:number;apexIndex:number;
};
export type TrackSector={index:number;type:TrackSectorType;startSegment:number;endSegment:number};
export type TrackCheckpoint={index:number;position:Vector2;angle:number;width:number;progress:number};
export type TrackValidationResult={valid:boolean;issues:string[];warnings:string[]};
export type FormulaTrackMetadata={
  templateName:string;archetype:FormulaTrackTemplate;seed:string;length:number;lengthCategory:TrackLengthCategory;
  difficulty:'Easy'|'Medium'|'Hard'|'Extreme';cornerCount:number;slowCornerCount:number;mediumCornerCount:number;
  fastCornerCount:number;hairpinCount:number;chicaneCount:number;essesCount:number;doubleApexCount:number;
  longestStraight:number;sectorTypes:TrackSectorType[];shapeProfile:TrackShapeProfile;validationWarnings:string[];
  similarityScore:number;generationAttempts:number;settings:TrackGenerationSettings;
};
export type FormulaTrackConfig={
  worldWidth:number;worldHeight:number;minTrackWidth:number;maxTrackWidth:number;defaultTrackWidth:number;
  mainStraightMinLength:number;minSegmentLength:number;minTurnRadius:number;smoothingSamplesPerSegment:number;
  maxGenerationAttempts:number;checkpointDistance:number;nonAdjacentMinDistanceFactor:number;
  recentTrackMemorySize:number;maxSimilarityScore:number;
};
export type GeneratedFormulaTrack={
  seed:string;template:FormulaTrackTemplate;centerLine:Vector2[];controlPoints:Vector2[];segments:TrackSegment[];
  segmentTypes:TrackSegmentType[];sectors:TrackSector[];width:number;validation:TrackValidationResult;
  generationAttempts:number;metadata:FormulaTrackMetadata;settings:TrackGenerationSettings;
};

export const DEFAULT_FORMULA_TRACK_CONFIG:FormulaTrackConfig={
  worldWidth:16000,worldHeight:12000,minTrackWidth:86,maxTrackWidth:124,defaultTrackWidth:108,
  mainStraightMinLength:900,minSegmentLength:70,minTurnRadius:90,smoothingSamplesPerSegment:16,
  maxGenerationAttempts:150,checkpointDistance:100,nonAdjacentMinDistanceFactor:1.55,
  recentTrackMemorySize:12,maxSimilarityScore:.82,
};
