import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PDFDocument} from 'pdf-lib';
import {sheetData} from '../src/lib/characterPdfData.js';
import {renderCharacterPdf} from '../src/lib/characterPdf.js';
import {characterClasses} from '../src/lib/advancement.js';
import {hitDicePools} from '../src/lib/hitDice.js';

const bytes=await readFile(new URL('../src/assets/character-sheet.pdf',import.meta.url));
const source=await PDFDocument.load(bytes);
assert.equal(source.getPageCount(),3);
for(const f of source.getForm().getFields())assert.ok(!f.getText?.()&&!f.isChecked?.(),f.getName());
const char={
  name:'Mira Vale',className:'Wizard',level:3,race:'Half-Elf',background:'Sage',ruleset:'2014',
  abilities:{str:8,dex:14,con:14,int:16,wis:12,cha:10},hitDie:'d6',hitDiceUsed:1,
  hp:{current:0,max:20,temp:4},currency:{gp:0,sp:22},saveProf:{int:true,wis:true},
  inspiration:true,deathSaves:{success:2,failure:1},languages:'Common, Elvish',
  inventory:[{name:'Journal',qty:1,notes:'A faded watermark.'}],
  actions:[{name:'Frost ray',attack:5,damage:'1d8',damageType:'cold'}],
  spells:[{name:'Shield',level:1,prepared:true},{name:'Light',level:0}],slotsUsed:{1:1},
  notes:'I left home at dawn.\nMy twin stayed behind.',bonds:'Find my brother.',
  affiliations:[{name:'The Watch',contact:'Keeper Alda',rank:'Scout'}],
  feats:[{name:'Keen Mind',description:'A perfect memory.'}],user_id:'PRIVATE_ID',campaignId:'SECRET'
};
function view(c){
  return {classes:characterClasses(c),hp:c.hp,abilities:c.abilities,armor:13,speed:30,initiative:2,pb:2,
    passivePerception:11,saves:[['int',5],['str',-1]],skills:[['Arcana',2,7],['Sleight of Hand',0,2]],
    features:[{name:'Arcane Recovery',description:'Recover slots.'}],traits:[{name:'Darkvision'}]};
}
async function run(c,v=view(c)){
  const data=sheetData(c,v),output=await renderCharacterPdf(bytes,data);
  const pdf=await PDFDocument.load(output),form=pdf.getForm();
  const field=k=>form.getTextField(k).getText()||'';
  const checked=k=>form.getCheckBox(k).isChecked();
  const all=form.getFields().map(f=>f.getText?.()).join('\n');
  assert.doesNotMatch(all,/PRIVATE_ID|SECRET|undefined|NaN|\[object Object\]/);
  for(const f of form.getFields()){
    const widgets=f.acroField.getWidgets();
    assert.equal(widgets.length,1);
    assert.ok(widgets[0].getAppearances()?.normal,f.getName());
  }
  return {pdf,field,checked,all};
}
const {field,checked,all}=await run(char);
for(const [k,value] of Object.entries({'character-name':char.name,'character-name-2':char.name,
  'hp-current':'0','hp-temp':'4',gp:'0',str:'-1','str-mod':'8','int-save':'+5',arcana:'+7',
  hd:'2d6','hd-total':'3',backstory:char.notes,equipment:'Journal × 1','weapon-attack-bonus-1':'+5',
  'weapon-damage-1':'1d8 cold',bonds:char.bonds}))assert.equal(field(k),value,k);
