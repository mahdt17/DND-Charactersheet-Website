import classes from '../data/classes.json' with {type:'json'};
import {modifier,signed,weaponAttacks} from './rules.js';
import {classCharacter} from './advancement.js';
import {castingKey,editionName,is35,resolveSpell,spellAccess,spellSlotPools} from './editions.js';
import {characterResources} from './resources.js';
import {preparedCastOptions,usesLegacyPreparation} from './legacyPreparation.js';
import {hitDicePools} from './hitDice.js';
import {recordedTraining,startingProficiencies} from './training.js';
import {companionMasterEffects35} from './companions35.js';
import {classEffectModifier35} from './classEffects35.js';
import {featMagicSpells} from './featMagic.js';

const text=value=>Array.isArray(value)?value.map(text).filter(Boolean).join(', '):
  typeof value==='object'?value?.name||'':String(value??'').trim();
const join=(parts,separator=' · ')=>parts.map(text).filter(Boolean).join(separator);
const lines=parts=>join(parts,'\n');
const label=(title,value)=>text(value)?title+' '+text(value):'';
const describe=row=>join([row.name||row,[...new Set([row.description,...[row.desc].flat(),row.notes].map(text).filter(Boolean))].join(' ')],' — ');
const bonus=n=>text(n)&&Number.isFinite(Number(n))?signed(Number(n)):text(n);

