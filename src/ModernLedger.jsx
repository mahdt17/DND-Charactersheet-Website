import {attackRollMode,hasSharpshooter2014,sharpshooterAttack} from './lib/attackFeats';
import {hasElvenAccuracy} from './lib/featAbilityIncrease';
import ArcaneArcherTools from './ArcaneArcherTools';
import {vigilantBlessingActive,consumeVigilantBlessing} from './lib/vigilantBlessing';
import {dampenElementsAvailable,spellResistanceAvailable,spellResistanceAvailableAfterForm} from './lib/subclassPassiveDefenses';
import {racialDamageResistance} from './lib/racialDefenses';
import {typedOwnDamageAmount} from './lib/subclassOwnForm';
import {historyWhimResists,warEchoesVulnerable,pendingDrakeResistance,sourceSubclassEffects} from './lib/subclassState';
import {echoInitiative} from './lib/subclassEchoKnight';
import {loreholdSageAura} from './lib/subclassLorehold';
import {drakeOwnerResistance} from './lib/subclassDrakewarden';
import WildSheepTools from './WildSheepTools';
import {pendingWildSheep} from './lib/subclassState';
import {artificialMindSkillBonus} from './lib/subclassArtificialMind';
import {ravenPerceptionBonus} from './lib/subclassSentinelRaven';
import {ownFormProfile,ownFormWalkingSpeed,ownFormArmor,damageOwnForm,ownFormDamageAmount,healOwnForm} from './lib/subclassOwnForm';
import {rageProfile,mindlessRageActive,reconcileMindlessRageConditions} from './lib/rage2014';
import {activeFormProfile} from './lib/subclassActive';
import {subclassNumericProfile,subclassRollTraits} from './lib/subclassNumerics';
import {bladesongProfile} from './lib/bladesinging';
import {durationLabel} from './lib/combatDuration';
import {activeEffects as sheetEffects} from './lib/spellEffects';
import {actorBodyHP,consciousAtZero,actorDeathBlock,actorActionBlock,reconcileSubclassStates} from './lib/subclassState';
import {afterBladesingerAttack,reconcileBladesinging} from './lib/bladesinging';
import SubclassPicker from './SubclassPicker';
import ExpandedSubclassTools from './ExpandedSubclassTools';
import FightingStyles from './FightingStyles';
import {unarmedStyle,greatWeaponReroll} from './lib/fightingStyles';
import {reconcileEffects} from './lib/spellEffects';
import {recordSpellCast,expireInactiveCastConditions} from './lib/spellCastHistory';
import CampaignClock from './CampaignClock';
import {conversionFeatOwned} from './lib/conversionFeatures';
import GraftRegister from './GraftRegister';
import {observeSilthilarHearts} from './lib/campaignDowntime';
import {advanceCampaignRound} from './lib/campaignSpellEffects';
import Lupin from './Lupin';
import {reconcileLupin} from './lib/lupin';
import TotemWarrior from './TotemWarrior';
import {reconcileTotemWarrior,totemProfile,totemDamageResistance} from './lib/totemWarrior';
import FighterSubclass from './FighterSubclass';
import {reconcileFighterSubclass,fighterInitiative} from './lib/fighterSubclasses';
import Leonin from './Leonin';
import {reconcileLeonin} from './lib/leonin';
import AbilityScoreDialog from './AbilityScoreDialog';
import {reconcileShadowScholar} from './lib/shadowScholar';
import ShadarKai from './ShadarKai';
import {reconcileShadarKai} from './lib/shadarKai';
import Aasimar,{AasimarLight} from './Aasimar';
import {reconcileAasimar} from './lib/aasimar';
import {campaignActionBlockReason,campaignOwnerDead} from './lib/campaignActivity';
import {preservePsicrystalDestruction} from './lib/campaignPsicrystal';
import Eladrin from './Eladrin';
import {reconcileEladrin} from './lib/eladrin';
import {createSwarmUi} from './lib/entomancerSubsystem';

import {campaignModifiers} from './lib/campaignModifiers';
import ClassFeatTools from './ClassFeatTools';
import {classFeatTools} from './lib/classFeatTools';
import {campaignProfile,campaignFeats,campaignSkillBonus,reconcileCampaign} from './lib/archivistCampaign';
import {removeConvertedFeat} from './lib/archivistFeatures';
import DiceTray from './DiceTray';
import DiceAnimation from './DiceAnimation';
import PresentationSettings,{usePresentation} from './PresentationSettings';
import Entomancer from './Entomancer';
import {entomancerProfile,entomancerLevel,entomancerSkillRank,entomancerRollTraits,entomancerActionBlockReason} from './lib/entomancer';
import {entomancerDamage,entomancerDamageAmount,observeEntomancerHP,applyEntomancerAction,reconcileEntomancerActivity} from './lib/entomancerActions';
import ResourceTracker from './ResourceTracker';
import PatronDeity35 from './PatronDeity35';
import {characterResources} from './lib/resources';
import RestDialog from './RestDialog';
import TrainingPanel from './TrainingPanel';
import React, { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Sword, Users, BookOpen, Swords, Dices, Plus, Search, ChevronRight, ArrowLeft, Shield, Heart, Zap, Sparkles, Backpack, ScrollText, Sun, Moon, LogOut, X, Download, Upload, Printer, Trash2, Check, Tent, ChevronUp, Settings, Menu, RotateCcw, Info } from 'lucide-react';
import { CreationWizard, LevelUpWizard, ABILITIES, SKILLS, RACE_DATA, CLASS_DATA, BACKGROUND_DATA, blankCharacter, effectiveAbilities, profBonus, syncProgression } from './CharacterManager';
import { spellCatalog, slotsFor, maxSpellLevel, countsFor, castingAbility, modifier, signed, spellLevel, rollDice, changeHP, grantedClassFeatures, subclasses, armorFor, sheetArmorFor, weaponAttacks } from './lib/rules';
import { availableCastSlots, criticalDice, spellRollPlan, exhaustionEffects2014 } from './lib/casting';
import ReferenceCatalog from './ReferenceCatalog';
import {PlayerCombat,usePlayerCombat} from './LiveCombat';
import PlayerMap from './PlayerMap';
import SharedCampaigns,{LiveCampaignSheet} from './SharedCampaigns';
import SharedCharacterSheet,{SharedJournal} from './SharedCharacterSheet';
import {campaignService,watchRoster} from './lib/sharedCampaigns';
import {supabase} from './lib/supabase';
import Affiliations from './Affiliations';
import GuidedSetup from './GuidedSetup';
import EditionLevelUp from './EditionLevelUp';
import LevelUp from './LevelUp';
import TemporaryHPControl from './TemporaryHPControl';
import {normalizeAdvancement,characterClasses,classCharacter} from './lib/advancement';
import {reconcileClassGrants} from './lib/classIntegration';
import {classEffectModifier35} from './lib/classEffects35';
import EditionSpellbook from './EditionSpellbook';
import Modal from './Dialog';
import ClassProgression from './ClassProgression';
import Homebrew from './Homebrew';
import Inventory from './CharacterInventory';
import LegacyTraining from './LegacyTraining';
import Companions35 from './Companions35';
import ClassEffects35 from './ClassEffects35';
import {usesLegacyPreparation,preparedCastOptions} from './lib/legacyPreparation';
import FeatChoices from './FeatChoices';
import {useReferenceIndex} from './lib/referenceIndex';
import {keyOf,permittedSpells,spellAccess,resolveSpell,spellSlotPools} from './lib/editions';
import SpellAccessGrants from './SpellAccessGrants';
import SubclassSpellChoices from './SubclassSpellChoices';
import FeatSpellbook from './FeatSpellbook';
import CampaignSpells from './CampaignSpells';
import {CampaignEffectResolver} from './CampaignWorkshop';
import FeatMagicManager from './FeatMagicManager';
import FeatSpellAcquisition35 from './FeatSpellAcquisition35';
import {canClassRitual} from './lib/ritualCasting';
import {featSpellNotes} from './lib/featSpellEffects';
import {featMagicSpells} from './lib/featMagic';
import {subclassCasting,castingSubclassNames} from './lib/subclassCasting';
import {mechanics,is35,editionName,characterSlots,castingKey,classFeatures,modern} from './lib/editions';
import {conditionEffects,conditionNames,exhaustionLevel,rollMode} from './lib/play';
import monsters from './data/monsters.json';
import equipment from './data/equipment.json';
import conditions from './data/conditions.json';
import ruleSections from './data/rule-sections.json';

const RevisedCatalog=lazy(()=>import('./RevisedCatalog'));
const id = () => crypto.randomUUID();
const workspaceBlank = () => ({id:'ledger-workspace',name:'Ledger workspace',kind:'workspace',campaigns:[],encounters:[],homebrew:[]});
const get = async key => {const r=await window.storage.get(`char-detail:${key}`);return r?JSON.parse(r.value):null;};
const put = record => window.storage.set(`char-detail:${record.id}`,JSON.stringify(record));
function normalize(record) { const base=normalizeAdvancement({...blankCharacter(record.name),...record,abilities:{...blankCharacter().abilities,...record.abilities},hp:{current:10,max:10,temp:0,...record.hp},inventory:record.inventory||[],spells:record.spells||[],actions:record.actions||[]}); const next=reconcileLupin(reconcileLeonin(reconcileTotemWarrior(reconcileFighterSubclass(reconcileShadowScholar(reconcileShadarKai(reconcileAasimar(reconcileEladrin(reconcileEntomancerActivity(reconcileCampaign(reconcileClassGrants(base))))))))))); const suppressed=new Set(Array.isArray(record.campaignRemovedFeatIds)?record.campaignRemovedFeatIds:[]);
  const sheet=suppressed.size?{...next,feats:(next.feats||[]).filter(feat=>!suppressed.has(feat.id))}:next;
  return {...sheet,resources:characterResources(sheet,effectiveAbilities(sheet))}; }
