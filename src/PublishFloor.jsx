import React,{useEffect,useRef,useState} from 'react';
import {watchRoster} from './lib/sharedCampaigns';

function Publication({api,campaignId,floorId}){
  const [record,setRecord]=useState(null),[draft,setDraft]=useState(null);
  const [pending,setPending]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const latest=useRef(null),commandRef=useRef(null),lock=useRef(false);
  function receive(row){
    if(!row){latest.current=null;setRecord(null);setError('The floor publication is unavailable.');return;}
    if(latest.current&&row.revision<latest.current.revision)return;
    latest.current=row;setRecord(row);
    const command=commandRef.current;
    if(!command){setError('');return;}
    if(row.lastCommand===command.id&&row.revision===command.revision+1){
      commandRef.current=null;setPending(null);setDraft(null);setError('');
    }else if(row.revision>command.revision){
      commandRef.current=null;setPending(null);setError('The floor publication changed. Review its current status.');
    }
  }
  useEffect(()=>watchRoster(api,campaignId,receive,()=>{
    setRecord(null);setError('The floor publication could not be loaded.');
  },()=>api.mapPublication(campaignId,floorId)),[api,campaignId,floorId,retry]);

  async function write(command){
    if(lock.current)return;
    commandRef.current=command;setPending(command);lock.current=true;setBusy(true);setError('');
    let accepted=command.accepted,failure='';
    try{
      if(!accepted){
        try{
          await api.setMapPublication(campaignId,floorId,command.revision,command.id,command.published,command.label);
          accepted=true;
        }catch(e){failure=e.message||'The publication change could not be saved.';}
      }
      let canCancel=false;
      try{
        const row=await api.mapPublication(campaignId,floorId);
        receive(row);canCancel=!!row&&row.revision===command.revision&&!accepted;
      }catch{/* A retry reuses the same command and expected revision. */}
      if(commandRef.current===command){
        const next={...command,accepted,canCancel};
        commandRef.current=next;setPending(next);
        setError(failure||'Reload the floor publication to confirm the change.');
      }
    }finally{lock.current=false;setBusy(false);}
  }
  function save(published){
    if(!record||pending||busy)return;
    const label=(published?(draft?.label??record.label):record.label).trim();
    void write({published,label,id:crypto.randomUUID(),revision:record.revision});
  }
  const label=draft?.label??record?.label??'';
  const stale=draft&&draft.revision!==record?.revision;
  function refresh(){setError('');setRetry(n=>n+1);}
  return <fieldset><legend>Player map access</legend>
    {record?<>
      <p role="status">{record.published?'Published to campaign players as '+record.label+'.':'This floor is private.'}</p>
      <p>Players see this label, their own or controlled actors, public tokens within their character’s sight, and shapes you share.</p>
      <div className="l-toolbar">
        <label className="l-field">Player map label<input value={label} maxLength={100} disabled={busy||!!pending}
          onChange={e=>setDraft({label:e.target.value,revision:draft?.revision??record.revision})}/></label>
        <button type="button" className="l-button" disabled={busy||!!pending||stale||!label.trim()||(record.published&&label.trim()===record.label)}
          onClick={()=>save(true)}>{record.published?'Update published label':'Publish floor'}</button>
        {record.published&&<button type="button" className="l-button" disabled={busy||!!pending} onClick={()=>save(false)}>Unpublish floor</button>}
      </div>
      {stale&&<p role="alert">The published settings changed while you were editing.{' '}
        <button type="button" className="l-button" onClick={()=>{setDraft(null);setError('');}}>Load current label</button></p>}
    </>:!error&&<p role="status">Loading floor publication.</p>}
    {error&&<p role="alert">{error}</p>}
    {pending&&!busy?<div className="l-toolbar">
      <button type="button" className="l-button" onClick={()=>write(pending)}>{pending.accepted?'Reload publication':'Retry publication change'}</button>
      {pending.canCancel&&<button type="button" className="l-button" onClick={()=>{commandRef.current=null;setPending(null);setError('');}}>Cancel publication retry</button>}
    </div>:!record&&<button type="button" className="l-button" onClick={refresh}>Reload floor publication</button>}
  </fieldset>;
}

export default function PublishFloor(props){
  return <Publication key={JSON.stringify([props.api.userId,props.campaignId,props.floorId])} {...props}/>;
}
