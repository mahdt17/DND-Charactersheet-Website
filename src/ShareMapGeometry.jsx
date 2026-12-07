import React,{useEffect,useRef,useState} from 'react';

const names={room:'Room',polygon:'Polygon',freehand:'Freehand stroke',terrain:'Terrain',obstacle:'Obstacle',object:'Object'};
function describe(shape){
  if(shape.points)return names[shape.kind]+' from ('+shape.points[0].join(', ')+')';
  return names[shape.kind]+' at ('+shape.x+', '+shape.y+')';
}

function GeometryControls({api,campaignId,floorId,rooms,sketches,features}){
  const [shares,setShares]=useState(null),[choice,setChoice]=useState('');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0);
  const lock=useRef(false);
  useEffect(()=>{
    let current=true;
    setShares(null);
    api.mapGeometryShares(campaignId,floorId).then(rows=>{
      if(!Array.isArray(rows))throw Error('Geometry sharing unavailable.');
      if(current)setShares(rows);
    }).catch(e=>{if(current)setError(e.message);});
    return ()=>{current=false;};
  },[api,campaignId,floorId,reload]);

  const options=new Map();
  function add(kind,shape){
    const key=kind+':'+shape.id;
    options.set(key,{key,kind,id:shape.id,shape,caption:describe(shape)});
  }
  for(const room of rooms||[])add('room',{...room,kind:'room'});
  for(const drawing of sketches||[])if(drawing.visible)add('sketch',drawing);
  for(const feature of features||[])if(feature.visible&&['terrain','obstacle','object'].includes(feature.kind))add('feature',feature);
  for(const record of shares||[]){
    const key=record.sourceKind+':'+record.sourceId;
    const option=options.get(key);
    if(option)option.record=record;
    else if(record.shared)options.set(key,{key,kind:record.sourceKind,id:record.sourceId,record,
      caption:describe(record.geometry)+' (private source unavailable)'});
  }
  const selected=options.get(choice);
  const shared=selected?.record?.shared;

  async function save(share){
    if(lock.current||!selected||!shares)return;
    lock.current=true;setBusy(true);setError('');
    try{
      await api.setMapGeometryShare(campaignId,floorId,selected.kind,selected.id,
        share?selected.shape.revision:null,selected.record?.lastCommand??null,crypto.randomUUID(),share);
    }catch(e){setError(e.message||'Could not save geometry sharing.');}
    finally{setShares(null);setReload(n=>n+1);lock.current=false;setBusy(false);}
  }

  return <fieldset><legend>Player geometry</legend>
    <p>Shared shapes appear on the published floor. Players see the last copy you shared until you refresh or withdraw it.</p>
    {shares&&options.size>0&&<div className="l-toolbar">
      <label className="l-field">Shape to share<select aria-label="Shape to share" value={selected?choice:''} disabled={busy}
        onChange={e=>{setChoice(e.target.value);setError('');}}>
        <option value="">Choose a shape</option>
        {[...options.values()].map(option=><option key={option.key} value={option.key}>
          {option.caption}{option.record?.shared?' · Shared':''}
        </option>)}
      </select></label>
      {selected?.shape&&<button type="button" className="l-button"
        disabled={busy||(shared&&selected.record.sourceRevision===selected.shape.revision)}
        onClick={()=>save(true)}>{shared?'Refresh shared shape':'Share shape'}</button>}
      {shared&&<button type="button" className="l-button" disabled={busy} onClick={()=>save(false)}>Withdraw shape</button>}
    </div>}
    {shares&&!options.size&&<p>No rooms, drawings, terrain, obstacles or objects are available to share.</p>}
    {!shares&&!error&&<p role="status">Loading shared geometry.</p>}
    {error&&<p role="alert">{error}</p>}
    <button type="button" className="l-button" disabled={busy} onClick={()=>{
      setShares(null);setError('');setReload(n=>n+1);
    }}>Reload shared geometry</button>
  </fieldset>;
}

export default function ShareMapGeometry(props){
  return <GeometryControls key={[props.api.userId,props.campaignId,props.floorId].join('/')} {...props}/>;
}
