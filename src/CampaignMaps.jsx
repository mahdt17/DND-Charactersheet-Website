import React,{useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import Dialog from './Dialog';
import MapImageEditor from './MapImageEditor';
import FloorFeatures,{drawFloorFeatures} from './FloorFeatures';
import ManageCampaignMap from './ManageCampaignMap';
import PublishFloor from './PublishFloor';
import MapFog from './MapFog';
import ShareMapGeometry from './ShareMapGeometry';
import ShapeControls from './ShapeControls';
import EditMapSketch from './EditMapSketch';
import MapActors,{drawMapActors} from './MapActors';
import {useEncounter} from './LiveCombat';
import {isShapeTool,shapeSketch,shapePreview,placeShapePoint} from './lib/mapShapes.mjs';
import {drawMapGrid,snapMapPoint} from './lib/mapGrid.mjs';
import {fitImageScale} from './lib/mapImage.mjs';
import {drawingPoint,floorWidth as width,floorDepth as depth,validBarrier,validRoom,roomBounds,roomHistoryAfterEdit,reconcileRoomHistory,
  appendSketchPoint,validSketch,sketchPointLimit,historyAfterChange} from './lib/mapDrawing.mjs';

const passageNames={stairs:'Stairs',ladder:'Ladder',pit:'Pit'};
const emptyRoom={x:0,y:0,width:20,depth:20};
const emptyBarrier={x1:0,y1:0,x2:0,y2:0};
const layerNames={image:'Map image',terrain:'Terrain',rooms:'Rooms',drawings:'Drawings',barriers:'Walls and doors',
  obstacle:'Obstacles',object:'Objects',passages:'Passages',note:'DM notes',actors:'Actors'};
function drawSketch(ctx,{kind,points},preview=false){
  if(!points.length)return;
  ctx.save();ctx.lineWidth=.7;ctx.lineJoin='round';ctx.lineCap='round';
  if(preview)ctx.setLineDash([1.5,1]);
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(const point of points.slice(1))ctx.lineTo(...point);
  if(kind==='polygon'&&points.length>=3){
    ctx.closePath();ctx.globalAlpha=.14;ctx.fill('evenodd');ctx.globalAlpha=1;
  }
  ctx.stroke();
  if(preview){const [x,y]=points.at(-1);ctx.fillRect(x-.6,y-.6,1.2,1.2);}
  ctx.restore();
}
function SketchControls({kind,points,setPoints,busy,save}){
  const [x,setX]=useState(0),[y,setY]=useState(0);
  const label=kind==='polygon'?'polygon':'stroke';
  const validPoint=Number.isInteger(x)&&x>=0&&x<=width&&Number.isInteger(y)&&y>=0&&y<=depth;
  return <fieldset disabled={busy}><legend>{kind==='polygon'?'Polygon outline':'Freehand stroke'}</legend>
    <p>{kind==='polygon'?'Click the corners in order. Saving closes the outline.':'Drag to sketch a stroke. Drag again to replace the preview.'}</p>
    <div className="l-toolbar">{[[x,setX,'X',width],[y,setY,'Y',depth]].map(([value,setValue,axis,limit])=>
      <label key={axis} className="l-field">Point {axis} (ft)<input type="number" min={0} max={limit} value={value}
        onChange={e=>setValue(e.target.value===''?'':Number(e.target.value))}/></label>)}
      <button type="button" className="l-button" disabled={!validPoint||points.length>=sketchPointLimit}
        onClick={()=>setPoints(p=>appendSketchPoint(p,[x,y],false))}>Add point</button>
      <output aria-label="Drawing point count">{points.length} / {sketchPointLimit}</output>
      <button type="button" className="l-button" disabled={!points.length} onClick={()=>setPoints(p=>p.slice(0,-1))}>Remove last point</button>
      <button type="button" className="l-button" disabled={!points.length} onClick={()=>setPoints([])}>Clear preview</button>
      <button type="button" className="l-button primary" disabled={!validSketch(kind,points)} onClick={save}>Save {label}</button>
    </div></fieldset>;
}
function drawBarrier(ctx,barrier,preview=false){
  ctx.save();
  ctx.lineWidth=barrier.kind==='wall'?1.2:.8;
  if(preview){ctx.globalAlpha=.6;ctx.setLineDash([1,1]);}
  else if(barrier.open)ctx.setLineDash([1,2]);
  ctx.beginPath();ctx.moveTo(barrier.x1,barrier.y1);ctx.lineTo(barrier.x2,barrier.y2);ctx.stroke();
  if(barrier.kind==='door'){
    for(const [x,y] of [[barrier.x1,barrier.y1],[barrier.x2,barrier.y2]])ctx.fillRect(x-.75,y-.75,1.5,1.5);
  }
  ctx.restore();
}
function draw(canvas,{rooms,view,corner,ruler,passages,floorId,barriers,draft,roomPreview,sketches,sketchPreview,backdrop,scale,features,actors}){
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const colors=getComputedStyle(canvas);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save();
  ctx.scale(canvas.width/width,canvas.height/depth);
  const shown=layer=>!view.hiddenLayers.includes(layer);
  if(backdrop&&shown('image')){
    const feetPerPixel=scale??fitImageScale(backdrop.naturalWidth,backdrop.naturalHeight);
    ctx.drawImage(backdrop,0,0,backdrop.naturalWidth*feetPerPixel,backdrop.naturalHeight*feetPerPixel);
  }
  if(shown('terrain'))drawFloorFeatures(ctx,features.filter(f=>f.kind==='terrain'),colors.color);
  if(view.grid){
    ctx.save();ctx.strokeStyle=colors.color;ctx.globalAlpha=.15;ctx.lineWidth=.2;
    drawMapGrid(ctx,view.gridType,width,depth);ctx.restore();
  }
  if(shown('rooms'))for(const room of rooms){
    ctx.fillStyle=colors.color;ctx.globalAlpha=.17;ctx.fillRect(room.x,room.y,room.width,room.depth);
    ctx.globalAlpha=1;ctx.lineWidth=.5;ctx.strokeStyle=colors.color;ctx.strokeRect(room.x,room.y,room.width,room.depth);
  }
  ctx.fillStyle=colors.color;ctx.strokeStyle=colors.color;
  if(shown('drawings'))for(const sketch of sketches)if(sketch.visible)drawSketch(ctx,sketch);
  if(sketchPreview)drawSketch(ctx,sketchPreview,true);
  if(roomPreview&&validRoom(roomPreview)){
    ctx.save();ctx.lineWidth=.8;ctx.setLineDash([2,1]);
    ctx.strokeRect(roomPreview.x,roomPreview.y,roomPreview.width,roomPreview.depth);ctx.restore();
  }
  if(shown('barriers'))for(const barrier of barriers)drawBarrier(ctx,barrier);
  if(draft&&validBarrier(draft))drawBarrier(ctx,draft,true);
  ctx.font='3px sans-serif';ctx.textBaseline='middle';
  if(shown('passages'))for(const p of passages){
    const from=p.fromFloor===floorId,x=from?p.fromX:p.toX,y=from?p.fromY:p.toY;
    ctx.beginPath();ctx.arc(x,y,1.4,0,Math.PI*2);ctx.fill();
    ctx.fillText(passageNames[p.kind],x+2,y);
  }
  for(const kind of ['obstacle','object','note'])if(shown(kind))
    drawFloorFeatures(ctx,features.filter(f=>f.kind===kind),colors.color);
  if(shown('actors'))drawMapActors(ctx,actors,colors.color);
  if(corner){ctx.fillStyle=colors.color;ctx.beginPath();ctx.arc(corner.x,corner.y,1.2,0,Math.PI*2);ctx.fill();}
  if(ruler){
    const {from,to}=ruler;
    ctx.strokeStyle=colors.color;ctx.lineWidth=.7;ctx.setLineDash([2,1]);
    ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();ctx.setLineDash([]);
    for(const point of [from,to]){ctx.beginPath();ctx.arc(point.x,point.y,1.3,0,Math.PI*2);ctx.fillStyle=colors.color;ctx.fill();}
  }
  ctx.restore();
}
const defaultView={sceneId:'',floorId:'',grid:true,gridType:'square',hiddenLayers:[],snap:false,zoom:1};
function useFloorBackdrop(api,path){
  const [loaded,setLoaded]=useState(null),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    setLoaded(null);
    if(!path)return;
    let active=true,url;
    async function load(){
      const blob=await api.loadMapImage(path);
      if(!active)return;
      url=URL.createObjectURL(blob);
      const node=new Image();node.src=url;
      await node.decode();
      if(active)setLoaded({path,node,url,blob});
    }
    load().catch(()=>{if(active)setLoaded({path,error:'The map image could not be loaded.'});});
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[api,path,attempt]);
  return {backdrop:path&&loaded?.path===path?loaded:null,reload:()=>{setLoaded(null);setAttempt(n=>n+1);}};
}
function readView(key){
  try{
    const saved=JSON.parse(localStorage.getItem(key))||{};
    return {
      sceneId:typeof saved.sceneId==='string'?saved.sceneId:'',
      floorId:typeof saved.floorId==='string'?saved.floorId:'',
      grid:saved.grid!==false,snap:saved.snap===true,
      gridType:saved.gridType==='hex'?'hex':'square',
      hiddenLayers:Array.isArray(saved.hiddenLayers)?Object.keys(layerNames).filter(key=>saved.hiddenLayers.includes(key)):[],
      zoom:[1,1.5,2,3].includes(saved.zoom)?saved.zoom:1
    };
  }catch{return defaultView;}
}
const noActors=[];
function FloorEditor({api,campaignId,id,floors,view,updateView,encounterId,roster,characters}){
  const otherFloors=floors.filter(f=>f.id!==id);
  const [passages,setPassages]=useState([]);
  const [passage,setPassage]=useState(()=>({kind:'stairs',toFloor:otherFloors[0]?.id||'',fromX:0,fromY:0,toX:0,toY:0}));
  const {grid,snap,zoom}=view;
  const [rooms,setRooms]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [room,setRoom]=useState(emptyRoom),[corner,setCorner]=useState(null),[retry,setRetry]=useState(0);
  const [editing,setEditing]=useState(null);
  const [history,setHistory]=useState({undo:[],redo:[]});
  const [sketchHistory,setSketchHistory]=useState({undo:[],redo:[]});
  const [sketches,setSketches]=useState([]),[points,setPoints]=useState([]);
  const [corridorWidth,setCorridorWidth]=useState(10);
  const [editPreview,setEditPreview]=useState(null);
  const [floorImage,setFloorImage]=useState(null);
  const [shareGeometry,setShareGeometry]=useState(false);
  const [features,setFeatures]=useState([]),[featurePosition,setFeaturePosition]=useState(null);
  const [actorPosition,setActorPosition]=useState(null),[actorSnapshot,setActorSnapshot]=useState(null);
  const actorRead=useRef(0);
  const refreshActors=useCallback(async()=>{
    const attempt=++actorRead.current;
    try{
      const rows=await api.mapActors(campaignId,id,encounterId);
      if(attempt===actorRead.current)setActorSnapshot({encounterId,rows});
      return rows;
    }catch(e){
      if(attempt===actorRead.current)setActorSnapshot(previous=>({encounterId,error:e.message,
        rows:previous?.encounterId===encounterId?previous.rows:undefined}));
      throw e;
    }
  },[api,campaignId,id,encounterId]);
  useEffect(()=>{
    if(encounterId!==undefined)void refreshActors().catch(()=>{});
    return ()=>{actorRead.current++;};
  },[refreshActors,encounterId,retry]);
  const actorView=actorSnapshot?.encounterId===encounterId?actorSnapshot:null;
  const actors=actorView?.rows||noActors;
  function applyFeatures(rows){
    // Removed features retain their revision, so a delayed read cannot restore one.
    setFeatures(current=>{
      const byId=new Map(current.map(f=>[f.id,f]));
      for(const f of rows)if((byId.get(f.id)?.revision??-1)<=f.revision)byId.set(f.id,f);
      return [...byId.values()];
    });
  }
  const {backdrop,reload:reloadBackdrop}=useFloorBackdrop(api,floorImage?.path);
  const gesture=useRef(null);
  const unconfirmedSketches=useRef(new Map());
  const [refreshing,setRefreshing]=useState(false);
  function resetRoom(){setEditing(null);setRoom(emptyRoom);setCorner(null);}
  function editRoom(r){
    setPoints([]);
    setEditing(r);setRoom(roomBounds(r));
    setTool('room');setCorner(null);setError('');
  }
  const [tool,setTool]=useState('room');
  const [barriers,setBarriers]=useState([]),[segment,setSegment]=useState(emptyBarrier);
  const drawingBarrier=tool==='wall'||tool==='door';
  const drawingSketch=tool==='freehand'||tool==='polygon';
  const [ruler,setRuler]=useState({from:{x:0,y:0},to:{x:0,y:0}});
  const viewport=useRef(null),viewCenter=useRef(null);
  const canvas=useRef(null),pending=useRef(null),lock=useRef(false),sequence=useRef(0);
  function recordSketch(change){
    setSketchHistory(h=>historyAfterChange(h,change.action,change.id,change.revision,change.revision+1,!change.visible,change.visible));
  }
  function applyImage(floor){
    const image=floor.image||null;
    setFloorImage(current=>(current?.revision??0)>(image?.revision??0)?current:image);
  }
  function applyFloor(floor){
    applyImage(floor);
    applyFeatures(floor.features||[]);
    for(const [key,change] of unconfirmedSketches.current){
      const saved=floor.sketches?.find(s=>s.id===change.id);
      if(saved&&(change.draft||saved.lastCommand===key)){
        if(saved.revision===change.revision+1)recordSketch(change);
        if(change.draft)setPoints(current=>current===change.draft?[]:current);
        if(pending.current?.signature===change.signature)pending.current=null;
      }
    }
    unconfirmedSketches.current.clear();
    setRooms(floor.rooms);setPassages(floor.passages||[]);setBarriers(floor.barriers||[]);
    setSketches(floor.sketches||[]);
    setHistory(h=>reconcileRoomHistory(h,floor.rooms));
    setSketchHistory(h=>reconcileRoomHistory(h,floor.sketches||[]));
  }
  useEffect(()=>{
    let active=true;
    const request=++sequence.current;
    api.mapFloor(campaignId,id).then(floor=>{if(active&&request===sequence.current){if(!floor)throw Error('Floor unavailable');applyFloor(floor);setError('');}}).catch(e=>{if(active&&request===sequence.current)setError(e.message);}).finally(()=>{if(active)setRefreshing(false);});
    return ()=>{active=false;};
  },[api,campaignId,id,retry]);
  useEffect(()=>{
    if(canvas.current)draw(canvas.current,{rooms:rooms||[],view,corner,ruler:tool==='measure'?ruler:null,passages,floorId:id,
      barriers,draft:drawingBarrier?{...segment,kind:tool}:null,roomPreview:editing?room:null,sketches,
      sketchPreview:tool==='editDrawing'?editPreview:drawingSketch?{kind:tool,points}:shapePreview(tool,points,corridorWidth),backdrop:backdrop?.node,scale:floorImage?.scale,features,actors});
  },[rooms,view,corner,tool,ruler,passages,id,barriers,drawingBarrier,segment,editing,room,sketches,drawingSketch,points,backdrop,floorImage,features,corridorWidth,actors,editPreview]);
  useLayoutEffect(()=>{
    const view=viewport.current,center=viewCenter.current;
    if(!view||!center)return;
    view.scrollLeft=center.x*view.scrollWidth-view.clientWidth/2;
    view.scrollTop=center.y*view.scrollHeight-view.clientHeight/2;
    viewCenter.current=null;
  },[zoom]);
  function changeZoom(next){
    const view=viewport.current;
    if(view)viewCenter.current={x:(view.scrollLeft+view.clientWidth/2)/view.scrollWidth,y:(view.scrollTop+view.clientHeight/2)/view.scrollHeight};
    updateView({zoom:next});
  }
  function mapPoint(event){
    const bounds=event.currentTarget.getBoundingClientRect();
    if(!snap)return drawingPoint(event.clientX,event.clientY,bounds,false);
    return snapMapPoint({x:(event.clientX-bounds.left)*width/bounds.width,y:(event.clientY-bounds.top)*depth/bounds.height},
      view.gridType,width,depth);
  }
  function point(event){
    if(lock.current||tool==='image'||tool==='editDrawing')return;
    const {x,y}=mapPoint(event);
    if(tool==='actors'){setActorPosition({x,y});return;}
    if(tool==='features'){setFeaturePosition({x,y});return;}
    if(isShapeTool(tool)){setPoints(p=>placeShapePoint(p,[x,y]));return;}
    if(tool==='freehand')return;
    if(tool==='polygon'){setPoints(p=>appendSketchPoint(p,[x,y],false));return;}
    if(editing){setRoom(r=>({...r,x,y}));return;}
    if(tool==='passage'){setPassage(current=>({...current,fromX:x,fromY:y}));return;}
    if(!corner){
      setCorner({x,y});
      if(drawingBarrier)setSegment({x1:x,y1:y,x2:x,y2:y});
      if(tool==='measure')setRuler({from:{x,y},to:{x,y}});
      return;
    }
    if(tool==='measure'){setRuler({from:corner,to:{x,y}});setCorner(null);return;}
    if(drawingBarrier){setSegment({x1:corner.x,y1:corner.y,x2:x,y2:y});setCorner(null);return;}
    setRoom({x:Math.min(x,corner.x),y:Math.min(y,corner.y),width:Math.abs(x-corner.x),depth:Math.abs(y-corner.y)});setCorner(null);
  }
  function stroke(event){
    if(tool!=='freehand'||lock.current)return;
    const {x,y}=mapPoint(event);
    if(event.type==='pointerdown'){
      if(!event.isPrimary||event.button!==0||gesture.current)return;
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current={id:event.pointerId,previous:points,x,y,moved:false};setPoints([[x,y]]);return;
    }
    if(gesture.current?.id!==event.pointerId)return;
    if(x!==gesture.current.x||y!==gesture.current.y)gesture.current.moved=true;
    if(event.type==='pointercancel'||event.type==='lostpointercapture'||(event.type==='pointerup'&&!gesture.current.moved)){
      setPoints(gesture.current.previous);gesture.current=null;return;
    }
    setPoints(p=>appendSketchPoint(p,[x,y],true));
    if(event.type==='pointerup')gesture.current=null;
  }
  function replaySketch(action){
    const entry=sketchHistory[action].at(-1);
    if(entry)void change('sketch_state',entry,{revision:entry.revision,visible:action==='undo'?entry.before:entry.after},action);
  }
  function replayRoomEdit(action){
    const entry=history[action].at(-1);
    const current=rooms.find(r=>r.id===entry.id&&r.revision===entry.revision);
    if(!current)return;
    const bounds=action==='undo'?entry.before:entry.after;
    void change('edit_room',current,{...bounds,revision:entry.revision},action);
  }
  async function change(kind,existing,value,action='edit'){
    if(lock.current)return;
    const payload=kind==='room'?Object.fromEntries(Object.entries(room).map(([k,v])=>[k,Number(v)])):(value||{});
    const signature=JSON.stringify([kind,existing?.id,payload]);
    if(pending.current?.signature!==signature)pending.current={signature,id:existing?.id||crypto.randomUUID(),
      commandId:kind==='edit_room'||kind==='sketch_state'?crypto.randomUUID():null};
    lock.current=true;++sequence.current;setBusy(true);setError('');
    try{
      const {id:target,commandId}=pending.current;
      if(unconfirmedSketches.current.size&&!unconfirmedSketches.current.has(commandId||target)){
        const floor=await api.mapFloor(campaignId,id);
        if(!floor)throw Error('Floor unavailable');
        applyFloor(floor);
      }
      const sketchChange=kind==='sketch'?{action:'edit',id:target,revision:-1,visible:true,draft:points,signature}:
        kind==='sketch_state'?{action,id:target,revision:payload.revision,visible:payload.visible,signature}:null;
      if(sketchChange)unconfirmedSketches.current.set(commandId||target,sketchChange);
      await api.prepareMap(campaignId,kind,target,id,commandId?{...payload,commandId}:payload);
      pending.current=null;
      if(sketchChange){unconfirmedSketches.current.delete(commandId||target);recordSketch(sketchChange);}
      if(kind==='edit_room'&&Object.keys(emptyRoom).some(key=>existing[key]!==payload[key])){
        const saved={id:target,...roomBounds(payload),revision:existing.revision+1};
        setHistory(previous=>roomHistoryAfterEdit(previous,action,existing,saved));
      }
      try{
        const floor=await api.mapFloor(campaignId,id);
        if(!floor)throw Error('Floor unavailable');
        applyFloor(floor);
      }catch{
        setRooms(null);setError('Change saved. Refresh the floor to reload it.');
      }
      if(action==='edit')setCorner(null);
      if(kind==='barrier')setSegment(emptyBarrier);
      if(kind==='sketch')setPoints([]);
      if(editing&&(kind==='edit_room'||(kind==='erase'&&editing.id===existing?.id)))resetRoom();
    }catch(e){setError(e.message);}finally{lock.current=false;setBusy(false);}
  }
  return <section aria-label="Floor editor"><div className="l-toolbar"><strong>200 × 150 ft</strong>
    <label><input type="checkbox" checked={grid} onChange={e=>updateView({grid:e.target.checked})}/> Show 5-ft grid</label>
    <label>Grid shape <select aria-label="Grid shape" value={view.gridType} onChange={e=>updateView({gridType:e.target.value})}>
      <option value="square">Square</option><option value="hex">Hex</option></select></label>
    <button type="button" className="l-button" disabled={busy||refreshing} onClick={()=>{if(editing)resetRoom();setRefreshing(true);setRetry(n=>n+1);}}>Refresh floor</button></div>
    {rooms!==null&&<><details onToggle={event=>setShareGeometry(event.currentTarget.open)}><summary>Share floor geometry</summary>
      {shareGeometry&&<ShareMapGeometry api={api} campaignId={campaignId}
        floorId={id} rooms={rooms} sketches={sketches} features={features}/>}</details>
      <details><summary>Map layers</summary><fieldset><legend>Show on map</legend>
      <div className="l-toolbar">{Object.entries(layerNames).map(([key,label])=><label key={key}>
        <input type="checkbox" checked={!view.hiddenLayers.includes(key)}
          onChange={e=>updateView({hiddenLayers:e.target.checked?view.hiddenLayers.filter(k=>k!==key):[...view.hiddenLayers,key]})}/> {label}
      </label>)}</div></fieldset></details><div className="l-toolbar">
      {['undo','redo'].map(action=><button type="button" key={action} className="l-button"
        disabled={busy||refreshing||!!editing||!history[action].length} onClick={()=>replayRoomEdit(action)}>
        {action==='undo'?'Undo room edit':'Redo room edit'}</button>)}
      <label className="l-field">Tool<select aria-label="Map tool" disabled={busy} value={tool} onChange={e=>{
        if(editing)resetRoom();
        if(e.target.value==='actors'&&encounterId!==undefined)void refreshActors().catch(()=>{});
        gesture.current=null;setPoints([]);setTool(e.target.value);setCorner(null);setSegment(emptyBarrier);
      }}>
        <option value="freehand">Freehand</option><option value="polygon">Polygon</option>
        <option value="line">Line</option><option value="rectangle">Rectangle</option><option value="corridor">Corridor</option>
        <option value="editDrawing">Move or resize drawing</option>
        <option value="image">Map image</option>
        <option value="features">Terrain, objects and notes</option>
        <option value="actors">Actors</option>
        <option value="room">Draw room</option><option value="wall">Draw wall</option><option value="door">Draw door</option><option value="measure">Measure distance</option>{otherFloors.length>0&&<option value="passage">Connect floors</option>}</select></label>
      <label className="l-field">Zoom<select aria-label="Map zoom" value={zoom} onChange={e=>changeZoom(Number(e.target.value))}>
        {[1,1.5,2,3].map(z=><option key={z} value={z}>{z*100}%</option>)}</select></label>
      <label><input type="checkbox" checked={snap} onChange={e=>updateView({snap:e.target.checked})}/> Snap clicks to 5 ft</label></div>
      <div className="map-viewport" ref={viewport} role="region" aria-label="Scrollable floor map" tabIndex={0}>
        <canvas ref={canvas} width={800} height={600} style={{width:zoom*100+'%',touchAction:tool==='freehand'?'none':undefined}} className="map-drawing-board" aria-label="Floor drawing" aria-disabled={busy} onClick={point}
          onPointerDown={stroke} onPointerMove={stroke} onPointerUp={stroke} onPointerCancel={stroke} onLostPointerCapture={stroke}/>
      </div>
      {backdrop?.error&&<p role="alert">{backdrop.error} <button type="button" className="l-button" onClick={reloadBackdrop}>Retry image</button></p>}
      <div hidden={tool!=='features'}><FloorFeatures api={api} campaignId={campaignId} floorId={id} features={features}
        position={featurePosition} onSaved={async()=>{
          const floor=await api.mapFloor(campaignId,id);
          if(!floor)throw Error('Floor unavailable');
          const rows=floor.features||[];applyFeatures(rows);return rows;
        }}/></div>
      {tool==='actors'&&actorView?.error&&<p role="alert">{actorView.error} <button type="button" className="l-button"
        onClick={()=>void refreshActors().catch(()=>{})}>Reload actors</button></p>}
      {actorView?.rows&&<div hidden={tool!=='actors'}><MapActors key={encounterId||'exploration'} api={api} campaignId={campaignId} floorId={id}
        passages={passages} floors={floors} onArrive={floorId=>updateView({floorId})}
        roster={roster} characters={characters} encounterId={encounterId} actors={actors} position={actorPosition} onSaved={refreshActors}/></div>}
      {tool==='actors'?(!actorView&&<p role="status">Loading actors.</p>)
        :tool==='editDrawing'?<EditMapSketch api={api} campaignId={campaignId} floorId={id} sketches={sketches}
          onPreview={setEditPreview} busy={busy||refreshing} onSaved={async()=>{
            const floor=await api.mapFloor(campaignId,id);
            if(!floor)throw Error('Floor unavailable');
            setSketches(floor.sketches);setSketchHistory(h=>reconcileRoomHistory(h,floor.sketches));
          }}/>
        :tool==='features'?null:tool==='image'?<MapImageEditor api={api} campaignId={campaignId} floorId={id} image={floorImage}
        savedUrl={backdrop?.url||''} savedBlob={backdrop?.blob} onSaved={async()=>{
          const floor=await api.mapFloor(campaignId,id);
          if(!floor)throw Error('Floor unavailable');
          applyImage(floor);
        }}/>:isShapeTool(tool)?<ShapeControls key={tool} kind={tool} points={points} setPoints={setPoints}
          corridorWidth={corridorWidth} setCorridorWidth={setCorridorWidth} busy={busy||refreshing}
          save={()=>{const shape=shapeSketch(tool,points,corridorWidth);if(shape)void change('sketch',null,shape);}}/>:drawingSketch?<SketchControls key={tool} kind={tool} points={points} setPoints={setPoints} busy={busy}
        save={()=>change('sketch',null,{kind:tool,points})}/>:drawingBarrier?<form onSubmit={e=>{e.preventDefault();void change('barrier',null,{kind:tool,...segment});}}>
        <fieldset disabled={busy}><legend>{tool==='door'?'Door':'Wall'} endpoints</legend>
          <p>{corner?'Choose the second endpoint.':'Choose two points on the floor or enter their coordinates in feet.'}</p>
          <div className="l-toolbar">{Object.entries({x1:'First X',y1:'First Y',x2:'Last X',y2:'Last Y'}).map(([key,label])=>
            <label className="l-field" key={key}>{label} (ft)<input type="number" required min="0" max={key.startsWith('x')?width:depth}
              value={segment[key]} onChange={e=>{setCorner(null);setSegment({...segment,[key]:e.target.value===''?'':Number(e.target.value)});}}/></label>)}
            <button className="l-button primary" disabled={!validBarrier(segment)}>Add {tool}</button>
          </div>
        </fieldset></form>:tool==='measure'?<fieldset><legend>Distance ruler</legend>
        <p>{corner?'Choose the end point.':'Choose two points on the map or enter coordinates in feet.'}</p>
        <div className="l-toolbar">{['from','to'].map(end=>['x','y'].map(axis=><label key={end+axis} className="l-field">
          {(end==='from'?'Start ':'End ')+axis.toUpperCase()+' (ft)'}<input type="number" min={0} max={axis==='x'?width:depth} value={ruler[end][axis]}
            onChange={e=>{const n=Math.min(axis==='x'?width:depth,Math.max(0,Number(e.target.value)));setCorner(null);setRuler({...ruler,[end]:{...ruler[end],[axis]:n}});}}/>
        </label>))}</div>
        <output aria-label="Straight-line distance">{Number(Math.hypot(ruler.to.x-ruler.from.x,ruler.to.y-ruler.from.y).toFixed(1))} ft</output>
      </fieldset>:tool==='passage'?<form onSubmit={e=>{e.preventDefault();void change('passage',null,passage);}}>
        <fieldset><legend>Floor passage</legend><p>Click the map to set the entrance or enter both endpoints in feet.</p>
          <div className="l-toolbar"><label className="l-field">Kind<select aria-label="Passage kind" value={passage.kind} onChange={e=>setPassage({...passage,kind:e.target.value})}>
            {Object.entries(passageNames).map(([kind,name])=><option key={kind} value={kind}>{name}</option>)}</select></label>
            <label className="l-field">Destination<select aria-label="Destination floor" value={passage.toFloor} onChange={e=>setPassage({...passage,toFloor:e.target.value})}>
              {otherFloors.map(f=><option key={f.id} value={f.id}>{f.name} ({f.elevation} ft)</option>)}</select></label>
          </div><div className="l-toolbar">{Object.entries({fromX:'Entrance X',fromY:'Entrance Y',toX:'Exit X',toY:'Exit Y'}).map(([key,label])=><label className="l-field" key={key}>
            {label} (ft)<input type="number" required min="0" max={key.endsWith('X')?width:depth} value={passage[key]}
              onChange={e=>setPassage({...passage,[key]:e.target.value===''?'':Number(e.target.value)})}/></label>)}</div>
          {passage.kind==='pit'&&<p>A pit leads one way to a lower floor.</p>}
          <button className="l-button primary" disabled={busy||!passage.toFloor}>Add passage</button>
        </fieldset></form>:<><p>{editing?'Click to move the top-left corner, or edit the position and size below.':corner?'Choose the opposite corner.':'Choose two corners or enter room dimensions in feet.'}</p>
      <form className="l-toolbar" onSubmit={e=>{e.preventDefault();if(editing)void change('edit_room',editing,{...room,revision:editing.revision});else void change('room');}}>
        {Object.entries({x:'Left',y:'Top',width:'Width',depth:'Depth'}).map(([key,label])=><label className="l-field" key={key}>{label} (ft)<input type="number" disabled={busy} required value={room[key]} onChange={e=>setRoom({...room,[key]:e.target.value===''?'':Number(e.target.value)})}/></label>)}
        <button className="l-button primary" disabled={busy||!validRoom(room)}>{editing?'Save room':'Draw room'}</button>
        {editing&&<button type="button" className="l-button" disabled={busy} onClick={resetRoom}>Cancel room edit</button>}</form></>}
      {(drawingSketch||isShapeTool(tool)||sketchHistory.undo.length>0||sketchHistory.redo.length>0)&&<div className="l-toolbar">{['undo','redo'].map(action=>
        <button key={action} className="l-button" disabled={busy||refreshing||!sketchHistory[action].length}
          onClick={()=>replaySketch(action)}>{action==='undo'?'Undo drawing':'Redo drawing'}</button>)}</div>}
      {sketches.some(s=>s.visible)&&<ul aria-label="Drawings on floor">{sketches.filter(s=>s.visible).map(s=><li key={s.id}>
        {s.kind==='polygon'?'Polygon':'Freehand stroke'} · {s.points.length} points · ({s.points[0].join(', ')}){' '}
        <button className="l-button" disabled={busy||refreshing} onClick={()=>change('sketch_state',s,{revision:s.revision,visible:false})}>Erase drawing</button>
      </li>)}</ul>}
      {!!barriers.length&&<ul aria-label="Walls and doors on floor">{barriers.map(b=><li key={b.id}>
        <span>{b.kind==='door'?'Door':'Wall'} ({b.x1}, {b.y1}) to ({b.x2}, {b.y2})</span>{' '}
        {b.kind==='door'&&<>{b.open?'Open':'Closed'}{' '}
          <button type="button" className="l-button" disabled={busy} onClick={()=>change('door_state',b,{open:!b.open,revision:b.revision})}>{b.open?'Close door':'Open door'}</button>{' '}</>}
        <button type="button" className="l-button" disabled={busy} onClick={()=>change('erase_barrier',b)}>Erase {b.kind}</button>
      </li>)}</ul>}
      {!!passages.length&&<ul aria-label="Passages on floor">{passages.map(p=>{
        const from=p.fromFloor===id,other=floors.find(f=>f.id===(from?p.toFloor:p.fromFloor));
        if(!other)return null;
        return <li key={p.id}><strong>{passageNames[p.kind]}</strong>{' at ('}{from?p.fromX:p.toX}, {from?p.fromY:p.toY}) · {p.kind==='pit'?(from?'Drops to ':'Drops from '):'Connects to '}{other.name} ({other.elevation} ft){' '}
          <button type="button" className="l-button" onClick={()=>updateView({floorId:other.id})}>View {other.name}</button>{' '}
          <button type="button" className="l-button" disabled={busy} onClick={()=>change('erase_passage',p)}>Remove passage</button></li>;
      })}</ul>}
      {!!rooms.length&&<ul aria-label="Rooms on floor">{rooms.map(r=><li key={r.id}>{r.width} × {r.depth} ft at ({r.x}, {r.y}){' '}
        <button type="button" className="l-button" disabled={busy||refreshing} aria-label={'Edit room at '+r.x+', '+r.y} onClick={()=>editRoom(r)}>Edit</button>{' '}
        <button type="button" className="l-button" disabled={busy||refreshing} aria-label={'Erase room at '+r.x+', '+r.y} onClick={()=>change('erase',r,{revision:r.revision})}>Erase</button></li>)}</ul>}</>}
    {error&&<p role="alert">{error}</p>}</section>;
}
function Maps({api,campaignId,close,roster,characters}){
  const {encounter,error:encounterError,refresh:refreshEncounter}=useEncounter(api,campaignId);
  const preferenceKey='ledger:dm-map-view:'+api.userId+':'+campaignId;
  const [view,setView]=useState(()=>readView(preferenceKey)),[maps,setMaps]=useState(null);
  const {sceneId,floorId}=view;
  function updateView(change){setView(current=>({...current,...change}));}
  useEffect(()=>{
    try{localStorage.setItem(preferenceKey,JSON.stringify(view));}catch{/* Device storage is optional. */}
  },[preferenceKey,view]);
  const [name,setName]=useState(''),[floorName,setFloorName]=useState(''),[elevation,setElevation]=useState(0);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const pending=useRef(null),lock=useRef(false);
  useEffect(()=>{
    let active=true;
    api.mapCatalog(campaignId).then(rows=>{if(active){setMaps(rows);setError('');}}).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[api,campaignId,retry]);
  const scene=maps?.find(m=>m.id===sceneId)||maps?.[0],floor=scene?.floors.find(f=>f.id===floorId)||scene?.floors.find(f=>f.id===scene.id)||scene?.floors[0];
  async function reloadCatalog(){
    const rows=await api.mapCatalog(campaignId);
    setMaps(rows);
  }
  async function add(kind){
    if(lock.current)return;
    const parent=kind==='floor'?scene.id:null,value=kind==='floor'?{name:floorName.trim(),elevation:Number(elevation)}:{name:name.trim()};
    const signature=JSON.stringify([kind,parent,value]);
    if(pending.current?.signature!==signature)pending.current={signature,id:crypto.randomUUID()};
    const id=pending.current.id;
    lock.current=true;setBusy(true);setError('');
    try{
      await api.prepareMap(campaignId,kind,id,parent,value);
      const rows=await api.mapCatalog(campaignId);setMaps(rows);
      updateView({sceneId:parent||id,floorId:id});setName('');setFloorName('');pending.current=null;
    }catch(e){setError(e.message);}finally{lock.current=false;setBusy(false);}
  }
  return <Dialog wide title="DM maps" onClose={close}><p>Private campaign maps · distances in feet</p>
    <form className="l-toolbar" onSubmit={e=>{e.preventDefault();void add('scene');}}><label className="l-field">Map name<input maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><button className="l-button" disabled={!maps||busy||!name.trim()}>Create map</button></form>
    {!maps&&!error&&<p role="status">Loading maps…</p>}
    {scene&&<><div className="l-toolbar"><div className="l-field"><label htmlFor="campaign-map-select">Map</label><select id="campaign-map-select" value={scene.id} onChange={e=>updateView({sceneId:e.target.value,floorId:''})}>{maps.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
      <div className="l-field"><label htmlFor="campaign-floor-select">Floor</label><select id="campaign-floor-select" value={floor?.id||''} onChange={e=>updateView({floorId:e.target.value})}>{scene.floors.map(f=><option key={f.id} value={f.id}>{f.name} ({f.elevation} ft)</option>)}</select></div></div>
      <form className="l-toolbar" onSubmit={e=>{e.preventDefault();void add('floor');}}><label className="l-field">Floor name<input maxLength={100} value={floorName} onChange={e=>setFloorName(e.target.value)}/></label>
        <label className="l-field">Elevation (ft)<input type="number" required min={-100000} max={100000} step="1" value={elevation} onChange={e=>setElevation(e.target.value)}/></label>
        <button className="l-button" disabled={busy||!floorName.trim()}>Add floor</button></form>
      <ManageCampaignMap key={scene.id+':'+(floor?.id||'')} api={api} campaignId={campaignId}
        scene={scene} floor={floor} onSaved={reloadCatalog}/>
      {floor&&<PublishFloor api={api} campaignId={campaignId} floorId={floor.id}/>}
      {floor&&<MapFog key={'fog-'+floor.id} api={api} campaignId={campaignId} floorId={floor.id} roster={roster}/>}
      {encounterError&&<p role="alert">{encounterError} <button type="button" className="l-button" onClick={refreshEncounter}>Retry encounter</button></p>}
      {floor&&<FloorEditor key={floor.id} api={api} campaignId={campaignId} id={floor.id} floors={scene.floors} view={view} updateView={updateView}
        roster={roster} characters={characters} encounterId={encounter===undefined?undefined:encounter?.id||null}/>}</>}
    {error&&<p role="alert">{error} <button type="button" className="l-button" onClick={()=>setRetry(n=>n+1)}>Reload maps</button></p>}</Dialog>;
}
export default function CampaignMaps({api,campaignId,roster,characters}){
  const [open,setOpen]=useState(false);
  return <><button className="l-button" onClick={()=>setOpen(true)}>DM maps</button>{open&&<Maps key={api.userId+':'+campaignId} api={api} campaignId={campaignId} roster={roster} characters={characters} close={()=>setOpen(false)}/>}</>;
}
