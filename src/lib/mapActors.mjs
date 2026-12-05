import {floorWidth,floorDepth} from './mapDrawing.mjs';

export const actorKinds={pc:'Player character',npc:'NPC',monster:'Monster',custom:'Custom',
  mount:'Mount',familiar:'Familiar',companion:'Companion',summon:'Summon',thrall:'Thrall',
  undead:'Undead',construct:'Construct'};

export function actorValues(actor){
  const {kind,name,x,y,ownerId,sheetId,controllerId,parentId}=actor;
  const nullable=value=>value===''||value==null?null:value;
  return {kind,name:name.trim(),x,y,dismissed:!!actor.dismissed,
    hp:ownerId?null:nullable(actor.hp),maxHp:ownerId?null:nullable(actor.maxHp),
    ownerId:nullable(ownerId),sheetId:nullable(sheetId),controllerId:nullable(controllerId),parentId:nullable(parentId)};
}

export function validActor(actor){
  const {kind,name,x,y,hp,maxHp,ownerId,sheetId}=actorValues(actor);
  return Object.hasOwn(actorKinds,kind)&&name.length>0&&name.length<=100&&
    Number.isInteger(x)&&x>=0&&x<=floorWidth&&Number.isInteger(y)&&y>=0&&y<=floorDepth&&
    !!ownerId===!!sheetId&&((hp===null&&maxHp===null)||
      (Number.isInteger(hp)&&Number.isInteger(maxHp)&&hp>=0&&hp<=maxHp&&maxHp>=1&&maxHp<=99999));
}

export function actorParents(actors,actorId,encounterId){
  const byId=new Map(actors.map(a=>[a.id,a]));
  return actors.filter(candidate=>{
    if(candidate.encounterId&&candidate.encounterId!==encounterId)return false;
    const visited=new Set();
    for(let a=candidate;a;a=byId.get(a.parentId)){
      if(a.id===actorId||visited.has(a.id))return false;
      visited.add(a.id);
    }
    return true;
  });
}

export function drawMapActors(ctx,actors,color){
  ctx.save();ctx.font='bold 2.5px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  for(const actor of actors){
    if(actor.dismissed)continue;
    const {x,y,name}=actor;
    ctx.beginPath();ctx.arc(x,y,2.1,0,2*Math.PI);
    ctx.fillStyle=actor.ownerId?'#315c8a':actor.encounterId?'#884d39':'#49664e';
    ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=.4;ctx.stroke();
    ctx.fillStyle='#fff';ctx.fillText(name.trim().slice(0,1).toUpperCase(),x,y);
    const width=Math.min(floorWidth-2,ctx.measureText(name).width);
    const center=Math.min(floorWidth-width/2-1,Math.max(width/2+1,x));
    const top=y<5?y+4:y-4;
    ctx.strokeStyle='#242525';ctx.lineWidth=.8;ctx.strokeText(name,center,top,floorWidth-2);
    ctx.fillText(name,center,top,floorWidth-2);
  }
  ctx.restore();
}
