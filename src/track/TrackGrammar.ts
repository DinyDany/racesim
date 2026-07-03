import type { TrackArchetypeDefinition } from './TrackArchetypes';
import type { TrackGenerationSettings } from './TrackGenerationSettings';
import type { CornerCategory, TrackSector, TrackSectorType, TrackSegmentType, TurnDirection } from './TrackLayoutTypes';

export type GrammarSegment={type:TrackSegmentType;category:CornerCategory;direction?:TurnDirection;angleDelta:number;radius:number;difficulty:number;recommendedSpeed:number;sectorIndex:number;widthFactor:number};
type PatternToken='straight'|'short'|'long'|'braking'|'fast'|'medium'|'slow'|'hairpin'|'chicane'|'esses'|'doubleApex'|'tightening'|'opening';

const SECTOR_PATTERNS:Record<TrackSectorType,PatternToken[][]>={
  highSpeedSector:[['long','fast','fast','straight'],['fast','long','fast','medium'],['long','braking','medium','fast']],
  technicalSector:[['slow','short','medium','chicane','slow'],['medium','doubleApex','slow','medium'],['tightening','slow','chicane','opening']],
  mixedSector:[['fast','straight','medium','slow'],['medium','long','hairpin','fast'],['doubleApex','straight','medium','fast']],
  hairpinSector:[['long','braking','hairpin','straight','medium'],['medium','hairpin','long','hairpin'],['braking','hairpin','slow','opening']],
  chicaneSector:[['long','braking','chicane','fast'],['esses','medium','chicane','straight'],['chicane','short','chicane','medium']],
  flowingSector:[['fast','medium','fast','doubleApex'],['opening','fast','medium','fast'],['esses','fast','opening','medium']],
  streetLikeSector:[['braking','slow','straight','slow','chicane'],['medium','short','slow','hairpin'],['slow','straight','slow','doubleApex']],
  stopAndGoSector:[['long','braking','hairpin','long'],['braking','slow','straight','hairpin'],['long','slow','long','slow']],
};

export function createTrackGrammar(random:()=>number,definition:TrackArchetypeDefinition,sectors:TrackSectorType[],settings:TrackGenerationSettings):{segments:GrammarSegment[];sectors:TrackSector[]}{
  const complexityOffset=settings.complexity==='simple'?-2:settings.complexity==='complex'?3:0;const target=clamp(Math.round(lerp(definition.cornerRange[0],definition.cornerRange[1],random()))+complexityOffset,6,28);
  const segments:GrammarSegment[]=[makeSegment('long',0,random,settings,true)];const sectorRecords:TrackSector[]=[];let corners=0;
  sectors.forEach((sectorType,sectorIndex)=>{const start=segments.length;const patterns=SECTOR_PATTERNS[sectorType];const pattern=patterns[Math.floor(random()*patterns.length)];for(const token of pattern){if(corners>=target&&isCorner(token))break;const created=makeCombination(token,sectorIndex,random,settings);segments.push(...created);corners+=created.filter(segment=>segment.category!=='straight').length;}sectorRecords.push({index:sectorIndex,type:sectorType,startSegment:start,endSegment:segments.length-1});});
  while(corners<target){const sectorIndex=corners%3;const choices:PatternToken[]=['medium','fast','slow','doubleApex'];if(settings.allowChicanes)choices.push('chicane');if(settings.allowEsses)choices.push('esses');if(settings.allowHairpins&&corners%5===0)choices.push('hairpin');const created=makeCombination(choices[Math.floor(random()*choices.length)],sectorIndex,random,settings);segments.splice(Math.max(2,segments.length-1),0,...created);corners+=created.filter(segment=>segment.category!=='straight').length;}
  segments.push(makeFinalCorner(random,2));const rebuilt:TrackSector[]=sectors.map((type,index)=>{const indices=segments.map((segment,segmentIndex)=>segment.sectorIndex===index?segmentIndex:-1).filter(value=>value>=0);return{index,type,startSegment:Math.min(...indices),endSegment:Math.max(...indices)};});return{segments,sectors:rebuilt};
}

export function chooseSectorTypes(random:()=>number,definition:TrackArchetypeDefinition):TrackSectorType[]{
  const result:TrackSectorType[]=[];while(result.length<3){const value=definition.sectorPool[Math.floor(random()*definition.sectorPool.length)];if(result.length===0||value!==result.at(-1)||random()>.55)result.push(value);}return result;
}

