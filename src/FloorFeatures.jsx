import React,{useEffect,useRef,useState} from 'react';
import {floorDepth,floorWidth,historyAfterChange,reconcileRoomHistory} from './lib/mapDrawing.mjs';
import {featureKinds,featureValues,validFeature,featureCommandStatus} from './lib/floorFeatures.mjs';

export {drawFloorFeatures} from './lib/floorFeatures.mjs';

const empty={kind:'terrain',label:'',x:0,y:0,width:5,depth:5,visible:true};
const fields={x:['left',0,floorWidth-1],y:['top',0,floorDepth-1],
  width:['width',1,floorWidth],depth:['depth',1,floorDepth]};
const button='l-button';

export default function FloorFeatures({api,campaignId,floorId,features,onSaved,position}){
  const [draft,setDraft]=useState(empty),[base,setBase]=useState(null);
  const [history,setHistory]=useState({undo:[],redo:[]});
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [pending,setPending]=useState(null);
  const lock=useRef(false),lastPosition=useRef(position);
  const latest=base&&features.find(feature=>feature.id===base.id);
  const stale=base&&base.revision!==latest?.revision;
  const available=reconcileRoomHistory(history,features);
  const canSave=validFeature(draft)&&!stale&&(!base||
    JSON.stringify(featureValues(base))!==JSON.stringify(featureValues(draft)));

  useEffect(()=>{
    if(lastPosition.current===position)return;
    lastPosition.current=position;
    if(position&&!lock.current&&!pending)
      setDraft(current=>({...current,x:position.x,y:position.y}));
  },[position,pending]);

  function reset(){
    setBase(null);setDraft(empty);setError('');
  }
  function edit(feature){
    setBase(feature);setDraft(featureValues(feature));setError('');
  }
  function finish(command,rows){
    const status=featureCommandStatus(rows,command);
    if(status==='confirmed'){
      const {action,id,revision,before,after}=command;
      setHistory(historyAfterChange(command.history,action,id,revision,revision+1,before,after));
      if(command.fromForm||base?.id===id)reset();
      setError('');setPending(null);
    }else if(status==='conflict'){
      setError('This feature changed on the floor. Review the latest version before editing again.');
      setPending(null);
    }
    return status;
  }
  async function run(command){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');setPending(command);
    let accepted=command.accepted,writeError='';
    try{
      if(!accepted){
        try{
          await api.prepareMap(campaignId,'floor_feature',command.id,floorId,{
            ...command.after,revision:command.revision,commandId:command.commandId
          });
          accepted=true;
        }catch(e){writeError=e.message||'The feature could not be saved.';}
      }
      let rows;
      try{rows=await onSaved();}
      catch{
        setPending({...command,accepted,canCancel:false});
        setError(accepted?'Feature saved. Reload to confirm the change.':
          'The change could not be confirmed. Retry to check the floor.');
        return;
      }
      if(finish(command,rows)==='unchanged'){
        setPending({...command,accepted,canCancel:!accepted});
        setError(writeError||'Reload the floor to confirm the change.');
      }
    }finally{lock.current=false;setBusy(false);}
  }
  function change(action,previous,value,fromForm=false){
    if(pending||lock.current)return;
    const after=featureValues(value);
    const revision=previous?.revision??-1;
    const before=previous?featureValues(previous):{...after,visible:false};
    void run({action,id:previous?.id||crypto.randomUUID(),revision,before,after,
      commandId:crypto.randomUUID(),history:available,fromForm});
  }
  function replay(action){
    const entry=available[action].at(-1);
    if(entry)change(action,features.find(feature=>feature.id===entry.id),action==='undo'?entry.before:entry.after);
  }
  return <section aria-label="Floor feature editor">
    <form onSubmit={e=>{e.preventDefault();if(canSave)change('edit',base,draft,true);}}>
      <fieldset disabled={busy||!!pending}><legend>{base?'Edit floor feature':'Add floor feature'}</legend>
        <p>Click the map to place the top-left corner, or enter its coordinates in feet.</p>
        <div className="l-toolbar">
          <label className="l-field">Feature kind<select aria-label="Feature kind" value={draft.kind}
            onChange={e=>setDraft({...draft,kind:e.target.value})}>
            {Object.entries(featureKinds).map(([kind,name])=><option key={kind} value={kind}>{name}</option>)}
          </select></label>
          <label className="l-field">Feature name<input required maxLength={100} value={draft.label}
            onChange={e=>setDraft({...draft,label:e.target.value})}/></label>
          {Object.entries(fields).map(([key,[label,min,max]])=><label className="l-field" key={key}>
            Feature {label} (ft)<input type="number" step="1" required min={min} max={max} value={draft[key]}
              onChange={e=>setDraft({...draft,[key]:e.target.value===''?'':Number(e.target.value)})}/>
          </label>)}
          <button className="l-button primary" disabled={!canSave}>{base?'Save feature':'Add feature'}</button>
          {base&&<button className={button} type="button" onClick={reset}>Cancel feature edit</button>}
        </div>
        {stale&&<p role="alert">{latest?.visible?'The saved feature changed.':'The saved feature was erased.'}{' '}
          {latest?.visible&&<button className={button} type="button" onClick={()=>edit(latest)}>Load latest feature</button>}
        </p>}
        {!validFeature(draft)&&draft.label.trim()&&<p role="status">Use whole feet and keep the footprint within the 200 x 150 ft floor.</p>}
      </fieldset>
    </form>
    <div className="l-toolbar">{['undo','redo'].map(action=><button className={button} type="button" key={action}
      disabled={busy||!!pending||!!base||!available[action].length} onClick={()=>replay(action)}>
      {action==='undo'?'Undo feature change':'Redo feature change'}</button>)}</div>
    <ul aria-label="Floor features">{features.filter(feature=>feature.visible).map(feature=><li key={feature.id}>
      <strong>{feature.label}</strong> · {featureKinds[feature.kind]} · {feature.width} x {feature.depth} ft at ({feature.x}, {feature.y}){' '}
      <button type="button" className={button} disabled={busy||!!pending} aria-label={'Edit '+feature.label}
        onClick={()=>edit(feature)}>Edit</button>{' '}
      <button type="button" className={button} disabled={busy||!!pending} aria-label={'Erase '+feature.label}
        onClick={()=>change('edit',feature,{...feature,visible:false})}>Erase</button>
    </li>)}</ul>
    {error&&<p role="alert">{error}</p>}
    {pending&&!busy&&<div className="l-toolbar">
      <button type="button" className={button} onClick={()=>run(pending)}>
        {pending.accepted?'Reload feature':'Retry feature change'}</button>
      {pending.canCancel&&<button type="button" className={button} onClick={()=>{setPending(null);setError('');}}>Cancel retry</button>}
    </div>}
  </section>;
}
