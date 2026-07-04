import type { ChartSeries } from '../../stats/StatsTypes';
import { drawEmpty,drawGrid,prepareChart } from './ChartCanvas';

export class LineChart{
  private series:ChartSeries[]=[];private viewMinX?:number;private viewMaxX?:number;private dragging=false;private dragX=0;
  constructor(private readonly canvas:HTMLCanvasElement,interactive=false){if(interactive)this.bindInteraction();}
  draw(series:ChartSeries[]):void{this.series=series;this.render();}
  resetZoom():void{this.viewMinX=undefined;this.viewMaxX=undefined;this.render();}

  private render():void{
    const area=prepareChart(this.canvas);if(!area)return;const allPoints=this.series.flatMap(item=>item.points);if(allPoints.length<2){drawEmpty(area);return;}
    const fullMin=Math.min(...allPoints.map(point=>point.x)),fullMax=Math.max(...allPoints.map(point=>point.x));this.clampView(fullMin,fullMax);
    const minX=this.viewMinX??fullMin,maxX=this.viewMaxX??fullMax;
    const visibleSeries=this.series.map(item=>({...item,points:item.points.filter(point=>point.x>=minX&&point.x<=maxX)}));const points=visibleSeries.flatMap(item=>item.points);
    if(points.length<2){drawEmpty(area);return;}
    let minY=Math.min(0,...points.map(point=>point.y)),maxY=Math.max(...points.map(point=>point.y));if(maxY===minY)maxY=minY+1;const padding=(maxY-minY)*.08;maxY+=padding;minY-=padding;
    drawGrid(area,minY,maxY);const x=(value:number)=>area.left+(value-minX)/Math.max(1,maxX-minX)*(area.right-area.left),y=(value:number)=>area.bottom-(value-minY)/(maxY-minY)*(area.bottom-area.top);
    for(const item of visibleSeries){if(!item.points.length)continue;area.context.strokeStyle=item.color;area.context.lineWidth=2;area.context.beginPath();item.points.forEach((point,index)=>{const px=x(point.x),py=y(point.y);if(index===0)area.context.moveTo(px,py);else area.context.lineTo(px,py);});area.context.stroke();}
    area.context.textAlign='left';area.context.textBaseline='middle';area.context.font='600 10px system-ui';let legendX=area.left;for(const item of this.series){area.context.fillStyle=item.color;area.context.fillRect(legendX,area.height-20,10,3);area.context.fillStyle='#aebdb5';area.context.fillText(item.label,legendX+14,area.height-18);legendX+=area.context.measureText(item.label).width+34;}
  }

  private bindInteraction():void{
    this.canvas.classList.add('stats-chart--interactive');
    this.canvas.addEventListener('wheel',event=>{event.preventDefault();const bounds=this.fullBounds();if(!bounds)return;const[fullMin,fullMax]=bounds,fullSpan=Math.max(1,fullMax-fullMin),currentMin=this.viewMinX??fullMin,currentMax=this.viewMaxX??fullMax,currentSpan=currentMax-currentMin;const rect=this.canvas.getBoundingClientRect(),anchor=Math.max(0,Math.min(1,(event.clientX-rect.left)/Math.max(1,rect.width)));const scale=Math.exp(event.deltaY*.0015),nextSpan=Math.max(Math.max(1000,fullSpan*.02),Math.min(fullSpan,currentSpan*scale));if(nextSpan>=fullSpan*.999){this.resetZoom();return;}const anchorTime=currentMin+currentSpan*anchor;this.viewMinX=anchorTime-nextSpan*anchor;this.viewMaxX=this.viewMinX+nextSpan;this.clampView(fullMin,fullMax);this.render();},{passive:false});
    this.canvas.addEventListener('pointerdown',event=>{if(event.button!==0)return;this.dragging=true;this.dragX=event.clientX;this.canvas.setPointerCapture(event.pointerId);this.canvas.classList.add('is-dragging');});
    this.canvas.addEventListener('pointermove',event=>{if(!this.dragging||this.viewMinX===undefined||this.viewMaxX===undefined)return;const bounds=this.fullBounds();if(!bounds)return;const rect=this.canvas.getBoundingClientRect(),span=this.viewMaxX-this.viewMinX,shift=-(event.clientX-this.dragX)/Math.max(1,rect.width)*span;this.dragX=event.clientX;this.viewMinX+=shift;this.viewMaxX+=shift;this.clampView(bounds[0],bounds[1]);this.render();});
    const stop=(event:PointerEvent)=>{if(!this.dragging)return;this.dragging=false;this.canvas.classList.remove('is-dragging');if(this.canvas.hasPointerCapture(event.pointerId))this.canvas.releasePointerCapture(event.pointerId);};this.canvas.addEventListener('pointerup',stop);this.canvas.addEventListener('pointercancel',stop);this.canvas.addEventListener('dblclick',()=>this.resetZoom());
  }
  private fullBounds():[number,number]|undefined{const points=this.series.flatMap(item=>item.points);return points.length>=2?[Math.min(...points.map(point=>point.x)),Math.max(...points.map(point=>point.x))]:undefined;}
  private clampView(fullMin:number,fullMax:number):void{if(this.viewMinX===undefined||this.viewMaxX===undefined)return;const fullSpan=Math.max(1,fullMax-fullMin),span=Math.min(fullSpan,this.viewMaxX-this.viewMinX);if(this.viewMinX<fullMin){this.viewMinX=fullMin;this.viewMaxX=fullMin+span;}if(this.viewMaxX>fullMax){this.viewMaxX=fullMax;this.viewMinX=fullMax-span;}if(span>=fullSpan*.999){this.viewMinX=undefined;this.viewMaxX=undefined;}}
}
