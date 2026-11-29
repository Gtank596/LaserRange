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
//   { type: 'sector', cx, cy, r0, r1, a0, a1 }   a slice of a ring, as on a dartboard:
//       between two distances from the centre and two angles. Angles are in
//       degrees, clockwise from straight up, and a0 may be below zero.
//   { type: 'stroke', points: [[x, y], ...], width }   a line of some thickness with
//       rounded ends (an antler). It is scored like any shape, but drawn as a
//       line by whoever draws the target, so shapePath and traceShape skip it.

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

/** Shortest distance from a point to a line made of straight pieces. */
function distanceToLine(points, x, y) {
  let best = Infinity;
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSq));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

/** A curve (a cubic Bezier, as an SVG "C" has it) as a line of short straight pieces. */
export function curvePoints(p0, p1, p2, p3, steps = 12) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const at = (k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k];
    out.push([at(0), at(1)]);
  }
  return out;
}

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
  if (shape.type === 'sector') {
    const r = Math.hypot(x - shape.cx, y - shape.cy);
    if (r < shape.r0 - 1e-9 || r > shape.r1 + 1e-9) return false;
    const angle = (Math.atan2(x - shape.cx, -(y - shape.cy)) * 180) / Math.PI;
    return (((angle - shape.a0) % 360) + 360) % 360 < shape.a1 - shape.a0;
  }
  if (shape.type === 'stroke') return distanceToLine(shape.points, x, y) <= shape.width / 2 + 1e-9;
  // A band: inside one shape and outside another (a ring round the middle of the silhouette).
  if (shape.type === 'band') return shapeContains(shape.outer, x, y) && !shapeContains(shape.inner, x, y);
  return false;
}

const n1 = (value) => Math.round(value * 10) / 10;

/** A 'stroke' shape as the SVG path of its centre line. */
export const strokeLinePath = (shape) => `M${shape.points.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}`;

/**
 * The shape as an SVG path to fill. A 'stroke' has none (it is drawn as a line).
 * A 'band' is its outer shape and its inner one together: fill it with fill-rule evenodd.
 */
export function shapePath(shape) {
  if (shape.type === 'stroke') return '';
  if (shape.type === 'band') return shapePath(shape.outer) + shapePath(shape.inner);
  if (shape.type === 'sector') {
    const at = (r, a) => `${n1(shape.cx + r * Math.sin((a * Math.PI) / 180))} ${n1(shape.cy - r * Math.cos((a * Math.PI) / 180))}`;
    const { r0, r1, a0, a1 } = shape;
    return `M${at(r1, a0)}A${r1} ${r1} 0 0 1 ${at(r1, a1)}L${at(r0, a1)}A${r0} ${r0} 0 0 0 ${at(r0, a0)}z`;
  }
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
  // A band is only ever something to pick out on screen, never part of a target's picture.
  if (shape.type === 'stroke' || shape.type === 'band') return;
  if (shape.type === 'sector') {
    const [px, py] = place(shape.cx, shape.cy);
    // A canvas measures angles from the right; these are measured from straight up.
    const from = ((shape.a0 - 90) * Math.PI) / 180;
    const to = ((shape.a1 - 90) * Math.PI) / 180;
    ctx.moveTo(px + shape.r1 * scale * Math.cos(from), py + shape.r1 * scale * Math.sin(from));
    ctx.arc(px, py, shape.r1 * scale, from, to);
    ctx.arc(px, py, shape.r0 * scale, to, from, true);
    ctx.closePath();
    return;
  }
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
  if (shape.type === 'band') return shapeBounds(shape.outer);
  if (shape.type === 'circle') return { x0: shape.cx - shape.r, y0: shape.cy - shape.r, x1: shape.cx + shape.r, y1: shape.cy + shape.r };
  if (shape.type === 'ellipse') return { x0: shape.cx - shape.rx, y0: shape.cy - shape.ry, x1: shape.cx + shape.rx, y1: shape.cy + shape.ry };
  // For a slice, the box of the whole circle it is cut from: good enough for keeping it on the sheet.
  if (shape.type === 'sector') return { x0: shape.cx - shape.r1, y0: shape.cy - shape.r1, x1: shape.cx + shape.r1, y1: shape.cy + shape.r1 };
  const xs = shape.points.map((p) => p[0]);
  const ys = shape.points.map((p) => p[1]);
  const pad = shape.type === 'stroke' ? shape.width / 2 : 0;
  return { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad };
}
