import { Vector2 } from '../math/Vector2';
import type { FormulaTrackTemplate, TrackSegmentType } from './TrackLayoutTypes';

export type TrackSignature={archetype:FormulaTrackTemplate;length:number;aspect:number;points:Array<[number,number]>;types:TrackSegmentType[]};

export class TrackDiversity{
  private recent:TrackSignature[]=[];
  constructor(private readonly memorySize=12){}
  createSignature(centerLine:Vector2[],types:TrackSegmentType[],archetype:FormulaTrackTemplate):TrackSignature{
    const center=centerLine.reduce((sum,point)=>sum.add(point),new Vector2()).scale(1/centerLine.length);const tangent=Vector2.subtract(centerLine[1],centerLine[0]);const rotation=-Math.atan2(tangent.y,tangent.x);const cosine=Math.cos(rotation),sine=Math.sin(rotation);
    const rotated=centerLine.map(point=>{const x=point.x-center.x,y=point.y-center.y;return new Vector2(x*cosine-y*sine,x*sine+y*cosine);});const minX=Math.min(...rotated.map(p=>p.x)),maxX=Math.max(...rotated.map(p=>p.x)),minY=Math.min(...rotated.map(p=>p.y)),maxY=Math.max(...rotated.map(p=>p.y));const scale=Math.max(1,maxX-minX,maxY-minY);const points:Array<[number,number]>=[];const sampledTypes:TrackSegmentType[]=[];
    for(let index=0;index<64;index+=1){const source=Math.floor(index/64*rotated.length);points.push([rotated[source].x/scale,rotated[source].y/scale]);sampledTypes.push(types[source]);}
    let length=0;for(let index=0;index<centerLine.length;index+=1)length+=Vector2.distance(centerLine[index],centerLine[(index+1)%centerLine.length]);return{archetype,length,aspect:(maxX-minX)/Math.max(1,maxY-minY),points,types:sampledTypes};
  }
  similarity(signature:TrackSignature):number{return this.recent.reduce((best,item)=>Math.max(best,compareSignatures(signature,item)),0);}
  remember(signature:TrackSignature):void{this.recent.push(signature);if(this.recent.length>this.memorySize)this.recent.shift();}
  clear():void{this.recent=[];}
}

function compareSignatures(a:TrackSignature,b:TrackSignature):number{
  let distance=0,typeMatches=0;for(let index=0;index<a.points.length;index+=1){distance+=Math.hypot(a.points[index][0]-b.points[index][0],a.points[index][1]-b.points[index][1]);if(a.types[index]===b.types[index])typeMatches+=1;}const shape=Math.max(0,1-distance/a.points.length/0.55);const type=typeMatches/a.types.length;const length=Math.min(a.length,b.length)/Math.max(a.length,b.length);const aspect=Math.min(a.aspect,b.aspect)/Math.max(a.aspect,b.aspect);const archetype=a.archetype===b.archetype?1:0;return shape*.48+type*.2+length*.12+aspect*.12+archetype*.08;
}
