import { drawEmpty, drawGrid, prepareChart } from './ChartCanvas';

export type BarDatum={label:string;value:number;color:string};
export class BarChart{
  constructor(private readonly canvas:HTMLCanvasElement){}
  draw(bars:BarDatum[]):void{
    const area=prepareChart(this.canvas);if(!area)return;if(!bars.length){drawEmpty(area);return;}const max=Math.max(1,...bars.map(bar=>bar.value));drawGrid(area,0,max*1.08);const slot=(area.right-area.left)/bars.length;const width=Math.min(58,slot*.62);
    area.context.textAlign='center';area.context.textBaseline='top';area.context.font='600 9px system-ui';bars.forEach((bar,index)=>{const x=area.left+slot*(index+.5);const height=Math.max(1,bar.value/max*(area.bottom-area.top)*.92);area.context.fillStyle=bar.color;area.context.fillRect(x-width/2,area.bottom-height,width,height);area.context.fillStyle='#aebdb5';area.context.fillText(bar.label,x,area.bottom+8);});
  }
}
