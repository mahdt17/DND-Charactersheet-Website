import {floorWidth,floorDepth} from './mapDrawing.mjs';

export const featureKinds={terrain:'Terrain',obstacle:'Obstacle',object:'Object',note:'Note'};

export function featureValues({kind,label,x,y,width,depth,visible}){
  return {kind,label:label.trim(),x,y,width,depth,visible};
}

export function validFeature({kind,label,x,y,width,depth}){
  return Object.hasOwn(featureKinds,kind)&&typeof label==='string'&&label.trim().length>0&&label.trim().length<=100&&
    [x,y,width,depth].every(Number.isInteger)&&x>=0&&y>=0&&width>=1&&depth>=1&&
    x+width<=floorWidth&&y+depth<=floorDepth;
}

// A response can be lost after the database commits. Match the command, not just its values.
export function featureCommandStatus(features,{id,revision,commandId}){
  const saved=features.find(feature=>feature.id===id);
  if(saved?.lastCommand===commandId&&saved.revision===revision+1)return 'confirmed';
  if((saved?.revision??-1)===revision)return 'unchanged';
  return 'conflict';
}

const fills={terrain:'#63886a',obstacle:'#a86846',object:'#547fac',note:'#d6b553'};

export function drawFloorFeatures(ctx,features,textColor){
  ctx.save();
  ctx.font='bold 2.8px sans-serif';
  ctx.textBaseline='middle';
  ctx.lineJoin='round';
  for(const {kind,label,x,y,width,depth,visible} of features){
    if(!visible)continue;
    ctx.beginPath();
    const right=x+width,bottom=y+depth;
    if(kind==='object'){
      ctx.ellipse(x+width/2,y+depth/2,width/2,depth/2,0,0,2*Math.PI);
    }else if(kind==='note'){
      const fold=Math.min(2,width/3,depth/3);
      ctx.moveTo(x,y);ctx.lineTo(right-fold,y);ctx.lineTo(right,y+fold);
      ctx.lineTo(right,bottom);ctx.lineTo(x,bottom);ctx.closePath();
      ctx.moveTo(right-fold,y);ctx.lineTo(right-fold,y+fold);ctx.lineTo(right,y+fold);
    }else{
      ctx.rect(x,y,width,depth);
    }
    ctx.fillStyle=fills[kind];ctx.globalAlpha=.42;ctx.fill();ctx.globalAlpha=1;
    if(kind==='obstacle'){
      ctx.moveTo(x,y);ctx.lineTo(right,bottom);ctx.moveTo(right,y);ctx.lineTo(x,bottom);
    }
    ctx.lineWidth=.45;ctx.strokeStyle=textColor;ctx.setLineDash(kind==='terrain'?[1.5,.8]:[]);
    ctx.stroke();ctx.setLineDash([]);
    // Keep labels readable on image backdrops and inside the floor at its edges.
    const labelWidth=Math.min(floorWidth-2,ctx.measureText(label).width);
    const left=Math.max(1,Math.min(x+1,floorWidth-labelWidth-1));
    const center=Math.max(2,Math.min(y+depth/2,floorDepth-2));
    ctx.lineWidth=.8;ctx.strokeStyle='#242525';ctx.strokeText(label,left,center,floorWidth-2);
    ctx.fillStyle='#fff';ctx.fillText(label,left,center,floorWidth-2);
  }
  ctx.restore();
}
