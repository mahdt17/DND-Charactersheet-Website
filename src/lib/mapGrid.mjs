const spacing = 5;
const halfWidth = spacing / 2;
const radius = spacing / Math.sqrt(3);
const rowHeight = 1.5 * radius;

function clamp(value, max) {
  return Math.max(0, Math.min(value, max));
}

export function snapMapPoint(point, gridType, width, depth) {
  if (gridType !== 'hex') {
    return {
      x: clamp(Math.round(point.x / spacing) * spacing, width),
      y: clamp(Math.round(point.y / spacing) * spacing, depth)
    };
  }

  // Each row parity is a rectangular lattice. Compare the closest valid center in each.
  let closest, minDistance = Infinity;
  for (let parity = 0; parity <= 1; parity++) {
    const offset = parity * halfWidth;
    const maxColumn = Math.floor((width - offset) / spacing);
    const maxRowPair = Math.floor((depth / rowHeight - parity) / 2);
    if (maxColumn < 0 || maxRowPair < 0) continue;
    const column = clamp(Math.round((point.x - offset) / spacing), maxColumn);
    const pair = clamp(Math.round((point.y / rowHeight - parity) / 2), maxRowPair);
    const x = offset + column * spacing;
    const y = (2 * pair + parity) * rowHeight;
    const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
    if (distance < minDistance) {
      minDistance = distance;
      closest = {x: Math.round(x), y: Math.round(y)};
    }
  }
  return closest;
}

export function drawMapGrid(ctx, gridType, width, depth) {
  if (gridType !== 'square' && gridType !== 'hex') return;
  if (gridType === 'square') {
    ctx.beginPath();
    for (let x = 0; x <= width; x += spacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, depth);
    }
    for (let y = 0; y <= depth; y += spacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, depth);
  ctx.clip();
  ctx.beginPath();
  // The upper two edges and the right edge cover each shared edge exactly once.
  for (let row = 0; row * rowHeight - radius <= depth; row++) {
    const y = row * rowHeight;
    for (let x = -spacing + (row % 2) * halfWidth; x - halfWidth <= width; x += spacing) {
      ctx.moveTo(x - halfWidth, y - radius / 2);
      ctx.lineTo(x, y - radius);
      ctx.lineTo(x + halfWidth, y - radius / 2);
      ctx.lineTo(x + halfWidth, y + radius / 2);
    }
  }
  ctx.stroke();
  ctx.restore();
}
