import { projectPointToSegment } from '../math/geometry';
import { Vector2 } from '../math/Vector2';
import { FormulaTrackGenerator } from './FormulaTrackGenerator';
import { normalizeTrackSettings, type TrackGenerationSettings } from './TrackGenerationSettings';
import { TrackCheckpoints } from './TrackCheckpoints';
import { DEFAULT_FORMULA_TRACK_CONFIG, type FormulaTrackMetadata, type FormulaTrackTemplate, type TrackCheckpoint, type TrackSector, type TrackSegment, type TrackSegmentType, type TrackValidationResult } from './TrackLayoutTypes';

export type TrackDebugKey='centerLine'|'checkpoints'|'nodes'|'segmentTypes'|'cornerTypes'|'apexes'|'validation';
export type TrackSample={closestPoint:Vector2;distance:number;progress:number;segmentIndex:number};
export type StartPose={position:Vector2;angle:number};

export class Track{
  readonly width:number;readonly centerLine:Vector2[];readonly controlPoints:Vector2[];readonly seed:string;readonly template:FormulaTrackTemplate;
  readonly segments:TrackSegment[];readonly segmentTypes:TrackSegmentType[];readonly sectors:TrackSector[];readonly checkpoints:TrackCheckpoint[];
  readonly validation:TrackValidationResult;readonly generationAttempts:number;readonly settings:TrackGenerationSettings;readonly metadata:FormulaTrackMetadata;
  readonly debug:Record<TrackDebugKey,boolean>={centerLine:false,checkpoints:false,nodes:false,segmentTypes:false,cornerTypes:false,apexes:false,validation:false};
  private readonly segmentLengths:number[]=[];private readonly cumulativeLengths:number[]=[0];private readonly totalLength:number;private readonly trackPath:Path2D;

  constructor(seed?:string|number,settings:Partial<TrackGenerationSettings>={}){
    const generated=FormulaTrackGenerator.generate(seed,settings);this.centerLine=generated.centerLine;this.controlPoints=generated.controlPoints;this.width=generated.width;this.seed=generated.seed;this.template=generated.template;this.segments=generated.segments;this.segmentTypes=generated.segmentTypes;this.sectors=generated.sectors;this.validation=generated.validation;this.generationAttempts=generated.generationAttempts;this.settings=normalizeTrackSettings(generated.settings);this.metadata=generated.metadata;
    let length=0;for(let index=0;index<this.centerLine.length;index+=1){const next=(index+1)%this.centerLine.length;const segmentLength=Vector2.distance(this.centerLine[index],this.centerLine[next]);this.segmentLengths.push(segmentLength);length+=segmentLength;this.cumulativeLengths.push(length);}this.totalLength=length;this.trackPath=new Path2D();this.trackPath.moveTo(this.centerLine[0].x,this.centerLine[0].y);for(let index=1;index<this.centerLine.length;index+=1)this.trackPath.lineTo(this.centerLine[index].x,this.centerLine[index].y);this.trackPath.closePath();this.checkpoints=TrackCheckpoints.generate(this.centerLine,this.width,DEFAULT_FORMULA_TRACK_CONFIG.checkpointDistance);
  }

  get length():number{return this.totalLength;}get cornerCount():number{return this.metadata.cornerCount;}get longestStraight():number{return this.metadata.longestStraight;}get difficulty():string{return this.metadata.difficulty;}
  setSimilarityScore(score:number):void{this.metadata.similarityScore=score;}
  getBounds():{min:Vector2;max:Vector2}{return{min:new Vector2(Math.min(...this.centerLine.map(point=>point.x))-this.width,Math.min(...this.centerLine.map(point=>point.y))-this.width),max:new Vector2(Math.max(...this.centerLine.map(point=>point.x))+this.width,Math.max(...this.centerLine.map(point=>point.y))+this.width)};}
  getStartPose():StartPose{const position=this.centerLine[0].clone(),next=this.centerLine[1];return{position,angle:Math.atan2(next.y-position.y,next.x-position.x)};}
  sample(position:Vector2):TrackSample{return this.sampleSegments(position,0,this.centerLine.length);}
  sampleNearby(position:Vector2,segmentIndex:number,radius=20):TrackSample{return this.sampleSegments(position,segmentIndex-radius,radius*2+1);}
  getDirectionAhead(segmentIndex:number,lookAheadSegments=8):number{const start=this.centerLine[segmentIndex%this.centerLine.length],target=this.centerLine[(segmentIndex+lookAheadSegments)%this.centerLine.length];return Math.atan2(target.y-start.y,target.x-start.x);}
  isOnTrack(position:Vector2):boolean{return this.sample(position).distance<this.width/2;}

  draw(context:CanvasRenderingContext2D):void{
    context.save();context.lineJoin='round';context.lineCap='round';context.strokeStyle='#e8ece6';context.lineWidth=this.width+18;context.stroke(this.trackPath);context.strokeStyle='#28312f';context.lineWidth=this.width+8;context.stroke(this.trackPath);context.strokeStyle='#424b49';context.lineWidth=this.width;context.stroke(this.trackPath);context.setLineDash([28,30]);context.strokeStyle='rgba(242,226,155,.72)';context.lineWidth=4;context.stroke(this.trackPath);context.setLineDash([]);this.drawStartArea(context);this.drawDebug(context);context.restore();
  }

