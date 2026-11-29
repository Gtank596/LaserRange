import { shapeContains, shapePath, traceShape } from './shapes.js';

// Scoring and drawing for targets made of zones (see zoneTargets.js).

/**
 * The zone a point lands in: the first one, front to back, that contains it.
 * @param {{ zones: object[] }} target
 * @param {number} xMm from the middle of the frame, +x right
 * @param {number} yMm +y down
 * @returns {object | null} the zone, or null for a miss
 */
export function zoneAt(target, xMm, yMm) {
  if (!Number.isFinite(xMm) || !Number.isFinite(yMm)) return null;
  for (const zone of target.zones) {
    if (zone.shapes.some((shape) => shapeContains(shape, xMm, yMm))) return zone;
  }
  return null;
}

/** "+10", "−10", "0": points with their sign, for a label. */
export const signedPoints = (points) => (points < 0 ? `−${-points}` : String(points));

/**
 * How each kind of zone is drawn. On paper everything is light, so a red dot
 * stays visible on it; "avoid" is white with a heavy outline and hatching.
 */
export const PRINT_PALETTE = {
  top: { fill: '#b9c0c5', stroke: '#222', width: 0.5 },
  good: { fill: '#cfd5d9', stroke: '#222', width: 0.4, dash: '2 1.2' },
  body: { fill: '#e2e6e9', stroke: '#333', width: 0.5 },
  light: { fill: '#f1f3f5', stroke: '#222', width: 0.45 },
  mid: { fill: '#cfd5d9', stroke: '#222', width: 0.45 },
  // The tone of the deer's heart, which a laser dot was seen on in one run (2026-11-29).
  solid: { fill: '#b9c0c5', stroke: '#111', width: 0.7 },
  spot: { fill: '#ffffff', stroke: '#000', width: 1 },
  avoid: { fill: '#ffffff', stroke: '#000', width: 1.1, hatch: '#8a9299' },
  decor: '#555',
  label: '#222',
};

/** The same, for the app's dark screens. */
export const SCREEN_PALETTE = {
  top: { fill: 'rgba(99, 212, 175, 0.55)', stroke: '#63d4af', width: 0.9 },
  good: { fill: 'rgba(99, 212, 175, 0.22)', stroke: '#63d4af', width: 0.7, dash: '2.4 1.6' },
  body: { fill: '#2c3f4c', stroke: '#6b7f8d', width: 0.8 },
  light: { fill: '#243340', stroke: '#8fa3b0', width: 0.6 },
  mid: { fill: '#35505f', stroke: '#8fa3b0', width: 0.6 },
  solid: { fill: '#40596a', stroke: '#9fb3c0', width: 0.8 },
  spot: { fill: '#63d4af', stroke: '#101820', width: 1 },
  avoid: { fill: '#1c2934', stroke: '#f3a65e', width: 1.3, hatch: 'rgba(243, 166, 94, 0.55)' },
  decor: '#6b7f8d',
  label: '#f5f8fa',
};

let hatchSeq = 0;
const n1 = (value) => Math.round(value * 10) / 10;

/**
 * The target's picture as SVG shapes, in millimetres from the middle of the
 * frame. Zones are drawn back to front, then anything that is only decoration,
 * then each zone's points.
 * @param {object} target a zone target
 * @param {typeof PRINT_PALETTE} palette
 * @param {{ labels?: boolean }} [options]
 */
