import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import Dialog from './Dialog';
import './playerMap.css';
import {watchRoster} from './lib/sharedCampaigns';
import {drawMapActors,actorKinds} from './lib/mapActors.mjs';
import {floorWidth,floorDepth,drawingPoint} from './lib/mapDrawing.mjs';
import {drawMapGrid} from './lib/mapGrid.mjs';
import {readPlayerMap,drawPlayerGeometry,drawFog,geometryNames,actorAtPoint} from './lib/playerMap.mjs';

function Board({floor,zoom,grid,actor,onSelect}){
  const canvas=useRef(null);
  useLayoutEffect(()=>{
    const node=canvas.current,ctx=node?.getContext('2d');
    if(!ctx)return;
    const color=node.ownerDocument.defaultView.getComputedStyle(node).color;
    ctx.clearRect(0,0,node.width,node.height);
    ctx.save();ctx.scale(node.width/floorWidth,node.height/floorDepth);
    ctx.strokeStyle=color;ctx.lineWidth=.18;ctx.globalAlpha=.22;
    drawMapGrid(ctx,grid,floorWidth,floorDepth);ctx.globalAlpha=1;
    drawPlayerGeometry(ctx,floor.geometry,color);
    drawFog(ctx,floor.fog);
    drawMapActors(ctx,floor.actors,color);
    if(actor){
      ctx.beginPath();ctx.arc(actor.x,actor.y,3.1,0,2*Math.PI);
      ctx.strokeStyle=color;ctx.lineWidth=.6;ctx.stroke();
    }
    ctx.restore();
  },[floor,grid,actor]);
  return <div tabIndex={0} className="map-viewport" role="region" aria-label="Scrollable player map">
    <canvas ref={canvas} aria-label="Player floor map" role="img" width={800} height={600}
      className="map-drawing-board" style={{width:zoom*100+'%',cursor:'pointer'}} onClick={event=>{
        const point=drawingPoint(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect(),false);
        onSelect(actorAtPoint(floor.actors,point)?.id??null);
      }}/>
  </div>;
}

