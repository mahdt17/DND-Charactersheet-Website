import test from 'node:test';
import assert from 'node:assert/strict';
import {validSketch} from '../src/lib/mapDrawing.mjs';
import {placeShapePoint,shapePreview,shapeSketch} from '../src/lib/mapShapes.mjs';

test('line and rectangle use the same persisted geometry as their previews',()=>{
  const endpoints=[[200,150],[0,0]];
  assert.deepEqual(shapeSketch('line',endpoints),{kind:'freehand',points:endpoints});
  const expected={kind:'polygon',points:[[200,150],[0,150],[0,0],[200,0]]};
  assert.deepEqual(shapeSketch('rectangle',endpoints),expected);
  assert.deepEqual(shapePreview('rectangle',endpoints),expected);
  assert(validSketch(expected.kind,expected.points));
});

test('corridor footprint includes the chosen width and handles diagonal, odd and reversed segments',()=>{
  assert.deepEqual(shapeSketch('corridor',[[10,20],[40,20]],10),
    {kind:'polygon',points:[[10,25],[40,25],[40,15],[10,15]]});
  for(const end of [[60,60],[65,27],[42,19],[50,12],[22,52],[45,50]]){
    const start=[50,50];
    for(const width of [1,2,5,8,11]){
      const {points}=shapeSketch('corridor',[start,end],width);
      assert(validSketch('polygon',points));
      assert.deepEqual(shapePreview('corridor',[start,end],width).points,points);
      assert.deepEqual(new Set(shapeSketch('corridor',[end,start],width).points.map(String)),new Set(points.map(String)));
      const dx=end[0]-start[0],dy=end[1]-start[1];
      const footprintWidth=Math.abs((points[0][0]-points[3][0])*dy-(points[0][1]-points[3][1])*dx)/Math.hypot(dx,dy);
      assert(Math.abs(footprintWidth-width)<1);
    }
  }
});

test('off-floor, incomplete and degenerate shapes cannot be saved',()=>{
  for(const kind of ['line','rectangle','corridor']){
    for(const p of [[],[[0,0]],[[0,0],[0,0]],[[1,1],[201,150]],[[1,1],['',25]],[[0.5,0],[20,20]]]){
      assert.equal(shapeSketch(kind,p,5),null);
    }
  }
  assert.equal(shapeSketch('rectangle',[[0,0],[20,0]]),null);
  assert.equal(shapeSketch('corridor',[[10,0],[40,0]],4),null);
  for(const width of ['',null,0,-5,1.5,251]){
    assert.equal(shapeSketch('corridor',[[10,20],[40,20]],width),null);
  }
  assert.equal(shapePreview('corridor',[],10),null);
  assert.deepEqual(shapePreview('line',[[4,5],['',8]]),{kind:'freehand',points:[[4,5]]});
});

test('canvas clicks set the endpoints and start a new shape after the second click',()=>{
  const a=[10,10],b=[20,20],c=[30,30];
  assert.deepEqual(placeShapePoint([],a),[a]);
  assert.deepEqual(placeShapePoint([a],b),[a,b]);
  assert.deepEqual(placeShapePoint([a,b],c),[c]);
  assert.deepEqual(placeShapePoint([['',12],b],a),[a,b]);
  assert.deepEqual(placeShapePoint([a,['',12]],b),[a,b]);
  const current=[a];
  assert.equal(placeShapePoint(current,[201,0]),current);
});
