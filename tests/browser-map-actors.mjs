import assert from 'node:assert/strict';
import {expectInk} from './browser-map-tools.mjs';

const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const field=(scope,label)=>scope.getByLabel(label,{exact:true});

export async function exerciseMapActors(dm,maps,dmClient,playerClient,campaignId) {
  const floor=await field(maps,'Floor').inputValue();
  async function readActors(client){
    const {data,error}=await client.rpc('ledger_map_actors',{p_campaign:campaignId,p_floor:floor,p_encounter:null});
    assert.ifError(error);
    return data;
  }
  const original='Copper sentinel',copy='Brass familiar';
  const editor=maps.getByRole('region',{name:'Map actors'});
  const list=editor.getByRole('list',{name:'Actors on floor'});
  const tool=field(maps,'Map tool'),grid=field(maps,'Show 5-ft grid');
  await grid.uncheck();
  await tool.selectOption('actors');
  await field(editor,'Actor scope').selectOption('permanent');
  await field(editor,'Actor kind').selectOption('construct');
  await field(editor,'Actor name').fill(original);
  await field(editor,'Actor X (ft)').fill('80');
  await field(editor,'Actor Y (ft)').fill('50');
  await field(editor,'Maximum actor HP').fill('12');
  await field(editor,'Current actor HP').fill('13');
  assert(await button(editor,'Place actor').isDisabled());
  await field(editor,'Current actor HP').fill('11');
  await field(editor,'Controller').selectOption({label:'Dungeon Master'});
  const controller=await field(editor,'Controller').inputValue();
  await button(editor,'Place actor').click();
  await button(list,'Duplicate '+original).waitFor();
  await expectInk(dm,80,50,true);
  const [source]=await readActors(dmClient);
  assert.equal(source.name,original);
  assert.equal(source.controllerId,controller);
  assert.equal(source.encounterId,null);
  assert.equal(source.ownerId,null);
  assert.deepEqual(await readActors(playerClient),[],'A different account must not see private map actors');

  // A duplicate is a local draft until placed. Its hit points belong to the new actor.
  await button(list,'Duplicate '+original).click();
  assert.equal(await field(editor,'Current actor HP').inputValue(),'11');
  await field(editor,'Actor name').fill(copy);
  await field(editor,'Actor kind').selectOption('familiar');
  await field(editor,'Actor X (ft)').fill('100');
  await field(editor,'Parent actor').selectOption({label:original});
  assert.equal((await readActors(dmClient)).length,1);
  await button(editor,'Place actor').click();
  await button(list,'Edit '+copy).click();
  await field(editor,'Current actor HP').fill('4');
  await field(editor,'Actor Y (ft)').fill('65');
  await button(editor,'Save actor').click();
  await list.getByRole('listitem').filter({hasText:copy}).filter({hasText:/HP 4 \/ 12/}).waitFor();
  const actors=await readActors(dmClient);
  assert.equal(actors.length,2);
  const parent=actors.find(a=>a.name===original),child=actors.find(a=>a.name===copy);
  assert.deepEqual([parent.id,parent.hp,parent.maxHp,parent.x,parent.y],[source.id,11,12,80,50]);
  assert.notEqual(child.id,parent.id);
  assert.deepEqual([child.kind,child.parentId,child.hp,child.maxHp,child.x,child.y],['familiar',parent.id,4,12,100,65]);
  await expectInk(dm,100,50,false);
  await expectInk(dm,100,65,true);
  const layers=maps.getByRole('group',{name:'Show on map'});
  if(!await layers.isVisible())await maps.getByText('Map layers',{exact:true}).click();
  await field(layers,'Actors').uncheck();
  await expectInk(dm,100,65,false);
  await expectInk(dm,80,50,false);
  await button(list,'Edit '+copy).waitFor();
  await field(layers,'Actors').check();
  await expectInk(dm,100,65,true);
  await button(list,'Dismiss '+copy).click();
  await button(list,'Restore '+copy).waitFor();
  await expectInk(dm,100,65,false);
  await expectInk(dm,80,50,true);

  // Reopen the floor to exercise the saved dismissal and the restored position.
  await button(maps,'Close dialog').click();
  await button(dm,'DM maps').click();
  await tool.selectOption('actors');
  await button(list,'Restore '+copy).click();
  await button(list,'Dismiss '+copy).waitFor();
  await expectInk(dm,100,65,true);
  const restored=(await readActors(dmClient)).find(a=>a.id===child.id);
  assert.deepEqual([restored.dismissed,restored.hp,restored.parentId],[false,4,parent.id]);
  await button(list,'Dismiss '+copy).click();
  await button(list,'Restore '+copy).waitFor();
  await button(list,'Dismiss '+original).click();
  await button(list,'Restore '+original).waitFor();
  await expectInk(dm,80,50,false);
  await expectInk(dm,100,65,false);
  await tool.selectOption('room');
  await grid.check();
  await button(maps,'Edit room at 0, 0').waitFor();
}