function MapView({api,campaignId,characterId,close}){
  const [requested,setRequested]=useState(''),[snapshot,setSnapshot]=useState(null),[error,setError]=useState('');
  const [retry,setRetry]=useState(0),[zoom,setZoom]=useState(1);
  const [fullscreen,setFullscreen]=useState(false),[screenError,setScreenError]=useState('');
  const [docked,setDocked]=useState(false);
  const [actorId,setActorId]=useState(null);
  const [grid,setGrid]=useState('square'),[popup,setPopup]=useState(null);
  const viewDocument=popup?.document??document;
  const surface=useRef(null);
  useEffect(()=>{
    if(!popup)return;
    const returnToSheet=()=>setPopup(null);
    const closePopup=()=>popup.close();
    popup.addEventListener('pagehide',returnToSheet);
    window.addEventListener('pagehide',closePopup);
    return ()=>{
      popup.removeEventListener('pagehide',returnToSheet);
      window.removeEventListener('pagehide',closePopup);
      closePopup();
    };
  },[popup]);
  function openWindow(){
    setScreenError('');
    const child=window.open('','_blank','popup,width=960,height=720');
    if(!child){setScreenError('Allow pop-ups for this site to open the map in a window.');return;}
    const target=child.document;
    target.title='Player map';
    target.documentElement.lang=document.documentElement.lang;
    for(const attribute of document.documentElement.attributes){
      if(attribute.name==='class'||attribute.name.startsWith('data-'))
        target.documentElement.setAttribute(attribute.name,attribute.value);
    }
    for(const style of document.querySelectorAll('link[rel="stylesheet"],style'))
      target.head.append(style.cloneNode(true));
    child.opener=null;
    setPopup(child);
  }
  useEffect(()=>{
    if(!docked)return;
    const frame=requestAnimationFrame(()=>surface.current?.focus());
    return ()=>cancelAnimationFrame(frame);
  },[docked]);
  useEffect(()=>watchRoster(api,campaignId,value=>{
    setSnapshot({...value,requested});setError('');
    setActorId(id=>value.floor?.actors.some(actor=>actor.id===id)?id:null);
  },()=>{setSnapshot(null);setActorId(null);setError('The player map could not be loaded.');},
  ()=>readPlayerMap(api,campaignId,characterId,requested),{refreshOnTurn:true,viewDocument}),[api,campaignId,characterId,requested,retry,viewDocument]);
  useEffect(()=>{
    const update=()=>setFullscreen(Boolean(surface.current)&&viewDocument.fullscreenElement===surface.current);
    update();
    viewDocument.addEventListener('fullscreenchange',update);
    return ()=>viewDocument.removeEventListener('fullscreenchange',update);
  },[viewDocument]);
  async function toggleFullscreen(){
    setScreenError('');
    try{
      if(viewDocument.fullscreenElement===surface.current)await viewDocument.exitFullscreen();
      else await surface.current.requestFullscreen();
    }catch{setScreenError('Fullscreen is unavailable.');}
  }
  const floor=requested===snapshot?.requested?snapshot.floor:null;
  const actor=floor?.actors.find(row=>row.id===actorId);
  const contents=<div ref={surface} tabIndex={-1} style={fullscreen?{overflow:'auto',background:'var(--bg, Canvas)',padding:'1rem'}:undefined}>
      <div className="l-toolbar">
        {snapshot?.catalog.length>0&&<label className="l-field">Published floor
          <select aria-label="Published floor" value={floor?.id??(snapshot.catalog.some(map=>map.id===requested)?requested:'')}
            onChange={e=>{setRequested(e.target.value);setActorId(null);setZoom(1);}}>
            {!floor&&!snapshot.catalog.some(map=>map.id===requested)&&<option value="">Choose a floor</option>}
            {snapshot.catalog.map(map=><option key={map.id} value={map.id}>{map.label}</option>)}
          </select></label>}
        {floor&&<label className="l-field">Player map zoom<select aria-label="Player map zoom" value={zoom} onChange={e=>setZoom(Number(e.target.value))}>
          {[1,1.5,2,3].map(n=><option value={n} key={n}>{n*100}%</option>)}
        </select></label>}
        <button className="l-button" type="button" onClick={()=>setRetry(n=>n+1)}>Refresh player map</button>
        {floor&&<label className="l-field">Player map grid<select aria-label="Player map grid" value={grid} onChange={e=>setGrid(e.target.value)}>
          <option value="square">Square</option><option value="hex">Hex</option><option value="none">No grid</option>
        </select></label>}
        {popup?<button className="l-button" type="button" onClick={()=>setPopup(null)}>Return map to sheet</button>:<>
          <button className="l-button" type="button" disabled={fullscreen} onClick={()=>setDocked(!docked)}>
            {docked?'Return to map dialog':'Dock beside sheet'}</button>
          <button className="l-button" type="button" disabled={fullscreen} onClick={openWindow}>Open in separate window</button>
        </>}
        {viewDocument.fullscreenEnabled&&<button className="l-button" type="button" onClick={toggleFullscreen}>
          {fullscreen?'Exit fullscreen':'Enter fullscreen'}</button>}
      </div>
      {screenError&&<p role="alert">{screenError}</p>}
      {error&&<p role="alert">{error}</p>}
      {!error&&(!snapshot||snapshot.requested!==requested)&&<p role="status">Loading player map.</p>}
      {snapshot?.catalog.length===0&&<p role="status">No floors are currently published.</p>}
      {floor&&<>
        <Board floor={floor} zoom={zoom} grid={grid} actor={actor} onSelect={setActorId}/>
        {floor.fog&&<p>Explored area: {floor.fog.split('1').length-1} of 1,200 squares.</p>}
        <p>200 x 150 ft{grid!=='none'&&' · 5-ft grid'}</p>
        {!!floor.geometry.length&&<details><summary>Published geometry</summary>
          <ul aria-label="Published map geometry">{floor.geometry.filter(s=>Object.hasOwn(geometryNames,s.kind)).map(s=><li key={s.id}>
            {geometryNames[s.kind]} · {s.points?s.points.map(([x,y])=>'('+x+', '+y+')').join(' → '):
              s.width+' x '+s.depth+' ft at ('+s.x+', '+s.y+')'}
          </li>)}</ul></details>}
        {floor.actors.length?<ul aria-label="Visible map actors">{floor.actors.map(actor=><li key={actor.id}>
          <button type="button" className="l-button" aria-pressed={actorId===actor.id}
            onClick={()=>setActorId(actor.id===actorId?null:actor.id)}>{actor.name}</button> · {actorKinds[actor.kind]} · ({actor.x}, {actor.y}) ft
          {actor.illumination&&' · '+({bright:'Bright light',dim:'Dim light',dark:'Darkness'}[actor.illumination])}
        </li>)}</ul>:<p role="status">No actors are visible on this floor.</p>}
      </>}
    </div>;
  if(popup)return <>
    <button className="l-button" type="button" onClick={()=>popup.focus()}>Focus map window</button>
    {createPortal(<main className="player-map-window" aria-label="Player map"><h1>Player map</h1>{contents}</main>,viewDocument.body)}
  </>;
  if(docked)return createPortal(<aside className="player-map-sidecar" aria-label="Docked player map">
    <div className="l-toolbar"><h2>Player map</h2><button type="button" className="l-button" onClick={close}>Close map</button></div>
    {contents}</aside>,document.body);
  return <Dialog wide title="Player map" onClose={close}>{contents}</Dialog>;
}

function PlayerMapButton(props){
  const [open,setOpen]=useState(false);
  const trigger=useRef(null);
  return <><button ref={trigger} type="button" className="l-button" onClick={()=>setOpen(true)}>Open map</button>
    {open&&<MapView {...props} close={()=>{setOpen(false);trigger.current?.focus();}}/>}</>;
}

export default function PlayerMap({api,campaignId,characterId}){
  if(!api||!campaignId||!characterId)return null;
  return <PlayerMapButton key={JSON.stringify([api.userId,campaignId,characterId])}
    api={api} campaignId={campaignId} characterId={characterId}/>;
}
