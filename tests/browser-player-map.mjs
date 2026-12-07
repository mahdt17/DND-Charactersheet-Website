import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const field=(scope,label)=>scope.getByLabel(label,{exact:true});

async function rpc(client,name,params) {
  const {data,error}=await client.rpc(name,params);
  assert.ifError(error);
  return data;
}

async function checkGeometry({maps,view,playerClient,membership,publicId,privateNote,noteId}) {
  const params={...membership,p_map:publicId};
  const read=()=>rpc(playerClient,'ledger_player_map_geometry',params);
  const sourceLabel='Golem cache concealed in the plinth';
  await field(maps,'Map tool').selectOption('features');
  const editor=maps.getByRole('region',{name:'Floor feature editor'});
  await field(editor,'Feature kind').selectOption('object');
  await field(editor,'Feature name').fill(sourceLabel);
  for(const [label,value] of [['left',54],['top',42],['width',12],['depth',8]])
    await field(editor,'Feature '+label+' (ft)').fill(String(value));
  await button(editor,'Add feature').click();
  await button(editor,'Edit '+sourceLabel).waitFor();
  await button(editor,'Edit '+privateNote).waitFor();
  await maps.getByText('Share floor geometry',{exact:true}).click();
  const sharing=maps.getByRole('group',{name:'Player geometry'});
  const choice=field(sharing,'Shape to share');
  const value=await choice.selectOption({label:'Object at (54, 42)'});
  const sourceId=value[0].split(':')[1];
  assert.equal(await choice.locator('option').evaluateAll((options,id)=>options.some(o=>o.value==='feature:'+id),noteId),false);
  assert.deepEqual(await read(),[]);
  await button(sharing,'Share shape').click();
  await button(sharing,'Withdraw shape').waitFor();
  await view.getByText('Published geometry',{exact:true}).click();
  const geometry=view.getByRole('list',{name:'Published map geometry'});
  await geometry.getByRole('listitem').filter({hasText:'12 x 8 ft at (54, 42)'}).waitFor();
  const shared=await read();
  assert.equal(shared.length,1);
  const {id,...shape}=shared[0];
  assert.ok(id);
  assert.notEqual(id,sourceId);
  assert.deepEqual(shape,{kind:'object',x:54,y:42,width:12,depth:8});
  for(const secret of [sourceId,noteId,sourceLabel,privateNote]){
    assert(!JSON.stringify(shared).includes(secret));
    assert(!(await view.innerText()).includes(secret));
  }

  await button(editor,'Edit '+sourceLabel).click();
  await field(editor,'Feature left (ft)').fill('73');
  await button(editor,'Save feature').click();
  await editor.getByRole('listitem').filter({hasText:sourceLabel}).filter({hasText:'(73, 42)'}).waitFor();
  assert.deepEqual(await read(),shared,'Editing a private source must preserve the last approved copy');
  await geometry.getByRole('listitem').filter({hasText:'12 x 8 ft at (54, 42)'}).waitFor();
  await button(sharing,'Refresh shared shape').click();
  await geometry.getByRole('listitem').filter({hasText:'12 x 8 ft at (73, 42)'}).waitFor();
  assert.deepEqual(await read(),[{...shape,id,x:73}]);
  await button(sharing,'Withdraw shape').click();
  await button(sharing,'Share shape').waitFor();
  await geometry.waitFor({state:'hidden'});
  assert.deepEqual(await read(),[]);
}

async function checkDock(player,view,publicId,actorName){
  await field(view,'Player map zoom').selectOption('1.5');
  await button(view,'Dock beside sheet').click();
  const dock=player.getByRole('complementary',{name:'Docked player map'});
  await field(dock,'Player floor map').waitFor();
  await view.waitFor({state:'hidden'});
  assert.equal(await field(dock,'Published floor').inputValue(),publicId);
  assert.equal(await field(dock,'Player map zoom').inputValue(),'1.5');
  await player.getByRole('tab',{name:'Inventory',exact:true}).click();
  await dock.getByRole('list',{name:'Visible map actors'}).getByText(actorName,{exact:true}).waitFor();
  await player.getByRole('tab',{name:'Notes',exact:true}).click();
  await button(dock,'Return to map dialog').click();
  await field(view,'Player floor map').waitFor();
  assert.equal(await field(view,'Player map zoom').inputValue(),'1.5');
  await dock.waitFor({state:'hidden'});
}

