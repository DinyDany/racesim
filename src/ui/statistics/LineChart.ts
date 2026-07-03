import type { ChartSeries } from '../../stats/StatsTypes';
import { drawEmpty, drawGrid, prepareChart } from './ChartCanvas';

export class LineChart{
  constructor(private readonly canvas:HTMLCanvasElement){}
  draw(series:ChartSeries[]):void{
    const area=prepareChart(this.canvas);if(!area)return;const points=series.flatMap(item=>item.points);if(points.length<2){drawEmpty(area);return;}
    const minX=Math.min(...points.map(point=>point.x));const maxX=Math.max(...points.map(point=>point.x));let minY=Math.min(0,...points.map(point=>point.y));let maxY=Math.max(...points.map(point=>point.y));if(maxY===minY)maxY=minY+1;const padding=(maxY-minY)*.08;maxY+=padding;minY-=padding;
    drawGrid(area,minY,maxY);const x=(value:number)=>area.left+(value-minX)/Math.max(1,maxX-minX)*(area.right-area.left);const y=(value:number)=>area.bottom-(value-minY)/(maxY-minY)*(area.bottom-area.top);
    for(const item of series){if(!item.points.length)continue;area.context.strokeStyle=item.color;area.context.lineWidth=2;area.context.beginPath();item.points.forEach((point,index)=>{const px=x(point.x),py=y(point.y);if(index===0)area.context.moveTo(px,py);else area.context.lineTo(px,py);});area.context.stroke();}
    area.context.textAlign='left';area.context.textBaseline='middle';area.context.font='600 10px system-ui';let legendX=area.left;for(const item of series){area.context.fillStyle=item.color;area.context.fillRect(legendX,area.height-20,10,3);area.context.fillStyle='#aebdb5';area.context.fillText(item.label,legendX+14,area.height-18);legendX+=area.context.measureText(item.label).width+34;}
  }
}
