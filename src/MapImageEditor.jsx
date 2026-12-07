import React,{useLayoutEffect,useRef,useState} from 'react';
import {calibrationScale,fitImageScale,imageDraftStatus,prepareMapImage,previewPixel} from './lib/mapImage.mjs';

const blankPoints=()=>[{x:'',y:''},{x:'',y:''}];
const rounded=value=>Number(value.toPrecision(5)).toString();
const asNumber=value=>value===''?'':Number(value);

export default function MapImageEditor(props){
  return <ImageEditor key={JSON.stringify([props.campaignId,props.floorId])} {...props}/>;
}

function ImageEditor({api,campaignId,floorId,image:incoming,savedUrl,savedBlob,onSaved}){
  const [lastImage,setLastImage]=useState(incoming);
  const incomingRevision=incoming?.revision??0,lastRevision=lastImage?.revision??0;
  if(incomingRevision>lastRevision)setLastImage(incoming);
  const image=incomingRevision>=lastRevision?incoming:lastImage;
  const savedPreview=image?.path===incoming?.path?savedUrl:'';
  const [draft,setDraft]=useState(null),[preparing,setPreparing]=useState(false);
  const [baseRevision,setBaseRevision]=useState(null);
  const [calibrate,setCalibrate]=useState(false),[points,setPoints]=useState(blankPoints);
  const [feet,setFeet]=useState(''),[nextPoint,setNextPoint]=useState(0);
  const [dimensions,setDimensions]=useState(null),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[awaitingRefresh,setAwaitingRefresh]=useState(false);
  const upload=useRef(0),localUrl=useRef(''),active=useRef(false),locked=useRef(false),pending=useRef(null);
  const revision=image?.revision??0;
  const status=imageDraftStatus(baseRevision,image,pending.current?.commandId);
  const conflict=status==='conflict',stale=status==='stale';
  const blocked=conflict||stale||awaitingRefresh;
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
    setNextPoint(0);setFeet('');setError('');setBaseRevision(null);setAwaitingRefresh(false);
    pending.current=null;
  }

  useLayoutEffect(()=>{
    if(status==='confirmed')clearImport();
  },[status]);

  async function selectFile(event){
    const file=event.target.files?.[0];
    event.target.value='';
    if(!file||locked.current||blocked)return;
    clearImport();setBaseRevision(revision);setPreparing(true);
    const token=upload.current;
    try{
      const prepared=await prepareMapImage(file);
      if(token!==upload.current)return;
      localUrl.current=URL.createObjectURL(prepared.blob);
      setDraft({...prepared,url:localUrl.current,name:file.name,source:'import'});
    }catch(e){if(token===upload.current){setBaseRevision(null);setError(e.message);}}
    finally{if(token===upload.current)setPreparing(false);}
  }

  const url=draft?.url||(image?.path?savedPreview:'');
  const size=draft||(dimensions?.url===url?dimensions:null);
  const scale=size&&(calibrate?calibrationScale(points[0],points[1],feet,size.width,size.height)
    :((draft?draft.scale:image?.scale)??fitImageScale(size.width,size.height)));

  function changeCalibration(checked){
    pending.current=null;
    if(!checked&&draft?.source==='saved'){clearImport();return;}
    if(checked&&!draft){
      // Keep the original bytes when another tab replaces or removes this floor's image.
      const preview=URL.createObjectURL(savedBlob);
      localUrl.current=preview;
      setDraft({source:'saved',url:preview,path:image.path,hash:image.path.split('/').pop().replace(/\.webp$/,''),
        blob:savedBlob,scale:image.scale,width:size.width,height:size.height});
      setBaseRevision(revision);
    }
    setCalibrate(checked);
  }

  function reapply(){
    pending.current=null;setBaseRevision(revision);setAwaitingRefresh(false);setError('');
    if(!draft&&!preparing&&!image?.path)clearImport();
  }

  function placePoint(event){
    if(!calibrate||busy||blocked||preparing||!size)return;
    pending.current=null;
    const point=previewPixel(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect(),size.width,size.height);
    setPoints(current=>current.map((p,i)=>i===nextPoint?point:p));
    setNextPoint(1-nextPoint);
  }
  function editCoordinate(index,axis,value){
    pending.current=null;
    setPoints(current=>current.map((p,i)=>i===index?{...p,[axis]:asNumber(value)}:p));
  }

  async function save(remove=false){
    if(locked.current||blocked||preparing||(!remove&&!scale))return;
    const hash=remove?null:(draft?.hash??image.path.split('/').pop().replace(/\.webp$/,''));
    const targetScale=remove?null:scale;
    const expectedRevision=baseRevision??revision;
    const signature=JSON.stringify([hash,targetScale,expectedRevision]);
    if(pending.current?.signature!==signature)
      pending.current={signature,commandId:crypto.randomUUID()};
    const command=pending.current;
    setBaseRevision(expectedRevision);
    locked.current=true;setBusy(true);setError('');
    let accepted=false;
    try{
      const keepStoredBytes=draft?.source==='saved'&&draft.path===image?.path;
      await api.saveMapImage(campaignId,floorId,{hash,blob:remove||keepStoredBytes?null:(draft?.blob??null),
        scale:targetScale,revision:expectedRevision,commandId:command.commandId});
      accepted=true;
      if(active.current&&pending.current===command)setAwaitingRefresh(true);
      // The floor can remain open after the user switches drawing tools.
      await onSaved();
    }catch(e){
      if(active.current&&pending.current===command)setError(e.message);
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
      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectFile} disabled={blocked}/>
    </label>
    <p>Choose a PNG, JPEG, or WebP up to 16 MiB. The image starts at the top-left corner of the floor.</p>
    {preparing&&<p role="status">Preparing image…</p>}
    {conflict&&<section aria-label="Map image conflict">
      <p role="alert">The saved map image changed while you were editing. Review the latest version before saving your changes.</p>
      {image?.path?<><p>Saved version {revision}{image.scale!=null?' at '+rounded(image.scale)+' ft/px':''}.</p>
        {savedPreview&&<img src={savedPreview} alt="Latest saved map image" style={{maxWidth:'100%',maxHeight:'24vh'}}/>}</>
        :<p>The saved image was removed in version {revision}.</p>}
      {draft&&<p>Reapplying keeps your selected image and measurements. Save to update the floor.</p>}
      <div className="l-toolbar"><button type="button" className="l-button" onClick={clearImport}>Discard my changes</button>
        <button type="button" className="l-button" onClick={reapply}>Reapply my changes</button></div>
    </section>}
    {(preparing||draft?.source==='import')&&!blocked&&<button className="l-button" type="button" onClick={clearImport}>Cancel import</button>}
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
      {size&&<><p>{draft?.name&&<>{draft.name} · </>}{size.width} × {size.height} px
        {scale&&<> · <output aria-label="Map image scale">{rounded(scale)} ft/px</output>
          {' · '}{rounded(size.width*scale)} × {rounded(size.height*scale)} ft on the floor</>}</p>
        <label><input type="checkbox" checked={calibrate} onChange={e=>changeCalibration(e.target.checked)} disabled={blocked||(!draft&&!savedBlob)}/> Calibrate image</label>
        {calibrate&&<fieldset disabled={blocked}><legend>Two-point calibration</legend>
          <p>Click point {nextPoint?'B':'A'} on the preview or enter both pixel coordinates. Enter the distance between them in feet.</p>
          <div className="l-toolbar">{points.map((p,i)=>['x','y'].map(axis=><label className="l-field" key={i+axis}>
            Point {i?'B':'A'} {axis.toUpperCase()} (px)<input type="number" min="0" max={axis==='x'?size.width:size.height}
              step="1" value={p[axis]} onChange={e=>editCoordinate(i,axis,e.target.value)}/></label>))}
            <label className="l-field">Known distance (ft)<input type="number" min="0" step="any" value={feet}
              onChange={e=>{pending.current=null;setFeet(asNumber(e.target.value));}}/></label>
          </div>
          {feet!==''&&!scale&&<p role="status">Use two distinct points within the image and a positive distance of at most 1,000 feet per pixel.</p>}
        </fieldset>}
      </>}
    </div>}
    <div className="l-toolbar">
      <button className="l-button primary" type="button" disabled={blocked||preparing||!scale||(!draft&&!calibrate)}
        onClick={()=>save()}>Save map image</button>
      {image?.path&&<button className="l-button" type="button" disabled={blocked||preparing} onClick={()=>save(true)}>Remove map image</button>}
      {(stale||(awaitingRefresh&&!conflict))&&<button className="l-button" type="button" onClick={refresh}>Refresh map image</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </fieldset>;
}
