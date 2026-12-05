import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import Dialog from './Dialog';
import {watchRoster} from './lib/sharedCampaigns';
import {drawMapActors,actorKinds} from './lib/mapActors.mjs';
import {floorWidth,floorDepth} from './lib/mapDrawing.mjs';
import {readPlayerMap} from './lib/playerMap.mjs';

function Board({floor,zoom}){
  const canvas=useRef(null);
  useLayoutEffect(()=>{
    const node=canvas.current,ctx=node?.getContext('2d');
    if(!ctx)return;
    const color=getComputedStyle(node).color;
    ctx.clearRect(0,0,node.width,node.height);
    ctx.save();ctx.scale(node.width/floorWidth,node.height/floorDepth);
    ctx.strokeStyle=color;ctx.lineWidth=.18;ctx.globalAlpha=.22;ctx.beginPath();
    for(let x=0;x<=floorWidth;x+=5){ctx.moveTo(x,0);ctx.lineTo(x,floorDepth);}
    for(let y=0;y<=floorDepth;y+=5){ctx.moveTo(0,y);ctx.lineTo(floorWidth,y);}
    ctx.stroke();ctx.globalAlpha=1;
    drawMapActors(ctx,floor.actors,color);ctx.restore();
  },[floor]);
  return <div tabIndex={0} className="map-viewport" role="region" aria-label="Scrollable player map">
    <canvas ref={canvas} aria-label="Player floor map" role="img" width={800} height={600}
      className="map-drawing-board" style={{width:zoom*100+'%',cursor:'default'}}/>
  </div>;
}

function MapView({api,campaignId,characterId,close}){
  const [requested,setRequested]=useState(''),[snapshot,setSnapshot]=useState(null),[error,setError]=useState('');
  const [retry,setRetry]=useState(0),[zoom,setZoom]=useState(1);
  const [fullscreen,setFullscreen]=useState(false),[screenError,setScreenError]=useState('');
  const surface=useRef(null);
  useEffect(()=>watchRoster(api,campaignId,value=>{
    setSnapshot({...value,requested});setError('');
  },()=>{setSnapshot(null);setError('The player map could not be loaded.');},
  ()=>readPlayerMap(api,campaignId,characterId,requested),{refreshOnTurn:true}),[api,campaignId,characterId,requested,retry]);
  useEffect(()=>{
    const update=()=>setFullscreen(document.fullscreenElement===surface.current);
    document.addEventListener('fullscreenchange',update);
    return ()=>document.removeEventListener('fullscreenchange',update);
  },[]);
  async function toggleFullscreen(){
    setScreenError('');
    try{
      if(document.fullscreenElement===surface.current)await document.exitFullscreen();
      else await surface.current.requestFullscreen();
    }catch{setScreenError('Fullscreen is unavailable.');}
  }
  const floor=requested===snapshot?.requested?snapshot.floor:null;
  return <Dialog wide title="Player map" onClose={close}>
    <div ref={surface} style={fullscreen?{overflow:'auto',background:'var(--bg, Canvas)',padding:'1rem'}:undefined}>
      <div className="l-toolbar">
        {snapshot?.catalog.length>0&&<label className="l-field">Published floor
          <select value={floor?.id??(snapshot.catalog.some(map=>map.id===requested)?requested:'')}
            onChange={e=>{setRequested(e.target.value);setZoom(1);}}>
            {!floor&&!snapshot.catalog.some(map=>map.id===requested)&&<option value="">Choose a floor</option>}
            {snapshot.catalog.map(map=><option key={map.id} value={map.id}>{map.label}</option>)}
          </select></label>}
        {floor&&<label className="l-field">Player map zoom<select value={zoom} onChange={e=>setZoom(Number(e.target.value))}>
          {[1,1.5,2,3].map(n=><option value={n} key={n}>{n*100}%</option>)}
        </select></label>}
        <button className="l-button" type="button" onClick={()=>setRetry(n=>n+1)}>Refresh player map</button>
        {document.fullscreenEnabled&&<button className="l-button" type="button" onClick={toggleFullscreen}>
          {fullscreen?'Exit fullscreen':'Enter fullscreen'}</button>}
      </div>
      {screenError&&<p role="alert">{screenError}</p>}
      {error&&<p role="alert">{error}</p>}
      {!error&&(!snapshot||snapshot.requested!==requested)&&<p role="status">Loading player map.</p>}
      {snapshot?.catalog.length===0&&<p role="status">No floors are currently published.</p>}
      {floor&&<>
        <Board floor={floor} zoom={zoom}/>
        <p>200 x 150 ft · 5-ft grid</p>
        {floor.actors.length?<ul aria-label="Visible map actors">{floor.actors.map(actor=><li key={actor.id}>
          <strong>{actor.name}</strong> · {actorKinds[actor.kind]} · ({actor.x}, {actor.y}) ft
        </li>)}</ul>:<p role="status">No actors are visible on this floor.</p>}
      </>}
    </div>
  </Dialog>;
}

function PlayerMapButton(props){
  const [open,setOpen]=useState(false);
  return <><button type="button" className="l-button" onClick={()=>setOpen(true)}>Open map</button>
    {open&&<MapView {...props} close={()=>setOpen(false)}/>}</>;
}

export default function PlayerMap({api,campaignId,characterId}){
  if(!api||!campaignId||!characterId)return null;
  return <PlayerMapButton key={JSON.stringify([api.userId,campaignId,characterId])}
    api={api} campaignId={campaignId} characterId={characterId}/>;
}
