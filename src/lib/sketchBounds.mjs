import {floorWidth,floorDepth,validSketch} from './mapDrawing.mjs';

export function sketchBounds(points){
  const xs=points.map(([x])=>x),ys=points.map(([,y])=>y);
  const x=Math.min(...xs),y=Math.min(...ys);
  return {x,y,width:Math.max(...xs)-x,depth:Math.max(...ys)-y};
}

export function transformSketch({kind,points},target){
  const {x,y,width,depth}=target;
  if(![x,y,width,depth].every(Number.isInteger)||Math.min(x,y,width,depth)<0
    ||x+width>floorWidth||y+depth>floorDepth)return null;
  const original=sketchBounds(points);
  // An axis-aligned line has no span on one axis; keep it flat when moved or resized.
  if((width===0)!==(original.width===0)||(depth===0)!==(original.depth===0))return null;
  const next=points.map(([px,py])=>[
    x+(original.width?Math.round((px-original.x)*width/original.width):0),
    y+(original.depth?Math.round((py-original.y)*depth/original.depth):0)
  ]);
  return validSketch(kind,next)?next:null;
}
