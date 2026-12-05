import test from 'node:test';
import assert from 'node:assert/strict';
import {actorKinds,actorValues,validActor,actorParents,drawMapActors} from '../src/lib/mapActors.mjs';

const sample={name:' Draught horse ',kind:'mount',x:200,y:150};

test('placements validate whole-foot bounds, actor kinds and independent HP',()=>{
  for(const kind of Object.keys(actorKinds))assert(validActor({...sample,kind}));
  assert(validActor({...sample,hp:0,maxHp:1}));
  assert(validActor({...sample,hp:99999,maxHp:99999}));
  for(const patch of [{name:'  '},{kind:'wolf'},{x:201},{y:-1},{x:1.5},{x:''},
    {hp:0},{maxHp:12},{hp:3,maxHp:2},{hp:0,maxHp:0},{hp:2,maxHp:1e5},{hp:1.1,maxHp:12}]){
    assert(!validActor({...sample,...patch}));
  }
});

test('linked actors keep sheet identity and never copy HP or RPC metadata into their payload',()=>{
  const values=actorValues({...sample,ownerId:'player',sheetId:'character',maxHp:10,hp:1,revision:80,id:'secret'});
  assert.equal(values.name,'Draught horse');
  assert.equal(values.hp,null);assert.equal(values.maxHp,null);assert(validActor(values));
  assert(!validActor({...values,sheetId:null}));
  assert(!('revision' in values));assert(!('id' in values));
  assert.equal(actorValues({...sample,hp:'',maxHp:''}).hp,null);
});

test('parent selection excludes descendants and respects encounter boundaries',()=>{
  const actors=[{id:'permanent'},{id:'child',parentId:'permanent'},
    {id:'live',encounterId:'encounter',parentId:'child'},{id:'other',encounterId:'other'},{id:'free'}];
  assert.deepEqual(actorParents(actors,'permanent',null).map(a=>a.id),['free']);
  assert.deepEqual(actorParents(actors,'child',null).map(a=>a.id),['permanent','free']);
  assert.deepEqual(actorParents(actors,null,'encounter').map(a=>a.id),['permanent','child','live','free']);
});

test('dismissed actors leave the canvas and active actors keep their supplied coordinates',()=>{
  const circles=[],labels=[];
  const ctx=new Proxy({arc(x,y){circles.push([x,y]);},fillText(label){labels.push(label);},
    measureText(){return {width:5};}},{get:(target,name)=>target[name]??(()=>{})});
  drawMapActors(ctx,[{...sample,name:'Horse'},{...sample,name:'Hidden',dismissed:true}], '#222');
  assert.deepEqual(circles,[[200,150]]);assert.deepEqual(labels,['H','Horse']);
});
