import React from 'react';
import {floorWidth,floorDepth} from './lib/mapDrawing.mjs';
import {maxCorridorWidth,shapeSketch} from './lib/mapShapes.mjs';

const titles={line:'Line',rectangle:'Rectangle',corridor:'Corridor'};
const directions={
  line:'Click the two ends of the line or enter their coordinates.',
  rectangle:'Click opposite corners of the rectangle or enter their coordinates.',
  corridor:'Click the two ends of the centerline or enter their coordinates. The outline rounds to the nearest whole-foot grid.'
};

export default function ShapeControls({kind,points,setPoints,corridorWidth,setCorridorWidth,busy,save}){
  const sketch=shapeSketch(kind,points,corridorWidth);
  const complete=points.length===2&&points.every(p=>p.every(Number.isInteger));
  function setCoordinate(endpoint,axis,value){
    setPoints(current=>{
      const next=Array.from({length:Math.max(current.length,endpoint+1)},(_,i)=>[...(current[i]||['',''])]);
      next[endpoint][axis]=value===''?'':Number(value);
      return next;
    });
  }
  return <fieldset disabled={busy}><legend>{titles[kind]}</legend>
    <p>{directions[kind]}</p>
    <div className="l-toolbar">
      {['Start','End'].map((label,i)=>['X','Y'].map((axis,j)=>
        <label className="l-field" key={label+axis}>{label} {axis} (ft)
          <input type="number" min={0} max={j===0?floorWidth:floorDepth} step={1}
            value={points[i]?.[j]??''} onChange={e=>setCoordinate(i,j,e.target.value)}/>
        </label>))}
      {kind==='corridor'&&<label className="l-field">Corridor width (ft)
        <input type="number" min={1} max={maxCorridorWidth} step={1} value={corridorWidth}
          onChange={e=>setCorridorWidth(e.target.value===''?'':Number(e.target.value))}/>
      </label>}
      <button type="button" className="l-button" disabled={!points.length} onClick={()=>setPoints([])}>Clear preview</button>
      <button type="button" className="l-button primary" disabled={!sketch} onClick={save}>Save {kind}</button>
    </div>
    {complete&&!sketch&&<p role="status">{kind==='corridor'
      ? 'Use distinct endpoints and a positive whole-foot width that keeps all four corners on the floor.'
      : kind==='rectangle'?'Choose two corners on the floor with different X and Y coordinates.'
        :'Choose two distinct endpoints within the floor.'}</p>}
  </fieldset>;
}
