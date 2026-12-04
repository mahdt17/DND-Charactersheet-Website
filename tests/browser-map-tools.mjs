import assert from 'node:assert/strict';
import {checkBackdrop} from './browser-map-images.mjs';

const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const field=(scope,name)=>scope.getByLabel(name,{exact:true});

async function localChanges(page,action) {
  const requests=[];
  const record=request=>{
    const path=new URL(request.url()).pathname;
    if((path.includes('/rpc/ledger_')&&path.includes('map'))||path.startsWith('/storage/v1/'))requests.push(path);
  };
  page.on('request',record);
  try {
    await action();
    assert.deepEqual(requests,[],'Local map controls should not call the map service');
  } finally {page.off('request',record);}
}

// Sample the canvas backing bitmap in floor coordinates, independently of CSS zoom.
export async function expectInk(page,x,y,painted) {
  await page.waitForFunction(({x,y,painted})=>{
    const canvas=document.querySelector('canvas[aria-label="Floor drawing"]');
    if(!canvas)return false;
    const alpha=canvas.getContext('2d').getImageData(
      Math.floor(x*canvas.width/200),Math.floor(y*canvas.height/150),1,1).data[3];
    return (alpha>0)===painted;
  },{x,y,painted});
}

async function checkView(page,maps,layers) {
  const grid=field(maps,'Show 5-ft grid'),shape=field(maps,'Grid shape');
  const labels=['Map image','Terrain','Rooms','Drawings','Walls and doors','Obstacles','Objects','Passages','DM notes'];
  await localChanges(page,async()=>{
    for(const label of labels)assert(await field(layers,label).isChecked(),label);
    await grid.uncheck();
    await field(layers,'Map image').uncheck();
    await expectInk(page,37,23,false);
    await expectInk(page,12,12,true);
    await field(layers,'Rooms').uncheck();
    await expectInk(page,12,12,false);
    await button(maps,'Edit room at 0, 0').waitFor();
    await field(layers,'Rooms').check();
    await expectInk(page,12,12,true);
    await field(layers,'Map image').check();
    await checkBackdrop(page);

    // Outside the backdrop, a square edge and a hex edge occupy different pixels.
    await grid.check();
    await shape.selectOption('square');
    await expectInk(page,100,69.25,true);
    await expectInk(page,102.5,69.25,false);
    await shape.selectOption('hex');
    await expectInk(page,100,69.25,false);
    await expectInk(page,102.5,69.25,true);
    await grid.uncheck();
    await expectInk(page,102.5,69.25,false);
    await shape.selectOption('square');
  });
}

async function checkFeatures(page,maps,layers) {
  const tool=field(maps,'Map tool');
  const editor=maps.getByRole('region',{name:'Floor feature editor'});
  const list=editor.getByRole('list',{name:'Floor features'});
  const name='Silt pool',renamed='Broken pillar';
  await localChanges(page,async()=>{
    await tool.selectOption('features');
    await field(editor,'Feature kind').selectOption('terrain');
    await field(editor,'Feature name').fill(name);
    await field(editor,'Feature left (ft)').fill('80');
    await field(editor,'Feature top (ft)').fill('50');
    await field(editor,'Feature width (ft)').fill('12');
    await field(editor,'Feature depth (ft)').fill('10');
  });
  await button(editor,'Add feature').click();
  await button(list,'Edit '+name).waitFor();
  await expectInk(page,85,52,true);
  await localChanges(page,async()=>{
    await field(layers,'Terrain').uncheck();
    await expectInk(page,85,52,false);
    await button(list,'Edit '+name).click();
    await field(layers,'Terrain').check();
    await expectInk(page,85,52,true);
    await field(editor,'Feature kind').selectOption('obstacle');
    await field(editor,'Feature name').fill(renamed);
  });
  await button(editor,'Save feature').click();
  await button(list,'Edit '+renamed).waitFor();
  await localChanges(page,async()=>{
    await field(layers,'Obstacles').uncheck();
    await expectInk(page,85,52,false);
    await field(layers,'Obstacles').check();
    await expectInk(page,85,52,true);
  });
  await button(editor,'Undo feature change').click();
  await button(list,'Edit '+name).waitFor();
  await button(editor,'Redo feature change').click();
  await button(list,'Erase '+renamed).click();
  await button(list,'Edit '+renamed).waitFor({state:'hidden'});
  await expectInk(page,85,52,false);
  await button(editor,'Undo feature change').click();
  await button(list,'Edit '+renamed).waitFor();
  await expectInk(page,85,52,true);
  await button(editor,'Redo feature change').click();
  await button(list,'Edit '+renamed).waitFor({state:'hidden'});
  await expectInk(page,85,52,false);
}

