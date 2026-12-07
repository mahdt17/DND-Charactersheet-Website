import test from 'node:test';
import assert from 'node:assert/strict';
import {drawFloorFeatures,featureCommandStatus,featureValues,validFeature} from '../src/lib/floorFeatures.mjs';

const edge={kind:'terrain',label:'Reeds',x:199,y:149,width:1,depth:1,visible:true};

test('each named feature fits in integer feet, including a one-foot footprint at the border',()=>{
  for(const kind of ['terrain','obstacle','object','note'])assert(validFeature({...edge,kind}));
  for(const patch of [{x:-1},{y:''},{width:2},{depth:2},{width:0},{y:1.2},
    {label:'   '},{label:'a'.repeat(101)},{kind:'toString'}])assert(!validFeature({...edge,...patch}));
  assert.deepEqual(featureValues({...edge,id:'feature',revision:4,label:' Reeds '}),edge);
});

test('lost replies and conflicting writes are distinguished for new and existing features',()=>{
  const create={id:'a',revision:-1,commandId:'c'};
  const row={...edge,id:'a',revision:0,lastCommand:'c'};
  assert.equal(featureCommandStatus([],create),'unchanged');
  assert.equal(featureCommandStatus([row],create),'confirmed');
  const edit={id:'a',revision:0,commandId:'d'};
  assert.equal(featureCommandStatus([row],edit),'unchanged');
  assert.equal(featureCommandStatus([{...row,revision:1,lastCommand:'d'}],edit),'confirmed');
  assert.equal(featureCommandStatus([{...row,revision:1,lastCommand:'other'}],edit),'conflict');
  assert.equal(featureCommandStatus([],edit),'conflict');
});

test('the canvas labels follow the supplied feature order and omit erased features',()=>{
  const labels=[],shapes=[];
  const ctx=new Proxy({
    fillText(label){labels.push(label);},
    measureText(){return {width:5};},
    rect(){shapes.push('rect');},
    ellipse(){shapes.push('ellipse');}
  },{get:(target,name)=>target[name]??(()=>{})});
  drawFloorFeatures(ctx,[edge,{...edge,kind:'terrain',label:'Hidden',visible:false},
    {...edge,kind:'object',label:'Well'}],'#222');
  assert.deepEqual(labels,['Reeds','Well']);
  assert.deepEqual(shapes,['rect','ellipse']);
});
