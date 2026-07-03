import { normalizeAngle, projectPointToSegment } from '../math/geometry';
import { Vector2 } from '../math/Vector2';
import type { FormulaTrackConfig, TrackSegment, TrackValidationResult } from './TrackLayoutTypes';

export class TrackValidator{
  static validate(points:Vector2[],segments:TrackSegment[],config:FormulaTrackConfig,trackWidth=config.defaultTrackWidth):TrackValidationResult{
    const issues:string[]=[],warnings:string[]=[];if(points.length<80)issues.push('Too few centerline points.');if(points.length<3)return{valid:false,issues,warnings};
    const halfWidth=config.worldWidth/2,halfHeight=config.worldHeight/2;if(points.some(point=>Math.abs(point.x)>halfWidth||Math.abs(point.y)>halfHeight))issues.push('The track exceeds the generation area.');
    let length=0;for(let index=0;index<points.length;index+=1)length+=Vector2.distance(points[index],points[(index+1)%points.length]);if(length<3400||length>15500)issues.push(`Invalid track length: ${Math.round(length)} px.`);
    const mainStraight=segments.find(segment=>segment.type==='mainStraight');if(!mainStraight||mainStraight.length<Math.min(config.mainStraightMinLength,length*.09))issues.push('The main straight is not long enough.');
    const startWindow=Math.min(10,Math.floor(points.length/8));const incoming=Math.atan2(points[points.length-2].y-points[points.length-startWindow].y,points[points.length-2].x-points[points.length-startWindow].x),outgoing=Math.atan2(points[startWindow].y-points[2].y,points[startWindow].x-points[2].x);if(Math.abs(normalizeAngle(outgoing-incoming))>.35)issues.push('The start/finish line is too close to a strong curve.');
    if(!segments.some(segment=>segment.category==='hairpin'||segment.category==='slow'))issues.push('No slow corner or hairpin was generated.');if(!segments.some(segment=>segment.category==='fast'))issues.push('No fast curve was generated.');
    if(segments.some(segment=>segment.length<config.minSegmentLength))issues.push('A track segment is too short.');
    let sharpTurns=0;for(let index=0;index<points.length;index+=1){const previous=points[(index-1+points.length)%points.length],point=points[index],next=points[(index+1)%points.length];const a=Math.atan2(point.y-previous.y,point.x-previous.x),b=Math.atan2(next.y-point.y,next.x-point.x);if(Math.abs(normalizeAngle(b-a))>1.12)sharpTurns+=1;}if(sharpTurns>0)issues.push(`Abrupt centerline direction changes: ${sharpTurns}.`);
    const adjacency=Math.max(18,config.smoothingSamplesPerSegment+4),minimumDistance=trackWidth*config.nonAdjacentMinDistanceFactor;
    for(let i=0;i<points.length;i+=1){const a=points[i],b=points[(i+1)%points.length];for(let j=i+2;j<points.length;j+=1){const circular=Math.min(Math.abs(i-j),points.length-Math.abs(i-j));if(circular<=3)continue;const c=points[j],d=points[(j+1)%points.length];if(segmentsIntersect(a,b,c,d))return{valid:false,issues:[...issues,`Self-intersection: ${i}/${j}.`],warnings};}}
    for(let i=0;i<points.length;i+=3){const a=points[i],b=points[(i+1)%points.length];for(let j=i+adjacency;j<points.length;j+=3){const circular=Math.min(Math.abs(i-j),points.length-Math.abs(i-j));if(circular<=adjacency)continue;const c=points[j],d=points[(j+1)%points.length];const distance=Math.sqrt(Math.min(projectPointToSegment(a,c,d).distanceSquared,projectPointToSegment(c,a,b).distanceSquared));if(distance<minimumDistance)return{valid:false,issues:[...issues,`Non-adjacent track sections are too close: ${i}/${j}.`],warnings};}}
    const widthVariation=Math.max(...segments.map(segment=>segment.width))-Math.min(...segments.map(segment=>segment.width));if(widthVariation>trackWidth*.35)warnings.push('Large segment-width variation; physics currently uses the base track width.');return{valid:issues.length===0,issues,warnings};
  }
}

function segmentsIntersect(a:Vector2,b:Vector2,c:Vector2,d:Vector2):boolean{const cross=(p:Vector2,q:Vector2,r:Vector2)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);const abC=cross(a,b,c),abD=cross(a,b,d),cdA=cross(c,d,a),cdB=cross(c,d,b);return abC*abD<-.0001&&cdA*cdB<-.0001;}
