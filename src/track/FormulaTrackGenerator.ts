import { catmullRomClosed } from '../math/geometry';
import { Vector2 } from '../math/Vector2';
import { chooseArchetype, chooseLengthCategory, chooseShapeProfile, TRACK_ARCHETYPES, type TrackArchetypeDefinition } from './TrackArchetypes';
import { chooseSectorTypes, createTrackGrammar, type GrammarSegment } from './TrackGrammar';
import { normalizeTrackSettings, settingsKey, type TrackGenerationSettings } from './TrackGenerationSettings';
import { TrackSeed } from './TrackSeed';
import { TrackValidator } from './TrackValidator';
import { DEFAULT_FORMULA_TRACK_CONFIG, type FormulaTrackConfig, type FormulaTrackMetadata, type GeneratedFormulaTrack, type TrackLengthCategory, type TrackSegment, type TrackShapeProfile } from './TrackLayoutTypes';

const LENGTH_RANGES:Record<TrackLengthCategory,[number,number]>={short:[4200,5500],medium:[5800,8500],long:[8800,12000],extraLong:[12200,15000]};
const PROFILE_SCALE:Record<TrackShapeProfile,[number,number]>={wide:[1.48,.78],tall:[.82,1.38],square:[1,1],diagonal:[1.3,.92],compact:[.92,.92],long:[1.72,.68]};

export class FormulaTrackGenerator{
  static generate(seed:string|number=TrackSeed.random(),settingsInput:Partial<TrackGenerationSettings>={},config:FormulaTrackConfig=DEFAULT_FORMULA_TRACK_CONFIG):GeneratedFormulaTrack{
    const seedValue=TrackSeed.normalize(seed),settings=normalizeTrackSettings(settingsInput);const random=TrackSeed.createRandom(`${seedValue}|${settingsKey(settings)}`);let last:GeneratedFormulaTrack|undefined;
    for(let attempt=1;attempt<=config.maxGenerationAttempts;attempt+=1){const candidate=createCandidate(seedValue,settings,config,random,attempt);last=candidate;if(candidate.validation.valid)return candidate;}
    const fallbackRandom=TrackSeed.createRandom(`${seedValue}|fallback|${settingsKey(settings)}`);for(let attempt=1;attempt<=1;attempt+=1){const candidate=createCandidate(seedValue,{...settings,complexity:'simple'},config,fallbackRandom,config.maxGenerationAttempts+attempt,TRACK_ARCHETYPES.balancedGrandPrix,true);last=candidate;if(candidate.validation.valid)return candidate;}
    if(!last)throw new Error('Failed to generate a track.');return last;
  }
}

function createCandidate(seed:string,settings:TrackGenerationSettings,config:FormulaTrackConfig,random:()=>number,attempt:number,forced?:TrackArchetypeDefinition,safe=false):GeneratedFormulaTrack{
  const definition=forced??chooseArchetype(random,settings);const lengthCategory=chooseLengthCategory(random,definition,settings);const shapeProfile=chooseShapeProfile(random,definition);const sectorTypes=chooseSectorTypes(random,definition);const grammar=createTrackGrammar(random,definition,sectorTypes,settings);const targetLength=randomBetween(random,...LENGTH_RANGES[lengthCategory]);const width=randomBetween(random,...definition.width);
  let controls=createControlPoints(grammar.segments,shapeProfile,definition,targetLength,random,safe);let rawCenterLine=catmullRomClosed(controls,config.smoothingSamplesPerSegment);const measured=closedLength(rawCenterLine);const correction=targetLength/Math.max(1,measured);controls=controls.map(point=>point.clone().scale(correction));rawCenterLine=catmullRomClosed(controls,config.smoothingSamplesPerSegment);
  const segments=createSegments(grammar.segments,rawCenterLine,config.smoothingSamplesPerSegment,width);const rawTypes=rawCenterLine.map((_,index)=>grammar.segments[Math.floor(index/config.smoothingSamplesPerSegment)%grammar.segments.length].type);const offset=Math.floor(config.smoothingSamplesPerSegment/2);const centerLine=rotateArray(rawCenterLine,offset),segmentTypes=rotateArray(rawTypes,offset);for(const segment of segments)segment.apexIndex=(segment.apexIndex-offset+centerLine.length)%centerLine.length;
  const validation=TrackValidator.validate(centerLine,segments,config,width);const metadata=createMetadata(seed,definition,lengthCategory,shapeProfile,sectorTypes,segments,closedLength(centerLine),validation.warnings,attempt,settings);
  return{seed,template:definition.id,centerLine,controlPoints:controls,segments,segmentTypes,sectors:grammar.sectors,width,validation,generationAttempts:attempt,metadata,settings};
}