export function zoneArtSvg(target, palette, { labels = true } = {}) {
  const hatchId = `zt-hatch-${(hatchSeq += 1)}`;
  const parts = [];
  let usesHatch = false;
  // Thin lines behind everything: the shelves of the carnival stall. Not scored.
  for (const d of target.lines ?? []) {
    parts.push(`<path d="${d}" fill="none" stroke="${palette.decor}" stroke-width="1.2" stroke-linecap="round"/>`);
  }
  for (const zone of [...target.zones].reverse()) {
    const style = palette[zone.role] ?? palette.body;
    const d = zone.shapes.map(shapePath).join('');
    // Outline first at double width, then the fill again on top: where two
    // shapes of one zone overlap (a head on a body, a far leg behind a near
    // one) the outlines between them are covered, leaving one outline round
    // the whole zone.
    parts.push(`<path d="${d}" fill="${style.fill}" stroke="${style.stroke}" stroke-width="${style.width * 2}" stroke-linejoin="round"${style.dash ? ` stroke-dasharray="${style.dash}"` : ''}/>`);
    parts.push(`<path d="${d}" fill="${style.fill}" stroke="none"/>`);
    if (style.hatch) {
      usesHatch = true;
      parts.push(`<path d="${d}" fill="url(#${hatchId})" stroke="none"/>`);
    }
  }
  // Fine lines over the zones: the edges and rims of the carnival's cans, which
  // would otherwise run together into one outline. Not scored.
  for (const d of target.details ?? []) {
    parts.push(`<path d="${d}" fill="none" stroke="${palette.decor}" stroke-width="0.5" stroke-linejoin="round"/>`);
  }
  for (const d of target.decor ?? []) {
    // 3.2 mm: the thickness the deer's antlers are scored at (zoneTargets.js).
    parts.push(`<path d="${d}" fill="none" stroke="${palette.decor}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  for (const patch of target.patches ?? []) {
    parts.push(`<path d="${patch.d}" fill="${(palette[patch.role] ?? palette.body).fill}" stroke="none"/>`);
  }
  for (const d of target.decorFill ?? []) {
    parts.push(`<path d="${d}" fill="${palette.decor}" stroke="${palette === PRINT_PALETTE ? '#fff' : '#101820'}" stroke-width="0.8" stroke-linejoin="round"/>`);
  }
  if (labels) {
    const text = target.zones
      .filter((zone) => zone.label)
      // A zone prints its points, or its own letter where it has one (the silhouette's X).
      .flatMap((zone) => [zone.label, ...(zone.moreLabels ?? [])].map((at) => `<text x="${at.x}" y="${at.y}" text-anchor="middle" dominant-baseline="central">${zone.labelText ?? signedPoints(zone.points)}</text>`))
      .join('');
    // Text that belongs to no zone: the numbers round a dartboard.
    const loose = (target.texts ?? []).map((item) => `<text x="${n1(item.x)}" y="${n1(item.y)}" text-anchor="middle" dominant-baseline="central">${item.text}</text>`).join('');
    // A light edge around each number keeps it readable on any fill.
    parts.push(`<g font-family="Arial, Helvetica, sans-serif" font-size="6.5" font-weight="700" fill="${palette.label}" stroke="${palette === PRINT_PALETTE ? '#fff' : '#101820'}" stroke-width="1.6" paint-order="stroke" stroke-linejoin="round">${text}${loose}</g>`);
  }
  const defs = usesHatch
    ? `<defs><pattern id="${hatchId}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V5" stroke="${palette.avoid.hatch}" stroke-width="0.7"/></pattern></defs>`
    : '';
  return defs + parts.join('');
}

/**
 * Draws the target's zones on a canvas (the test pattern), in plain greys.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} target
 * @param {(x: number, y: number) => [number, number]} place millimetres to canvas pixels
 * @param {number} scale canvas pixels per millimetre
 */
export function drawZoneArt(ctx, target, place, scale) {
  const fills = { top: '#aab2b8', good: '#bcc3c8', body: '#c9cfd3', light: '#e4e8ea', mid: '#bcc3c8', solid: '#aab2b8', spot: '#eef1f3', avoid: '#eef1f3' };
  for (const zone of [...target.zones].reverse()) {
    ctx.beginPath();
    for (const shape of zone.shapes) traceShape(ctx, shape, place, scale);
    ctx.fillStyle = fills[zone.role] ?? fills.body;
    ctx.fill();
    ctx.lineWidth = Math.max(1, scale * 0.5);
    ctx.strokeStyle = '#4a5660';
    ctx.stroke();
  }
}