for(const k of ['arcana-check','int-save-check','Check Box 12','Check Box 13','Check Box 15'])assert.ok(checked(k),k);
for(const k of ['str-save-check','Check Box 14','Check Box 16'])assert.ok(!checked(k),k);
for(const value of ['Keeper Alda','Darkvision','Keen Mind','Arcane Recovery','Shield','L1 3/4','watermark'])assert.ok(all.includes(value),value);
const long=await run({...char,notes:'A tale '.repeat(2600)+'LAST SENTENCE',inventory:Array.from({length:180},(_,i)=>({name:'Rope '+i,qty:2}))});
assert.ok(long.pdf.getPageCount()>3);
assert.match(long.all,/LAST SENTENCE/);
assert.match(long.all,/Rope 179/);
const old={...char,ruleset:'3.5',bab:3,save35:{fort:2,ref:1,will:4},legacySkills:[{name:'Search',ability:'int',ranks:4,misc:1}]};
const legacy=await run(old,{...view(old),saves:[],skills:[]});
assert.equal(legacy.field('prof-bonus'),'');
assert.match(legacy.all,/Fortitude \+4/);
assert.match(legacy.all,/Search \+8/);
const multi={...char,classLevels:[{name:'Wizard',level:2,catalogId:'wiz',definition:{hit_die:6},subclass:'Divination'},{name:'Fighter',level:1,catalogId:'fig',definition:{hit_die:10}}]};
const mixed=await run(multi);
assert.equal(mixed.field('hd'),hitDicePools(multi).map(p=>p.available+'d'+p.sides).join(' + '));
assert.match(mixed.all,/Divination/);
assert.ok(!checked('prepared-2-1'));
assert.equal(field('casting-class'),'Wizard');
assert.equal(field('casting-ability'),'INT');
assert.equal(field('casting-dc'),'13');
assert.equal(field('casting-attack'),'+5');
assert.equal(field('slots-1'),'4');
assert.equal(field('spent-1'),'1');
assert.equal(field('spent-2'),'0');
assert.equal(field('spell-0-1'),'Light');
assert.equal(field('spell-1-1'),'Shield');
assert.ok(checked('prepared-1-1'));
assert.equal(field('spell-2-1'),'');
assert.equal(field('slots-9'),'');
assert.equal(field('treasure'),'Journal — A faded watermark.');
const many=await run({...char,spells:Array.from({length:14},(_,i)=>({name:'Spell '+(10+i),level:1,prepared:i===12}))});
assert.equal(many.pdf.getPageCount(),4);
assert.equal(many.field('spell-1-12'),'Spell 21');
assert.equal(many.field('sheet-2-spell-1-1'),'Spell 22');
assert.ok(many.checked('sheet-2-prepared-1-1'));
assert.equal(many.field('sheet-2-slots-1'),'');
assert.equal(many.field('sheet-2-spent-1'),'');
const dual=await run({...multi,classLevels:[multi.classLevels[0],{name:'Cleric',level:1,catalogId:'cleric',definition:{hit_die:8}}],
  spells:[...char.spells,{name:'Bless',castingClassId:'cleric',level:1,concentration:true}]});
assert.equal(dual.field('casting-class'),'Wizard');
assert.equal(dual.field('sheet-2-casting-class'),'Cleric');
assert.equal(dual.field('sheet-2-casting-ability'),'WIS');
assert.equal(dual.field('sheet-2-casting-dc'),'11');
assert.equal(dual.field('sheet-2-spell-1-1'),'Bless · C');
assert.equal(dual.field('sheet-2-slots-1'),'');
assert.match(dual.field('sheet-2-spell-caption'),/Shared slots/);
assert.ok(!dual.checked('sheet-2-prepared-1-1'));
const none=await run({...char,className:'Fighter',spells:[],slotsUsed:{}});
assert.equal(none.field('casting-class'),'');
assert.equal(none.field('spell-1-1'),'');
const allLevels=await run({...char,spells:Array.from({length:10},(_,level)=>({level,name:'Test '+level,prepared:level%2===1}))});
for(let level=0;level<=9;level++){
  assert.equal(allLevels.field('spell-'+level+'-1'),'Test '+level);
  if(level)assert.equal(allLevels.checked('prepared-'+level+'-1'),level%2===1);
}
console.log('Editable character PDF, overflow, 3.5 and multiclass checks passed.');
