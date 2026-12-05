import {floorWidth,floorDepth,validSketch} from './mapDrawing.mjs';

export const isShapeTool=kind=>['line','rectangle','corridor'].includes(kind);
export const maxCorridorWidth=Math.floor(Math.hypot(floorWidth,floorDepth));

function floorPoint(point){
  return Array.isArray(point)&&point.length===2&&point.every(Number.isInteger)
    &&point[0]>=0&&point[0]<=floorWidth&&point[1]>=0&&point[1]<=floorDepth;
}

export function placeShapePoint(points,point){
  if(!floorPoint(point))return points;
  if(!floorPoint(points[0]))return [point,...points.slice(1,2)];
  if(!floorPoint(points[1]))return [points[0],point];
  return [point];
}

export function shapeSketch(kind,points,corridorWidth){
  if(!isShapeTool(kind)||points.length!==2||!points.every(floorPoint))return null;
  const [a,b]=points,dx=b[0]-a[0],dy=b[1]-a[1];
  if(!dx&&!dy)return null;
  if(kind==='line')return {kind:'freehand',points};
  if(kind==='rectangle'){
    if(!dx||!dy)return null;
    return {kind:'polygon',points:[a,[b[0],a[1]],b,[a[0],b[1]]]};
  }
  if(!Number.isInteger(corridorWidth)||corridorWidth<1||corridorWidth>maxCorridorWidth)return null;
  // Sketch storage uses whole feet. Round the full cross-section before splitting it
  // across the centerline so even a one-foot diagonal corridor retains its footprint.
  const length=Math.hypot(dx,dy);
  const nearest=value=>Math.sign(value)*Math.round(Math.abs(value));
  const nx=nearest(-dy*corridorWidth/length),ny=nearest(dx*corridorWidth/length);
  const left=[Math.ceil(nx/2),Math.ceil(ny/2)],right=[-Math.floor(nx/2),-Math.floor(ny/2)];
  const offset=(p,d)=>[p[0]+d[0],p[1]+d[1]];
  const corners=[offset(a,left),offset(b,left),offset(b,right),offset(a,right)];
  return validSketch('polygon',corners)?{kind:'polygon',points:corners}:null;
}

export function shapePreview(kind,points,corridorWidth){
  if(!isShapeTool(kind))return null;
  const sketch=shapeSketch(kind,points,corridorWidth);
  if(sketch)return sketch;
  const endpoints=points.filter(floorPoint);
  return endpoints.length?{kind:'freehand',points:endpoints}:null;
}
