import type { TrackGenerationSettings } from './TrackGenerationSettings';
import type { FormulaTrackTemplate, TrackLengthCategory, TrackSectorType, TrackShapeProfile } from './TrackLayoutTypes';

export type TrackArchetypeDefinition={
  id:FormulaTrackTemplate;label:string;cornerRange:[number,number];sectorPool:TrackSectorType[];
  profiles:TrackShapeProfile[];lengths:TrackLengthCategory[];width:[number,number];shapeVariation:number;
};

export const TRACK_ARCHETYPES:Record<FormulaTrackTemplate,TrackArchetypeDefinition>={
  balancedGrandPrix:{id:'balancedGrandPrix',label:'Balanced Grand Prix',cornerRange:[11,16],sectorPool:['mixedSector','technicalSector','highSpeedSector','flowingSector'],profiles:['wide','square','diagonal'],lengths:['medium','long'],width:[104,118],shapeVariation:.17},
  highSpeedGrandPrix:{id:'highSpeedGrandPrix',label:'High-speed Grand Prix',cornerRange:[8,14],sectorPool:['highSpeedSector','flowingSector','mixedSector'],profiles:['wide','long','diagonal'],lengths:['medium','long'],width:[108,122],shapeVariation:.12},
  technicalGrandPrix:{id:'technicalGrandPrix',label:'Technical Grand Prix',cornerRange:[15,22],sectorPool:['technicalSector','chicaneSector','mixedSector'],profiles:['square','tall','compact'],lengths:['medium','long'],width:[98,112],shapeVariation:.23},
  stopAndGoCircuit:{id:'stopAndGoCircuit',label:'Stop-and-go circuit',cornerRange:[10,16],sectorPool:['stopAndGoSector','hairpinSector','technicalSector'],profiles:['long','wide','diagonal'],lengths:['medium','long'],width:[104,120],shapeVariation:.2},
  flowingCircuit:{id:'flowingCircuit',label:'Flowing circuit',cornerRange:[11,18],sectorPool:['flowingSector','highSpeedSector','mixedSector'],profiles:['wide','tall','square'],lengths:['medium','long'],width:[102,118],shapeVariation:.2},
  streetCircuitStyle:{id:'streetCircuitStyle',label:'Street circuit style',cornerRange:[14,22],sectorPool:['streetLikeSector','stopAndGoSector','technicalSector'],profiles:['long','tall','diagonal'],lengths:['medium','long'],width:[88,98],shapeVariation:.16},
  desertGrandPrixStyle:{id:'desertGrandPrixStyle',label:'Desert Grand Prix style',cornerRange:[9,15],sectorPool:['highSpeedSector','mixedSector','flowingSector'],profiles:['wide','long'],lengths:['long','extraLong'],width:[110,124],shapeVariation:.15},
  classicEuropeanStyle:{id:'classicEuropeanStyle',label:'Classic European style',cornerRange:[12,19],sectorPool:['flowingSector','technicalSector','mixedSector'],profiles:['tall','square','diagonal'],lengths:['medium','long'],width:[98,114],shapeVariation:.24},
  modernTilkeStyle:{id:'modernTilkeStyle',label:'Modern stadium style',cornerRange:[13,20],sectorPool:['stopAndGoSector','technicalSector','hairpinSector','highSpeedSector'],profiles:['wide','long','square'],lengths:['long'],width:[106,122],shapeVariation:.2},
  compactTrainingCircuit:{id:'compactTrainingCircuit',label:'Compact training circuit',cornerRange:[6,10],sectorPool:['mixedSector','technicalSector','flowingSector'],profiles:['compact','square'],lengths:['short'],width:[100,116],shapeVariation:.14},
  enduranceStyleCircuit:{id:'enduranceStyleCircuit',label:'Endurance-style circuit',cornerRange:[17,28],sectorPool:['highSpeedSector','flowingSector','mixedSector','technicalSector'],profiles:['long','wide','diagonal'],lengths:['long','extraLong'],width:[108,124],shapeVariation:.19},
  chicaneHeavyCircuit:{id:'chicaneHeavyCircuit',label:'Chicane-heavy circuit',cornerRange:[14,22],sectorPool:['chicaneSector','technicalSector','mixedSector'],profiles:['square','wide','diagonal'],lengths:['medium','long'],width:[96,110],shapeVariation:.22},
  doubleHairpinCircuit:{id:'doubleHairpinCircuit',label:'Double-hairpin circuit',cornerRange:[10,17],sectorPool:['hairpinSector','stopAndGoSector','mixedSector'],profiles:['long','tall','wide'],lengths:['medium','long'],width:[104,122],shapeVariation:.24},
  asymmetricGrandPrix:{id:'asymmetricGrandPrix',label:'Asymmetric Grand Prix',cornerRange:[12,20],sectorPool:['highSpeedSector','technicalSector','stopAndGoSector','flowingSector'],profiles:['diagonal','wide','tall'],lengths:['medium','long'],width:[102,118],shapeVariation:.28},
  sweepingTriangleCircuit:{id:'sweepingTriangleCircuit',label:'Sweeping triangle circuit',cornerRange:[8,14],sectorPool:['highSpeedSector','flowingSector','hairpinSector'],profiles:['wide','diagonal','long'],lengths:['medium','long'],width:[108,122],shapeVariation:.13},
  mixedElevationStyle:{id:'mixedElevationStyle',label:'Mixed-elevation style',cornerRange:[13,21],sectorPool:['flowingSector','mixedSector','technicalSector','highSpeedSector'],profiles:['tall','diagonal','square'],lengths:['medium','long'],width:[100,116],shapeVariation:.3},
};

const STYLE_ARCHETYPES:Record<TrackGenerationSettings['style'],FormulaTrackTemplate[]>={
  random:Object.keys(TRACK_ARCHETYPES) as FormulaTrackTemplate[],
  highSpeed:['highSpeedGrandPrix','desertGrandPrixStyle','flowingCircuit','sweepingTriangleCircuit'],
  technical:['technicalGrandPrix','chicaneHeavyCircuit','modernTilkeStyle','mixedElevationStyle'],
  balanced:['balancedGrandPrix','classicEuropeanStyle','asymmetricGrandPrix','flowingCircuit'],
  street:['streetCircuitStyle','stopAndGoCircuit','modernTilkeStyle'],
  training:['compactTrainingCircuit','balancedGrandPrix'],
  endurance:['enduranceStyleCircuit','desertGrandPrixStyle','highSpeedGrandPrix'],
};

export function chooseArchetype(random:()=>number,settings:TrackGenerationSettings):TrackArchetypeDefinition{
  const choices=STYLE_ARCHETYPES[settings.style];return TRACK_ARCHETYPES[choices[Math.floor(random()*choices.length)]];
}

export function chooseLengthCategory(random:()=>number,definition:TrackArchetypeDefinition,settings:TrackGenerationSettings):TrackLengthCategory{
  if(settings.length!=='random')return settings.length;return definition.lengths[Math.floor(random()*definition.lengths.length)];
}

export function chooseShapeProfile(random:()=>number,definition:TrackArchetypeDefinition):TrackShapeProfile{
  return definition.profiles[Math.floor(random()*definition.profiles.length)];
}

export function archetypeLabel(id:FormulaTrackTemplate):string{return TRACK_ARCHETYPES[id].label;}
