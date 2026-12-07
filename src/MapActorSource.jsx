import React,{useMemo,useState} from 'react';
import monsters from './data/monsters.json';
import {monsterSources,sheetSources,sourceMatches} from './lib/mapActorSource.mjs';

const compendium=monsterSources(monsters);
const monsterNames=new Map(compendium.map(entry=>[entry.ref,entry.name]));

export default function MapActorSource({sourceRef,characters,onPick,onDetach}) {
  const [open,setOpen]=useState(false),[catalog,setCatalog]=useState('monster'),[query,setQuery]=useState('');
  const sheets=useMemo(()=>sheetSources(characters),[characters]);
  const hasSheet=sourceRef?.startsWith('sheet:');
  const sourceName=hasSheet?sheets.find(entry=>entry.ref===sourceRef)?.name:monsterNames.get(sourceRef);
  const matches=open?sourceMatches(catalog==='monster'?compendium:sheets,query):[];
  return <div>
    {sourceRef&&<p>{hasSheet?'Saved DM sheet':'Monster template'} · {sourceName||'Source unavailable'}{' '}
      <button type="button" className="l-button" onClick={onDetach}>Detach source</button></p>}
    <button type="button" className="l-button" aria-expanded={open} onClick={()=>setOpen(!open)}>
      {open?'Close actor sources':sourceRef?'Change actor source':'Choose actor source'}
    </button>
    {open&&<div className="l-toolbar">
      <label className="l-field">Source catalog<select aria-label="Source catalog" value={catalog} onChange={e=>{setCatalog(e.target.value);setQuery('');}}>
        <option value="monster">Compendium monsters</option><option value="sheet">My saved characters</option>
      </select></label>
      <label className="l-field">Search actor sources<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label className="l-field">Actor source<select aria-label="Actor source" value="" onChange={e=>{
        const option=matches.find(entry=>entry.ref===e.target.value);
        if(option){onPick(option);setOpen(false);setQuery('');}
      }}>
        <option value="">{matches.length?'Select a source':'No matching sources'}</option>
        {matches.map(option=><option key={option.ref} value={option.ref}>{option.name} · {option.detail}</option>)}
      </select></label>
    </div>}
  </div>;
}