async function checkSight(maps,view,owner,secret){
  async function floorLighting(level){
    const settings=maps.getByRole('region',{name:'Map and floor settings'});
    await button(settings,'Edit floor').click();
    await field(settings,'Ambient light').selectOption(level);
    await button(settings,'Save floor').click();
    await button(settings,'Edit floor').waitFor();
  }
  await floorLighting('dark');
  await field(maps,'Map tool').selectOption('actors');
  async function settings(name){
    await button(maps,'Edit '+name).click();
    await maps.getByText('Player sight and visibility',{exact:true}).click();
    return maps.getByRole('group',{name:'Token visibility'});
  }
  const save=async scope=>{
    await button(scope,'Save sight settings').click();
    await scope.getByText('Sight settings saved.').waitFor();
  };
  let form=await settings(secret);
  await field(form,'Public token name').fill('Marble sentinel');
  assert.equal(await field(form,'Light at token').inputValue(),'floor');
  await save(form);
  form=await settings(owner);
  await field(form,'Sight range (ft)').fill('90');
  await save(form);
  assert.equal(await button(view,'Marble sentinel').count(),0);
  await field(form,'Darkvision range (ft)').fill('90');
  await save(form);
  await button(view,'Marble sentinel').waitFor();
  assert(!(await view.innerText()).includes(secret));
  await field(form,'Darkvision range (ft)').fill('30');
  await save(form);
  await button(view,'Marble sentinel').waitFor({state:'hidden'});
  await floorLighting('dim');
  await view.getByRole('listitem').filter({hasText:'Marble sentinel'}).filter({hasText:'Dim light'}).waitFor();
  await floorLighting('dark');
  await button(view,'Marble sentinel').waitFor({state:'hidden'});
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
  await field(maps,'Floor name').fill('Hidden gallery');
  await field(maps,'Elevation (ft)').fill('-15');
  await button(maps,'Add floor').click();
  await floor.locator('option:checked').filter({hasText:'Hidden gallery'}).waitFor({state:'attached'});
  const gallery=await floor.inputValue();
  await rpc(dmClient,'ledger_prepare_map',{p_campaign:campaignId,p_operation:'passage',p_parent:floorId,p_id:randomUUID(),
    p_value:{kind:'stairs',toFloor:gallery,fromX:26,fromY:33,toX:5,toY:10}});
  await floor.selectOption(floorId);
  const actorCommand={p_campaign:campaignId,p_floor:floorId,p_encounter:null,p_revision:-1};
  const fixtures=[
    {name:owned,kind:'pc',x:12,y:21,ownerId:user.id,sheetId:characterId},
    {name:controlled,kind:'familiar',x:26,y:33,controllerId:user.id,hp:4,maxHp:7},
    {name:privateActor,kind:'monster',x:75,y:60,hp:31,maxHp:32},
  ];
  for(const actor of fixtures)await rpc(dmClient,'ledger_set_map_actor',{
    ...actorCommand,p_actor:randomUUID(),p_command:randomUUID(),p_value:actor,
  });
  const noteId=randomUUID();
  await rpc(dmClient,'ledger_prepare_map',{
    p_campaign:campaignId,p_operation:'floor_feature',p_id:noteId,p_parent:floorId,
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
  assert.equal(await rpc(playerClient,'ledger_player_map_geometry',{...wrongSheet,p_map:publicId}),null);
  await checkGeometry({maps,view,playerClient,membership,publicId,privateNote,noteId});
  await checkSight(maps,view,owned,privateActor);
  await button(maps,'Edit '+controlled).click();
  await maps.getByText('Carried light source',{exact:true}).click();
  const lantern=maps.getByRole('group',{name:'Light source settings'});
  await field(lantern,'Emit light').check();
  await field(lantern,'Bright radius (ft)').fill('20');
  await field(lantern,'Outer radius (ft)').fill('60');
  await button(lantern,'Save light source').click();
  await lantern.getByText('Light source saved.').waitFor();
  await list.getByRole('listitem').filter({hasText:'Marble sentinel'}).filter({hasText:'Dim light'}).waitFor();
  await maps.getByText('Character fog of war',{exact:true}).click();
  await field(maps,'Exploring character').selectOption({label:'Arden'});
  const fog=maps.getByRole('group',{name:'Exploration mask'});
  await button(fog,'Enable fog').click();
  await view.getByText('Explored area: 0 of 1,200 squares.').waitFor();
  await button(list,'Marble sentinel').waitFor({state:'hidden'});
  await button(list,controlled).waitFor();
  await field(fog,'Left (ft)').fill('75');
  await field(fog,'Top (ft)').fill('60');
  await button(fog,'Reveal rectangle').click();
  await view.getByText('Explored area: 1 of 1,200 squares.').waitFor();
  await button(list,'Marble sentinel').waitFor();
  await button(fog,'Conceal rectangle').click();
  await button(list,'Marble sentinel').waitFor({state:'hidden'});
  await button(fog,'Disable fog').click();
  await button(list,'Marble sentinel').waitFor();
  await button(list,owned).focus();
  await button(list,owned).press('Space');
  assert.equal(await button(list,owned).getAttribute('aria-pressed'),'true');
  const size=await canvas.boundingBox();
  await canvas.click({position:{x:size.width*26/200,y:size.height*33/150}});
  assert.equal(await button(list,controlled).getAttribute('aria-pressed'),'true');
  await checkDock(player,view,publicId,controlled);

  await field(view,'Player map grid').selectOption('none');
  const [popup]=await Promise.all([
    player.waitForEvent('popup'),button(view,'Open in separate window').click()
  ]);
  const detached=popup.getByRole('main',{name:'Player map'});
  await detached.getByText(controlled,{exact:true}).waitFor();
  assert.equal(await button(detached,controlled).getAttribute('aria-pressed'),'true');
  assert.equal(await field(detached,'Player map grid').inputValue(),'none');
  assert.equal(await field(detached,'Published floor').inputValue(),publicId);
  assert.equal(await field(detached,'Player map zoom').inputValue(),'1.5');
  await button(player,'Focus map window').waitFor();
  // Move the familiar from a published floor to a private floor and back with the DM tools.
  await field(maps,'Map tool').selectOption('actors');
  await button(maps,'Edit '+controlled).click();
  await button(maps,'Take stairs at (26, 33) to Hidden gallery (-15 ft)').click();
  await floor.locator('option:checked').filter({hasText:'Hidden gallery'}).waitFor({state:'attached'});
  await button(detached,controlled).waitFor({state:'hidden'});
  await button(detached,'Marble sentinel').waitFor({state:'hidden'});
  await button(detached,owned).waitFor();
  assert(!(await detached.innerText()).includes('Hidden gallery'));
  await field(maps,'Map tool').selectOption('actors');
  await button(maps,'Edit '+controlled).click();
  assert.equal(await field(maps,'Current actor HP').inputValue(),'4');
  await maps.getByRole('button',{name:/Take stairs at \(5, 10\)/}).click();
  await button(detached,controlled).waitFor();
  await button(detached,'Marble sentinel').waitFor();
  // Revoked content must disappear in the second window while the player uses the sheet.
  await button(publish,'Unpublish floor').click();
  await button(publish,'Publish floor').waitFor();
  await detached.getByText('No floors are currently published.',{exact:true}).waitFor();
  await field(detached,'Player floor map').waitFor({state:'hidden'});
  await popup.close({runBeforeUnload:true});
  await empty.waitFor();
  await canvas.waitFor({state:'hidden'});
  assert.equal(await view.getByText(owned,{exact:false}).count(),0);
  assert.deepEqual(await rpc(playerClient,'ledger_player_maps',membership),[]);
  assert.equal(await rpc(playerClient,'ledger_player_map',{...membership,p_map:publicId}),null);
  assert.equal(await rpc(playerClient,'ledger_player_map_geometry',{...membership,p_map:publicId}),null);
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
