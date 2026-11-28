import React,{useLayoutEffect,useRef,useState} from 'react';
import {calibrationScale,fitImageScale,prepareMapImage,previewPixel} from './lib/mapImage.mjs';

const blankPoints=()=>[{x:'',y:''},{x:'',y:''}];
const rounded=value=>Number(value.toPrecision(5)).toString();
const asNumber=value=>value===''?'':Number(value);

// A selection belongs to the exact floor revision that the user saw.
export default function MapImageEditor(props){
  const {campaignId,floorId,image}=props;
  const key=JSON.stringify([campaignId,floorId,image?.revision??0,image?.path??null,image?.commandId??null]);
  return <ImageEditor key={key} {...props}/>;
}

function ImageEditor({api,campaignId,floorId,image,savedUrl,onSaved}){
  const [draft,setDraft]=useState(null),[preparing,setPreparing]=useState(false);
  const [calibrate,setCalibrate]=useState(false),[points,setPoints]=useState(blankPoints);
  const [feet,setFeet]=useState(''),[nextPoint,setNextPoint]=useState(0);
  const [dimensions,setDimensions]=useState(null),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[awaitingRefresh,setAwaitingRefresh]=useState(false);
  const upload=useRef(0),localUrl=useRef(''),active=useRef(false),locked=useRef(false),pending=useRef(null);
  useLayoutEffect(()=>{
    active.current=true;
    return ()=>{
      active.current=false;
      upload.current++;
      if(localUrl.current)URL.revokeObjectURL(localUrl.current);
    };
  },[]);

  function clearImport(){
    upload.current++;
    if(localUrl.current)URL.revokeObjectURL(localUrl.current);
    localUrl.current='';
    setDraft(null);setPreparing(false);setCalibrate(false);setPoints(blankPoints());
    setNextPoint(0);setFeet('');setError('');
  }

  async function selectFile(event){
    const file=event.target.files?.[0];
    event.target.value='';
    if(!file||locked.current)return;
    clearImport();setPreparing(true);
    const token=upload.current;
    try{
      const prepared=await prepareMapImage(file);
      if(token!==upload.current)return;
      localUrl.current=URL.createObjectURL(prepared.blob);
      setDraft({...prepared,url:localUrl.current,name:file.name});
    }catch(e){if(token===upload.current)setError(e.message);}
    finally{if(token===upload.current)setPreparing(false);}
  }

  const url=draft?.url||(image?.path?savedUrl:'');
  const size=draft||(dimensions?.url===url?dimensions:null);
  const scale=size&&(calibrate?calibrationScale(points[0],points[1],feet,size.width,size.height)
    :(draft?fitImageScale(size.width,size.height):image?.scale));
  function placePoint(event){
    if(!calibrate||busy||preparing||!size)return;
    const point=previewPixel(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect(),size.width,size.height);
    setPoints(current=>current.map((p,i)=>i===nextPoint?point:p));
    setNextPoint(1-nextPoint);
  }
  function editCoordinate(index,axis,value){
    setPoints(current=>current.map((p,i)=>i===index?{...p,[axis]:asNumber(value)}:p));
  }

  async function save(remove=false){
    if(locked.current||preparing||(!remove&&!scale))return;
    const hash=remove?null:(draft?.hash??image.path.split('/').pop().replace(/\.webp$/,''));
    const targetScale=remove?null:scale;
    const signature=JSON.stringify([hash,targetScale]);
    if(pending.current?.signature!==signature)
      pending.current={signature,commandId:crypto.randomUUID()};
    locked.current=true;setBusy(true);setError('');
    let accepted=false;
    try{
      await api.saveMapImage(campaignId,floorId,{hash,blob:remove?null:(draft?.blob??null),
        scale:targetScale,revision:image?.revision??0,commandId:pending.current.commandId});
      accepted=true;
      if(active.current)setAwaitingRefresh(true);
      // The floor can remain open after the user switches drawing tools.
      await onSaved();
    }catch(e){
      if(active.current)setError(e.message);
      // A lost response can hide a committed command. Reconcile before the next attempt.
      if(!accepted){try{await onSaved();}catch{/* Keep the original mutation error. */}}
    }finally{locked.current=false;if(active.current)setBusy(false);}
  }
  async function refresh(){
    if(locked.current)return;
    locked.current=true;setBusy(true);setError('');
    try{await onSaved();}
    catch(e){if(active.current)setError(e.message);}
    finally{locked.current=false;if(active.current)setBusy(false);}
  }

  return <fieldset disabled={busy}><legend>Map image</legend>
    <label className="l-field">Import map image
      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectFile} disabled={awaitingRefresh}/>
    </label>
    <p>Choose a PNG, JPEG, or WebP up to 16 MiB. The image starts at the top-left corner of the floor.</p>
    {preparing&&<p role="status">Preparing image…</p>}
    {(preparing||draft)&&!awaitingRefresh&&<button className="l-button" type="button" onClick={clearImport}>Cancel import</button>}
    {url&&!preparing&&<div>
      <div style={{position:'relative',width:'fit-content',maxWidth:'100%',lineHeight:0}}>
        <img src={url} alt="Map image calibration preview" draggable="false" onClick={placePoint}
          onLoad={e=>setDimensions({url,width:e.currentTarget.naturalWidth,height:e.currentTarget.naturalHeight})}
          onError={()=>setError('The map image preview could not be loaded.')}
          style={{display:'block',maxWidth:'100%',maxHeight:'40vh',width:'auto',height:'auto',cursor:calibrate?'crosshair':undefined}}/>
        {calibrate&&size&&points.map(({x,y},i)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<=size.width&&y<=size.height&&
          <span key={i} aria-hidden="true" style={{position:'absolute',left:(100*x/size.width)+'%',top:(100*y/size.height)+'%',
            pointerEvents:'none',transform:'translate(-50%, -50%)',border:'2px solid white',borderRadius:'50%',
            color:'white',background:'#233142',font:'bold 12px/18px sans-serif',width:18,textAlign:'center',
            boxShadow:'0 0 0 1px #233142'}}>{i?'B':'A'}</span>)}
      </div>
      {size&&<><p>{draft&&<>{draft.name} · </>}{size.width} × {size.height} px
        {scale&&<> · <output aria-label="Map image scale">{rounded(scale)} ft/px</output>
          {' · '}{rounded(size.width*scale)} × {rounded(size.height*scale)} ft on the floor</>}</p>
        <label><input type="checkbox" checked={calibrate} onChange={e=>setCalibrate(e.target.checked)} disabled={awaitingRefresh}/> Calibrate image</label>
        {calibrate&&<fieldset disabled={awaitingRefresh}><legend>Two-point calibration</legend>
          <p>Click point {nextPoint?'B':'A'} on the preview or enter both pixel coordinates. Enter the distance between them in feet.</p>
          <div className="l-toolbar">{points.map((p,i)=>['x','y'].map(axis=><label className="l-field" key={i+axis}>
            Point {i?'B':'A'} {axis.toUpperCase()} (px)<input type="number" min="0" max={axis==='x'?size.width:size.height}
              step="1" value={p[axis]} onChange={e=>editCoordinate(i,axis,e.target.value)}/></label>))}
            <label className="l-field">Known distance (ft)<input type="number" min="0" step="any" value={feet}
              onChange={e=>setFeet(asNumber(e.target.value))}/></label>
          </div>
          {feet!==''&&!scale&&<p role="status">Use two distinct points within the image and a positive distance of at most 1,000 feet per pixel.</p>}
        </fieldset>}
      </>}
    </div>}
    <div className="l-toolbar">
      <button className="l-button primary" type="button" disabled={awaitingRefresh||preparing||!scale||(!draft&&!calibrate)}
        onClick={()=>save()}>Save map image</button>
      {image?.path&&<button className="l-button" type="button" disabled={awaitingRefresh||preparing} onClick={()=>save(true)}>Remove map image</button>}
      {awaitingRefresh&&<button className="l-button" type="button" onClick={refresh}>Refresh map image</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </fieldset>;
}