async function checkShapes(page,maps,layers,readFloor) {
  const tool=field(maps,'Map tool');
  const drawings=maps.getByRole('list',{name:'Drawings on floor'});
  const cases=[
    {tool:'line',end:[100,60],kind:'freehand',points:[[70,60],[100,60]],sample:[84,60]},
    {tool:'rectangle',end:[100,80],kind:'polygon',points:[[70,60],[100,60],[100,80],[70,80]],sample:[84,69]},
    {tool:'corridor',end:[100,60],kind:'polygon',points:[[70,64],[100,64],[100,56],[70,56]],sample:[84,59]},
  ];
  for(const preset of cases){
    await localChanges(page,async()=>{
      await tool.selectOption(preset.tool);
      assert(await button(maps,'Save '+preset.tool).isDisabled());
      const group=maps.getByRole('group',{name:preset.tool,exact:false});
      await field(group,'Start X (ft)').fill('70');
      await field(group,'Start Y (ft)').fill('60');
      await field(group,'End X (ft)').fill(String(preset.end[0]));
      await field(group,'End Y (ft)').fill(String(preset.end[1]));
      if(preset.tool==='corridor')await field(group,'Corridor width (ft)').fill('8');
    });
    await button(maps,'Save '+preset.tool).click();
    await drawings.getByRole('listitem').waitFor();
    const visible=(await readFloor()).sketches.filter(row=>row.visible);
    assert.deepEqual(visible.map(({kind,points})=>({kind,points})),[{kind:preset.kind,points:preset.points}]);
    await expectInk(page,...preset.sample,true);
    await localChanges(page,async()=>{
      await field(layers,'Drawings').uncheck();
      await expectInk(page,...preset.sample,false);
      await field(layers,'Drawings').check();
      await expectInk(page,...preset.sample,true);
    });
    if(preset.tool==='rectangle'){
      await tool.selectOption('editDrawing');
      await field(maps,'Saved drawing').selectOption(visible[0].id);
      const edit=maps.getByRole('group',{name:'Edit saved drawing'});
      await field(edit,'Left (ft)').fill('60');
      await field(edit,'Width (ft)').fill('40');
      await button(edit,'Save drawing edit').click();
      await button(edit,'Undo drawing edit').click();
      await button(edit,'Redo drawing edit').click();
      await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Floor drawing"]')
        .getContext('2d').getImageData(65*4,72*4,1,1).data[3]>0);
      await button(drawings,'Erase drawing').click();
    }else await button(maps,'Undo drawing').click();
    await drawings.waitFor({state:'hidden'});
    await expectInk(page,...preset.sample,false);
  }
}

async function checkScenes(maps,tower,cellar) {
  const map=field(maps,'Map'),floor=field(maps,'Floor');
  const settings=maps.getByRole('region',{name:'Map and floor settings'});
  const selected=(select,label)=>select.locator('option:checked').filter({hasText:label}).waitFor({state:'attached'});
  await field(maps,'Map name').fill('Test observatory');
  await button(maps,'Create map').click();
  await selected(map,'Test observatory');
  assert(await button(settings,'Delete floor').isDisabled());
  await button(settings,'Edit map').click();
  await field(settings,'New map name').fill('West observatory');
  await button(settings,'Save map').click();
  await selected(map,'West observatory');
  await field(maps,'Floor name').fill('Lens room');
  await field(maps,'Elevation (ft)').fill('15');
  await button(maps,'Add floor').click();
  await selected(floor,'Lens room (15 ft)');
  await button(settings,'Edit floor').click();
  await field(settings,'New floor name').fill('Lens deck');
  await field(settings,'Floor elevation (ft)').fill('30');
  await button(settings,'Save floor').click();
  await selected(floor,'Lens deck (30 ft)');
  await button(settings,'Delete floor').click();
  await button(settings,'Cancel').click();
  await selected(floor,'Lens deck (30 ft)');
  await button(settings,'Delete floor').click();
  await button(settings,'Confirm delete floor').click();
  await selected(floor,'Ground floor (0 ft)');
  assert.equal(await floor.locator('option').count(),1);
  await button(settings,'Delete map').click();
  await button(settings,'Confirm delete map').click();
  await selected(map,'Tower');
  assert.equal(await map.inputValue(),tower);
  assert.equal(await map.locator('option').count(),1);
  await floor.selectOption(cellar);
  await selected(floor,'Cellar (-15 ft)');
  await button(maps,'Edit room at 0, 0').waitFor();
}

export async function exerciseMapTools(dm,maps,client,campaignId) {
  const tower=await field(maps,'Map').inputValue(),cellar=await field(maps,'Floor').inputValue();
  async function readFloor(){
    const {data,error}=await client.rpc('ledger_map_floor',{p_campaign:campaignId,p_floor:cellar});
    assert.ifError(error);
    return data;
  }
  await maps.getByText('Map layers',{exact:true}).click();
  const layers=maps.getByRole('group',{name:'Show on map'});
  await checkView(dm,maps,layers);
  await checkFeatures(dm,maps,layers);
  await checkShapes(dm,maps,layers,readFloor);
  const saved=await readFloor();
  assert.equal(saved.features.filter(row=>row.visible).length,0);
  assert.equal(saved.sketches.filter(row=>row.visible).length,0);
  await field(maps,'Map tool').selectOption('room');
  await field(maps,'Show 5-ft grid').check();
  await field(maps,'Snap clicks to 5 ft').uncheck();
  assert.equal(await field(maps,'Grid shape').inputValue(),'square');
  for(const checkbox of await layers.getByRole('checkbox').all())assert(await checkbox.isChecked());
  await checkScenes(maps,tower,cellar);
  await checkBackdrop(dm);
}
