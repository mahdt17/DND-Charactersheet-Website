import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const field=(scope,label)=>scope.getByLabel(label,{exact:true});

async function rpc(client,name,params) {
  const {data,error}=await client.rpc(name,params);
  assert.ifError(error);
  return data;
}

export async function exercisePlayerMap({dm,player,dmClient,playerClient,campaignId,characterId}) {
  const privateName='Observatory DM preparation',label='Western lookout';
  const privateNote='The trap releases at midnight',privateActor='Hidden mimic';
  const owned='Arden at the lookout',controlled='Scout owl';
  const membership={p_campaign:campaignId,p_sheet:characterId};
  const {data:{user},error}=await playerClient.auth.getUser();
  assert.ifError(error);

  // Use a blank scene so its complete contents and both sides of the projection are known.
  await button(dm,'DM maps').click();
  const maps=dm.getByRole('dialog',{name:'DM maps'});
  const map=field(maps,'Map'),floor=field(maps,'Floor');
  const tower=await map.inputValue(),cellar=await floor.inputValue();
  await field(maps,'Map name').fill(privateName);
  await button(maps,'Create map').click();
  await map.locator('option:checked').filter({hasText:privateName}).waitFor({state:'attached'});
  const floorId=await floor.inputValue();
  const actorCommand={p_campaign:campaignId,p_floor:floorId,p_encounter:null,p_revision:-1};
  const fixtures=[
    {name:owned,kind:'pc',x:12,y:21,ownerId:user.id,sheetId:characterId},
    {name:controlled,kind:'familiar',x:26,y:33,controllerId:user.id,hp:4,maxHp:7},
    {name:privateActor,kind:'monster',x:75,y:60,hp:31,maxHp:32},
  ];
  for(const actor of fixtures)await rpc(dmClient,'ledger_set_map_actor',{
    ...actorCommand,p_actor:randomUUID(),p_command:randomUUID(),p_value:actor,
  });
  await rpc(dmClient,'ledger_prepare_map',{
    p_campaign:campaignId,p_operation:'floor_feature',p_id:randomUUID(),p_parent:floorId,
    p_value:{kind:'note',label:privateNote,x:72,y:61,width:10,depth:5,visible:true,revision:-1,commandId:randomUUID()},
  });
  const dmFloor=await rpc(dmClient,'ledger_map_floor',{p_campaign:campaignId,p_floor:floorId});
  assert(dmFloor.features.some(note=>note.label===privateNote&&note.visible));

  await player.getByRole('navigation').getByRole('button',{name:/Characters/i}).first().click();
  if(await button(player,'Open character').count())await button(player,'Open character').click();
  await button(player,'Open map').click();
  const view=player.getByRole('dialog',{name:'Player map'});
  const empty=view.getByText('No floors are currently published.',{exact:true});
  await empty.waitFor();
  assert.deepEqual(await rpc(playerClient,'ledger_player_maps',membership),[]);
  const publish=maps.getByRole('group',{name:'Player map access'});
  await field(publish,'Player map label').fill(label);
  await button(publish,'Publish floor').click();
  await button(publish,'Unpublish floor').waitFor();
  const published=field(view,'Published floor');
  await published.locator('option').filter({hasText:label}).waitFor({state:'attached'});
  await published.selectOption({label});
  const publicId=await published.inputValue();
  assert.notEqual(publicId,floorId);
  assert.deepEqual(await rpc(playerClient,'ledger_player_maps',membership),[{id:publicId,label}]);
  const projection=await rpc(playerClient,'ledger_player_map',{...membership,p_map:publicId});
  assert.deepEqual(Object.keys(projection).sort(),['actors','id','label']);
  assert.equal(projection.id,publicId);
  assert.equal(projection.label,label);
  assert.equal(projection.actors.length,2);
  for(const actor of projection.actors)assert.deepEqual(Object.keys(actor).sort(),['id','kind','name','x','y']);
  const placements=projection.actors.map(({name,kind,x,y})=>({name,kind,x,y})).sort((a,b)=>a.x-b.x);
  assert.deepEqual(placements,[{name:owned,kind:'pc',x:12,y:21},{name:controlled,kind:'familiar',x:26,y:33}]);
  const list=view.getByRole('list',{name:'Visible map actors'});
  await list.getByRole('listitem').filter({hasText:owned}).waitFor();
  await list.getByRole('listitem').filter({hasText:controlled}).waitFor();
  assert.equal(await list.getByRole('listitem').count(),2);
  for(const secret of [privateName,privateNote,privateActor]){
    assert.equal(await view.getByText(secret,{exact:false}).count(),0,secret);
    assert(!JSON.stringify(projection).includes(secret));
  }
  const canvas=field(view,'Player floor map');
  await canvas.waitFor();
  const wrongSheet={...membership,p_sheet:'unshared-'+randomUUID()};
  assert.deepEqual(await rpc(playerClient,'ledger_player_maps',wrongSheet),[]);
  assert.equal(await rpc(playerClient,'ledger_player_map',{...wrongSheet,p_map:publicId}),null);
  assert.equal(await rpc(playerClient,'ledger_player_map',{...membership,p_map:floorId}),null);

  // The already-open player view must drop the projection when the DM withdraws it.
  await button(publish,'Unpublish floor').click();
  await button(publish,'Publish floor').waitFor();
  await empty.waitFor();
  await canvas.waitFor({state:'hidden'});
  assert.equal(await view.getByText(owned,{exact:false}).count(),0);
  assert.deepEqual(await rpc(playerClient,'ledger_player_maps',membership),[]);
  assert.equal(await rpc(playerClient,'ledger_player_map',{...membership,p_map:publicId}),null);
  await button(view,'Close dialog').click();
  await button(player,'Campaigns').click();

  const settings=maps.getByRole('region',{name:'Map and floor settings'});
  await button(settings,'Delete map').click();
  await button(settings,'Confirm delete map').click();
  await map.locator('option:checked').filter({hasText:'Tower'}).waitFor({state:'attached'});
  assert.equal(await map.inputValue(),tower);
  await floor.selectOption(cellar);
  await button(maps,'Edit room at 15, 0').waitFor();
  await button(maps,'Close dialog').click();
}