  private sampleSegments(position:Vector2,startIndex:number,count:number):TrackSample{
    let nearestDistanceSquared=Infinity,nearestSegment=0,nearestT=0,closestPoint=this.centerLine[0];for(let offset=0;offset<count;offset+=1){const index=(startIndex+offset+this.centerLine.length)%this.centerLine.length,next=(index+1)%this.centerLine.length;const projection=projectPointToSegment(position,this.centerLine[index],this.centerLine[next]);if(projection.distanceSquared<nearestDistanceSquared){nearestDistanceSquared=projection.distanceSquared;nearestSegment=index;nearestT=projection.t;closestPoint=projection.point;}}
    const distance=this.cumulativeLengths[nearestSegment]+this.segmentLengths[nearestSegment]*nearestT;return{closestPoint,distance:Math.sqrt(nearestDistanceSquared),progress:distance/this.totalLength,segmentIndex:nearestSegment};
  }

  private drawStartArea(context:CanvasRenderingContext2D):void{const start=this.centerLine[0],next=this.centerLine[1],tangent=Vector2.subtract(next,start).normalize(),normal=new Vector2(-tangent.y,tangent.x),angle=Math.atan2(tangent.y,tangent.x);context.save();context.translate(start.x,start.y);context.rotate(Math.atan2(normal.y,normal.x));const tile=18,count=Math.ceil(this.width/tile);for(let row=0;row<2;row+=1)for(let column=0;column<count;column+=1){context.fillStyle=(row+column)%2===0?'#f7f5eb':'#161c1b';context.fillRect(-this.width/2+column*tile,-tile+row*tile,tile,tile);}context.restore();context.save();context.translate(start.x-tangent.x*115,start.y-tangent.y*115);context.rotate(angle);context.strokeStyle='rgba(240,244,240,.5)';context.lineWidth=3;for(let row=0;row<3;row+=1)for(const side of [-1,1])context.strokeRect(-28-row*38,side*18-8,24,16);context.restore();context.strokeStyle='#303a38';context.lineWidth=24;context.beginPath();context.moveTo(start.x+normal.x*(this.width/2+28),start.y+normal.y*(this.width/2+28));context.lineTo(start.x+tangent.x*260+normal.x*(this.width/2+28),start.y+tangent.y*260+normal.y*(this.width/2+28));context.stroke();}
  private drawDebug(context:CanvasRenderingContext2D):void{
    if(this.debug.centerLine){context.strokeStyle='#22d3ee';context.lineWidth=2;context.stroke(this.trackPath);}if(this.debug.checkpoints)for(const checkpoint of this.checkpoints){const normal=new Vector2(-Math.sin(checkpoint.angle),Math.cos(checkpoint.angle));context.strokeStyle='rgba(52,211,153,.55)';context.lineWidth=2;context.beginPath();context.moveTo(checkpoint.position.x-normal.x*checkpoint.width/2,checkpoint.position.y-normal.y*checkpoint.width/2);context.lineTo(checkpoint.position.x+normal.x*checkpoint.width/2,checkpoint.position.y+normal.y*checkpoint.width/2);context.stroke();}
    if(this.debug.nodes){context.fillStyle='#fbbf24';for(const point of this.controlPoints){context.beginPath();context.arc(point.x,point.y,6,0,Math.PI*2);context.fill();}}if(this.debug.segmentTypes||this.debug.cornerTypes){context.fillStyle='#fff';context.font='bold 12px sans-serif';for(const segment of this.segments){const point=this.centerLine[segment.apexIndex];context.fillText(this.debug.cornerTypes?cornerLabel(segment.category):segmentLabel(segment.type),point.x+8,point.y-8);}}
    if(this.debug.apexes){context.fillStyle='#fb7185';for(const segment of this.segments.filter(item=>item.category!=='straight')){const point=this.centerLine[segment.apexIndex];context.beginPath();context.arc(point.x,point.y,7,0,Math.PI*2);context.fill();}}
    if(this.debug.validation){const start=this.centerLine[0];context.fillStyle=this.validation.valid?'#6ee7a2':'#ff796f';context.font='bold 14px sans-serif';context.fillText(this.validation.valid?`VALID · ${this.generationAttempts} attempts · similarity ${Math.round(this.metadata.similarityScore*100)}%`:this.validation.issues.join(' · '),start.x,start.y-70);}
  }
}

function cornerLabel(value:TrackSegment['category']):string{return({straight:'straight',slow:'slow',medium:'medium',fast:'fast',hairpin:'hairpin',chicane:'chicane',esses:'esses',doubleApex:'double apex'} as Record<string,string>)[value]??value;}
function segmentLabel(value:TrackSegmentType):string{return({mainStraight:'main straight',straight:'straight',longStraight:'long straight',shortStraight:'short straight',brakingStraight:'braking straight',fastLeft:'fast left',fastRight:'fast right',mediumLeft:'medium left',mediumRight:'medium right',slowLeft:'slow left',slowRight:'slow right',hairpinLeft:'left hairpin',hairpinRight:'right hairpin',chicaneLeftRight:'left-right chicane',chicaneRightLeft:'right-left chicane',essesLeftRight:'left-right esses',essesRightLeft:'right-left esses',doubleApexLeft:'left double apex',doubleApexRight:'right double apex',tighteningCorner:'tightening corner',openingCorner:'opening corner',finalCorner:'final corner'} as Record<TrackSegmentType,string>)[value];}