function download(name, value) {const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const classColors={Wizard:'#9b8cff',Sorcerer:'#c587e8',Warlock:'#b58fff',Fighter:'#e59c6b',Barbarian:'#ee7e81',Rogue:'#91a7c1',Ranger:'#7acbaa',Druid:'#7acbaa',Cleric:'#ebc76e',Paladin:'#ebc76e',Bard:'#e38db8',Monk:'#7cc9e0'};
function Avatar({char,large=false}) {return <div className={`ledger-avatar ${large?'large':''}`} style={{'--class-color':classColors[char.className]||'#9b8cff'}}><Sword size={large?36:24}/><span>{char.name?.slice(0,1).toUpperCase()}</span></div>;}
function Button({children,icon:Icon,primary=false,danger=false,...props}) {return <button type="button" className={`l-button ${primary?'primary':''} ${danger?'danger':''}`} {...props}>{Icon&&<Icon size={17}/>} {children}</button>;}
function Field({label,children}) {return <label className="l-field"><span>{label}</span>{children}</label>;}
function NumberField({label,value,onChange,min=0,max=999,disabled=false}) {return <Field label={label}><input type="number" disabled={disabled} min={min} max={max} value={value??0} onChange={e=>onChange(Math.min(max,Math.max(min,Number(e.target.value)||0)))}/></Field>;}
function ActionDescription({text}) {return (text||'').length>180?<details className="action-description"><summary>Details &amp; rules</summary><p>{text}</p></details>:<p>{text||'Custom action'}</p>;}
function Empty({icon:Icon=Sword,title,children,action}) {return <div className="l-empty"><Icon size={36}/><h2>{title}</h2><p>{children}</p>{action}</div>;}
function PageTitle({eyebrow,title,children,actions}) {return <header className="l-page-title"><div><span className="l-eyebrow">{eyebrow}</span><h1>{title}</h1>{children&&<p>{children}</p>}</div><div className="l-toolbar">{actions}</div></header>;}

export default function ModernLedger({theme,onToggleTheme,onSignOut,demo=false,userId}) {
  const {preferences}=usePresentation();
  const sharing=React.useMemo(()=>userId&&supabase?campaignService(supabase,userId):null,[userId]);
  const [shareCharacter,setShareCharacter]=useState('');
  const rollSequence=useRef(0),settlementWaiters=useRef(new Map());
  const [revealedThrough,setRevealedThrough]=useState(0);
  const revealRolls=React.useCallback((sequence,landed)=>{
    if(landed)setRolls(list=>list.map(roll=>landed.get(roll.id)||roll));
    setRevealedThrough(previous=>Math.max(previous,sequence));
    for(const [number,waiter] of settlementWaiters.current){
      if(number<=sequence){settlementWaiters.current.delete(number);waiter.resolve(landed?.get(waiter.roll.id)||waiter.roll);}
    }
  },[]);
  function clearRolls(){
    // Keep in-flight rolls whose final totals are owed to an encounter.
    if(settlementWaiters.current.size){
      setRolls(list=>list.filter(roll=>roll.sequence>revealedThrough));
      return;
    }
    revealRolls(rollSequence.current);setRolls([]);
  }
  const [characters,setCharacters]=useState([]),[workspace,setWorkspace]=useState(workspaceBlank),[ready,setReady]=useState(false),[error,setError]=useState(''),[saveState,setSaveState]=useState('All changes saved');
  const [page,setPage]=useState('characters'),[selected,setSelected]=useState(null),[wizard,setWizard]=useState(null),[search,setSearch]=useState(''),[menu,setMenu]=useState(false),[navCollapsed,setNavCollapsed]=useState(false),[diceOpen,setDiceOpen]=useState(false),[rolls,setRolls]=useState([]),[mode,setMode]=useState('normal'),[detail,setDetail]=useState(null),[deleteTarget,setDeleteTarget]=useState(null);
  const pending=useRef(new Map()),timers=useRef(new Map()),chains=useRef(new Map()),saveGenerations=useRef(new Map()),fileRef=useRef(null),charactersRef=useRef(characters),[busy,setBusy]=useState(false);
  charactersRef.current=charactersRef.current.length||characters.length?charactersRef.current:characters;
  async function load(){setError('');try{const index=await window.storage.get('char-index');const items=index?JSON.parse(index.value):[];const data=await Promise.all(items.filter(c=>c.id!=='ledger-workspace').map(c=>get(c.id)));const loaded=data.filter(Boolean).map(normalize);charactersRef.current=loaded;setCharacters(loaded);setWorkspace(await get('ledger-workspace')||workspaceBlank());setReady(true);}catch(e){setError(`Could not load your ledger. ${e.message}`);}}
  useEffect(()=>{load();},[]);
  useEffect(()=>{const handler=e=>{if(pending.current.size){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',handler);return()=>window.removeEventListener('beforeunload',handler);},[]);
  async function save(record,generation=saveGenerations.current.get(record.id)||0){
    const previous=chains.current.get(record.id)||Promise.resolve();
    const task=previous.catch(()=>{}).then(async()=>{
      if(generation!==(saveGenerations.current.get(record.id)||0))return false;
      await put(record);return true;
    });chains.current.set(record.id,task);
    try{
      await task;
      if(generation===(saveGenerations.current.get(record.id)||0)&&pending.current.get(record.id)===record)pending.current.delete(record.id);
      setSaveState(pending.current.size?'Saving…':'All changes saved');return true;
    }catch(e){setError(`Changes could not be saved. ${e.message}`);setSaveState('Unsaved changes');return false;}
  }
  useEffect(()=>{
    if(!sharing||!selected||!ready)return;
    async function read(){
      const current=charactersRef.current.find(c=>c.id===selected);
      if(!current||pending.current.has(selected))return null;
      const change=await sharing.rewardUpdate(current);
      return change&&{current,change};
    }
    return watchRoster(sharing,'',result=>{
      if(!result||pending.current.has(selected))return;
      const {current,change}=result;
      if(charactersRef.current.find(c=>c.id===selected)!==current)return;
      const next=normalize({...current,...change.data,instituteAccess:current.instituteAccess});
      const list=charactersRef.current.map(c=>c.id===selected?next:c);
      charactersRef.current=list;setCharacters(list);
    },()=>{},read,{refreshOnTurn:true});
  },[sharing,selected,ready]);
  function schedule(record){
    const generation=(saveGenerations.current.get(record.id)||0)+1;
    saveGenerations.current.set(record.id,generation);
    pending.current.set(record.id,record);clearTimeout(timers.current.get(record.id));setSaveState('Saving…');
    timers.current.set(record.id,setTimeout(()=>save(record,generation),450));
  }
  function storeCharacter(next){
    next=normalize(next);
    if(typeof window!=='undefined'&&Array.isArray(window.__ledgerCharacterTrace)){
      const spiritKey=Object.keys(next.spellAcquisition35||{}).find(key=>key.includes('classes/spirit-shaman-9'));
      if(spiritKey){
        const bucket=next.spellAcquisition35[spiritKey];
        window.__ledgerCharacterTrace.push({
          name:next.name,
          ready:bucket?.dailyRetrievalReady,
          active:(bucket?.acquisitions||[]).filter(item=>item.active!==false).length,
          origins:(bucket?.acquisitions||[]).filter(item=>item.active!==false).map(item=>item.origin),
          stack:new Error('ledger character write').stack
        });
      }
    }
    const current=charactersRef.current||[],list=current.some(c=>c.id===next.id)?current.map(c=>c.id===next.id?next:c):[...current,next];
    charactersRef.current=list;setCharacters(list);schedule(next);return next;
  }
  function update(next){return storeCharacter(next);}
  function patchCharacter(characterId,updater){
    const current=(charactersRef.current||[]).find(c=>c.id===characterId);
    if(!current)return null;
    const next=typeof updater==='function'?updater(current):{...current,...updater};
    return storeCharacter(observeSilthilarHearts(current,next,roll));
  }
  function updateWorkspace(next){setWorkspace(next);schedule(next);}
  async function flush(){const entries=[...pending.current.values()];entries.forEach(r=>clearTimeout(timers.current.get(r.id)));const results=await Promise.all(entries.map(r=>save(r,saveGenerations.current.get(r.id)||0)));return results.every(Boolean);}
  async function finish(next){if(busy)return;next=normalize(next);setBusy(true);try{if(!(await flush()))return;await put(next);const current=charactersRef.current||[],list=current.some(c=>c.id===next.id)?current.map(c=>c.id===next.id?next:c):[...current,next];charactersRef.current=list;setCharacters(list);setSelected(next.id);setPage('characters');setWizard(null);}catch(e){setError(`Could not save your character. ${e.message}`);}finally{setBusy(false);}}
  async function remove(){setBusy(true);try{const key=deleteTarget.id;saveGenerations.current.set(key,(saveGenerations.current.get(key)||0)+1);clearTimeout(timers.current.get(key));await (chains.current.get(key)||Promise.resolve()).catch(()=>{});await window.storage.delete(`char-detail:${key}`);pending.current.delete(key);const list=(charactersRef.current||[]).filter(c=>c.id!==key);charactersRef.current=list;setCharacters(list);if(selected===key)setSelected(null);setDeleteTarget(null);}catch(e){setError(e.message);}finally{setBusy(false);}}
  function roll(expression,label,options={}){try{const result=rollDice(expression,attackRollMode(options,mode));const bonusRolls=(options.bonusDice||[]).map(e=>rollDice(e,'normal')),extra=bonusRolls.reduce((n,r)=>n+r.total,0);const penalty=options.penalty||0;const floorBonus=options.minimumD20?Math.max(0,options.minimumD20-(result.total-result.bonus)):0;const r={...result,total:result.total+penalty+floorBonus+extra,bonus:result.bonus+penalty+floorBonus+extra,bonusRolls,label:(label||expression)+(bonusRolls.length?` (Bonus dice ${bonusRolls.map(r=>`${r.expression}: ${r.total}`).join(', ')})`:'')+(floorBonus?` (d20 minimum ${options.minimumD20})`:'')+(penalty?` (${signed(penalty)} exhaustion)`:'')};const sequence=++rollSequence.current;
    const queued={...r,sequence,readLanding:!!options.readLanding&&!bonusRolls.length&&!floorBonus&&!options.minimumD20};
    setRolls(list=>[queued,...list].slice(0,50));
    if(!options.inline)setDiceOpen(true);
    if(options.waitForDice)return {...r,settled:new Promise(resolve=>settlementWaiters.current.set(sequence,{roll:queued,resolve}))};
    return r;}catch(e){setError(e.message);return null;}}
  async function importCharacter(event){const file=event.target.files?.[0];event.target.value='';if(!file)return;try{if(file.size>2e6)throw new Error('Use a character JSON file under 2 MB.');const parsed=JSON.parse(await file.text());if(!parsed || typeof parsed.name!=='string'||!parsed.abilities||!Object.keys(parsed.abilities).every(k=>['str','dex','con','int','wis','cha'].includes(k))||!ABILITIES.every(a=>Number.isFinite(parsed.abilities[a.key]))||!Number.isInteger(parsed.level)||parsed.level<1||parsed.level>20||!parsed.hp||!Number.isFinite(parsed.hp.max)||!Number.isFinite(parsed.hp.current)||['inventory','spells','actions'].some(k=>parsed[k]!=null&&!Array.isArray(parsed[k])))throw new Error('This file is not a valid Adventurer’s Ledger character.');await finish(normalize({...parsed,id:id(),instituteAccess:undefined,campaignRewardVersion:undefined,combatClockVersion:undefined,kind:undefined}));}catch(e){setError(e.message);}}
  const char=characters.find(c=>c.id===selected);
  const navigate=p=>{setShareCharacter('');setPage(p);setMenu(false);setSearch('');};
  return <div className={`ledger-app ${navCollapsed?'nav-collapsed':''}`} data-page={page} data-sheet={char?'open':'closed'} data-backgrounds={preferences.backgrounds?'on':'off'}>
    <aside className={`ledger-nav ${menu?'open':''}`} aria-label="Primary navigation"><a className="ledger-brand" href="#" onClick={e=>{e.preventDefault();navigate('characters');setSelected(null);}}><span className="brand-mark"><Sword size={24}/></span><span>ADVENTURER’S<strong>LEDGER</strong></span></a><span className="nav-label">YOUR ADVENTURE</span><nav>{[['characters',Users,'Characters'],['campaigns',ScrollText,'Campaigns'],['compendium',BookOpen,'Compendium'],['encounters',Swords,'Encounters'],['homebrew',Sparkles,'Homebrew']].map(([key,Icon,label])=><button key={key} className={page===key?'active':''} aria-current={page===key?'page':undefined} onClick={()=>navigate(key)}><Icon size={19}/>{label}{key==='characters'&&<span>{characters.length}</span>}</button>)}</nav><div className="nav-bottom"><div className="edition-tag"><BookOpen size={16}/><span>Choose your rules<strong>3.5 · 5e · 5.5e · Custom</strong></span></div><Button icon={theme==='dark'?Sun:Moon} onClick={onToggleTheme}>{theme==='dark'?'Light appearance':'Dark appearance'}</Button><Button icon={LogOut} onClick={async()=>{if(await flush())onSignOut();}}>{demo?'Exit demo':'Sign out'}</Button></div></aside>
    {menu&&<button type="button" className="nav-scrim" aria-label="Close navigation" onClick={()=>setMenu(false)}/>} 
    <div className="ledger-workspace"><header className="ledger-top"><div className="l-toolbar"><Button icon={Menu} aria-label="Toggle navigation" title="Show or hide navigation" onClick={()=>window.matchMedia('(max-width:700px)').matches?setMenu(!menu):setNavCollapsed(!navCollapsed)}/><span>My workspace <ChevronRight size={14}/> <strong>{page[0].toUpperCase()+page.slice(1)}</strong></span></div><div className="l-toolbar"><span className="save-status" role="status">{demo?'Demo · changes reset on exit':saveState}</span><PresentationSettings/><Button icon={Dices} onClick={()=>setDiceOpen(!diceOpen)}>Dice roller</Button></div></header>
    {error&&<div className="l-error" role="alert"><span>{error}</span><Button onClick={()=>{setError('');ready?flush():load();}}>Retry</Button><Button icon={X} aria-label="Dismiss error" onClick={()=>setError('')}/></div>}
    <main className="ledger-main">
      {!ready?<Empty title={error?'Your ledger could not load':'Opening your ledger…'} action={error&&<Button onClick={load}>Try again</Button>}/>:<>
      {page==='characters'&&(!char?<><PageTitle eyebrow="THE PARTY STARTS HERE" title="Your characters" actions={<><Button icon={Upload} onClick={()=>fileRef.current.click()}>Import</Button><Button primary icon={Plus} onClick={()=>setWizard('create')}>Create character</Button></>}>Every hero has a story. Pick up where yours left off.</PageTitle><div className="l-list-controls"><label className="l-search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a character…" aria-label="Find a character"/></label><span>{characters.length} adventurer{characters.length!==1?'s':''}</span></div><div className="character-grid">{characters.filter(c=>`${c.name} ${c.className} ${c.race}`.toLowerCase().includes(search.toLowerCase())).map(c=><article className="character-card" data-ruleset={c.ruleset||'2014'} key={c.id} style={{'--class-color':classColors[c.className]||'#9b8cff'}}><div className="character-banner"><Avatar char={c}/><div className="character-card-badges"><span>LEVEL {c.level}</span><small>{editionName(c.ruleset||'2014')}</small></div></div><div className="character-card-body"><span className="l-eyebrow">{c.race||'Adventurer'} · {c.background||'Unwritten origin'}</span><h2>{c.name}</h2><p>{characterClasses(c).length?characterClasses(c).map(r=>`${r.name} ${r.level}`).join(' / '):`${c.subclass?`${c.subclass} `:''}${c.className||'Choose a class'}`}</p><div className="card-stats"><span><Heart size={15}/>{c.hp.current} / {c.hp.max} HP</span><span><Shield size={15}/>{c.ac} AC</span>{c.hp.temp>0&&<span><Sparkles size={15}/>{c.hp.temp} Temp</span>}</div><div className="character-card-actions"><Button onClick={()=>setSelected(c.id)}>Open character <ChevronRight size={16}/></Button><Button danger icon={Trash2} aria-label={`Delete ${c.name}`} onClick={()=>setDeleteTarget(c)}>Delete</Button></div></div></article>)}<button className="new-character-card" onClick={()=>setWizard('create')}><Plus size={26}/><strong>A new story awaits</strong><span>Create a character step by step</span></button></div>{search&&!characters.some(c=>`${c.name} ${c.className} ${c.race}`.toLowerCase().includes(search.toLowerCase()))&&<p>No characters match “{search}”.</p>}<div className="l-bottom-note"><BookOpen size={18}/><div><strong>Ready for the table</strong><p>Open a character to roll checks, track hit points, prepare spells, and record your adventures.</p></div></div></>:<CharacterSheet sharing={sharing} manageSharing={sharing?()=>{setShareCharacter(char.id);setPage('campaigns');}:null} key={char.id} char={char} patchCharacter={patchCharacter} back={()=>setSelected(null)} levelUp={()=>setWizard('level')} roll={roll} show={setDetail} remove={()=>setDeleteTarget(char)} campaigns={workspace.campaigns} homebrew={workspace.homebrew||[]}/>)}
      {page==='homebrew'&&<Homebrew entries={workspace.homebrew||[]} onChange={homebrew=>updateWorkspace({...workspace,homebrew})}/>}
      {page==='compendium'&&<Compendium show={setDetail} char={char} update={update}/>}
      {page==='campaigns'&&<Campaigns show={setDetail} roll={roll} sharing={sharing} shareCharacter={shareCharacter} workspace={workspace} update={updateWorkspace} characters={characters} updateCharacter={update} openCharacter={key=>{setSelected(key);setPage('characters');}}/>}
      {page==='encounters'&&<Encounters workspace={workspace} update={updateWorkspace} characters={characters} roll={roll} show={setDetail}/>}
      </>}
    </main><footer className="ledger-footer">Adventurer’s Ledger · <a href="https://dnd.wizards.com/resources/systems-reference-document" target="_blank" rel="noreferrer">SRD 5.1 / 5.2.1</a> content by Wizards of the Coast LLC · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · 3.5 SRD: <a href={`${import.meta.env.BASE_URL}OGL-1.0a.txt`} target="_blank" rel="noreferrer">Open Game License</a></footer></div>
    <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={importCharacter}/>
    {wizard&&<div className="wizard-layer">{error&&<div className="wizard-error" role="alert">{error}</div>}{busy&&<div className="wizard-saving" role="status">Saving character…</div>}{wizard==='create'?<GuidedSetup onRoll={roll} homebrew={workspace.homebrew||[]} onCancel={()=>setWizard(null)} onFinish={finish}/>:<LevelUp onRoll={roll} homebrew={workspace.homebrew||[]} char={char} onCancel={()=>setWizard(null)} onFinish={finish}/>}</div>}
    {!diceOpen&&<button type="button" className="floating-dice" aria-label="Open dice roller" onClick={()=>setDiceOpen(true)}><Dices size={20}/><span>Roll dice</span></button>}
    <DiceAnimation rolls={rolls} trayOpen={diceOpen} onSettled={revealRolls}/>
    {diceOpen&&<DiceTray rolls={rolls} revealedThrough={revealedThrough} mode={mode} setMode={setMode} roll={roll} clear={clearRolls} close={()=>setDiceOpen(false)}/>}
    {detail&&<Modal title={detail.name||detail.title} onClose={()=>setDetail(null)}><Detail item={detail}/></Modal>}
    {deleteTarget&&<Modal title={`Delete ${deleteTarget.name}?`} onClose={()=>setDeleteTarget(null)}><p>This removes the character and its saved sheet. Export a backup first if you want to keep a copy.</p><div className="l-toolbar"><Button onClick={()=>download(`${deleteTarget.name}.json`,deleteTarget)} icon={Download}>Export backup</Button><Button disabled={busy} onClick={()=>setDeleteTarget(null)}>Cancel</Button><Button danger disabled={busy} onClick={remove}>{busy?'Deleting…':'Delete character'}</Button></div></Modal>}
  </div>;
}

function sheetInitiative(char,ownForm=ownFormProfile(char),abilities={...effectiveAbilities(char),...ownForm?.abilities},subclassNumbers=subclassNumericProfile(char,abilities)){
  return modifier(abilities.dex)+(ownForm?.polymorph?0:Number(char.initiativeBonus||0)+campaignModifiers(char).initiative+subclassNumbers.initiativeBonus);
}

function SheetDetails({char,patch,readOnly}){
  const details=[
    ['playerName','Player name'],['alignment','Alignment'],['xp','Experience points'],
    ['age','Age'],['height','Height'],['weight','Weight'],['eyes','Eyes'],['skin','Skin'],['hair','Hair'],
    ['appearance','Appearance',true],['personalityTraits','Personality traits',true],['ideals','Ideals',true],
    ['bonds','Bonds',true],['flaws','Flaws',true],['allies','Allies',true],['treasure','Treasure',true]
  ];
  return <details className="feature-detail">
    <summary>Character details for the PDF</summary>
    <p className="l-muted">Optional. The PDF also includes the saved journal on the backstory page.</p>
    <div className="form-grid">{details.map(([key,label,multi])=>{
      const props={value:char[key]??'',readOnly,onChange:e=>patch({[key]:e.target.value})};
      return <Field key={key} label={label}>{multi?<textarea rows={3} {...props}/>:<input {...props}/>}</Field>;
    })}</div>
  </details>;
}

function CharacterSheet({sharing,readOnly=false,saveJournal,manageSharing,char,patchCharacter,back,levelUp,roll:rawRoll,show,remove,campaigns,homebrew}) {
  const printedPreparation=spell=>{
    const rows=characterClasses(char),owner=rows.find(row=>row.catalogId===(spell.castingClassId||rows[0]?.catalogId));
    if(!owner||spell.auto)return '';
    const model={...classCharacter(char,owner),slotOverride:char.classSlotOverrides?.[owner.catalogId]??(owner===rows[0]?char.slotOverride:undefined)};
    if(!usesLegacyPreparation(model))return spell.prepared?' · Prepared':'';
    const copies=preparedCastOptions(model,spell,spellSlotPools(model),s=>spellAccess(model,resolveSpell(s,model))).filter(o=>!o.pool.startsWith('conversion-')).reduce((sum,o)=>sum+o.remaining,0);
    return ' · '+copies+' prepared '+(copies===1?'copy':'copies')+' remaining';
  };

  const [tab,setTab]=useState(()=>entomancerLevel(char)>0?'swarm':campaignProfile(char).active?'class-tools':'actions'),[amount,setAmount]=useState(1),[edit,setEdit]=useState(false),[rest,setRest]=useState(false);
  const [savingConcentration,setSavingConcentration]=useState(false);
  const [hpNotice,setHPNotice]=useState(''),[hpError,setHPError]=useState('');
  const [abilityEdit,setAbilityEdit]=useState(null);
  const [weaponDamageSource,setWeaponDamageSource]=useState(false);
  const [attackDamageSource,setAttackDamageSource]=useState(false);
  const [dampenElements,setDampenElements]=useState(false);
  const [spellDamage,setSpellDamage]=useState(false),[saveAgainstSpell,setSaveAgainstSpell]=useState(false);
  const [swarmUi,setSwarmUi]=useState(()=>createSwarmUi(char));
  useEffect(()=>{if(!entomancerLevel(char)&&tab==='swarm'||!classFeatTools(char).length&&tab==='class-tools')setTab('actions');},[char,tab]);
  const playSection=useRef(null),checkSection=useRef(null);
  const sheetTabs=[...(classFeatTools(char).length?[['class-tools',BookOpen,'Class tools']]:[]),...(entomancerLevel(char)>0?[['swarm',Sparkles,'Swarm']]:[]),['actions',Sword,'Actions'],['spells',Sparkles,'Spells'],['inventory',Backpack,'Inventory'],['features',BookOpen,'Features'],['feats',Sparkles,'Feats'],...(is35(char)?[['companions',Users,'Companions']]:[]),['traits',Users,'Traits'],['affiliations',Users,'Affiliations'],['notes',ScrollText,'Notes']];
  function focusSheetTab(key,scroll=false){setTab(key);requestAnimationFrame(()=>{
    const button=playSection.current?.querySelector(`[data-sheet-tab="${key}"]`),strip=button?.parentElement;
    button?.focus({preventScroll:true});
    if(button&&strip){const bounds=button.getBoundingClientRect(),view=strip.getBoundingClientRect();if(bounds.left<view.left)strip.scrollLeft+=bounds.left-view.left;else if(bounds.right>view.right)strip.scrollLeft+=bounds.right-view.right;}
    if(scroll)playSection.current?.scrollIntoView({block:'start'});
  });}
  function handleTabKey(e){if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const current=sheetTabs.findIndex(([key])=>key===tab),index=e.key==='Home'?0:e.key==='End'?sheetTabs.length-1:(current+(e.key==='ArrowRight'?1:-1)+sheetTabs.length)%sheetTabs.length;focusSheetTab(sheetTabs[index][0]);}
  const ownForm=ownFormProfile(char),abilities=ownForm?{...effectiveAbilities(char),...ownForm.abilities}:effectiveAbilities(char),pb=is35(char)?Number(char.bab)||0:profBonus(char.level),casting=castingKey(char),spellMod=modifier(abilities[casting]||10),slots=characterSlots(char).slice(1);
  const swarm=entomancerProfile(char,abilities),exhaustion=exhaustionLevel(char),effects=conditionEffects(char),passivePerception=10+(ownForm?ownForm.skills.Perception:modifier(abilities.wis)+entomancerSkillRank(char,'Perception')*pb)+(ownForm?.polymorph?0:campaignSkillBonus(char,'Perception')+ravenPerceptionBonus(char)+artificialMindSkillBonus(char,'Perception')+loreholdSageAura(char))+(ownForm?.polymorph?(effects.checkDisadvantage?-5:0):swarm.level>=7?(effects.checkDisadvantage?0:5):effects.checkDisadvantage?-5:0);
  const [damageType,setDamageType]=useState(''),[magicalDamage,setMagicalDamage]=useState(false),[vulnerableDamage,setVulnerableDamage]=useState(false),[preventDeath,setPreventDeath]=useState(false);
  const classFeatureRows=campaignProfile(char).active?classFeatures(char):swarm.level?classFeatures(char):is35(char)?(classFeatures(char)||grantedClassFeatures(char)):((char.grantedFeatures?.length?char.grantedFeatures:null)||classFeatures(char)||grantedClassFeatures(char));
  const featureFeatCatalog=useReferenceIndex((tab==='features'||tab==='feats')&&is35(char)?['feats','spells']:[],'3.5');
  const featCatalogEntries=featureFeatCatalog.entries.filter(entry=>/feat/i.test(entry.category||'')),featSpellEntries=[...homebrew.filter(entry=>entry.category==='spell'),...featureFeatCatalog.entries.filter(entry=>entry.category==='spell')];
  const featByName=new Map(featCatalogEntries.map(feat=>[feat.name.toLocaleLowerCase(),feat]));
  const featById=new Map(featCatalogEntries.map(feat=>[feat.catalogId||feat.id,feat]));
  function roll(expression,label,options={}){if(readOnly)return null;if(ownForm?.polymorph&&!options.ignoreCharacterEffects){const kind=options.kind||(/attack/i.test(label||'')?'attack':/saving throw| save$/i.test(label||'')?'save':'check'),conditions=(char.conditions||[]).map(x=>String(x).toLowerCase());if(kind==='attack'||kind==='damage')return null;const disadvantage=kind==='check'?conditions.includes('poisoned'):kind==='save'&&/^Dexterity/i.test(label||'')&&conditions.includes('restrained');return rawRoll(expression,label,{...options,mode:disadvantage?'disadvantage':'normal',advantage:false,disadvantage,minimumD20:0,penalty:0,bonusDice:[]});}if(options.ignoreCharacterEffects)return rawRoll(expression,label,{...options,mode:options.companionDisadvantage?'disadvantage':'normal',advantage:false,disadvantage:!!options.companionDisadvantage,minimumD20:0,penalty:0,bonusDice:[]});const kind=options.kind||(/attack/i.test(label||'')?'attack':/saving throw| save$/i.test(label||'')?'save':'check');if(kind==='attack'&&(actorActionBlock(char)||entomancerActionBlockReason(char)||campaignActionBlockReason(char)))return null;const d20=kind!=='damage'&&!/damage|healing/i.test(label||'')&&/^1d20(?:[+-]\d+)?$/.test(expression);const totem=rageProfile(char),rageAdvantage=totem.active&&!totem.heavy&&['check','save'].includes(kind)&&/^(Strength|Athletics)\b/i.test(label||''),traits=entomancerRollTraits(char,label),subclassTraits=subclassRollTraits(char,{kind,name:label,damageEffect:!!options.damageEffect}),psychic=d20&&kind==='save'&&swarm.level>=13&&char.entomancer?.psychicSave;const result=rawRoll(expression,label,{...options,advantage:d20&&(traits.advantage||subclassTraits.advantage||psychic||rageAdvantage||(kind==='attack'&&activeFormProfile(char).weaponAdvantage&&options.weaponAttack)||options.advantage),disadvantage:d20&&(options.disadvantage||traits.disadvantage||(kind==='attack'?effects.attackDisadvantage:kind==='save'?effects.saveDisadvantage:effects.checkDisadvantage)),bonusDice:d20?subclassTraits.bonusDice:[],minimumD20:d20?subclassTraits.minimumD20:0,penalty:d20?effects.penalty:0,
    elvenAccuracy:d20&&kind==='attack'&&['dex','int','wis','cha'].includes(options.ability)&&hasElvenAccuracy(char)});if(result&&/^Initiative$/i.test(label||'')){const restored=fighterInitiative(char),echo=echoInitiative(char);if(restored.resources||echo.resources||vigilantBlessingActive(char))patch(current=>{const first=fighterInitiative(current),after={...current,...first},second=echoInitiative(after),combined={...after,...second};return {...first,...second,...(vigilantBlessingActive(combined)?consumeVigilantBlessing(combined):{})};});}if(result&&psychic)patch(current=>applyEntomancerAction(current,'consume-psychic-save'));if(result&&kind==='attack'&&(char.activeEffects||[]).some(e=>e.breaksOnAttackOrCast))patch(current=>({activeEffects:(current.activeEffects||[]).filter(e=>!e.breaksOnAttackOrCast)}));if(result&&kind==='attack'&&swarm.song&&swarm.level<14)patch(current=>applyEntomancerAction(current,'other-action'));return result;}
  const displayedArmor=ownForm?ownFormArmor(char):sheetArmorFor(char,abilities),subclassNumbers=subclassNumericProfile(char,abilities);
  const saveBonus=key=>(ownForm?ownForm.saves[key]:modifier(abilities[key])+(char.saveProf[key]?pb:0))+(ownForm?.polymorph?0:(swarm.song?swarm.wis:0)+subclassNumbers.saveBonus+(subclassNumbers.saveBonuses[key]||0)+(key==='con'?(campaignModifiers(char).conSave||0):0));
  const skillBonus=(name,key,training)=>(ownForm?ownForm.skills[name]:modifier(abilities[key])+training*pb)+(ownForm?.polymorph?0:campaignSkillBonus(char,name)+(name==='Perception'?ravenPerceptionBonus(char):0)+(subclassNumbers.skillBonuses[name]||0));
  const combat=usePlayerCombat(sharing,char.id);
  const initiativeBonus=sheetInitiative(char,ownForm,abilities,subclassNumbers);
  const rollInitiative=()=>combat.initiative(()=>roll(`1d20${signed(initiativeBonus)}`,'Initiative',{inline:!!combat.encounter,waitForDice:!!combat.encounter,readLanding:true}));
  const activeConditions=Array.isArray(char.conditions)?char.conditions:char.conditions?char.conditions.split(',').map(x=>x.trim()).filter(Boolean):[];
  const patch=values=>readOnly?char:patchCharacter(char.id,current=>{const prepared=preservePsicrystalDestruction(current),resolved=typeof values==='function'?values(prepared):values;let next=reconcileMindlessRageConditions(prepared,observeEntomancerHP(prepared,{...prepared,...resolved}));if(campaignActionBlockReason(next)||!is35(next)&&next.concentration&&(actorDeathBlock(next)||actorBodyHP(next)<=0&&!consciousAtZero(next)||(Array.isArray(next.conditions)?next.conditions:String(next.conditions||'').split(',')).some(v=>['unconscious','incapacitated','stunned','petrified','paralyzed','dead'].includes(String(v?.name||v).trim().toLowerCase()))))next={...next,concentration:null};if(entomancerProfile(next).form&&next.hp.current===0)next={...next,entomancer:{...next.entomancer,dead:true}};if(Object.hasOwn(resolved,'subclass'))next.classLevels=characterClasses(next).map((row,i)=>i===0?{...row,subclass:resolved.subclass}:row);if(Array.isArray(next.activeEffects))next.activeEffects=next.activeEffects.map(e=>{
      if(e.timerInstance||e.remainingSeconds==null&&!e.expires)return e;
      const previous=prepared.activeEffects?.find(old=>old.id===e.id);
      return previous&&previous===e?e:{...e,timerInstance:previous?.timerInstance||crypto.randomUUID()};
    });next=reconcileBladesinging(reconcileSubclassStates({...next,...reconcileEffects(next,prepared)}));if(next.autoArmor&&!is35(next))next.ac=armorFor(next,effectiveAbilities(next));next.hp={...next.hp,current:Math.min(next.hp.current,conditionEffects(next).maxHP)};if(next.concentrationChecks?.length&&(!next.concentration||next.concentration!==prepared.concentration||next.archivistCampaign?.concentrationCastId!==prepared.archivistCampaign?.concentrationCastId))next.concentrationChecks=[];return expireInactiveCastConditions(next);});
  const ownerActions=useOwnerCombatActions({char,patch,roll,abilities});
  async function concentrationSave(check){
    if(savingConcentration)return;
    setSavingConcentration(true);
    try{
      const bonus=ownerActions.echoOwnerSaveBonus('con')+bladesongProfile(char).concentrationBonus;
      const dice=roll('1d20'+signed(bonus),'Concentration save · '+check.spell,{kind:'save',inline:true,waitForDice:true,readLanding:true});
      if(!dice)return;
      const result=await dice.settled||dice;
      patch(current=>{
        if(current.concentration!==check.spell||!current.concentrationChecks?.some(c=>c.id===check.id))return {};
        return result.total<check.dc?{concentration:null,concentrationChecks:[]}:{concentrationChecks:current.concentrationChecks.filter(c=>c.id!==check.id)};
      });
    }finally{setSavingConcentration(false);}
  }
  const [buildingPDF,setBuildingPDF]=useState(false),[pdfError,setPdfError]=useState('');
  async function downloadSheet(){
    if(buildingPDF)return;
    setBuildingPDF(true);setPdfError('');
    try{
      const {downloadCharacterSheet}=await import('./lib/characterPdf');
      const background=mechanics(char)==='2014'&&BACKGROUND_DATA[char.background]?.feature;
      const traits=[...(char.traits||RACE_DATA[char.race]?.traits.map(([name,description])=>({name,description}))||[])];
      if(background&&!traits.some(t=>t.name===background[0]))traits.push({name:background[0],description:background[1]});
      await downloadCharacterSheet(char,{
        abilities,pb,ownForm,armor:displayedArmor,initiative:initiativeBonus,passivePerception,
        speed:ownForm?ownFormWalkingSpeed(char):effects.speed,hp:ownForm?.hp||{...char.hp,max:effects.maxHP},
        classes:characterClasses(char),features:classFeatureRows,traits,
        saves:is35(char)?[]:ABILITIES.map(({key})=>[key,saveBonus(key)]),
        skills:is35(char)?[]:SKILLS.map(([name,key])=>{
          const rank=entomancerSkillRank(char,name);
          return [name,rank,skillBonus(name,key,rank)];
        })
      });
    }catch(error){
      console.error('Character PDF export failed',error);
      setPdfError('Could not create the PDF. Check your connection and try again. Your sheet is unchanged.');
    }finally{setBuildingPDF(false);}
  }
  const pdfButton=<Button data-sheet-view icon={Download} disabled={buildingPDF} onClick={downloadSheet}>
    {buildingPDF?'Creating PDF…':'Download PDF'}
  </Button>;
  function adjustHitPoints(healing=false){
    try{
      const next=patch(current=>{
        function withDamage(damage,changes){
          if(!is35(current)&&damage>0&&current.concentration){
            const dc=Math.max(10,Math.floor(damage/2));
            return {...changes,concentrationChecks:[...(current.concentrationChecks||[]),{id:crypto.randomUUID(),spell:current.concentration,dc:mechanics(current)==='2024'?Math.min(30,dc):dc}]};
          }
          return changes;
        }
        if(pendingWildSheep(current)&&!ownFormProfile(current)?.polymorph)throw Error('Choose the DM-confirmed sheep profile before applying damage or healing.');
        if(!healing&&dampenElements&&!dampenElementsAvailable(current,damageType))throw Error('Dampen Elements is unavailable for this damage or reaction.');const pending=!healing&&pendingDrakeResistance(current,'self');if(pending&&amount<=0)throw Error('Enter the triggering damage amount.');const consume=patch=>pending?{...patch,activeEffects:(patch.activeEffects||current.activeEffects||[]).filter(e=>e.id!==pending.id)}:patch;const form=ownFormProfile(current);if(form){if(healing)return healOwnForm(current,amount);const damage=ownFormDamageAmount(current,amount,{type:damageType,magical:magicalDamage,weapon:weaponDamageSource,attack:attackDamageSource,spellDamage,vulnerable:vulnerableDamage,extraResistance:!!pending||dampenElements});return withDamage(damage,consume(damageOwnForm(current,damage,{type:damageType,attack:attackDamageSource,magical:magicalDamage,spellDamage})));}
        if(healing&&entomancerLevel(current)&&current.entomancer?.dead)throw Error('Record a revival before healing this character.');
        if(!healing){
          const vulnerable=vulnerableDamage||warEchoesVulnerable(current,damageType),resisted=!!pending||dampenElements||spellDamage&&spellResistanceAvailable(current)||racialDamageResistance(current,damageType)||drakeOwnerResistance(current)===damageType||historyWhimResists(current,damageType)||totemDamageResistance(current,damageType)||rageProfile(current).active&&!rageProfile(current).heavy&&['bludgeoning','piercing','slashing'].includes(damageType)||activeFormProfile(current).resistances.includes(damageType);
          const applied=entomancerLevel(current)?entomancerDamageAmount(current,amount,{type:damageType,magical:magicalDamage,vulnerable,extraResistance:resisted}).amount:typedOwnDamageAmount(current,amount,{type:damageType,resistant:resisted,vulnerable,magical:magicalDamage,weapon:weaponDamageSource,attack:attackDamageSource,spellDamage});
          const damage=entomancerLevel(current)?entomancerDamage(current,amount,{type:damageType,magical:magicalDamage,vulnerable,deadMan:preventDeath,extraResistance:resisted}):{hp:changeHP(current.hp,applied)};
          return withDamage(applied,consume({...current,...damage,...(applied-Number(current.hp.temp||0)-current.hp.current>=current.hp.max?{killedOutright:true}: {})}));
        }
        return {hp:{...changeHP({...current.hp,max:conditionEffects(current).maxHP},amount,true),max:current.hp.max},...(current.hp.current===0&&amount>0?{deathSaves:{success:0,failure:0}}:{})};
      });
      if(next){if(!healing){setDampenElements(false);setSpellDamage(false);}const body=ownFormProfile(next);setHPNotice(`${healing?'Healing':'Damage'} recorded · ${body?body.hp.current:next.hp.current} / ${body?body.hp.max:conditionEffects(next).maxHP} HP${next.hp.temp?` · ${next.hp.temp} temporary HP`:''}.`);}
      setHPError('');
    }catch(error){setHPError(error.message);setHPNotice('');}
  }
  return <><button data-sheet-view className="l-back" onClick={back}><ArrowLeft size={16}/> {readOnly?'Back to party roster':'All characters'}</button><section className="sheet-heading"><Avatar char={char} large/><div className="sheet-identity"><span className="l-eyebrow">LEVEL {char.level} · {char.race} · {char.background}</span><h1>{char.name}</h1><p>{char.subclass&&`${char.subclass} · `}{characterClasses(char).map(r=>`${r.name} ${r.level}`).join(' / ')}<span className="l-tag">{editionName(char.ruleset||'2014')} rules</span>{char.campaignId&&<span className="l-tag campaign-tag">{campaigns.find(c=>c.id===char.campaignId)?.name||'Campaign'}</span>}</p></div><div className="l-toolbar">{pdfButton}<ClassProgression char={char} score={abilities[casting]||10} onChange={readOnly?undefined:patch}/>{readOnly?<span className="l-tag">Shared campaign sheet</span>:<><Button icon={Settings} onClick={()=>setEdit(true)}>Edit</Button><Button icon={Tent} onClick={()=>setRest(true)}>Rest</Button>{campaignProfile(char).active&&<CampaignClock char={char} patch={patch}/>}<Button primary icon={ChevronUp} disabled={char.level>=20} onClick={levelUp}>Level up</Button></>}</div></section>
    {pdfError&&<p role="alert">{pdfError}</p>}
    <nav className={`sheet-shortcuts ${swarm.level||campaignProfile(char).active?'has-swarm':''}`} aria-label="Character shortcuts">{sheetTabs.filter(([key])=>['class-tools','swarm','actions','spells','inventory'].includes(key)).map(([key,Icon,label])=><button className="l-button" key={key} onClick={()=>focusSheetTab(key,true)}><Icon size={16}/>{label}</button>)}<button className="l-button" onClick={()=>{checkSection.current?.scrollIntoView({block:'start'});checkSection.current?.querySelector('button')?.focus({preventScroll:true});}}>Checks</button></nav>
    {char.ruleset==='custom'&&<div className="l-notice">Custom character · {editionName(mechanics(char))} base mechanics. Review cross-edition conversions and prerequisites with your DM.</div>}
    {!readOnly&&sharing&&combat.campaignId&&<PlayerMap key={JSON.stringify([sharing.userId,combat.campaignId,char.id])} api={sharing} campaignId={combat.campaignId} characterId={char.id}/>}
    <PlayerCombat combat={combat} onRoll={rollInitiative}/>
    {!readOnly&&char.concentration&&char.concentrationChecks?.[0]?.spell===char.concentration&&<div className="l-panel" role="status">
      <strong>{char.concentration} · Concentration save required</strong>{' '}
      <button className="l-button" disabled={savingConcentration} onClick={()=>concentrationSave(char.concentrationChecks[0])}>Roll Constitution save (DC {char.concentrationChecks[0].dc})</button>
    </div>}
    {sheetEffects(char).some(e=>e.remainingSeconds!=null||e.expires)&&<section className="l-panel" aria-label="Timed effects"><h3>Timed effects</h3>
      {sheetEffects(char).filter(e=>e.remainingSeconds!=null||e.expires).map(e=><div className="resource-row" key={e.id}><strong>{e.name}</strong><span>{durationLabel(e)}{e.concentration?' · Concentration':''}</span></div>)}</section>}
    <div className="sheet-vitals"><div className="hp-panel"><span className="l-eyebrow"><Heart size={15}/> HIT POINTS</span><div className="hp-value">{ownForm?ownForm.hp.current:char.hp.current}<span>/ {ownForm?ownForm.hp.max:effects.maxHP}</span><small>{char.hp.temp||0} Temporary</small></div><div className="hp-meter"><span style={{width:`${Math.min(100,Math.max(0,(ownForm?ownForm.hp.current:char.hp.current)/Math.max(1,ownForm?ownForm.hp.max:effects.maxHP)*100))}%`}}/></div><div className="hp-controls"><label className="hp-adjustment"><span>Amount</span><input aria-label="Hit point adjustment" type="number" min="0" value={amount} onChange={e=>{setAmount(Math.max(0,Number(e.target.value)));setHPNotice('');setHPError('');}}/></label><Button danger onClick={()=>adjustHitPoints()}>Damage</Button><Button disabled={!!(swarm.level&&char.entomancer?.dead)} onClick={()=>adjustHitPoints(true)}>Heal</Button></div><TemporaryHPControl hp={char.hp} onChange={hp=>patch({hp})}/>{hpNotice&&<p className="hp-feedback" role="status">{hpNotice}</p>}{hpError&&<p className="hp-feedback" role="alert">{hpError}</p>}</div><div className="vital-tile"><Shield size={21}/><strong>{displayedArmor}</strong><span>Armor class</span></div><button className="vital-tile" disabled={combat.busy||combat.submitted} onClick={rollInitiative}><Zap size={21}/><strong>{signed(initiativeBonus)}</strong><span>Initiative ↗</span></button><div className="vital-tile"><strong>{ownForm?ownFormWalkingSpeed(char):effects.speed}<small>ft.</small></strong><span>Walking speed</span></div><div className="vital-tile"><strong>{signed(pb)}</strong><span>{is35(char)?'Base attack':'Proficiency'}</span></div><div className="vital-tile"><BookOpen size={21}/><strong>{passivePerception}</strong><span>Passive perception</span></div></div>
    {(mechanics(char)==='2014'||ownForm||swarm.level>0||rageProfile(char).level>0||activeFormProfile(char).resistances.length>0||drakeOwnerResistance(char)||historyWhimResists(char,'slashing')||sourceSubclassEffects(char,{stateKey:'lorehold-war-echoes-vulnerability'}).some(e=>e.target==='self'))&&<div className="l-toolbar"><Field label="Incoming damage type"><select aria-label="Incoming damage type" value={damageType} onChange={e=>{setDamageType(e.target.value);setDampenElements(false);}}><option value="">Untyped / already adjusted</option>{['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison','psychic','radiant','slashing','thunder'].map(t=><option key={t}>{t}</option>)}</select></Field>{(spellResistanceAvailable(char)||spellResistanceAvailableAfterForm(char))&&<label><input type="checkbox" checked={spellDamage} onChange={e=>setSpellDamage(e.target.checked)}/>Raw damage from a spell</label>}{dampenElementsAvailable(char,damageType)&&<label><input type="checkbox" checked={dampenElements} onChange={e=>setDampenElements(e.target.checked)}/>Use Dampen Elements reaction for this damage</label>}<label><input type="checkbox" checked={magicalDamage} onChange={e=>setMagicalDamage(e.target.checked)}/>Magical damage</label><label><input type="checkbox" checked={attackDamageSource} onChange={e=>setAttackDamageSource(e.target.checked)}/>Damage from an attack</label>{ownForm&&<label><input type="checkbox" checked={weaponDamageSource} onChange={e=>setWeaponDamageSource(e.target.checked)}/>Damage from a weapon</label>}<label><input type="checkbox" checked={vulnerableDamage} onChange={e=>setVulnerableDamage(e.target.checked)}/>Vulnerable to this type</label>{swarm.species==='Decomposers'&&swarm.level>=14&&<label><input type="checkbox" checked={preventDeath} onChange={e=>setPreventDeath(e.target.checked)}/>Use Dead Man Walking if reduced to 0 HP</label>}</div>}
    {swarm.level>0&&char.entomancer?.dead&&<p role="alert">Dead — Swarm Form reached 0 HP. Healing and rest cannot revive you. <button className="l-button" onClick={()=>patch({entomancer:{...char.entomancer,dead:false,effects:Object.fromEntries(Object.entries(char.entomancer.effects||{}).filter(([key,effect])=>key!=='swarmForm'&&effect))},hp:{...char.hp,current:1}})}>Record revival by the table</button></p>}
    <div className="sheet-state"><button className={`l-chip ${char.inspiration?'selected':''}`} onClick={()=>patch({inspiration:!char.inspiration})}><Sparkles size={15}/> Inspiration {char.inspiration?'on':'off'}</button><select aria-label="Add condition" value="" onChange={e=>{if(e.target.value==='Exhaustion')patch({exhaustion:Math.min(6,exhaustion+1),conditions:activeConditions.filter(c=>String(c).toLowerCase()!=='exhaustion')});else if(e.target.value&&!(mindlessRageActive(char)&&['charmed','frightened'].includes(e.target.value.toLowerCase()))&&!activeConditions.includes(e.target.value))patch({conditions:[...activeConditions,e.target.value]});}}><option value="">+ Add condition</option>{(is35(char)?[{name:'Fatigued'},{name:'Exhausted'},{name:'Prone'},{name:'Stunned'},{name:'Poisoned'}]:conditions).filter(c=>!activeConditions.includes(c.name)).map(c=><option key={c.name} disabled={mindlessRageActive(char)&&['charmed','frightened'].includes(c.name.toLowerCase())}>{c.name}</option>)}</select>{activeConditions.filter(c=>String(c).toLowerCase()!=='exhaustion').map(c=><span className="l-chip selected" key={c}><button onClick={()=>show(conditions.find(d=>d.name===c)||{name:c})}>{c}{mindlessRageActive(char)&&['charmed','frightened'].includes(String(c).toLowerCase())?' · suspended during Rage':''}</button><button aria-label={`Remove ${c}`} onClick={()=>patch({conditions:activeConditions.filter(x=>x!==c)})}><X size={13}/></button></span>)}{char.concentration&&<button className="l-chip selected" onClick={()=>patch({concentration:null})}>Concentrating: {char.concentration} <X size={13}/></button>}</div>
    {!is35(char)&&<details className="feature-detail" open={exhaustion>0}><summary>Exhaustion · {exhaustion} / 6</summary><NumberField label="Exhaustion level" max={6} value={exhaustion} onChange={value=>patch({exhaustion:value,conditions:activeConditions.filter(c=>String(c).toLowerCase()!=='exhaustion')})}/>{exhaustion>0&&<><p className="l-muted">{mechanics(char)==='2024'?'Each level applies −2 to d20 tests and −5 ft. speed.':'Cumulative 2014 penalties are applied to rolls, speed and effective maximum HP.'}</p><ul>{(mechanics(char)==='2024'?[`D20 tests: ${effects.penalty}`,`Speed: ${effects.speed} ft.`,...(effects.dead?['Death.']:[])]:exhaustionEffects2014.slice(0,exhaustion)).map(effect=><li key={effect}>{effect}</li>)}</ul></>}</details>}
    {!is35(char)&&!ownForm&&char.hp.current===0&&!(swarm.level&&char.entomancer?.dead)&&<div className="l-panel death-saves"><h3>Death saving throws</h3>{campaignModifiers(char).healing>0&&!campaignOwnerDead(char)?<><p>Healing Blood restores hit points at the start of your turn, before a death save.</p><button className="l-button" type="button" onClick={()=>patch(current=>advanceCampaignRound(current))}>Start turn · Healing Blood</button></>:<>{['success','failure'].map(kind=><div key={kind}><span>{kind==='success'?'Successes':'Failures'}</span>{[1,2,3].map(n=><button key={n} aria-label={`${kind} ${n}`} className={`slot-pip ${(char.deathSaves?.[kind]||0)>=n?'used':''}`} onClick={()=>patch({deathSaves:{...char.deathSaves,[kind]:(char.deathSaves?.[kind]||0)===n?n-1:n}})}/>)}</div>)}<p>Record the result after applying natural 1 / 20 and damage rules.</p></>}</div>}
    <div className="sheet-layout"><aside className="sheet-left"><section className="ability-grid" ref={checkSection}>{ABILITIES.map(a=>{const checkBonus=modifier(abilities[a.key])+(subclassNumbers.abilityCheckBonuses[a.key]||0)+(is35(char)?classEffectModifier35(char,`${a.label} check`):0);return <div className="ability-tile" key={a.key}><span>{a.label}</span><button aria-label={`Roll ${a.label} check`} onClick={()=>roll(`1d20${signed(checkBonus)}`,`${a.label} check`)}>{signed(checkBonus)}</button><small className="ability-score-label"><button type="button" className="ability-score-open" aria-label={`${a.label} score breakdown`} aria-haspopup="dialog" aria-expanded={abilityEdit===a.key} title="View breakdown and edit score" onClick={()=>setAbilityEdit(a.key)}>{abilities[a.key]}<Info size={12} aria-hidden="true"/></button></small></div>;})}</section>{is35(char)?<LegacyTraining char={char} patch={patch} roll={roll} abilities={abilities}/>:<><section className="l-panel"><h3>Saving throws</h3>{spellResistanceAvailable(char)&&<label><input type="checkbox" checked={saveAgainstSpell} onChange={e=>setSaveAgainstSpell(e.target.checked)}/>Next saving throw is against a spell</label>}{ABILITIES.map(a=><div className="skill-row" key={a.key}><input type="checkbox" disabled={!!ownForm?.polymorph} aria-label={`${a.label} save proficiency`} checked={!!char.saveProf[a.key]} onChange={e=>patch({saveProf:{...char.saveProf,[a.key]:e.target.checked}})}/><span>{a.label}</span><button disabled={!!ownForm?.polymorph&&['str','dex'].includes(a.key)&&(char.conditions||[]).some(x=>['paralyzed','petrified','stunned','unconscious'].includes(String(x).toLowerCase()))} onClick={()=>{roll(`1d20${signed(saveBonus(a.key))}`,`${a.label} saving throw`,{advantage:saveAgainstSpell&&spellResistanceAvailable(char)});setSaveAgainstSpell(false);}}>{signed(saveBonus(a.key))}</button></div>)}</section><section className="l-panel"><h3>Skills <small>Click a bonus to roll</small></h3>{SKILLS.map(([name,key])=>{const training=entomancerSkillRank(char,name);const bonus=skillBonus(name,key,training);return <div className="skill-row" key={name}><button disabled={!!ownForm?.polymorph} className={`proficiency-dot ${training?'trained':''}`} title={`${name}: ${['untrained','proficient','expertise'][training]}; click to cycle`} aria-label={`${name} proficiency: ${training}`} onClick={()=>patch({skillProf:{...char.skillProf,[name]:training!==2},expertise:{...char.expertise,[name]:training===1}})}>{training===2?'E':training?'•':''}</button><span>{name}<small>{key.toUpperCase()}</small></span><button onClick={()=>roll(`1d20${signed(bonus)}`,name)}>{signed(bonus)}</button></div>;})}<div className="passive-score"><span>Passive perception</span><strong>{passivePerception}</strong></div></section></>}</aside>
    <section className="sheet-right" ref={playSection}><div className="sheet-tabs" role="tablist" aria-label="Character sheet sections" onKeyDown={handleTabKey}>{sheetTabs.map(([key,Icon,name])=><button role="tab" id={`sheet-tab-${key}`} data-sheet-tab={key} aria-controls="sheet-panel" aria-selected={tab===key} tabIndex={tab===key?0:-1} key={key} onClick={()=>setTab(key)}><Icon size={17}/>{name}</button>)}</div><div className="sheet-tab-content" id="sheet-panel" role="tabpanel" aria-labelledby={`sheet-tab-${tab}`}>
    {tab==='swarm'&&swarm.level>0&&<Entomancer char={char} patch={patch} roll={roll} onRest={kind=>setRest(kind||'short')} ui={swarmUi} onUiChange={setSwarmUi}/>}
    {classFeatTools(char).length>0&&<div hidden={tab!=='class-tools'}><ClassFeatTools char={char} patch={patch} roll={roll} show={show} homebrew={homebrew} onRest={kind=>setRest(kind)} onSpells={()=>focusSheetTab('spells',true)}/></div>}
    {tab==='actions'&&<Actions char={char} patch={patch} roll={roll} show={show} abilities={abilities} ownerActions={ownerActions} onSwarm={()=>focusSheetTab('swarm',true)} onClassTools={()=>focusSheetTab('class-tools',true)}/>}
    {tab==='spells'&&<EditionSpellbook liveTurns={!!combat.encounter?.turn&&combat.submitted} char={char} patch={patch} roll={roll} show={show} homebrew={homebrew}/>}
    {tab==='spells'&&<CampaignSpells char={char} patch={patch} roll={roll} show={show} mode="cyst"/>}
    {tab==='spells'&&<FeatSpellbook char={char} patch={patch} roll={roll} show={show}/>}
    {tab==='spells'&&<AasimarLight char={char} show={show} abilities={abilities}/>}
    {tab==='spells'&&<CampaignEffectResolver key={char.archivistCampaign?.lastCast?.id} char={char} patch={patch} roll={roll}/>}
    {tab==='inventory'&&<Inventory char={char} patch={patch} show={show}/>}
    {tab==='companions'&&<Companions35 char={char} patch={patch}/>}
    {tab==='features'&&<><h2>Class features</h2><div className="l-notice">{is35(char)?'Each 3.5 class feature is shown separately. Reviewed rules and progression milestones appear where available.':'Features are synchronized from each class\'s progression. Choice-dependent effects stay visible until you resolve them.'}</div>{classFeatureRows.map(f=>{const feat=featByName.get((f.featName||f.featureName||'').toLocaleLowerCase())||null;const text=[f.description,...(f.desc||[]),feat?.description&&feat.description!==f.description&&feat.description!==f.desc?.[0]?('Feat — '+feat.name+': '+feat.description):null].filter(Boolean);return <details className="feature-detail" key={f.id||f.index}><summary>{f.name}<span>{f.sourceClassName?f.sourceClassName+' · ':''}Level {f.sourceClassLevel||f.level}</span></summary>{f.progression?.length>1&&<p className="l-muted"><strong>Progression:</strong> {f.progression.map(x=>'Level '+x.level+': '+x.label).join(' · ')}</p>}{text.length?<p>{text.join('\n\n')}</p>:<p className="l-muted">This feature is listed in the class progression, but its reviewed rules summary has not been added yet.</p>}{(f.sourceUrl||feat?.sourceUrl)&&<p><a href={f.sourceUrl||feat.sourceUrl} target="_blank" rel="noreferrer">Read source</a></p>}</details>;})}{char.classProgressionTracks?.length>0&&<><h3>Class progression</h3><p className="l-muted">Current source-derived progression values for spellcasting, psionics, maneuvers, invocations, incarnum, and similar class systems.</p>{char.classProgressionTracks.map(track=><details className="feature-detail" key={track.id}><summary>{track.name}<span>{track.sourceClassName} · {track.value}</span></summary><p>Current value at {track.sourceClassName} level {track.level}: <strong>{track.value}</strong>.</p>{track.history?.length>1&&<p className="l-muted">{track.history.map(item=>`L${item.level}: ${item.value}`).join(' · ')}</p>}{track.sourceUrl&&<p><a href={track.sourceUrl} target="_blank" rel="noreferrer">Read class source</a></p>}</details>)}</>}<ClassEffects35 char={char}/>{char.classAutomation?.incompleteClassIds?.length>0&&<p className="l-notice">Some class mechanics remain source-data dependent. Open Class level table to review the affected progression rather than relying on guessed rules.</p>}<Field label="Custom features and rulings"><textarea rows={6} value={char.spellNotes||''} onChange={e=>patch({spellNotes:e.target.value})}/></Field></>}
    {tab==='feats'&&<><h2>Feats</h2><FeatChoices char={char} patch={patch} homebrew={homebrew}/>{(char.feats||[]).map((f,i)=>{const automatic=['class','class-choice'].includes(f.sourceType)&&f.automatic,canonical=automatic&&is35(char)?(featById.get(f.catalogId)||featByName.get((f.name||'').toLocaleLowerCase())||null):null,description=canonical?.description||f.description,sourceUrl=canonical?.sourceUrl||f.sourceUrl;return <details className="feature-detail" key={f.id||i}><summary>{f.name}<span>{automatic?f.sourceClassName+' · ':''}Level {f.sourceClassLevel||f.level||'—'}</span></summary><>{sourceUrl&&<p><a href={sourceUrl} target="_blank" rel="noreferrer">Read {canonical?'feat':automatic?'class':'feat'} source</a></p>}<FeatMagicManager feat={canonical?{...canonical,...f,description}:f} char={char} onChange={next=>patch({feats:char.feats.map((x,j)=>j===i?{...x,...next}:x)})}/><FeatSpellAcquisition35 feat={canonical?{...canonical,...f,description}:f} char={char} spells={featSpellEntries} onChange={next=>patch({feats:char.feats.map((x,j)=>j===i?{...x,...next}:x)})}/>{automatic?<>{canonical&&f.description&&f.description!==description&&<p className="l-muted">{f.description}</p>}<p className="preserve-lines">{description||'Feat rules are not available in the local catalog yet.'}</p></>:<>{conversionFeatOwned({...char,feats:[f]},f.name)&&<p className="preserve-lines">{f.description}</p>}<Field label="Feat notes"><textarea value={(conversionFeatOwned({...char,feats:[f]},f.name)?f.notes:f.description)||''} onChange={e=>patch({feats:char.feats.map((x,j)=>j===i?{...x,[conversionFeatOwned({...char,feats:[f]},f.name)?'notes':'description']:e.target.value}:x)})}/></Field><Button danger onClick={()=>patch(campaignProfile(char).archivist?removeConvertedFeat(char,f):{feats:char.feats.filter((x,j)=>j!==i)})}>Remove feat</Button></>}</></details>;})}{!char.feats?.length&&!campaignFeats(char).length&&<p className="l-muted">No feats recorded. Level-up feat choices will appear here.</p>}<Field label="Additional feat notes"><textarea rows={6} value={char.featNotes||''} onChange={e=>patch({featNotes:e.target.value})}/></Field></>}
    {tab==='traits'&&<>{campaignProfile(char).active&&<GraftRegister char={char}/>}{(is35(char)||char.ruleset==='custom'&&characterClasses(char).some(row=>row.edition==='3.5'))&&<PatronDeity35 char={char} patch={patch}/>}<Lupin char={char} patch={patch} roll={roll}/><Leonin char={char} patch={patch} roll={roll} abilities={abilities}/><TotemWarrior char={char} patch={patch} roll={roll} show={show}/><FightingStyles char={char} patch={patch} roll={roll}/><FighterSubclass char={char} patch={patch} roll={roll}/><ExpandedSubclassTools char={char} patch={patch} roll={roll} onWeaponAttack={ownerActions.attack} onUnarmedAttack={ownerActions.unarmedAttack} onOwnerSave={ownerActions.echoOwnerSave} ownerSaveBonus={ownerActions.echoOwnerSaveBonus}/>{ownerActions.damageNotice&&<p role="status">{ownerActions.damageNotice}</p>}<Eladrin char={char} patch={patch} abilities={abilities}/><Aasimar char={char} patch={patch} abilities={abilities}/><ShadarKai char={char} patch={patch}/><TrainingPanel char={char} patch={patch} abilities={abilities}/><h2>Species & background traits</h2><p><strong>Languages known:</strong> {char.languages||'Not recorded — add them in Edit character.'}</p><Field label="Add a homebrew trait"><select value="" onChange={e=>{const t=homebrew.find(x=>x.id===e.target.value);if(t)patch({traits:[...(char.traits||RACE_DATA[char.race]?.traits.map(([name,description])=>({name,description}))||[]),{...t,homebrew:true}]});}}><option value="">Choose a saved trait</option>{homebrew.filter(t=>t.category==='trait'&&(char.ruleset==='custom'||t.edition===(char.ruleset||'2014'))&&!char.traits?.some(x=>x.id===t.id)).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>{(char.traits||RACE_DATA[char.race]?.traits.map(([name,description])=>({name,description}))||[]).map(({id:traitId,name,description,homebrew:customTrait,backgroundGrantId})=><details className="feature-detail" key={traitId||name}><summary>{name}<span>{customTrait?'Homebrew':backgroundGrantId?char.background:char.race}</span></summary><p>{description}</p>{customTrait&&<Button danger onClick={()=>patch({traits:char.traits.filter(t=>t.id!==traitId)})}>Remove trait</Button>}</details>)}{mechanics(char)==='2014'&&BACKGROUND_DATA[char.background]&&!char.traits?.some(t=>t.backgroundGrantId&&t.backgroundGrantId===char.backgroundDefinition?.catalogId&&t.name===BACKGROUND_DATA[char.background].feature[0])&&<details className="feature-detail"><summary>{BACKGROUND_DATA[char.background].feature[0]}<span>{char.background}</span></summary><p>{BACKGROUND_DATA[char.background].feature[1]}</p></details>}<Field label="Additional traits"><textarea rows={6} value={char.traitNotes||''} onChange={e=>patch({traitNotes:e.target.value})}/></Field></>}
    {tab==='affiliations'&&<Affiliations key={char.id} char={char} patch={patch}/>}
    {tab==='notes'&&<><h2>Character journal</h2><SheetDetails char={char} patch={patch} readOnly={readOnly}/>{manageSharing&&<Button onClick={manageSharing}>Manage DM campaign sharing</Button>}<Field label="Campaign"><select value={char.campaignId||''} onChange={e=>patch({campaignId:e.target.value})}><option value="">Unassigned</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>{saveJournal?<SharedJournal notes={char.notes||''} save={saveJournal}/>:<Field label="Backstory, personality, bonds, and session notes"><textarea rows={15} placeholder="What brought you here? Who are you becoming?" value={char.notes||''} onChange={e=>patch({notes:e.target.value})}/></Field>}<div className="l-toolbar">{pdfButton}{!readOnly&&<><Button icon={Download} onClick={()=>download(`${char.name}.json`,char)}>Export JSON backup</Button><Button icon={Printer} onClick={()=>window.print()}>Print sheet</Button><Button danger icon={Trash2} onClick={remove}>Delete</Button></>}</div>{pdfError&&<p role="alert">{pdfError}</p>}</>}
    </div></section></div>
    <section className="print-sheet"><h2>Actions</h2>{[...(is35(char)?[]:weaponAttacks(char,abilities)),...char.actions].map(a=><p key={a.id}><strong>{a.name}</strong> · {a.damage||a.description}</p>)}<h2>Spells</h2>{[...char.spells,...featMagicSpells(char)].map(s=><p key={s.id||`${s.featGrantId}:${s.catalogId}`}>{s.name} · {spellLevel(s)===0?'Cantrip':`Level ${spellLevel(s)}`}{s.featSource?' · '+s.featSource:printedPreparation(s)}</p>)}<h2>Inventory</h2>{char.inventory.map(i=><p key={i.id}>{i.name} × {i.qty}{i.equipped?' · Equipped':''}</p>)}<h2>Features</h2>{((char.grantedFeatures?.length?char.grantedFeatures:null)||classFeatures(char)||grantedClassFeatures(char)).map(f=><p key={f.id||f.index}>{f.name}</p>)}{char.companions?.length>0&&<><h2>Companions</h2>{char.companions.map(companion=><p key={companion.id}><strong>{companion.name}</strong> · {companion.relationshipType} · {companion.hp?.current}/{companion.hp?.max} HP</p>)}</>}<h2>Notes</h2><p className="preserve-lines">{char.notes}</p></section>
    {abilityEdit&&<AbilityScoreDialog key={abilityEdit} char={char} ability={ABILITIES.find(a=>a.key===abilityEdit)} patch={patch} onClose={()=>setAbilityEdit(null)}/>}
    {edit&&<Modal title="Edit character" onClose={()=>setEdit(false)}><div className="form-grid"><Field label="Name"><input value={char.name} onChange={e=>patch({name:e.target.value})}/></Field>{characterClasses(char).map((row,i)=><SubclassPicker key={row.catalogId} className={row.name} edition={row.edition} value={row.subclass} onChange={subclass=>patch({classLevels:characterClasses(char).map((r,j)=>j===i?{...r,subclass}:r),...(i===0?{subclass}:{})})} id={i===0?"srd-subclasses":`srd-subclasses-${i}`} fallback={modern.subclasses}/>)}<NumberField label="Armor class" value={char.autoArmor?armorFor({...char,activeEffects:[]},effectiveAbilities(char)):char.ac} onChange={ac=>patch({ac,autoArmor:false})}/><NumberField label="Speed (ft.)" value={char.speed} onChange={speed=>patch({speed})}/><NumberField label={subclassNumbers.hpBonus?"Base maximum HP":"Maximum HP"} min={1} value={char.hp.max} onChange={max=>patch({hp:{...char.hp,max}})}/><NumberField label="Temporary HP" value={char.hp.temp} onChange={temp=>patch({hp:{...char.hp,temp,...(char.hp.tempSource?{tempSource:null}:{})}})}/>{ABILITIES.map(a=><NumberField key={a.key} label={`${a.label} (base score)`} min={1} max={30} value={char.abilities[a.key]} onChange={v=>patch({abilities:{...char.abilities,[a.key]:v}})}/>)}<NumberField label="Initiative bonus" min={-20} max={20} value={char.initiativeBonus} onChange={initiativeBonus=>patch({initiativeBonus})}/><Field label="Languages"><input value={char.languages||''} onChange={e=>patch({languages:e.target.value})}/></Field></div><p className="l-muted">Base scores exclude species bonuses. Armor class is the base value before active additive effects. Manual ability edits do not automatically change HP or equipment.{subclassNumbers.hpBonus?` Subclass bonuses add ${subclassNumbers.hpBonus} to base maximum HP automatically; current effective maximum is ${effects.maxHP}.`:null}</p><Button primary onClick={()=>setEdit(false)}>Done</Button></Modal>}
    {rest&&<RestDialog char={char} patch={patch} roll={roll} constitution={abilities.con} abilities={abilities} initialRest={rest} onClose={()=>setRest(false)}/>}
  </>;
}

function useOwnerCombatActions({char,patch,roll,abilities}) {
  const subclassNumbers=subclassNumericProfile(char,abilities),styledUnarmed=unarmedStyle(char,abilities),[damageNotice,setDamageNotice]=useState('');
  const [useSharpshooter,setUseSharpshooter]=useState(false);
  const prepareWeapon=weapon=>sharpshooterAttack(char,weapon,useSharpshooter);
  function weaponDamage(weapon,critical=false){if(actorActionBlock(char))return;patch(current=>afterBladesingerAttack(current,{hands:weapon.hands}));const expression=critical?criticalDice(weapon.damage):weapon.damage,result=roll(expression,`${weapon.name} · ${critical?'critical ':''}damage if hit${weapon.sharpshooter?' (Sharpshooter)':''}`,{kind:'damage'});if(!result)return;const low=weapon.greatWeaponFighting?result.rolls.filter(n=>n<=2).length:0;if(low){const sides=expression.match(/d(\d+)/)?.[1],replacement=roll(`${low}d${sides}`,`${weapon.name} · Great Weapon Fighting replacements (keep these dice)`,{kind:'damage',ignoreCharacterEffects:true});if(replacement){const final=greatWeaponReroll(result,replacement);setDamageNotice(`${weapon.name}: final weapon damage ${final.total} (${final.kept.join(' + ')}; modifier ${signed(result.bonus)}). Each 1 or 2 was rerolled once; replacements are kept.`);}}else setDamageNotice(`${weapon.name}: final weapon damage ${result.total}.`);}

  const totem=rageProfile(char),rageDamage=totem.active&&!totem.heavy?totem.damage:0;
  const blocked=actorActionBlock(char)||entomancerActionBlockReason(char)||campaignActionBlockReason(char),swarm=entomancerProfile(char,abilities),unarmedExtra=swarm.species==='Exo-Gotas'&&swarm.level>=14?swarm.con:0;
  function echoOwnerSaveBonus(key){const pb=is35(char)?Number(char.bab)||0:profBonus(char.level),own=ownFormProfile(char);return (own?own.saves[key]:modifier(abilities[key])+(char.saveProf?.[key]?pb:0))+(swarm.song?swarm.wis:0)+subclassNumbers.saveBonus+(subclassNumbers.saveBonuses[key]||0)+(key==='con'?(campaignModifiers(char).conSave||0):0);}
  function echoOwnerSave(key,options={}){const label={str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'}[key];return roll(`1d20${signed(echoOwnerSaveBonus(key))}`,`${label} saving throw`,{kind:'save',...options});}
  function unarmedAttack(){return roll(`1d20${signed(modifier(abilities.str)+(is35(char)?Number(char.bab)||0:profBonus(char.level))+unarmedExtra)}`,'Unarmed strike attack');}
  function attack(baseWeapon) {
    if(blocked)return;
    const weapon=prepareWeapon(baseWeapon);patch(current=>afterBladesingerAttack(current,{hands:weapon.hands}));
    const result=roll(`1d20${signed(weapon.attack)}`,`${weapon.name} · attack${weapon.sharpshooter?' (Sharpshooter)':''}`,{kind:'attack',weaponAttack:true,ability:weapon.attackAbility});
    if(result&&weapon.entomancerStrike)patch(current=>applyEntomancerAction(current,'consume-strike'));
    if(result){const critical=!is35(char)&&result.total-result.bonus>=(weapon.criticalThreshold||20);weaponDamage(weapon,critical);if(weapon.extraWeaponDice)roll(critical?criticalDice(weapon.extraWeaponDice):weapon.extraWeaponDice,weapon.name+' · bonus weapon damage if hit',{kind:'damage',ignoreCharacterEffects:true});}
    return result;
  }
  return {subclassNumbers,styledUnarmed,damageNotice,weaponDamage,totem,rageDamage,blocked,swarm,unarmedExtra,echoOwnerSaveBonus,echoOwnerSave,unarmedAttack,attack,useSharpshooter,setUseSharpshooter,prepareWeapon};
}

function Actions({char,patch,roll,show,abilities,onSwarm,onClassTools,ownerActions}) {
  const {subclassNumbers,styledUnarmed,damageNotice,weaponDamage,totem,rageDamage,blocked,swarm,unarmedExtra,echoOwnerSaveBonus,echoOwnerSave,unarmedAttack,attack,useSharpshooter,setUseSharpshooter,prepareWeapon}=ownerActions;
  const [adding,setAdding]=useState(false),[draft,setDraft]=useState({name:'',type:'Action',attack:'',damage:'',description:''});
  const add=()=>{if(!draft.name.trim())return;patch({actions:[...char.actions,{...draft,id:id()}]});setAdding(false);setDraft({name:'',type:'Action',attack:'',damage:'',description:''});};
  if(pendingWildSheep(char))return <WildSheepTools char={char} patch={patch} roll={roll}/>;
  const ownForm=ownFormProfile(char);
  const weapons=is35(char)?[]:weaponAttacks(ownForm?{...char,inventory:(char.inventory||[]).map(item=>({...item,equipped:item.equipped&&ownForm.wornItemIds.includes(item.id)}))}:char,abilities);
  return <><div className="l-section-head"><h2>Actions & attacks</h2><Button icon={Plus} onClick={()=>setAdding(true)}>Add action</Button></div><p className="l-muted">{is35(char)?'Use standard, move, full-round, swift and immediate actions as allowed by your 3.5 rules. Confirm critical hits and apply weapon multipliers manually.':'One action, one bonus action when available, and movement on your turn. One reaction before your next turn.'}</p>{subclassNumbers.attacks>1&&<p aria-label="Attack action cadence">Attack action: up to {subclassNumbers.attacks} attacks. Roll each attack separately.</p>}<ArcaneArcherTools char={char} patch={patch}/>{hasSharpshooter2014(char)&&weapons.some(weapon=>weapon.rangedWeapon&&weapon.trained)&&<label className="l-check"><input type="checkbox" checked={useSharpshooter} onChange={event=>setUseSharpshooter(event.target.checked)}/>Use Sharpshooter (−5 to hit, +10 damage)</label>}<div className="action-row"><div><strong>Unarmed strike</strong><p>Melee · 5 ft. · bludgeoning</p></div><Button disabled={!!blocked} onClick={unarmedAttack}>{signed(modifier(abilities.str)+(is35(char)?Number(char.bab)||0:profBonus(char.level))+unarmedExtra)} to hit</Button>{is35(char)?<Button onClick={()=>roll(`1d3${signed(modifier(abilities.str))}`,'Unarmed strike · damage')}>1d3{signed(modifier(abilities.str))}</Button>:styledUnarmed?<Button disabled={!!blocked} onClick={()=>roll(styledUnarmed.damage,'Unarmed strike · damage',{kind:'damage'})}>{styledUnarmed.damage}</Button>:<span>{Math.max(0,1+modifier(abilities.str)+rageDamage+subclassNumbers.meleeWeaponDamageBonus)} damage</span>}</div>{weapons.map(weapon=>{
    const preview=prepareWeapon(weapon);
    return <div className="action-row" key={`weapon-${weapon.id}`}><div><strong>{weapon.name}</strong><p>{weapon.description}</p></div><Button disabled={!!blocked} onClick={()=>attack(weapon)}>{signed(preview.attack)} to hit</Button><Button disabled={!!blocked} onClick={()=>{if(!entomancerActionBlockReason(char))weaponDamage(preview);}}>{preview.damage}</Button></div>;
  })}{damageNotice&&<p role="status">{damageNotice}</p>}{char.actions.map(a=><div className="action-row" key={a.id}><div><strong>{a.name}</strong>{a.type&&<span className="l-muted"> · {a.type}</span>}<ActionDescription text={a.description||a.notes}/></div>{(a.attack||a.bonus)&&<Button disabled={!!blocked} onClick={()=>roll(`1d20${signed(Number(a.attack||a.bonus)||0)}`,`${a.name} · attack`)}>{signed(Number(a.attack||a.bonus)||0)} to hit</Button>}{a.damage&&<Button disabled={!!blocked} onClick={()=>{if(!entomancerActionBlockReason(char))roll(a.damage,`${a.name} · damage`);}}>{a.damage}</Button>}{!(a.sourceType==='class'&&a.automatic)&&<Button icon={X} aria-label={`Remove ${a.name}`} onClick={()=>patch({actions:char.actions.filter(x=>x.id!==a.id)})}/>}</div>)}<Lupin char={char} patch={patch} roll={roll}/><Leonin char={char} patch={patch} roll={roll} abilities={abilities}/><TotemWarrior char={char} patch={patch} roll={roll} show={show}/><FightingStyles char={char} patch={patch} roll={roll}/><FighterSubclass char={char} patch={patch} roll={roll}/><ExpandedSubclassTools char={char} patch={patch} roll={roll} onWeaponAttack={attack} onUnarmedAttack={unarmedAttack} onOwnerSave={echoOwnerSave} ownerSaveBonus={echoOwnerSaveBonus}/><Eladrin char={char} patch={patch} abilities={abilities}/><Aasimar char={char} patch={patch} abilities={abilities}/><ShadarKai char={char} patch={patch}/>{entomancerLevel(char)>0&&<div className="swarm-action-shortcut"><p>Manage your Population, swarm abilities and controlled creatures in Swarm.</p><Button onClick={onSwarm}>Open Swarm</Button></div>}{entomancerLevel(char)>0?<details className="feature-detail swarm-other-resources"><summary>Other resources</summary><ResourceTracker char={char} patch={patch} abilities={abilities} hidePopulation hideCampaign={campaignProfile(char).active}/></details>:<ResourceTracker char={char} patch={patch} abilities={abilities} hideCampaign={campaignProfile(char).active}/>}{campaignProfile(char).active&&<div className="class-tools-shortcut"><p>Your class abilities, companions and projects are in Class tools. Cast class and feat spells in Spells.</p><Button onClick={onClassTools}>Open Class tools</Button></div>}{adding&&<Modal title="Add an action" onClose={()=>setAdding(false)}><Field label="Action name"><input value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></Field><Field label="Type"><select value={draft.type} onChange={e=>setDraft({...draft,type:e.target.value})}>{['Action','Bonus action','Reaction','Melee','Ranged'].map(x=><option key={x}>{x}</option>)}</select></Field><div className="form-grid"><Field label="Attack bonus (optional)"><input type="number" value={draft.attack} onChange={e=>setDraft({...draft,attack:e.target.value})}/></Field><Field label="Damage roll (optional)"><input placeholder="1d8+3" value={draft.damage} onChange={e=>setDraft({...draft,damage:e.target.value})}/></Field></div><Field label="Description"><textarea value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></Field><Button primary disabled={!draft.name.trim()} onClick={add}>Add action</Button></Modal>}</>;

}

function Spellbook({char,patch,slots,spellMod,pb,show,roll}) {
  const [manage,setManage]=useState(false),[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[cast,setCast]=useState(null),[slot,setSlot]=useState(1),[castNotice,setCastNotice]=useState('');
  const ability=castingAbility[char.className],counts=countsFor(char.className,char.level,effectiveAbilities(char)[ability]||10),maxLevel=maxSpellLevel(char.className,char.level);
  const prepared=char.spells.filter(s=>spellLevel(s)>0&&s.prepared&&!s.auto&&!spellAccess(char,resolveSpell(s,char)).alwaysPrepared).length;
  const known=char.spells.filter(s=>!s.auto&&!spellAccess(char,resolveSpell(s,char)).alwaysPrepared&&spellLevel(s)>0).length,cantrips=char.spells.filter(s=>!s.auto&&!spellAccess(char,resolveSpell(s,char)).alwaysPrepared&&spellLevel(s)===0).length;
  const overLimit=cantrips>counts.cantrips||counts.mode==='known'&&known>counts.known||counts.prepared!=null&&prepared>counts.prepared;
  const catalog=useReferenceIndex(manage?['spells']:[],char.ruleset||'2014');
  const candidates=permittedSpells(char,catalog.entries).filter(s=>!spellAccess(char,s).alwaysPrepared&&s.name.toLowerCase().includes(query.toLowerCase()));
  const accessFor=s=>s.auto?{allowed:true}:spellAccess(char,resolveSpell(s,char));
  const restricted=char.spells.filter(s=>!accessFor(s).allowed);
  function add(s){if(!spellAccess(char,s).allowed||spellAccess(char,s).alwaysPrepared)return;if(char.spells.some(x=>keyOf(x)===keyOf(s)))return;const selected=char.spells.filter(x=>!x.auto&&!spellAccess(char,resolveSpell(x,char)).alwaysPrepared&&(spellLevel(x)===0)===(s.level===0)).length;const limit=s.level===0?counts.cantrips:counts.mode==='known'?counts.known:Infinity;if(selected>=limit)return;patch({spells:[...char.spells,{...s,id:id(),source:char.className,prepared:false}]});}
  function doCast(ritual=false){
    if(!accessFor(cast).allowed)return;
    if(ritual&&!canClassRitual(char,cast))return;
    if(!ritual&&!cast.auto&&!accessFor(cast).alwaysPrepared&&spellLevel(cast)>0&&['prepared','spellbook'].includes(counts.mode)&&!cast.prepared)return;
    const next={};
    if(!ritual&&!cast.auto&&spellLevel(cast)>0){
      if(!availableCastSlots(spellLevel(cast),slots,char.slotsUsed).some(option=>option.level===slot))return;
      next.slotsUsed={...char.slotsUsed,[slot]:(char.slotsUsed?.[slot]||0)+1};
    }
    const castingLevel=ritual||cast.auto?spellLevel(cast):slot;
    const plan=spellRollPlan(cast,castingLevel,char.level,spellMod),damageRolls=[];
    const damageRoll=(expression,label)=>{const result=roll(expression,label);if(result)damageRolls.push(result);return result;};
    if(!ritual){
      if(plan.attacks){
        for(let i=0;i<plan.attacks;i++){
          const attack=roll(`1d20${signed(pb+spellMod)}`,`${cast.name} · attack ${i+1}/${plan.attacks}`,{kind:'attack',ability});
          if(attack)plan.damage.forEach(d=>damageRoll(attack.total-attack.bonus===20?criticalDice(d.expression):d.expression,`${cast.name} · ${d.label} damage if attack ${i+1} hits`));
        }
      }else plan.damage.forEach(d=>damageRoll(d.expression,`${cast.name} · ${d.label} damage before saves`));
      if(plan.healing)roll(plan.healing,`${cast.name} · healing`);
    }
    if(cast.concentration)next.concentration=cast.name;
    patch(recordSpellCast({...char,...next},cast,{dc:8+pb+spellMod,castingAbility:ability,casterLevel:char.level,characterLevel:char.level,effectLevel:castingLevel,slot:ritual||cast.auto?0:slot,ritual,damageRolls}));setCastNotice(`${cast.name} cast${ritual?' as a ritual':spellLevel(cast)>0&&!cast.auto?` using a level ${slot} slot`:''}.${cast.concentration?' Concentration started.':''}`);setCast(null);
  }
  return <><div className="l-section-head"><h2>Spellbook</h2><Button icon={Plus} onClick={()=>setManage(true)}>Manage spells</Button></div><div className="spell-metrics"><div><span>Spell ability</span><strong>{ability?.toUpperCase()||'—'}</strong></div><div><span>Save DC</span><strong>{ability?8+pb+spellMod:'—'}</strong></div><button onClick={()=>ability&&roll(`1d20${signed(pb+spellMod)}`,'Spell attack')}><span>Spell attack ↗</span><strong>{ability?signed(pb+spellMod):'—'}</strong></button><div><span>{counts.mode==='known'?'Known spells':'Prepared'}</span><strong>{counts.mode==='known'?`${known} / ${counts.known}`:`${prepared}${counts.prepared!=null?` / ${counts.prepared}`:''}`}</strong></div><div><span>Cantrips</span><strong>{cantrips} / {counts.cantrips}</strong></div></div><SubclassSpellChoices char={char} model={char} classId={characterClasses(char)[0]?.catalogId} patch={patch}/>{restricted.length>0&&<section aria-label="Spells needing review"><p role="alert">Saved spells outside this class’s access cannot be cast. They remain saved for review.</p>{restricted.map(s=><p key={s.id}>{s.name}: {accessFor(s).reason} <Button onClick={()=>patch({spells:char.spells.filter(x=>x.id!==s.id)})}>Remove {s.name}</Button></p>)}</section>}{castNotice&&<p className="l-notice" role="status">{castNotice}</p>}{overLimit&&<p className="l-notice" role="alert">This character exceeds its spell limit. Use Manage spells to remove extra class spells or unprepare extras before casting. Your saved spells have been kept.</p>}{counts.mode==='known'&&<p className="l-muted">Your {known} known spells are available to cast; no preparation is required. Spell slots below track how many leveled casts remain.</p>}{slots.some(Boolean)&&<div className="slot-trackers">{slots.map((n,i)=>n>0&&<div key={i}><strong>{char.className==='Warlock'?'Pact · ':''}Level {i+1}</strong><span>{Array.from({length:n},(_,j)=><button aria-label={`Level ${i+1} slot ${j+1}, ${(char.slotsUsed?.[i+1]||0)>j?'used':'available'}`} key={j} className={`slot-pip ${(char.slotsUsed?.[i+1]||0)>j?'used':''}`} onClick={()=>patch({slotsUsed:{...char.slotsUsed,[i+1]:(char.slotsUsed?.[i+1]||0)===j+1?j:j+1}})}/>)}</span></div>)}</div>}<div className="l-list-controls"><label className="l-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search spells…" aria-label="Search spells"/></label><select aria-label="Spell filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All spells</option><option value="prepared">Prepared</option><option value="cantrips">Cantrips</option></select></div><div className="spell-table">{char.spells.filter(s=>s.name.toLowerCase().includes(query.toLowerCase())&&(filter==='all'||filter==='prepared'&&s.prepared||filter==='cantrips'&&spellLevel(s)===0)).sort((a,b)=>spellLevel(a)-spellLevel(b)||a.name.localeCompare(b.name)).map(s=>{const data=s.catalogId?s:spellCatalog.find(x=>x.name===s.name)||s;const needsPrep=counts.mode==='prepared'||counts.mode==='spellbook';return <div className="spell-item" key={s.id}><span className="spell-level">{spellLevel(s)===0?'C':spellLevel(s)}</span><button className="spell-name" onClick={()=>show({...data,...s,description:data.description||s.description})}><strong>{s.name}</strong><small>{data.school||'Spell'} · {data.casting_time||'See description'}{data.concentration?' · Concentration':''}{accessFor(s).alwaysPrepared?' · Always prepared':''}</small></button>{spellLevel(s)>0&&!s.auto&&!accessFor(s).alwaysPrepared&&needsPrep&&<button className={`l-chip ${s.prepared?'selected':''}`} disabled={!s.prepared&&prepared>=counts.prepared} onClick={()=>patch({spells:char.spells.map(x=>x.id===s.id?{...x,prepared:!x.prepared}:x)})}>{s.prepared?'Prepared':'Prepare'}</button>}<Button disabled={!accessFor(s).allowed||overLimit||needsPrep&&!s.auto&&!accessFor(s).alwaysPrepared&&spellLevel(s)>0&&!s.prepared&&!canClassRitual(char,s)} onClick={()=>{setCast({...s,...data,auto:s.auto,prepared:s.prepared});setSlot(availableCastSlots(spellLevel(s),slots,char.slotsUsed)[0]?.level||Math.max(1,spellLevel(s)));}}>Cast</Button></div>;})}</div>{!char.spells.length&&<Empty icon={Sparkles} title="Your spellbook is waiting">Choose from your class’s spells, or track homebrew magic in Features.</Empty>}
    {manage&&<Modal wide title="Manage class spells" onClose={()=>setManage(false)}><SpellAccessGrants char={char} classId={characterClasses(char)[0]?.catalogId} edition="2014" patch={patch} entries={catalog.entries}/><p className="l-muted">{counts.mode==='known'?`Known spell limit: ${counts.known}. `:counts.mode==='spellbook'?'Add spells copied into your spellbook; prepare them on your sheet. ':''}Cantrip limit: {counts.cantrips}. Showing spells through level {maxLevel}. Racial magic is tracked separately.</p><label className="l-search"><Search size={17}/><input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a spell…" aria-label="Find a class spell"/></label><div className="catalog-list">{candidates.map(s=>{const candidateKey=keyOf(s),existing=char.spells.find(x=>keyOf(x)===candidateKey);const total=char.spells.filter(x=>!x.auto&&!spellAccess(char,resolveSpell(x,char)).alwaysPrepared&&(spellLevel(x)===0)===(s.level===0)).length;const full=s.level===0?total>=counts.cantrips:counts.mode==='known'&&total>=counts.known;const duplicate=candidates.filter(x=>x.name===s.name&&(x.edition||'2014')===(s.edition||'2014')).length>1,sourceLabel=s.sourceMeta?.name||s.source||s.sourceBook||'catalog source',action=existing?'Remove':full?'Limit reached':'Add',identity=duplicate?` · ${sourceLabel} · ${candidateKey}`:'';return <div key={candidateKey}><button className="catalog-item" onClick={()=>show(s)}><strong>{s.name}</strong><small>{s.level===0?'Cantrip':`Level ${s.level}`} · {s.school}{duplicate?` · ${sourceLabel}`:''}</small></button><Button aria-label={`${action} ${s.name} (${editionName(s.edition)}${identity})`} disabled={!existing&&full} onClick={()=>existing?patch({spells:char.spells.filter(x=>x.id!==existing.id)}):add(s)}>{action}</Button></div>;})}{!candidates.length&&<p>No class spells match this search.</p>}</div></Modal>}
    {cast&&<Modal title={`Cast ${cast.name}`} onClose={()=>setCast(null)}>{cast.auto?<p className="l-notice">Racial casting: track its daily use and requirements manually. This does not consume class spell slots.</p>:spellLevel(cast)>0&&<Field label="Spell slot"><select value={slot} onChange={e=>setSlot(Number(e.target.value))}>{slots.map((n,i)=>i+1>=spellLevel(cast)&&n>0&&<option value={i+1} key={i} disabled={(char.slotsUsed?.[i+1]||0)>=n}>Level {i+1} · {Math.max(0,n-(char.slotsUsed?.[i+1]||0))} left</option>)}</select></Field>}<div className="l-toolbar"><Button primary disabled={!cast.auto&&spellLevel(cast)>0&&(!accessFor(cast).alwaysPrepared&&['prepared','spellbook'].includes(counts.mode)&&!cast.prepared||!slots[slot-1]||(char.slotsUsed?.[slot]||0)>=slots[slot-1])} onClick={()=>doCast(false)}>Cast {spellLevel(cast)>0&&!cast.auto?'& spend slot':''}</Button>{canClassRitual(char,cast)&&<Button onClick={()=>doCast(true)}>Cast as ritual (+10 minutes)</Button>}</div><details className="feature-detail"><summary>Spell description and effects</summary>{featSpellNotes({...char,castingAbility:ability},cast).map(n=><p key={n}>{n}</p>)}<Detail item={cast}/></details>{!cast.auto&&spellLevel(cast)>0&&!availableCastSlots(spellLevel(cast),slots,char.slotsUsed).length&&<p role="status">No spell slots remain for this spell. Rest to recover slots, or use ritual casting if available.</p>}<p className="l-muted">Attack, damage, and healing dice roll when structured spell data is available. Apply hits, saves, resistances, targets, and other effects at the table. Damage rolls do not change target HP.</p></Modal>}
  </>;
}


function Compendium({show}) {const [source,setSource]=useState('srd');const [category,setCategory]=useState('Spells'),[query,setQuery]=useState(''),[level,setLevel]=useState('all'),[className,setClassName]=useState('all');const data=category==='Spells'?spellCatalog:category==='Monsters'?monsters:category==='Equipment'?equipment:category==='Conditions'?conditions:ruleSections;const filtered=data.filter(e=>e.name.toLowerCase().includes(query.toLowerCase())&&(category!=='Spells'||(level==='all'||e.level===Number(level))&&(className==='all'||e.classes.includes(className))));return <><PageTitle eyebrow="KNOWLEDGE IS A POWERFUL WEAPON" title="The compendium">Search spells, creatures, equipment, and rules.</PageTitle><div className="l-toolbar"><Button primary={source==='srd'} onClick={()=>setSource('srd')}>5e · 2014 SRD</Button><Button primary={source==='2024'} onClick={()=>setSource('2024')}>5.5e · 2024 SRD</Button><Button primary={source==='dndtools'} onClick={()=>setSource('dndtools')}>DnD Tools · 3.5 references</Button><Button primary={source==='wikidot5e'} onClick={()=>setSource('wikidot5e')}>Wikidot · 5e catalog</Button></div>{source==='wikidot5e'?<ReferenceCatalog key={source} source={source}/>:source==='dndtools'?<ReferenceCatalog key={source}/>:source==='2024'?<Suspense fallback={<p>Loading revised references…</p>}><RevisedCatalog show={show}/></Suspense>:<><div className="compendium-tabs">{['Spells','Monsters','Equipment','Conditions','Rules'].map(c=><Button primary={c===category} key={c} onClick={()=>{setCategory(c);setQuery('');}}>{c}</Button>)}</div><div className="l-list-controls"><label className="l-search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={`Search ${category.toLowerCase()}…`} aria-label="Search compendium"/></label>{category==='Spells'&&<><select aria-label="Spell level" value={level} onChange={e=>setLevel(e.target.value)}><option value="all">All levels</option>{Array.from({length:10},(_,i)=><option key={i} value={i}>{i===0?'Cantrips':`Level ${i}`}</option>)}</select><select aria-label="Spell class" value={className} onChange={e=>setClassName(e.target.value)}><option value="all">All classes</option>{Object.keys(castingAbility).map(c=><option key={c}>{c}</option>)}</select></>}<span>{filtered.length} results</span></div><div className="compendium-grid">{filtered.map(e=><button className="compendium-card" key={e.index} onClick={()=>show(e)}><span className="l-eyebrow">{category==='Spells'?(e.level===0?'CANTRIP':`LEVEL ${e.level}`):category==='Monsters'?`CR ${e.challenge_rating}`:category}</span><h3>{e.name}</h3><p>{category==='Spells'?`${e.school} · ${e.casting_time}`:category==='Monsters'?`${e.size} ${e.type} · ${e.hit_points} HP`:e.equipment_category?.name||'2014 SRD'}</p><ChevronRight size={17}/></button>)}</div>{!filtered.length&&<Empty icon={Search} title="No matching entries">Try a different search or filter.</Empty>}</>}</>;}

function Detail({item}) {return <div className="l-detail">{item.level!=null&&item.casting_time&&<div className="detail-metadata"><span>{spellLevel(item)===0?'Cantrip':`Level ${spellLevel(item)}`} {typeof item.school==='string'?item.school:item.school?.name}</span><span>{item.casting_time}</span><span>Range: {item.range}</span><span>{item.duration}{item.concentration?' · Concentration':''}</span><span>Components: {Array.isArray(item.components)?item.components.join(', '):item.components}</span></div>}{item.material&&<p><strong>Material:</strong> {item.material}</p>}{item.hit_points!=null&&<><div className="spell-metrics"><div><span>Armor class</span><strong>{item.armor_class?.[0]?.value}</strong></div><div><span>HP</span><strong>{item.hit_points}</strong></div><div><span>Challenge</span><strong>{item.challenge_rating}</strong></div></div><p>{item.size} {item.type} · {item.alignment}</p><p>Speed: {Object.entries(item.speed||{}).map(([k,v])=>`${k} ${v}`).join(', ')}</p><div className="detail-metadata">{['strength','dexterity','constitution','intelligence','wisdom','charisma'].map(k=><span key={k}>{k.slice(0,3).toUpperCase()} {item[k]} ({signed(modifier(item[k]))})</span>)}</div><p>Resistances: {item.damage_resistances?.join(', ')||'—'}<br/>Immunities: {item.damage_immunities?.join(', ')||'—'}<br/>Senses: {Object.entries(item.senses||{}).map(([k,v])=>`${k.replaceAll('_',' ')} ${v}`).join(', ')}</p></>}{item.cost&&<p>Cost: {item.cost.quantity} {item.cost.unit} · Weight: {item.weight||0} lb.</p>}{item.armor_class&&!Array.isArray(item.armor_class)&&<p>Base AC {item.armor_class.base}{item.armor_class.dex_bonus?' + Dexterity modifier':''}{item.armor_class.max_bonus!=null?` (maximum +${item.armor_class.max_bonus})`:''}</p>}{item.damage?.damage_dice&&<p>Damage: {item.damage.damage_dice} {item.damage.damage_type?.name}</p>}<p className="preserve-lines">{item.description||(Array.isArray(item.desc)?item.desc.join('\n\n'):item.desc)||''}</p>{item.level!=null&&item.sourceUrl&&<p><a href={item.sourceUrl} target="_blank" rel="noreferrer">Read spell source</a></p>}{item.higher_level?.length>0&&<><h3>At higher levels</h3><p>{Array.isArray(item.higher_level)?item.higher_level.join('\n\n'):item.higher_level}</p></>}{['special_abilities','actions','reactions','legendary_actions'].map(k=>item[k]?.length>0&&<section key={k}><h3>{k.replaceAll('_',' ')}</h3>{item[k].map((a,i)=><div key={i}><h4>{a.name}</h4><p>{a.desc}</p></div>)}</section>)}</div>;}

function DMCharacterSheet({data,back,show,saveJournal}){
  const char=React.useMemo(()=>normalize(data),[data]);
  return <SharedCharacterSheet><CharacterSheet readOnly saveJournal={saveJournal} char={char} back={back} show={show} campaigns={[]} homebrew={[]}/></SharedCharacterSheet>;
}

function Campaigns({show,roll,sharing,shareCharacter,workspace,update,characters,updateCharacter,openCharacter}) {const [selected,setSelected]=useState(null),[creating,setCreating]=useState(false),[name,setName]=useState(''),[deleting,setDeleting]=useState(false);const [view,setView]=useState(null),[lastHost,setLastHost]=useState('');
  const backToRoster=React.useCallback(()=>setView(null),[]);
  if(view)return <LiveCampaignSheet {...view} api={sharing} back={backToRoster} renderSheet={(data,saveJournal)=><DMCharacterSheet saveJournal={saveJournal} data={data} back={backToRoster} show={show}/>}/>;
  const campaign=workspace.campaigns.find(c=>c.id===selected);const patch=values=>update({...workspace,campaigns:workspace.campaigns.map(c=>c.id===selected?{...c,...values}:c)});return <><PageTitle eyebrow="THE STORIES YOU TELL TOGETHER" title={campaign?campaign.name:'Your campaigns'} actions={!sharing&&<Button primary icon={Plus} onClick={()=>setCreating(true)}>New campaign</Button>}>{sharing?'Manage campaigns and view shared character sheets.':'Organize your party, session notes, and next adventure.'}</PageTitle>{sharing&&!campaign&&<SharedCampaigns sheetInitiative={sheetInitiative} roll={roll} openCharacter={openCharacter} api={sharing} characters={characters} initialCharacterId={lastHost?'':shareCharacter} initialHost={lastHost} onOpen={next=>{setLastHost(next.campaign.id);setView(next);}}/>} {sharing&&!campaign&&<div className="l-section-head section-spaced"><h2>Private notebooks</h2><Button icon={Plus} onClick={()=>setCreating(true)}>New private notebook</Button></div>}{campaign?<><Button icon={ArrowLeft} onClick={()=>setSelected(null)}>All campaigns</Button><div className="campaign-layout section-spaced"><section className="l-panel"><Field label="Campaign name"><input value={campaign.name} onChange={e=>patch({name:e.target.value})}/></Field><Field label="Setting & adventure"><input value={campaign.setting||''} onChange={e=>patch({setting:e.target.value})} placeholder="Where does the adventure take place?"/></Field><Field label="Next session"><input type="datetime-local" value={campaign.nextSession||''} onChange={e=>patch({nextSession:e.target.value})}/></Field><Field label="Campaign journal"><textarea rows={15} value={campaign.notes||''} onChange={e=>patch({notes:e.target.value})} placeholder="Session recaps, NPCs, quests, locations, and your next steps…"/></Field><Button danger icon={Trash2} onClick={()=>setDeleting(true)}>Delete campaign</Button></section><section className="l-panel"><h2>Party roster</h2>{characters.filter(c=>c.campaignId===selected).map(c=><div className="roster-row" key={c.id}><Avatar char={c}/><button onClick={()=>openCharacter(c.id)}><strong>{c.name}</strong><small>Level {c.level} {c.className}</small></button><Button icon={X} aria-label={`Remove ${c.name} from campaign`} onClick={()=>updateCharacter({...c,campaignId:''})}/></div>)}<Field label="Add one of your characters"><select value="" onChange={e=>{const c=characters.find(c=>c.id===e.target.value);if(c)updateCharacter({...c,campaignId:selected});}}><option value="">Choose a character</option>{characters.filter(c=>c.campaignId!==selected).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></section></div></>:<div className="compendium-grid">{workspace.campaigns.map(c=><button className="compendium-card" key={c.id} onClick={()=>setSelected(c.id)}><span className="l-eyebrow">{characters.filter(ch=>ch.campaignId===c.id).length} CHARACTERS</span><h3>{c.name}</h3><p>{c.setting||'A world waiting to be explored'}</p>{c.nextSession&&<small>Next session: {new Date(c.nextSession).toLocaleString()}</small>}<ChevronRight size={18}/></button>)}</div>}{!sharing&&!workspace.campaigns.length&&<Empty icon={ScrollText} title="Start your next chapter" action={<Button primary onClick={()=>setCreating(true)}>Create a campaign</Button>}>Keep your characters and campaign notes together.</Empty>}{creating&&<Modal title={sharing?"New private notebook":"New campaign"} onClose={()=>setCreating(false)}><Field label="Campaign name"><input autoFocus value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&name.trim()){const c={id:id(),name:name.trim(),notes:''};update({...workspace,campaigns:[...workspace.campaigns,c]});setSelected(c.id);setCreating(false);setName('');}}}/></Field><Button primary disabled={!name.trim()} onClick={()=>{const c={id:id(),name:name.trim(),notes:''};update({...workspace,campaigns:[...workspace.campaigns,c]});setSelected(c.id);setCreating(false);setName('');}}>{sharing?"Create notebook":"Create campaign"}</Button></Modal>}{deleting&&<Modal title="Delete campaign notebook?" onClose={()=>setDeleting(false)}><p>The notebook will be removed. Your characters will be kept.</p><Button danger onClick={()=>{characters.filter(c=>c.campaignId===selected).forEach(c=>updateCharacter({...c,campaignId:''}));update({...workspace,campaigns:workspace.campaigns.filter(c=>c.id!==selected)});setSelected(null);setDeleting(false);}}>Delete campaign</Button></Modal>}</>;}

function Encounters({workspace,update,characters,roll,show}) {const [selected,setSelected]=useState(null),[query,setQuery]=useState(''),[name,setName]=useState(''),[deleting,setDeleting]=useState(false);const encounter=workspace.encounters.find(e=>e.id===selected);const patch=v=>update({...workspace,encounters:workspace.encounters.map(e=>e.id===selected?{...e,...v}:e)});const add=(name,hp,ac,dex,monsterIndex)=>patch({combatants:[...encounter.combatants,{id:id(),name,hp,max:hp,ac,dex,initiative:0,monsterIndex}],activeId:encounter.activeId||null});
  const [rolling,setRolling]=useState(false),[rollError,setRollError]=useState('');
  const activeRoll=useRef(null),latestWorkspace=useRef(workspace);
  latestWorkspace.current=workspace;
  useEffect(()=>{
    setRolling(false);setRollError('');
    return ()=>{activeRoll.current=null;};
  },[selected]);
  async function rollInitiative(){
    if(activeRoll.current||!encounter)return;
    const request={};activeRoll.current=request;setRolling(true);setRollError('');
    try{
      const totals=new Map();
      for(let i=0;i<encounter.combatants.length;i+=12){
        if(activeRoll.current!==request)return;
        await Promise.all(encounter.combatants.slice(i,i+12).map(async actor=>{
          const result=roll('1d20'+signed(modifier(actor.dex??10)),actor.name+' initiative',{inline:true,mode:'normal',waitForDice:true,readLanding:true});
          if(!result)throw Error('Could not roll initiative.');
          totals.set(actor.id,(await result.settled||result).total);
        }));
      }
      if(activeRoll.current!==request)return;
      const current=latestWorkspace.current;
      update({...current,encounters:current.encounters.map(row=>row.id===encounter.id?{
        ...row,activeId:null,round:1,combatants:row.combatants.map(actor=>totals.has(actor.id)
          ?{...actor,initiative:totals.get(actor.id)}:actor)
      }:row)});
    }catch(e){if(activeRoll.current===request)setRollError(e.message);}
    finally{if(activeRoll.current===request){activeRoll.current=null;setRolling(false);}}
  }
  const sorted=encounter?[...encounter.combatants].sort((a,b)=>b.initiative-a.initiative):[];const activeIndex=sorted.findIndex(c=>c.id===encounter?.activeId);return <><PageTitle eyebrow="MAKE EVERY TURN COUNT" title={encounter?encounter.name:'Encounter tracker'} actions={encounter&&<Button icon={ArrowLeft} onClick={()=>setSelected(null)}>All encounters</Button>}>Build encounters and track initiative, rounds, and hit points. Encounter HP is separate from character sheets.</PageTitle>{!encounter?<><form className="l-toolbar" onSubmit={e=>{e.preventDefault();if(!name.trim())return;const next={id:id(),name:name.trim(),round:1,combatants:[]};update({...workspace,encounters:[...workspace.encounters,next]});setSelected(next.id);setName('');}}><input aria-label="Encounter name" required value={name} onChange={e=>setName(e.target.value)} placeholder="Name your encounter…"/><button type="submit" className="l-button primary"><Plus size={17}/> New encounter</button></form><div className="compendium-grid section-spaced">{workspace.encounters.map(e=><button key={e.id} className="compendium-card" onClick={()=>setSelected(e.id)}><span className="l-eyebrow">{e.combatants.length} COMBATANTS</span><h3>{e.name}</h3><p>Round {e.round}</p><ChevronRight size={17}/></button>)}</div></>:<><div className="encounter-toolbar"><strong>ROUND {encounter.round}</strong><Button icon={Dices} disabled={!sorted.length||rolling} onClick={rollInitiative}>{rolling?'Rolling initiative…':'Roll initiative'}</Button><Button primary disabled={!sorted.length||rolling} onClick={()=>{const next=activeIndex<0?0:(activeIndex+1)%sorted.length;patch({activeId:sorted[next].id,round:encounter.round+(activeIndex>=0&&next===0?1:0)});}}>{activeIndex<0?'Start combat':'Next turn'}</Button><Button icon={RotateCcw} disabled={rolling} onClick={()=>patch({round:1,activeId:null})}>Reset turns</Button></div>{rollError&&<p role="alert">{rollError}</p>}<div className="encounter-layout"><section className="l-panel">{sorted.map(c=><div key={c.id} className={`combatant ${encounter.activeId===c.id?'active':''}`}><NumberField label="Initiative" disabled={rolling} min={-20} max={50} value={c.initiative} onChange={initiative=>patch({combatants:encounter.combatants.map(x=>x.id===c.id?{...x,initiative}:x)})}/><button className="combatant-name" onClick={()=>show(monsters.find(m=>m.index===c.monsterIndex)||{name:c.name,description:`AC ${c.ac} · Maximum HP ${c.max}`})}><strong>{c.name}</strong><span>AC {c.ac} · {c.hp<=0?'Defeated':`${c.hp} / ${c.max} HP`}</span></button><NumberField label="Current HP" max={c.max} value={c.hp} onChange={hp=>patch({combatants:encounter.combatants.map(x=>x.id===c.id?{...x,hp}:x)})}/><Button icon={X} aria-label={`Remove ${c.name}`} onClick={()=>patch({combatants:encounter.combatants.filter(x=>x.id!==c.id),activeId:encounter.activeId===c.id?null:encounter.activeId})}/></div>)}{!sorted.length&&<Empty icon={Swords} title="Assemble the encounter">Add party members and creatures to begin.</Empty>}</section><aside className="l-panel"><h3>Add combatants</h3><Field label="Party member"><select value="" onChange={e=>{const c=characters.find(c=>c.id===e.target.value);if(c)add(c.name,c.hp.current,c.ac,effectiveAbilities(c).dex);}}><option value="">Choose a character</option>{characters.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></Field><label className="l-search"><Search size={16}/><input placeholder="Search monsters…" aria-label="Search monsters" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="monster-results">{monsters.filter(m=>m.name.toLowerCase().includes(query.toLowerCase())).slice(0,20).map(m=><div key={m.index}><button onClick={()=>show(m)}><strong>{m.name}</strong><small>CR {m.challenge_rating} · {m.hit_points} HP</small></button><Button icon={Plus} aria-label={`Add ${m.name}`} onClick={()=>add(m.name,m.hit_points,m.armor_class?.[0]?.value||10,m.dexterity,m.index)}/></div>)}</div></aside></div><Field label="Encounter notes"><textarea rows={4} value={encounter.notes||''} onChange={e=>patch({notes:e.target.value})} placeholder="Terrain, objectives, tactics, and treasure…"/></Field><Button danger icon={Trash2} onClick={()=>setDeleting(true)}>Delete encounter</Button></>}{deleting&&<Modal title="Delete this encounter?" onClose={()=>setDeleting(false)}><p>This removes the encounter and its combat history.</p><Button danger onClick={()=>{update({...workspace,encounters:workspace.encounters.filter(e=>e.id!==selected)});setSelected(null);setDeleting(false);}}>Delete encounter</Button></Modal>}</>;}


export function demoStorage(){const c=syncProgression({...blankCharacter('Arden Ashwood'),id:'demo-arden',race:'Half-Elf',className:'Wizard',background:'Sage',level:3,hitDie:'d6',abilities:{str:8,dex:14,con:14,int:16,wis:12,cha:10},hp:{current:17,max:20,temp:0},ac:12,saveProf:{int:true,wis:true},skillProf:{Arcana:true,History:true,Investigation:true,Insight:true},spells:spellCatalog.filter(s=>['Fire Bolt','Mage Hand','Light','Magic Missile','Shield','Detect Magic','Misty Step','Scorching Ray'].includes(s.name)).map(s=>({...s,id:s.index,source:'Wizard',prepared:s.level>0})),notes:'A scholar chasing the origin of a mysterious sigil.'},3);const values=new Map([[c.id,c],['ledger-workspace',workspaceBlank()]]);return {async get(key){if(key==='char-index')return {value:JSON.stringify([...values.values()].filter(c=>c.id!=='ledger-workspace').map(c=>({id:c.id,name:c.name})))};const v=values.get(key.replace('char-detail:',''));return v?{value:JSON.stringify(v)}:null;},async set(key,value){if(key!=='char-index')values.set(key.replace('char-detail:',''),JSON.parse(value));return {value};},async delete(key){values.delete(key.replace('char-detail:',''));}};}
