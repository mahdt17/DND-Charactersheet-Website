import React,{useEffect,useRef,useState} from 'react';
import {actorKinds,validActor,actorParents} from './lib/mapActors.mjs';
import MapActorSource from './MapActorSource';
import MapActorSight from './MapActorSight';
import MapLightSource from './MapLightSource';
import {applyActorSource,sourcedActorValues} from './lib/mapActorSource.mjs';
import {floorWidth,floorDepth} from './lib/mapDrawing.mjs';

export {drawMapActors} from './lib/mapActors.mjs';

const emptyActor={kind:'npc',name:'',x:0,y:0,dismissed:false,hp:null,maxHp:null,
  ownerId:null,sheetId:null,controllerId:null,parentId:null,sourceRef:null};
const field='l-field',button='l-button';
const asNumber=value=>value===''?'':Number(value);

function SheetHP({api,campaignId,ownerId,sheetId}){
  const [hp,setHp]=useState(null),[reload,setReload]=useState(0);
  useEffect(()=>{
    let active=true;
    setHp(null);
    api.sheet(campaignId,{user_id:ownerId,character_id:sheetId}).then(row=>{
      if(active)setHp(row?.data?.hp??{});
    }).catch(()=>{if(active)setHp({});});
    return ()=>{active=false;};
  },[api,campaignId,ownerId,sheetId,reload]);
  return <div className="l-toolbar">
    <output aria-label="Linked sheet HP">{hp===null?'Loading sheet HP…':
      hp.current!=null&&hp.max!=null?`Sheet HP ${hp.current} / ${hp.max}`:'Sheet HP unavailable.'}</output>
    <button type="button" className={button} onClick={()=>setReload(n=>n+1)}>Refresh sheet HP</button>
  </div>;
}

