import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {drawFog} from './lib/playerMap.mjs';

const memberKey=member=>JSON.stringify([member.user_id,member.character_id]);
const fields=[['x','Left',200],['y','Top',150],['width','Width',200],['height','Depth',150]];

function FogEditor({api,campaignId,floorId,member}){
  const [record,setRecord]=useState(null),[reload,setReload]=useState(0);
  const [area,setArea]=useState({x:0,y:0,width:5,height:5}),[anchor,setAnchor]=useState(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const canvas=useRef(null),pending=useRef(null),lock=useRef(false);
  const {user_id,character_id}=member;
  useEffect(()=>{
    let active=true;
    setRecord(null);setError('');
    api.readFog(campaignId,floorId,{user_id,character_id}).then(row=>{
      if(!row)throw Error('Fog settings unavailable.');
      if(active)setRecord(row);
    }).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[api,campaignId,floorId,user_id,character_id,reload]);
  const valid=Object.values(area).every(n=>Number.isInteger(n)&&n>=0&&n%5===0)
    &&area.width>0&&area.height>0&&area.x+area.width<=200&&area.y+area.height<=150;
  useLayoutEffect(()=>{
    const ctx=canvas.current?.getContext('2d');
    if(!ctx||!record)return;
    ctx.save();ctx.scale(2,2);ctx.fillStyle='#e9dfc9';ctx.fillRect(0,0,200,150);
    drawFog(ctx,record.explored);
    if(valid){ctx.strokeStyle='#ff9e27';ctx.lineWidth=1;ctx.strokeRect(area.x,area.y,area.width,area.height);}
    ctx.restore();
  },[record,area,valid]);
  function choose(event){
    const bounds=event.currentTarget.getBoundingClientRect();
    const x=Math.min(39,Math.max(0,Math.floor((event.clientX-bounds.left)*40/bounds.width)))*5;
    const y=Math.min(29,Math.max(0,Math.floor((event.clientY-bounds.top)*30/bounds.height)))*5;
    if(!anchor){setAnchor({x,y});setArea({x,y,width:5,height:5});return;}
    setArea({x:Math.min(x,anchor.x),y:Math.min(y,anchor.y),width:Math.abs(x-anchor.x)+5,height:Math.abs(y-anchor.y)+5});setAnchor(null);
  }
  async function save(action){
    if(lock.current||!record)return;
    lock.current=true;setBusy(true);setError('');
    const rect=action==='enable'||action==='disable'?{x:null,y:null,width:null,height:null}:
      Object.fromEntries(Object.entries(area).map(([k,n])=>[k,n/5]));
    const signature=JSON.stringify([record.revision,action,rect]);
    if(pending.current?.signature!==signature)pending.current={id:crypto.randomUUID(),signature};
    try{
      await api.editFog(campaignId,floorId,member,record.revision,pending.current.id,action,rect);
      setAnchor(null);setReload(n=>n+1);
    }catch(e){setError(e.message||'Could not confirm fog change.');}
    finally{lock.current=false;setBusy(false);}
  }
  return <fieldset disabled={busy}><legend>Exploration mask</legend>
    {record&&<>
      <p>{record.enabled?'Fog is enabled.':'Fog is off.'} {record.explored.split('1').length-1} of 1,200 squares explored.</p>
      <button type="button" className="l-button" onClick={()=>save(record.enabled?'disable':'enable')}>{record.enabled?'Disable fog':'Enable fog'}</button>
      <p>Choose two corners on the preview or enter a rectangle in feet. Revealed squares are saved for this character.</p>
      <canvas ref={canvas} width="400" height="300" style={{width:'min(100%, 400px)',display:'block',cursor:'crosshair'}} role="img"
        aria-label="Exploration mask preview" onClick={choose}/>
      {anchor&&<p role="status">Choose the opposite corner.</p>}
      <div className="l-toolbar">{fields.map(([key,label,max])=><label className="l-field" key={key}>{label} (ft)
        <input type="number" step="5" min={key==='x'||key==='y'?0:5} max={max} value={area[key]}
          onChange={e=>{setAnchor(null);setArea({...area,[key]:e.target.value===''?'':Number(e.target.value)});}}/></label>)}</div>
      <button type="button" className="l-button" disabled={!valid} onClick={()=>save('reveal')}>Reveal rectangle</button>{' '}
      <button type="button" className="l-button" disabled={!valid} onClick={()=>save('conceal')}>Conceal rectangle</button>
    </>}
    {error&&<p role="alert">{error} <button type="button" className="l-button" onClick={()=>setReload(n=>n+1)}>Reload fog settings</button></p>}
  </fieldset>;
}

export default function MapFog({api,campaignId,floorId,roster=[]}){
  const [open,setOpen]=useState(false),[choice,setChoice]=useState('');
  const member=roster.find(row=>memberKey(row)===choice);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>Character fog of war</summary>
    {open&&<>{roster.length?<label className="l-field">Exploring character<select aria-label="Exploring character" value={member?choice:''} onChange={e=>setChoice(e.target.value)}>
      <option value="">Choose a character</option>
      {roster.map(row=><option key={memberKey(row)} value={memberKey(row)}>{row.sheet.name}</option>)}
    </select></label>:<p>No characters are shared with this campaign.</p>}
    {member&&<FogEditor key={choice} api={api} campaignId={campaignId} floorId={floorId} member={member}/>}</>}
  </details>;
}