function legacyTraining(c,abilities){
  const effects=companionMasterEffects35(c);
  const saves=[['fort','Fortitude','con'],['ref','Reflex','dex'],['will','Will','wis']].map(([key,name,ability])=>
    name+' '+signed(Number(c.save35?.[key]||0)+modifier(abilities[ability])+(effects.saveBonuses[key]||0)+classEffectModifier35(c,name+' save')));
  const norm=s=>s.toLowerCase().replace(/['’]/g,"'").trim();
  const skills=(c.legacySkills||[]).map(s=>{
    const lookup=table=>Object.entries(table).find(([key])=>norm(key)===norm(s.name))?.[1];
    const conditional=(lookup(effects.conditionalSkillBonuses)||[]).filter(e=>c.companionEffectToggles?.[e.id]);
    const total=Math.floor(s.ranks||0)+Number(s.misc||0)+modifier(abilities[s.ability])+(lookup(effects.skillBonuses)||0)
      +conditional.reduce((n,e)=>n+Number(e.bonus||0),0);
    return s.name+' '+signed(total)+' ('+s.ranks+' ranks)';
  });
  return [join(['Base attack '+signed(Number(c.bab)||0),...saves]),...skills];
}

// A spell sheet has one casting ability. Split casters by class and copy a
// shared slot pool only once, even if several classes draw from it.
function magic(c,{classes:rows,abilities}){
  const separate=is35(c)||new Set(rows.map(r=>r.edition)).size>1;
  const summary=[],notes=[],groups=new Map();
  function group(id,name,key,legacy=false){
    if(!groups.has(id)){
      const mod=modifier(abilities[key]),pb=2+Math.floor((c.level-1)/4);
      const dc=key?(legacy?(10+mod)+' + level':8+pb+mod):'';
      const attack=key&&!legacy?signed(pb+mod):'';
      groups.set(id,{name,ability:key?.toUpperCase()||'',dc,attack,
        levels:Array.from({length:10},()=>[]),slots:{},spent:{}});
      if(key)summary.push(join([name,key.toUpperCase(),label('Attack',attack),label('DC',dc)]));
    }
    return groups.get(id);
  }
  function assignSlots(sheet,name,pool,used){
    const counts=[];
    (pool||[]).forEach((n,i)=>{
      if(!(n>0))return;
      const spent=Number(used?.[i]||0);
      counts.push('L'+i+' '+Math.max(0,n-spent)+'/'+n);
      if(sheet&&i>0){sheet.slots[i]=n;sheet.spent[i]=spent;}
    });
    if(counts.length)summary.push(name+' remaining  '+counts.join('   '));
  }
  const models=rows.map((row,i)=>{
    const model=rows.length>1?classCharacter(c,row):c;
    const key=castingKey(model);
    if(key)group(row.catalogId,row.name,key,is35(model));
    const owner=separate?{...model,slotOverride:c.classSlotOverrides?.[row.catalogId]??(i?undefined:c.slotOverride)}:c;
    return {row,model:owner,key};
  });
  function add(sheet,s,model){
    const resolved={...resolveSpell(s,model),...s};
    const level=resolved.level==='Cantrip'?0:parseInt(resolved.level,10);
    if(!Number.isInteger(level)||level<0||level>9){
      notes.push(join([sheet.name,s.name,label('Level',s.level??'unassigned')]));
      return;
    }
    const access=spell=>spellAccess(model,{...resolveSpell(spell,model),...spell});
    const legacy=usesLegacyPreparation(model)&&!s.featGrantId&&!s.auto;
    const copies=legacy?preparedCastOptions(model,s,spellSlotPools(model),access)
      .filter(o=>!o.pool.startsWith('conversion-')).reduce((n,o)=>n+o.remaining,0):0;
    const prepared=legacy?copies>0:!!(s.prepared||s.alwaysPrepared||(!s.auto&&access(resolved).alwaysPrepared));
    const tags=[legacy?copies+' prepared':'',s.ritual||s.featRitual?'R':'',s.concentration?'C':''];
    sheet.levels[level].push({name:join([s.name,...tags]),prepared});
  }
  for(const s of c.spells){
    const owner=s.castingClassId?models.find(m=>m.row.catalogId===s.castingClassId):models[0];
    const {row,key,model=c}=owner||{};
    const sheet=group(row?.catalogId||'other',row?.name||'Other spells',key,is35(model));
    add(sheet,s,model);
  }
  for(const s of featMagicSpells(c)){
    const owner=[...groups.values()].find(g=>g.ability&&g.ability===s.featAbility?.toUpperCase());
    const sheet=owner||group('feat-'+s.featAbility,'Feat spells',s.featAbility,is35(c));
    add(sheet,s,c);
    notes.push(join([s.name,s.featSource]));
  }
  if(separate){
    for(const {row,model} of models){
      const pools=spellSlotPools(model);
      const sheet=groups.get(row.catalogId)||((pools.standard||[]).some(Boolean)?group(row.catalogId,row.name):null);
      const used=c.classSlotsUsed?.[row.catalogId]??(row===rows[0]?c.slotsUsed:{});
      assignSlots(sheet,row.name+' slots',pools.standard,used);
      assignSlots(null,row.name+' domain slots',pools.restricted,c.classRestrictedSlotsUsed?.[row.catalogId]?.domain);
    }
  }else{
    const pools=spellSlotPools(c);
    const pact=rows.find(r=>r.name==='Warlock'&&pools.pact?.some(Boolean));
    const standard=rows.filter(r=>r!==pact&&groups.has(r.catalogId));
    const first=standard[0]||rows.find(r=>r!==pact);
    if(first&&pools.standard.some(Boolean)){
      const sheet=groups.get(first.catalogId)||group(first.catalogId,first.name);
      assignSlots(sheet,standard.length>1?'Shared slots':'Spell slots',pools.standard,c.slotsUsed);
      if(standard.length>1)for(const row of standard.slice(1))groups.get(row.catalogId).sharedWith=first.name;
    }
    if(pact)assignSlots(groups.get(pact.catalogId)||group(pact.catalogId,pact.name),'Pact slots',pools.pact,c.pactSlotsUsed);
  }
  for(const sheet of groups.values())for(const list of sheet.levels)list.sort((a,b)=>a.name.localeCompare(b.name));
  return {summary,notes,spellSheets:[...groups.values()]};
}

// Only include player-visible fields. Never serialize the backing record, sharing IDs or account data.
export function sheetData(c,v){
  const legacy=is35(c),{abilities,classes:rows,ownForm}=v;
  const checks={},sections=[];
  function section(title,items){
    const body=lines(items);
    if(body)sections.push([title,body]);
  }
  const dice=hitDicePools(c);
  const affiliations=c.affiliations||[];
  const items=c.inventory.map(i=>join([i.name+' × '+(i.qty??1),i.equipped?'Equipped':'',i.attuned?'Attuned':'']));
  const itemNotes=c.inventory.filter(i=>i.notes||i.description).map(describe);
  const profs=legacy?[]:startingProficiencies(c,classes.find(x=>x.name===rows[0]?.name)?.proficiencies||[]);
  const training=[...new Set([...profs,...recordedTraining(c)].filter(p=>!p.index?.startsWith('saving-throw-')).map(p=>p.name).filter(Boolean))];
  const fields={
    'character-name':c.name,'character-name-2':c.name,'player-name':c.playerName,
    'class-level':join(rows.map(r=>r.name+' '+r.level),' / ')||label('Level',c.level),
    race:join([c.race,c.subrace]),background:c.background,alignment:c.alignment,xp:c.xp??c.experiencePoints,
    inspiration:!legacy&&c.inspiration?'Yes':'','prof-bonus':legacy?'':signed(v.pb),
    ac:v.armor,initiative:signed(v.initiative),speed:v.speed,passive:legacy?'':v.passivePerception,
    'hp-max':v.hp.max,'hp-current':v.hp.current,'hp-temp':c.hp.temp??0,
    'hd-total':dice.reduce((total,p)=>total+p.total,0)||c.level,
    hd:join(dice.map(p=>p.available+(p.sides?'d'+p.sides:'')),' + ')||c.hitDie,
    'personality-traits':c.personalityTraits??c.personality,ideals:c.ideals,bonds:c.bonds,flaws:c.flaws,
    'other-profs':lines([label('Languages',c.languages),label('Armor',c.armorProf),label('Weapons',c.weaponProf),
      label('Tools',c.toolProf),training.join(', ')]),
    equipment:lines(items),treasure:lines([c.treasure,...itemNotes]),
    appearance:c.appearance,'faction-name':affiliations[0]?.name,
    allies:lines([c.allies,...affiliations.map(g=>lines([join([g.name,g.type,g.rank]),label('Contact',g.contact),g.notes]))]),
    backstory:[...new Set([c.backstory,c.notes].map(text).filter(Boolean))].join('\n\n')
  };
  for(const k of ['age','height','weight','eyes','skin','hair'])fields[k]=c[k];
  for(const coin of ['cp','sp','ep','gp','pp'])fields[coin]=c.currency?.[coin];
  // The example places modifiers in the large boxes and scores in the ovals.
  for(const k of ['str','dex','con','int','wis','cha']){
    fields[k]=signed(modifier(abilities[k]));
    fields[k+'-mod']=abilities[k];
  }
  for(const [key,total] of v.saves){
    fields[key+'-save']=signed(total);
    checks[key+'-save-check']=!!c.saveProf?.[key];
  }
  for(const [name,rank,total] of v.skills){
    const key=name.toLowerCase().replaceAll(' ','-');
    fields[key]=signed(total);
    checks[key+'-check']=rank>0;
  }
  for(let i=0;i<6;i++)checks['Check Box '+(12+i)]=!legacy&&(c.deathSaves?.[i<3?'success':'failure']||0)>i%3;
  const worn=ownForm?{...c,inventory:c.inventory.map(i=>({...i,equipped:i.equipped&&ownForm.wornItemIds.includes(i.id)}))}:c;
  const actions=[...(legacy?[]:weaponAttacks(worn,abilities)),...c.actions];
  const attacks=actions.filter(a=>text(a.attack)||a.damage);
  attacks.slice(0,3).forEach((a,i)=>{
    fields['weapon-name-'+(i+1)]=a.name;
    fields['weapon-attack-bonus-'+(i+1)]=bonus(a.attack);
    const type={bludgeoning:'bludg.',piercing:'pierc.',slashing:'slash.'}[text(a.damageType).toLowerCase()]||a.damageType;
    fields['weapon-damage-'+(i+1)]=join([a.damage,type],' ');
  });
  const {summary,notes,spellSheets}=magic(c,v);
  const legacyRows=legacy?legacyTraining(c,abilities):[];
  fields['attacks-and-spellcasting']=lines([legacyRows[0],...summary,...attacks.slice(3).map(a=>join([a.name,bonus(a.attack),a.damage,a.damageType]))]);
  section('Character',[join([editionName(c.ruleset||'2014'),label('Level',c.level),...rows.map(r=>join([r.name+' '+r.level,r.subclass],' / '))]),
    ownForm&&label('Active form',ownForm.name),label('Defenses',c.defenses),label('Conditions',c.conditions),
    c.exhaustion?label('Exhaustion',c.exhaustion):'',label('Concentration',c.concentration),
    label('Expertise',v.skills.filter(([,rank])=>rank===2).map(([name])=>name)),
    ...((c.activeEffects||[]).map(e=>join([e.name,e.remainingSeconds!=null?e.remainingSeconds+' sec':''])))]);
  section('3.5 saves and skills',legacyRows);
  // Older sheets also put racial traits and action descriptions in grantedFeatures.
  const traits=v.traits.map(describe),feats=(c.feats||[]).map(describe);
  const listed=new Set([...traits,...feats]);
  const features=[...new Set((v.features||[]).map(describe))].filter(row=>!listed.has(row));
  for(const row of features)listed.add(row);
  fields.features=lines([...traits,c.traitNotes,...feats]);
  fields['additional-features']=lines(features);
  section('Resources',characterResources(c,abilities).map(r=>join([r.name,r.unlimited?'Unlimited':Math.max(0,(r.max??0)-(r.used||0))+'/'+(r.max??0),r.reset&&(/^(long|short)$/.test(r.reset)?r.reset+' rest':r.reset)])));
  section('Actions',actions.map(a=>join([a.name,a.type,bonus(a.attack),a.damage,a.damageType&&text(a.description).includes(a.damageType)?'':a.damageType,listed.has(describe(a))?'':a.description])));
  section('Spell notes',[...notes,c.spellNotes]);
  section('Companions',(c.companions||[]).map(p=>join([p.name,p.relationshipType,p.hp&&p.hp.current+'/'+p.hp.max+' HP',p.notes])));
  // Use the remaining feature boxes before adding a continuation page.
  fields.features=lines([sections[0]?.[1],fields.features]);
  fields['additional-features']=lines([fields['additional-features'],...sections.slice(1).map(([heading,body])=>heading.toUpperCase()+'\n'+body)]);
  return {fields,checks,spellSheets};
}