export default function MapActors({api,campaignId,floorId,position,actors=[],roster=[],characters=[],encounterId,onSaved,passages,floors,onArrive}){
  const [draft,setDraft]=useState(emptyActor),[base,setBase]=useState(null),[scope,setScope]=useState(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[pending,setPending]=useState(null);
  const lock=useRef(false),lastPosition=useRef(position);
  const latest=base&&actors.find(a=>a.id===base.id);
  const stale=base&&latest?.revision!==base.revision;
  const activeScope=!scope||scope===encounterId;
  const memberIndex=roster.findIndex(r=>r.user_id===draft.ownerId&&r.character_id===draft.sheetId);
  const isDmSheet=draft.sourceRef?.startsWith('sheet:');
  const dmSheetHp=isDmSheet?characters.find(character=>'sheet:'+character.id===draft.sourceRef)?.hp:null;
  const parents=actorParents(actors,base?.id,scope);
  const controllers=new Map([[api.userId,'Dungeon Master']]);
  for(const member of roster){
    if(!controllers.has(member.user_id))controllers.set(member.user_id,member.sheet.name+"'s player");
  }
  const canSave=activeScope&&!stale&&validActor(draft)&&(!draft.sheetId||memberIndex>=0)&&
    (!draft.controllerId||controllers.has(draft.controllerId))&&(!draft.parentId||base?.parentId===draft.parentId||parents.some(p=>p.id===draft.parentId));

  useEffect(()=>{
    if(lastPosition.current===position)return;
    lastPosition.current=position;
    if(position&&!lock.current&&!pending)setDraft(current=>({...current,x:position.x,y:position.y}));
  },[position,pending]);

  function reset(){
    setBase(null);setScope(null);setDraft(emptyActor);setError('');
  }
  function select(actor,copy){
    setError('');setScope(actor.encounterId||null);setBase(copy?null:actor);
    const values=sourcedActorValues(actor);
    setDraft(copy?{...values,name:values.name.slice(0,93)+' (copy)',dismissed:false}:values);
  }
  function link(index){
    const member=index===''?null:roster[Number(index)];
    if(!member){setDraft({...draft,ownerId:null,sheetId:null});return;}
    setDraft({...draft,ownerId:member.user_id,sheetId:member.character_id,sourceRef:null,
      hp:null,maxHp:null,name:draft.name||member.sheet.name,kind:!base&&!draft.name&&draft.kind==='npc'?'pc':draft.kind});
  }
  async function write(command){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');setPending(command);
    let accepted=command.accepted,failure='';
    try{
      if(command.passage){
        try{
          const destination=await api.traversePassage(campaignId,floorId,command.id,command.passage,command.revision,command.commandId);
          setPending(null);onArrive(destination);
        }catch(e){
          setPending({...command,canCancel:true});setError(e.message||'Could not confirm passage travel.');
          await onSaved().catch(()=>{});
        }
        return;
      }
      if(!accepted){
        try{
          await api.saveMapActor(campaignId,floorId,command.scope,command.id,command.revision,command.commandId,command.value);
          accepted=true;
        }catch(e){failure=e.message||'Could not save the actor.';}
      }
      let rows;
      try{rows=await onSaved();}
      catch{
        setPending({...command,accepted,canCancel:false});
        setError(accepted?'Actor saved. Reload to confirm the change.':'The actor change could not be confirmed. Retry to check the floor.');
        return;
      }
      const saved=rows.find(a=>a.id===command.id);
      if(saved?.lastCommand===command.commandId&&saved.revision===command.revision+1){
        if(command.fromForm||command.id===base?.id)reset();
        setPending(null);
      }else if((saved?.revision??-1)!==command.revision){
        setPending(null);setError('This actor changed. Review its latest placement before editing again.');
      }else{
        setPending({...command,accepted,canCancel:!accepted});setError(failure||'Reload the floor to confirm the actor change.');
      }
    }finally{lock.current=false;setBusy(false);}
  }
  function save(previous,next,targetScope,fromForm=false){
    if(pending||lock.current)return;
    void write({id:previous?.id||crypto.randomUUID(),revision:previous?.revision??-1,scope:targetScope||null,
      commandId:crypto.randomUUID(),value:sourcedActorValues(next),fromForm});
  }
  const locked=!!pending||busy;
  return <section aria-label="Map actors">
    <form onSubmit={e=>{e.preventDefault();if(canSave)save(base,draft,scope,true);}}>
      <fieldset disabled={locked}><legend>{base?'Edit actor':'Place actor'}</legend>
        <p>Click the floor to place the token, or enter its coordinates in feet.</p>
        <MapActorSource sourceRef={draft.sourceRef} characters={characters}
          onPick={option=>setDraft(current=>applyActorSource(current,option))}
          onDetach={()=>setDraft(current=>({...current,sourceRef:null}))}/>
        <div className="l-toolbar">
          <label className={field}>Actor scope<select aria-label="Actor scope" disabled={!!base} value={!scope?'permanent':activeScope?'encounter':'ended'}
            onChange={e=>setScope(e.target.value==='encounter'?encounterId:null)}>
            <option value="permanent">Permanent</option>
            {encounterId&&<option value="encounter">Active encounter</option>}
            {!activeScope&&<option value="ended">Previous encounter</option>}
          </select></label>
          <label className={field}>Actor kind<select aria-label="Actor kind" value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value})}>
            {Object.entries(actorKinds).map(([value,name])=><option key={value} value={value}>{name}</option>)}
          </select></label>
          <label className={field}>Linked character<select aria-label="Linked character" value={draft.ownerId?String(memberIndex):''} onChange={e=>link(e.target.value)}>
            <option value="">Independent actor</option>
            {draft.ownerId&&memberIndex<0&&<option value="-1" disabled>Character no longer on roster</option>}
            {roster.map((r,i)=><option key={JSON.stringify([r.user_id,r.character_id])} value={String(i)}>{r.sheet.name}</option>)}
          </select></label>
          <label className={field}>Actor name<input required maxLength={100} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
          {[['x',floorWidth],['y',floorDepth]].map(([axis,limit])=><label className={field} key={axis}>Actor {axis.toUpperCase()} (ft)
            <input required type="number" min={0} max={limit} step={1} value={draft[axis]}
              onChange={e=>setDraft({...draft,[axis]:asNumber(e.target.value)})}/>
          </label>)}
          <label className={field}>Controller<select aria-label="Controller" value={draft.controllerId||''} onChange={e=>setDraft({...draft,controllerId:e.target.value||null})}>
            <option value="">Unassigned</option>{Array.from(controllers,([id,name])=><option key={id} value={id}>{name}</option>)}
            {draft.controllerId&&!controllers.has(draft.controllerId)&&<option value={draft.controllerId} disabled>Former controller</option>}
          </select></label>
          <label className={field}>Parent actor<select aria-label="Parent actor" value={draft.parentId||''} onChange={e=>setDraft({...draft,parentId:e.target.value||null})}>
            <option value="">None</option>{parents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
            {draft.parentId&&!parents.some(p=>p.id===draft.parentId)&&<option value={draft.parentId} disabled>Linked parent outside this view</option>}
          </select></label>
        </div>
        {isDmSheet?<output aria-label="Saved DM sheet HP">{dmSheetHp?.current!=null&&dmSheetHp.max!=null?
          `Sheet HP ${dmSheetHp.current} / ${dmSheetHp.max}`:'Sheet HP unavailable.'}</output>:
          draft.ownerId&&draft.sheetId?<SheetHP key={JSON.stringify([draft.ownerId,draft.sheetId])} api={api} campaignId={campaignId} ownerId={draft.ownerId} sheetId={draft.sheetId}/>:
          <div className="l-toolbar">{[['hp','Current actor HP',0],['maxHp','Maximum actor HP',1]].map(([key,label,min])=><label key={key} className={field}>
            {label}<input type="number" min={min} max={99999} step={1} value={draft[key]??''}
              onChange={e=>setDraft({...draft,[key]:asNumber(e.target.value)})}/>
          </label>)}</div>}
        {stale&&<p role="alert">This actor changed or left the floor.{' '}
          {latest&&<button className={button} type="button" onClick={()=>select(latest,false)}>Load latest actor</button>}</p>}
        <div className="l-toolbar"><button className="l-button primary" disabled={!canSave}>{base?'Save actor':'Place actor'}</button>
          <button type="button" className={button} onClick={reset}>Clear actor form</button></div>
      </fieldset>
    </form>
    {latest&&!locked&&<MapActorSight key={latest.id} api={api} campaignId={campaignId} floorId={floorId} actor={latest}/>}
    {latest&&!locked&&<MapLightSource key={'light-'+latest.id} api={api} campaignId={campaignId} floorId={floorId} actorId={latest.id}/>}
    {base&&!base.dismissed&&passages.length>0&&<fieldset disabled={locked||stale||!activeScope}><legend>Passage travel</legend>
      <p>Save the token at the entrance coordinates to use a passage. Linked creatures travel separately.</p>
      {passages.map(p=>{
        const forward=p.fromFloor===floorId;
        if(!forward&&p.kind==='pit')return null;
        const target=floors.find(f=>f.id===(forward?p.toFloor:p.fromFloor));
        if(!target)return null;
        const x=forward?p.fromX:p.toX,y=forward?p.fromY:p.toY;
        const ready=base.x===x&&base.y===y&&JSON.stringify(draft)===JSON.stringify(sourcedActorValues(base));
        return <button key={p.id} className={button} type="button" disabled={!ready} onClick={()=>write({
          passage:p.id,id:base.id,revision:base.revision,commandId:crypto.randomUUID()
        })}>Take {p.kind} at ({x}, {y}) to {target.name} ({target.elevation} ft)</button>;
      })}
    </fieldset>}
    <ul aria-label="Actors on floor">{actors.map(a=><li key={a.id}>
      <strong>{a.name}</strong> · {actorKinds[a.kind]} · {a.encounterId?'Active encounter':'Permanent'} · ({a.x}, {a.y})
      {a.dismissed?' · Dismissed':''}{a.sourceRef?.startsWith('sheet:')?' · Saved DM sheet':a.ownerId?' · Linked sheet':a.hp!=null?` · HP ${a.hp} / ${a.maxHp}`:''}{' '}
      <button className={button} type="button" disabled={locked} aria-label={'Edit '+a.name} onClick={()=>select(a,false)}>Edit</button>{' '}
      <button className={button} type="button" disabled={locked} aria-label={'Duplicate '+a.name} onClick={()=>select(a,true)}>Duplicate</button>{' '}
      <button className={button} type="button" disabled={locked} aria-label={(a.dismissed?'Restore ':'Dismiss ')+a.name}
        onClick={()=>save(a,{...a,dismissed:!a.dismissed},a.encounterId)}>{a.dismissed?'Restore':'Dismiss'}</button>
    </li>)}</ul>
    {error&&<p role="alert">{error}</p>}
    {pending&&!busy&&<div className="l-toolbar">
      <button className={button} type="button" onClick={()=>write(pending)}>{pending.passage?'Retry passage travel':pending.accepted?'Reload actors':'Retry actor change'}</button>
      {pending.canCancel&&<button className={button} type="button" onClick={()=>{setPending(null);setError('');}}>Cancel retry</button>}
    </div>}
  </section>;
}
