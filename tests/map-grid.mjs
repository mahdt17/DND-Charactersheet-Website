import assert from 'node:assert/strict';
import test from 'node:test';
import {drawMapGrid, snapMapPoint} from '../src/lib/mapGrid.mjs';

test('square and gridless snapping use five-foot intersections and stay on the floor', () => {
  for (const mode of ['square', 'gridless']) {
    assert.deepEqual(snapMapPoint({x:7.49, y:12.5}, mode, 200, 150), {x:5, y:15});
    assert.deepEqual(snapMapPoint({x:202, y:-20}, mode, 200, 150), {x:200, y:0});
  }
});

test('hex snapping selects the nearest in-bounds center before rounding to feet', () => {
  const centers = [];
  const rowStep = Math.sqrt(3) * 2.5;
  for (let row = 0; row * rowStep <= 150; row++) {
    for (let x = row % 2 * 2.5; x <= 200; x += 5) centers.push({x, y:row * rowStep});
  }
  for (const x of [-1, 0, 1.2, 2.49, 5.1, 54.3, 196.2, 199.4, 200]) {
    for (const y of [0, .7, 2.2, 4.33, 6.2, 51.3, 145.1, 148.8, 150, 155]) {
      const distance = p => (x - p.x) ** 2 + (y - p.y) ** 2;
      const nearest = centers.reduce((best, p) => distance(p) < distance(best) ? p : best);
      assert.deepEqual(snapMapPoint({x, y}, 'hex', 200, 150),
        {x:Math.round(nearest.x), y:Math.round(nearest.y)}, `point ${x},${y}`);
    }
  }
});

test('grid rendering uses square intersections and pointy hexes aligned to snap centers', () => {
  const calls = [];
  const ctx = Object.fromEntries(['save','restore','beginPath','rect','clip','moveTo','lineTo','stroke']
    .map(method => [method, (...args) => calls.push([method, ...args])]));
  drawMapGrid(ctx, 'gridless', 10, 10);
  assert.equal(calls.length, 0);
  drawMapGrid(ctx, 'square', 10, 10);
  assert.deepEqual(calls.filter(([method]) => method === 'lineTo'), [
    ['lineTo',0,10], ['lineTo',5,10], ['lineTo',10,10],
    ['lineTo',10,0], ['lineTo',10,5], ['lineTo',10,10]
  ]);

  calls.length = 0;
  drawMapGrid(ctx, 'hex', 10, 10);
  assert.deepEqual(calls.slice(0,5), [['save'],['beginPath'],['rect',0,0,10,10],['clip'],['beginPath']]);
  assert.deepEqual(calls.slice(-2), [['stroke'],['restore']]);
  const radius = 5 / Math.sqrt(3);
  const i = calls.findIndex(([method,x,y]) => method === 'moveTo' && x === 2.5 && y === -radius/2);
  assert.ok(i >= 0);
  assert.deepEqual(calls.slice(i+1,i+4), [['lineTo',5,-radius], ['lineTo',7.5,-radius/2], ['lineTo',7.5,radius/2]]);
  const shiftedTop = calls.find(([method,x,y]) => method === 'lineTo' && x === 2.5 && Math.abs(y - radius/2) < 1e-9);
  assert.ok(shiftedTop);
});