function makeSegment(token:PatternToken,sectorIndex:number,random:()=>number,settings:TrackGenerationSettings,main=false):GrammarSegment{
  if(token==='chicane'&&!settings.allowChicanes)token='medium';if(token==='hairpin'&&!settings.allowHairpins)token='slow';if(token==='esses'&&!settings.allowEsses)token='fast';
  const left=random()<.5;const direction:TurnDirection=left?'left':'right';const side=left?'Left':'Right';
  if(main)return{type:'mainStraight',category:'straight',angleDelta:0,radius:Infinity,difficulty:.12,recommendedSpeed:330,sectorIndex,widthFactor:1.1};
  const straight=(type:TrackSegmentType,speed:number,widthFactor=1):GrammarSegment=>({type,category:'straight',angleDelta:0,radius:Infinity,difficulty:.15,recommendedSpeed:speed,sectorIndex,widthFactor});
  if(token==='long')return straight('longStraight',320,1.04);if(token==='straight'||token==='short')return straight(token==='short'?'shortStraight':'straight',285);if(token==='braking')return straight('brakingStraight',300,1.03);
  const corner=(type:TrackSegmentType,category:CornerCategory,angle:[number,number],radius:[number,number],speed:number,difficulty:number,widthFactor=1):GrammarSegment=>({type,category,direction,angleDelta:lerp(angle[0],angle[1],random())*(left?-1:1),radius:lerp(radius[0],radius[1],random()),difficulty,recommendedSpeed:speed,sectorIndex,widthFactor});
  if(token==='fast')return corner(`fast${side}` as TrackSegmentType,'fast',[.35,.75],[380,760],245,.35);
  if(token==='medium')return corner(`medium${side}` as TrackSegmentType,'medium',[.65,1.2],[220,430],175,.55);
  if(token==='slow')return corner(`slow${side}` as TrackSegmentType,'slow',[.9,1.45],[120,260],105,.75,1.04);
  if(token==='hairpin')return corner(`hairpin${side}` as TrackSegmentType,'hairpin',[2.45,3.25],[90,175],70,.98,1.12);
  if(token==='chicane')return corner(left?'chicaneLeftRight':'chicaneRightLeft','chicane',[.75,1.25],[115,230],110,.82,.96);
  if(token==='esses')return corner(left?'essesLeftRight':'essesRightLeft','esses',[.6,1.05],[210,390],165,.68,.98);
  if(token==='doubleApex')return corner(`doubleApex${side}` as TrackSegmentType,'doubleApex',[1.15,1.8],[160,310],130,.76,1.04);
  return corner(token==='tightening'?'tighteningCorner':'openingCorner','medium',[.8,1.4],[180,380],155,.66);
}

function makeCombination(token:PatternToken,sectorIndex:number,random:()=>number,settings:TrackGenerationSettings):GrammarSegment[]{
  const first=makeSegment(token,sectorIndex,random,settings);if(token==='chicane'&&first.category==='chicane'){const second={...first,direction:first.direction==='left'?'right' as const:'left' as const,angleDelta:-first.angleDelta*.82,recommendedSpeed:first.recommendedSpeed+8};return[first,second];}if(token==='esses'&&first.category==='esses'){const opposite=first.direction==='left'?'right' as const:'left' as const;return[first,{...first,direction:opposite,angleDelta:-first.angleDelta*.88},{...first,angleDelta:first.angleDelta*.7,recommendedSpeed:first.recommendedSpeed+12}];}if(token==='doubleApex'&&first.category==='doubleApex')return[{...first,angleDelta:first.angleDelta*.58},{...first,angleDelta:first.angleDelta*.68,recommendedSpeed:first.recommendedSpeed+8}];return[first];
}

function makeFinalCorner(random:()=>number,sectorIndex:number):GrammarSegment{const left=random()<.5;return{type:'finalCorner',category:random()<.45?'fast':'medium',direction:left?'left':'right',angleDelta:lerp(.45,1.05,random())*(left?-1:1),radius:lerp(260,580,random()),difficulty:.5,recommendedSpeed:195,sectorIndex,widthFactor:1.05};}
function isCorner(token:PatternToken):boolean{return!['straight','short','long','braking'].includes(token);}
function lerp(a:number,b:number,t:number):number{return a+(b-a)*t;}
function clamp(value:number,min:number,max:number):number{return Math.max(min,Math.min(max,value));}
