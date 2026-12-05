import assert from 'node:assert/strict';
import test from 'node:test';
import {readPlayerMap} from '../src/lib/playerMap.mjs';

test('player reads use only published map IDs scoped to the active campaign and character',async()=>{
  const catalog=[{id:'west-public',label:'West gate'},{id:'east-public',label:'East gate'}];
  const calls=[];
  const api={
    async playerMaps(campaign,sheet){calls.push([campaign,sheet]);return catalog;},
    async playerMap(campaign,sheet,id){calls.push([campaign,sheet,id]);return {id,label:'East gate',actors:[]};}
  };
  const initial=await readPlayerMap(api,'camp','hero','private-or-revoked-id');
  assert.equal(initial.floor.id,'west-public');
  const next=await readPlayerMap(api,'camp','hero','east-public');
  assert.equal(next.floor.id,'east-public');
  assert.deepEqual(calls,[['camp','hero'],['camp','hero','west-public'],['camp','hero'],['camp','hero','east-public']]);
});

test('revocation drops every actor and label from the unavailable map',async()=>{
  const catalog=[{id:'west',label:'West gate'},{id:'east',label:'East gate'}];
  const api={playerMaps:async()=>catalog,playerMap:async()=>null};
  assert.deepEqual(await readPlayerMap(api,'camp','hero','east'),{catalog:[catalog[0]],floor:null});
  api.playerMaps=async()=>[];
  api.playerMap=()=>assert.fail('Empty catalog must not trigger a detail read');
  assert.deepEqual(await readPlayerMap(api,'camp','hero','east'),{catalog:[],floor:null});
});

test('a mismatched detail response is never rendered under another floor',async()=>{
  const api={playerMaps:async()=>[{id:'west',label:'West gate'}],
    playerMap:async()=>({id:'east',actors:[{name:'Wrong floor'}]})};
  assert.deepEqual(await readPlayerMap(api,'camp','hero','west'),{catalog:[],floor:null});
});
