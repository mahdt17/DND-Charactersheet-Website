import {actorValues} from './mapActors.mjs';

export function monsterSources(monsters) {
  return monsters.map(monster=>({
    ref:'monster:'+monster.index,name:monster.name,kind:'monster',
    detail:'CR '+monster.challenge_rating,maxHp:monster.hit_points
  }));
}

export function sheetSources(characters) {
  return characters.map(character=>({
    ref:'sheet:'+character.id,name:character.name,kind:'npc',detail:'Level '+character.level
  }));
}

export function sourceMatches(options,query) {
  const term=query.trim().toLowerCase();
  return options.filter(option=>option.name.toLowerCase().includes(term));
}

export function applyActorSource(draft,option) {
  const hp=option.kind==='monster' && Number.isInteger(option.maxHp) && option.maxHp>0 &&
    option.maxHp<=99999?option.maxHp:null;
  return {...draft,sourceRef:option.ref,name:option.name.slice(0,100),kind:option.kind,
    ownerId:null,sheetId:null,hp,maxHp:hp};
}

export function sourcedActorValues(actor) {
  const sourceRef=actor.ownerId?null:actor.sourceRef||null;
  const values=actorValues(actor);
  return {...values,sourceRef,...(sourceRef?.startsWith('sheet:') && {hp:null,maxHp:null})};
}
