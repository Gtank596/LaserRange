// Plain shapes for targets that are scored by zones (a deer's vitals, a dot)
// instead of rings. One description of a shape is used for everything: the
// printed sheet, the picture on screen, the test pattern, and deciding whether
// a hit is inside it. So what is printed and what is scored cannot drift apart.
//
// All positions are millimetres on the paper, measured from the middle of the
// target's frame: +x to the right, +y down.
//
// Shapes:
//   { type: 'circle', cx, cy, r }
//   { type: 'ellipse', cx, cy, rx, ry }
//   { type: 'poly', points: [[x, y], ...] }   a closed outline of straight edges

/**
 * Turns a few hand-placed points into a smooth closed outline, as a polygon of
 * many short edges. The curve passes through every point. A point given as
 * [x, y, 1] is a sharp corner (a hoof, the foot of a figure).
 * @param {number[][]} points
 * @param {number} [steps] short edges per span
 * @returns {number[][]}
 */
export function smoothClosed(points, steps = 6) {
  const n = points.length;
  const tangent = (i) => {
    const p = points[(i + n) % n];
    if (p[2]) return [0, 0];
    const before = points[(i - 1 + n) % n];
    const after = points[(i + 1) % n];
    return [(after[0] - before[0]) * 0.5, (after[1] - before[1]) * 0.5];
  };
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % n];
    const m0 = tangent(i);
    const m1 = tangent(i + 1);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1;
      const b = t3 - 2 * t2 + t;
      const c = -2 * t3 + 3 * t2;
      const d = t3 - t2;
      out.push([a * p0[0] + b * m0[0] + c * p1[0] + d * m1[0], a * p0[1] + b * m0[1] + c * p1[1] + d * m1[1]]);
    }
  }
  return out;
}

/** A smooth closed outline as a 'poly' shape. */
export const smoothPoly = (points, steps) => ({ type: 'poly', points: smoothClosed(points, steps) });

function inPolygon(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether a point (mm) is inside a shape. A point exactly on a circle's edge is inside. */
export function shapeContains(shape, x, y) {
  if (shape.type === 'circle') return Math.hypot(x - shape.cx, y - shape.cy) <= shape.r + 1e-9;
  if (shape.type === 'ellipse') return ((x - shape.cx) / shape.rx) ** 2 + ((y - shape.cy) / shape.ry) ** 2 <= 1 + 1e-9;
  if (shape.type === 'poly') return inPolygon(shape.points, x, y);
  return false;
}

const n1 = (value) => Math.round(value * 10) / 10;

/** The shape as an SVG path. */
export function shapePath(shape) {
  if (shape.type === 'circle' || shape.type === 'ellipse') {
    const rx = shape.type === 'circle' ? shape.r : shape.rx;
    const ry = shape.type === 'circle' ? shape.r : shape.ry;
    return `M${n1(shape.cx - rx)} ${n1(shape.cy)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`;
  }
  return `M${shape.points.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}z`;
}

/**
 * Adds the shape to a canvas path.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} shape
 * @param {(x: number, y: number) => [number, number]} place millimetres to canvas pixels
 * @param {number} scale canvas pixels per millimetre
 */
export function traceShape(ctx, shape, place, scale) {
  if (shape.type === 'circle' || shape.type === 'ellipse') {
    const [px, py] = place(shape.cx, shape.cy);
    const rx = (shape.type === 'circle' ? shape.r : shape.rx) * scale;
    const ry = (shape.type === 'circle' ? shape.r : shape.ry) * scale;
    ctx.moveTo(px + rx, py);
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    return;
  }
  shape.points.forEach(([x, y], i) => {
    const [px, py] = place(x, y);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
}

/** The box around a shape: { x0, y0, x1, y1 } in mm. */
export function shapeBounds(shape) {
  if (shape.type === 'circle') return { x0: shape.cx - shape.r, y0: shape.cy - shape.r, x1: shape.cx + shape.r, y1: shape.cy + shape.r };
  if (shape.type === 'ellipse') return { x0: shape.cx - shape.rx, y0: shape.cy - shape.ry, x1: shape.cx + shape.rx, y1: shape.cy + shape.ry };
  const xs = shape.points.map((p) => p[0]);
  const ys = shape.points.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
