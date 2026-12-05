import assert from 'node:assert/strict';
import test from 'node:test';
import {readPlayerMap,drawPlayerGeometry,actorAtPoint} from '../src/lib/playerMap.mjs';

test('map clicks select the nearest visible token and prefer the upper token on a tie',()=>{
  const a={id:'a',x:10,y:10},b={id:'b',x:12,y:10};
  assert.equal(actorAtPoint([a,b],{x:10,y:11}),a);
  assert.equal(actorAtPoint([a,b],{x:11,y:10}),b);
  assert.equal(actorAtPoint([a,b],{x:12,y:14}),null);
});

test('player reads use only published map IDs scoped to the active campaign and character',async()=>{
  const catalog=[{id:'west-public',label:'West gate'},{id:'east-public',label:'East gate'}];
  const calls=[];
  const api={
    async playerMaps(campaign,sheet){calls.push([campaign,sheet]);return catalog;},
    async playerMap(campaign,sheet,id){calls.push([campaign,sheet,id]);return {id,label:'East gate',actors:[]};},
    async playerMapGeometry(campaign,sheet,id){calls.push(['geometry',campaign,sheet,id]);return [];}
  };
  const initial=await readPlayerMap(api,'camp','hero','private-or-revoked-id');
  assert.equal(initial.floor.id,'west-public');
  const next=await readPlayerMap(api,'camp','hero','east-public');
  assert.equal(next.floor.id,'east-public');
  assert.deepEqual(calls,[['camp','hero'],['camp','hero','west-public'],['geometry','camp','hero','west-public'],
    ['camp','hero'],['camp','hero','east-public'],['geometry','camp','hero','east-public']]);
});

test('revocation drops every actor and label from the unavailable map',async()=>{
  const catalog=[{id:'west',label:'West gate'},{id:'east',label:'East gate'}];
  const api={playerMaps:async()=>catalog,playerMap:async()=>null,playerMapGeometry:async()=>[]};
  assert.deepEqual(await readPlayerMap(api,'camp','hero','east'),{catalog:[catalog[0]],floor:null});
  api.playerMaps=async()=>[];
  api.playerMap=()=>assert.fail('Empty catalog must not trigger a detail read');
  assert.deepEqual(await readPlayerMap(api,'camp','hero','east'),{catalog:[],floor:null});
});

test('a mismatched detail response is never rendered under another floor',async()=>{
  const api={playerMaps:async()=>[{id:'west',label:'West gate'}],playerMapGeometry:async()=>[],
    playerMap:async()=>({id:'east',actors:[{name:'Wrong floor'}]})};
  assert.deepEqual(await readPlayerMap(api,'camp','hero','west'),{catalog:[],floor:null});
});

test('revocation during geometry read also clears the actor projection',async()=>{
  const api={playerMaps:async()=>[{id:'floor',label:'Town'}],
    playerMap:async()=>({id:'floor',label:'Town',actors:[{name:'Ranger'}]}),playerMapGeometry:async()=>null};
  assert.deepEqual(await readPlayerMap(api,'camp','hero','floor'),{catalog:[],floor:null});
});

test('public shape drawing emits only supported geometry, without feature names or notes',()=>{
  const ops=[];
  const ctx=new Proxy({},{get:(target,k)=>target[k]??((...args)=>ops.push([k,...args]))});
  drawPlayerGeometry(ctx,[{kind:'room',x:0,y:5,width:8,depth:4,label:'Private room name'},
    {kind:'note',x:100,y:90,width:12,depth:3,label:'Private note'}],'#333');
  assert.deepEqual(ops.filter(([op])=>op==='rect'),[['rect',0,5,8,4]]);
  assert(!ops.some(([op])=>op==='fillText'));
});