function createControlPoints(grammar:GrammarSegment[],profile:TrackShapeProfile,definition:TrackArchetypeDefinition,targetLength:number,random:()=>number,safe:boolean):Vector2[]{
  const count=grammar.length,weights=grammar.map(segment=>segmentWeight(segment));const totalWeight=weights.reduce((sum,value)=>sum+value,0);const gaps=weights.map(weight=>weight/totalWeight*Math.PI*2);const phase1=random()*Math.PI*2,phase2=random()*Math.PI*2;const harmonic1=2+Math.floor(random()*3),harmonic2=3+Math.floor(random()*3);const variation=safe?.06:definition.shapeVariation;const [profileX,profileY]=PROFILE_SCALE[profile];const nominalRadius=targetLength/(Math.PI*2);const points:Vector2[]=[];let angle=-Math.PI/2-gaps[0]/2;
  for(let index=0;index<count;index+=1){if(index>0)angle+=gaps[index-1];const previous=grammar[(index-1+count)%count];let radius=1+Math.sin(angle*harmonic1+phase1)*variation+Math.sin(angle*harmonic2+phase2)*variation*.45;radius*=geometryFactor(previous,index);if(index===0||index===1)radius=1.08;const jitter=index<2?0:(random()-.5)*Math.min(.13,gaps[index]*.22);points.push(new Vector2(Math.cos(angle+jitter)*nominalRadius*profileX*radius,Math.sin(angle+jitter)*nominalRadius*profileY*radius));}
  const mirror=random()<.5?-1:1;const rotation=(profile==='diagonal'?randomBetween(random,.35,.95):random()*Math.PI*2);const cosine=Math.cos(rotation),sine=Math.sin(rotation);return points.map(point=>{const y=point.y*mirror;return new Vector2(point.x*cosine-y*sine,point.x*sine+y*cosine);});
}

function geometryFactor(segment:GrammarSegment,index:number):number{
  if(segment.category==='hairpin')return index%2?.62:.74;if(segment.category==='chicane')return index%2?.76:1.17;if(segment.category==='esses')return index%2?.82:1.13;if(segment.category==='doubleApex')return .78;if(segment.category==='slow')return .84;if(segment.category==='fast')return 1.05;return 1;
}

function segmentWeight(segment:GrammarSegment):number{
  if(segment.type==='mainStraight')return 3.15;if(segment.type==='longStraight')return 2.2;if(segment.type==='brakingStraight')return 1.55;if(segment.type==='straight')return 1.35;if(segment.type==='shortStraight')return .7;if(segment.category==='hairpin')return .62;if(segment.category==='chicane'||segment.category==='esses')return .78;if(segment.category==='fast')return 1.18;return .92;
}

function createSegments(grammar:GrammarSegment[],line:Vector2[],samples:number,width:number):TrackSegment[]{
  return grammar.map((spec,index)=>{let length=0;const start=index*samples;for(let offset=0;offset<samples;offset+=1)length+=Vector2.distance(line[start+offset],line[(start+offset+1)%line.length]);return{...spec,length,curvature:Math.abs(spec.angleDelta)/Math.max(1,length),width:width*spec.widthFactor,apexIndex:start+Math.floor(samples/2)};});
}

function createMetadata(seed:string,definition:TrackArchetypeDefinition,lengthCategory:TrackLengthCategory,shapeProfile:TrackShapeProfile,sectorTypes:FormulaTrackMetadata['sectorTypes'],segments:TrackSegment[],length:number,warnings:string[],attempt:number,settings:TrackGenerationSettings):FormulaTrackMetadata{
  const count=(category:TrackSegment['category'])=>segments.filter(segment=>segment.category===category).length;const groups=(category:TrackSegment['category'])=>segments.reduce((total,segment,index)=>total+Number(segment.category===category&&segments[(index-1+segments.length)%segments.length].category!==category),0);const cornerCount=segments.filter(segment=>segment.category!=='straight').length;const difficultyScore=count('slow')+count('medium')*1.2+count('hairpin')*2.2+groups('chicane')*2.4+groups('esses')*2+cornerCount*.35;const difficulty=difficultyScore<12?'Easy':difficultyScore<20?'Medium':difficultyScore<30?'Hard':'Extreme';return{templateName:definition.label,archetype:definition.id,seed,length,lengthCategory,difficulty,cornerCount,slowCornerCount:count('slow'),mediumCornerCount:count('medium')+groups('doubleApex'),fastCornerCount:count('fast'),hairpinCount:count('hairpin'),chicaneCount:groups('chicane'),essesCount:groups('esses'),doubleApexCount:groups('doubleApex'),longestStraight:Math.max(0,...segments.filter(segment=>segment.category==='straight').map(segment=>segment.length)),sectorTypes,shapeProfile,validationWarnings:warnings,similarityScore:0,generationAttempts:attempt,settings};
}

function closedLength(points:Vector2[]):number{let result=0;for(let index=0;index<points.length;index+=1)result+=Vector2.distance(points[index],points[(index+1)%points.length]);return result;}
function randomBetween(random:()=>number,min:number,max:number):number{return min+(max-min)*random();}
function rotateArray<T>(values:T[],offset:number):T[]{return[...values.slice(offset),...values.slice(0,offset)];}
