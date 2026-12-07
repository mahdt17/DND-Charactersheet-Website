import React,{useEffect,useRef,useState} from 'react';

function LightForm({api,campaignId,floorId,actorId}){
  const [draft,setDraft]=useState(null),[reload,setReload]=useState(0);
  const [error,setError]=useState(''),[saved,setSaved]=useState(false),[busy,setBusy]=useState(false);
  const pending=useRef(null),lock=useRef(false);
  useEffect(()=>{
    let active=true;
    setDraft(null);setError('');
    api.actorLight(campaignId,floorId,actorId).then(value=>{
      if(!value)throw Error('Light source unavailable.');
      if(active)setDraft(value);
    }).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[api,campaignId,floorId,actorId,reload]);
  function change(key,value){
    setDraft(current=>({...current,[key]:value}));setError('');setSaved(false);
  }
  async function save(event){
    event.preventDefault();
    if(lock.current)return;
    lock.current=true;setBusy(true);setSaved(false);setError('');
    const signature=JSON.stringify(draft);
    if(pending.current?.signature!==signature)pending.current={id:crypto.randomUUID(),signature};
    try{
      await api.setActorLight(campaignId,floorId,actorId,pending.current.id,draft);
      pending.current=null;setDraft({...draft,revision:draft.revision+1});setSaved(true);
    }catch(e){setError(e.message||'Could not confirm the light source change.');}
    finally{lock.current=false;setBusy(false);}
  }
  return <form onSubmit={save}><fieldset disabled={busy}><legend>Light source settings</legend>
    {draft&&<>
      <label><input type="checkbox" checked={draft.enabled} onChange={e=>change('enabled',e.target.checked)}/> Emit light</label>
      <p>Measure both radii from this token. Light is dim between the bright radius and the outer radius.</p>
      {[['bright','Bright radius (ft)'],['outer','Outer radius (ft)']].map(([key,label])=>
        <label className="l-field" key={key}>{label}<input type="number" required step="1" max="1000"
          min={key==='bright'?0:Math.max(draft.bright||0,draft.enabled?1:0)} value={draft[key]}
          onChange={e=>change(key,e.target.value===''?'':Number(e.target.value))}/></label>)}
      <button className="l-button" type="submit">Save light source</button>
    </>}
    {saved&&<p role="status">Light source saved.</p>}
    {error&&<p role="alert">{error} <button type="button" className="l-button"
      onClick={()=>{pending.current=null;setReload(n=>n+1);}}>Reload light source</button></p>}
  </fieldset></form>;
}

export default function MapLightSource(props){
  const [open,setOpen]=useState(false);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>Carried light source</summary>
    {open&&<LightForm {...props}/>}</details>;
}
