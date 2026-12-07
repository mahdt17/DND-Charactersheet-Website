import React,{useEffect,useRef,useState} from 'react';

function SightForm({api,campaignId,floorId,actor}){
  const [draft,setDraft]=useState(null),[retry,setRetry]=useState(0);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const pending=useRef(null),lock=useRef(false);
  useEffect(()=>{
    let active=true;
    setDraft(null);setError('');
    api.actorSight(campaignId,floorId,actor.id).then(row=>{
      if(!row)throw Error('Actor sight unavailable.');
      if(active)setDraft(row.revision===0?{...row,light:'floor'}:row);
    }).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[api,campaignId,floorId,actor.id,retry]);
  function change(key,value){
    setDraft(current=>({...current,[key]:value}));setError('');setMessage('');
  }
  async function save(e){
    e.preventDefault();
    if(lock.current)return;
    lock.current=true;setBusy(true);setMessage('');setError('');
    const signature=JSON.stringify(draft);
    if(pending.current?.signature!==signature)pending.current={id:crypto.randomUUID(),signature};
    try{
      await api.saveActorSight(campaignId,floorId,actor.id,pending.current.id,draft);
      pending.current=null;setDraft({...draft,name:draft.name.trim(),revision:draft.revision+1});setMessage('Sight settings saved.');
    }catch(e){setError(e.message||'Could not confirm sight settings.');}
    finally{lock.current=false;setBusy(false);}
  }
  return <form onSubmit={save}><fieldset disabled={busy}><legend>Token visibility</legend>
    {draft&&<>
      <p>A public name lets other characters see this token when it is in sight. Walls and closed doors block sight.</p>
      <label className="l-field">Public token name<input maxLength={100} value={draft.name}
        onChange={e=>change('name',e.target.value)} placeholder="Private"/></label>
      <label className="l-field">Light at token<select aria-label="Light at token" value={draft.light} onChange={e=>change('light',e.target.value)}>
        <option value="floor">Use floor lighting</option>
        <option value="bright">Bright light</option><option value="dim">Dim light</option><option value="dark">Ordinary darkness</option>
      </select></label>
      {actor.ownerId&&<><p>Set this character’s viewing distance for the scene. Zero disables sight of other tokens.</p>
        <label className="l-field">Sight range (ft)<input type="number" required min="0" max="1000" value={draft.sight}
          onChange={e=>change('sight',e.target.value===''?'':Number(e.target.value))}/></label>
        <label className="l-field">Darkvision range (ft)<input type="number" required min="0" max={draft.sight||0} value={draft.darkvision}
          onChange={e=>change('darkvision',e.target.value===''?'':Number(e.target.value))}/></label></>}
      <button className="l-button" type="submit">Save sight settings</button>
    </>}
    {error&&<p role="alert">{error}</p>}
    {message&&<p role="status">{message}</p>}
    {error&&<button className="l-button" type="button" onClick={()=>{pending.current=null;setRetry(n=>n+1);}}>Reload sight settings</button>}
  </fieldset></form>;
}

export default function MapActorSight(props){
  const [open,setOpen]=useState(false);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>Player sight and visibility</summary>
    {open&&<SightForm {...props}/>}</details>;
}
