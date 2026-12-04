import React,{useLayoutEffect,useMemo,useRef,useState} from 'react';
import {floorWidth,floorDepth,historyAfterChange,reconcileRoomHistory} from './lib/mapDrawing.mjs';
import {sketchBounds,transformSketch} from './lib/sketchBounds.mjs';

export default function EditMapSketch({api,campaignId,floorId,sketches,onSaved,onPreview,busy=false}){
  const [base,setBase]=useState(null),[bounds,setBounds]=useState(null);
  const [history,setHistory]=useState({undo:[],redo:[]});
  const [working,setWorking]=useState(false),[error,setError]=useState('');
  const lock=useRef(false),pending=useRef(null),mounted=useRef(false);
  const current=base&&sketches.find(row=>row.id===base.id);
  const stale=Boolean(base&&(!current?.visible||current.revision!==base.revision));
  const next=useMemo(()=>base&&bounds&&transformSketch(base,bounds),[base,bounds]);
  const changed=Boolean(next&&JSON.stringify(next)!==JSON.stringify(base.points));
  useLayoutEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;};
  },[]);
  useLayoutEffect(()=>{
    onPreview?.(changed&&!stale?{kind:base.kind,points:next}:null);
    return ()=>onPreview?.(null);
  },[changed,stale,base,next,onPreview]);

  useLayoutEffect(()=>{
    const request=pending.current;
    const row=request&&sketches.find(s=>s.id===request.id);
    const confirmed=Boolean(row?.visible&&row.revision===request.revision+1
      &&row.lastCommand===request.commandId&&JSON.stringify(row.points)===JSON.stringify(request.after));
    if(confirmed){
      pending.current=null;
      setBase(row);setBounds(sketchBounds(row.points));setError('');
    }else if(request&&(!row||row.revision>request.revision)){
      pending.current=null;
      setError('This drawing changed. Review its saved geometry before editing.');
    }
    setHistory(h=>{
      const recorded=confirmed?historyAfterChange(h,request.action,request.id,request.revision,
        row.revision,request.before,request.after):h;
      return reconcileRoomHistory(recorded,sketches);
    });
  },[sketches]);

  function select(row){
    setBase(row||null);setBounds(row?sketchBounds(row.points):null);setError('');
  }
  async function commit(action,row,after){
    if(lock.current||busy||!row?.visible||!after)return;
    const signature=JSON.stringify([row.id,row.revision,after,action]);
    if(pending.current?.signature!==signature)
      pending.current={signature,action,id:row.id,revision:row.revision,before:row.points,after,commandId:crypto.randomUUID()};
    const request=pending.current;
    lock.current=true;setWorking(true);setError('');
    let failure='';
    try{
      await api.prepareMap(campaignId,'edit_sketch',row.id,floorId,
        {revision:request.revision,points:after,commandId:request.commandId});
    }catch(e){failure=e.message;}
    // A lost response may follow a successful write. Reconcile the command receipt.
    try{await onSaved();}catch(e){failure=failure||e.message;}
    lock.current=false;
    if(mounted.current){
      setWorking(false);
      if(failure&&pending.current===request)setError(failure);
    }
  }
  function replay(action){
    const entry=history[action].at(-1);
    const row=sketches.find(s=>s.id===entry?.id&&s.visible&&s.revision===entry.revision);
    if(row)void commit(action,row,action==='undo'?entry.before:entry.after);
  }
  if(!base&&!sketches.some(s=>s.visible))return <p>Save a drawing on this floor to move or resize it.</p>;
  return <fieldset disabled={busy||working}><legend>Edit saved drawing</legend>
    <label className="l-field">Saved drawing
      <select aria-label="Saved drawing" value={base?.id||''} onChange={e=>select(sketches.find(s=>s.id===e.target.value&&s.visible))}>
        <option value="">Choose a drawing</option>
        {sketches.filter(s=>s.visible).map((s,i)=><option key={s.id} value={s.id}>
          {i+1}. {s.kind==='polygon'?'Polygon':'Stroke'} at ({s.points[0].join(', ')})
        </option>)}
      </select>
    </label>
    {base&&<><div className="l-toolbar">{[
      ['x','Left',floorWidth],['y','Top',floorDepth],['width','Width',floorWidth],['depth','Depth',floorDepth]
    ].map(([field,label,max])=><label className="l-field" key={field}>{label} (ft)
      <input type="number" step={1} min={0} max={max} value={bounds[field]} disabled={stale}
        onChange={e=>{const value=e.target.value;setBounds(b=>({...b,[field]:value===''?'':Number(value)}));}}/>
    </label>)}</div>
      {stale?<p role="status">The saved drawing changed. <button type="button" className="l-button"
        onClick={()=>select(current?.visible?current:null)}>Review saved drawing</button></p>
        :!next&&<p role="status">Keep the drawing within the floor. Each vertex must stay distinct from the next. Horizontal and vertical lines keep their zero-span dimension.</p>}
      <button type="button" className="l-button primary" disabled={stale||!changed}
        onClick={()=>commit('edit',base,next)}>Save drawing edit</button>
    </>}
    <div className="l-toolbar">{['undo','redo'].map(action=>
      <button type="button" key={action} className="l-button" disabled={!history[action].length}
        onClick={()=>replay(action)}>{action==='undo'?'Undo':'Redo'} drawing edit</button>)}</div>
    {error&&<p role="alert">{error}</p>}
  </fieldset>;
}
