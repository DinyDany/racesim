export type ChartArea={context:CanvasRenderingContext2D;width:number;height:number;left:number;top:number;right:number;bottom:number};

export function prepareChart(canvas:HTMLCanvasElement):ChartArea|null{
  const width=Math.max(280,canvas.clientWidth||560);const height=Math.max(180,canvas.clientHeight||220);const ratio=Math.min(window.devicePixelRatio||1,2);
  if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);}
  const context=canvas.getContext('2d');if(!context)return null;context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,width,height);
  return{context,width,height,left:52,top:18,right:width-14,bottom:height-38};
}

export function drawEmpty(area:ChartArea,message='Not enough data yet'):void{
  const {context,width,height}=area;context.fillStyle='#81968c';context.font='600 12px system-ui';context.textAlign='center';context.fillText(message,width/2,height/2);
}

export function drawGrid(area:ChartArea,min:number,max:number):void{
  const {context,left,right,top,bottom}=area;context.font='10px system-ui';context.textAlign='right';context.textBaseline='middle';
  for(let row=0;row<=4;row+=1){const y=top+(bottom-top)*row/4;const value=max-(max-min)*row/4;context.strokeStyle='rgba(210,235,220,.11)';context.beginPath();context.moveTo(left,y);context.lineTo(right,y);context.stroke();context.fillStyle='#789087';context.fillText(formatAxis(value),left-7,y);}
}

export function formatAxis(value:number):string{const absolute=Math.abs(value);if(absolute>=1_000_000)return`${(value/1_000_000).toFixed(1)}m`;if(absolute>=1_000)return`${(value/1_000).toFixed(1)}k`;if(absolute<10&&absolute!==0)return value.toFixed(1);return Math.round(value).toString();}
