import assert from 'node:assert/strict';
import test from 'node:test';
import {monsterSources,sheetSources,sourceMatches,applyActorSource,sourcedActorValues} from '../src/lib/mapActorSource.mjs';

test('monster templates initialize independent HP while preserving placement',()=>{
  const sources=monsterSources([{name:'Wolf',index:'wolf',challenge_rating:0.25,hit_points:11}]);
  const [wolf]=sourceMatches(sources,'  WOL ');
  const original=applyActorSource({x:12,y:24},wolf);
  const copy=applyActorSource({x:17,y:24},wolf);
  copy.hp=3;
  assert.deepEqual([original.sourceRef,original.name,original.kind,original.x,original.hp,copy.hp],['monster:wolf','Wolf','monster',12,11,3]);
});

test('linking a DM sheet clears independent HP and a subsequent roster link clears the source',()=>{
  const [source]=sheetSources([{id:'warden',name:'Tower warden',level:5}]);
  const linked=applyActorSource({x:10,y:20,hp:4,maxHp:7},source);
  assert.deepEqual([linked.sourceRef,linked.hp,linked.maxHp],['sheet:warden',null,null]);
  assert.equal(sourcedActorValues({...linked,hp:9,maxHp:11}).hp,null);
  assert.equal(sourcedActorValues({...linked,ownerId:'player',sheetId:'other'}).sourceRef,null);
});
