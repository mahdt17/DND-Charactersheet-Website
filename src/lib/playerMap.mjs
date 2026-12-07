// Keep the catalog and detail reads tied to the same character and public map ID.
export async function readPlayerMap(api,campaignId,characterId,requestedId){
  const catalog=await api.playerMaps(campaignId,characterId);
  const selected=catalog.find(map=>map.id===requestedId)||catalog[0];
  if(!selected)return {catalog:[],floor:null};
  const floor=await api.playerFloorView(campaignId,characterId,selected.id);
  if(floor?.id!==selected.id||!Array.isArray(floor.geometry)){
    // The DM can unpublish a floor after the catalog read.
    return {catalog:catalog.filter(map=>map.id!==selected.id),floor:null};
  }
  return {catalog,floor};
}

export function drawFog(ctx,mask){
  if(!mask)return;
  ctx.save();ctx.fillStyle='#38414f';
  for(let row=0;row<30;row++){
    const cells=mask.slice(row*40,row*40+40);
    for(const span of cells.matchAll(/0+/g))ctx.fillRect(span.index*5,row*5,span[0].length*5,5);
  }
  ctx.restore();
}

export const geometryNames={room:'Room',terrain:'Terrain',object:'Object',obstacle:'Obstacle',
  polygon:'Polygon',freehand:'Freehand stroke'};

export function actorAtPoint(actors,{x,y}){
  let closest=null,distance=3**2;
  for(const actor of actors){
    const d=(actor.x-x)**2+(actor.y-y)**2;
    if(d<=distance){closest=actor;distance=d;}
  }
  return closest;
}

export function drawPlayerGeometry(ctx,geometry,color){
  ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=.55;ctx.lineJoin='round';
  for(const shape of geometry){
    if(!Object.hasOwn(geometryNames,shape.kind))continue;
    const {kind,x,y,width,depth}=shape;
    ctx.beginPath();
    if(kind==='freehand'||kind==='polygon'){
      if(!shape.points?.length)continue;
      ctx.moveTo(...shape.points[0]);
      for(const point of shape.points.slice(1))ctx.lineTo(...point);
      if(kind==='polygon')ctx.closePath();
    }else if(kind==='object'){
      ctx.ellipse(x+width/2,y+depth/2,width/2,depth/2,0,0,2*Math.PI);
    }else{
      ctx.rect(x,y,width,depth);
      if(kind==='obstacle'){
        ctx.moveTo(x,y);ctx.lineTo(x+width,y+depth);
        ctx.moveTo(x+width,y);ctx.lineTo(x,y+depth);
      }
    }
    if(kind!=='freehand'){ctx.globalAlpha=.14;ctx.fill('evenodd');ctx.globalAlpha=1;}
    ctx.setLineDash(kind==='terrain'?[1,.7]:[]);ctx.stroke();
  }
  ctx.restore();
}
