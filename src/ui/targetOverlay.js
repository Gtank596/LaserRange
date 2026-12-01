import { TEN_RING_TARGET } from '../calibration/scoring.js';
import { shapePath } from '../targets/shapes.js';
import { SCREEN_PALETTE, zoneArtSvg } from '../targets/zones.js';

const R = 100; // SVG units for a normalised radius of 1

/** Outer and inner radius, in SVG units, of the band a ring covers. Ring 10 of 10 is the centre disc (inner 0). */
export function ringBand(ring, target = TEN_RING_TARGET) {
  return { outer: ((target.ringCount - ring + 1) / target.ringCount) * R, inner: ((target.ringCount - ring) / target.ringCount) * R };
}

/** Path for a ring's band: a disc with a hole (drawn with fill-rule evenodd). */
export function ringBandPath(ring, target = TEN_RING_TARGET) {
  const { outer, inner } = ringBand(ring, target);
  const circle = (r) => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  return inner > 0 ? circle(outer) + circle(inner) : circle(outer);
}

/**
 * SVG markup for a ring target with hit markers.
 * Hits are amber discs with a dark outline; the most recent shot also gets a
 * halo ring, so "latest" is carried by shape as well as position. A miss (a
 * shot on the sheet but not on the target's design) is an open ring, not a disc.
 * In a game with a goal ring, that ring's band is filled and the centre is
 * drawn plain, and a hit on the goal ring is a diamond instead of a disc, so
 * "on your ring" is carried by shape too.
 * @param {object} options
 * @param {{ x: number, y: number, onGoal?: boolean, miss?: boolean }[]} [options.hits] every shot to mark
 * @param {string} options.label
 * @param {import('../calibration/scoring.js').TargetGeometry} [options.target]
 * @param {number | null} [options.goalRing] the ring to aim for, when the game has one
 * @param {object | null} [options.callShape] on a zone target, the spot being called now (a shape, see targets/shapes.js)
 * @param {object | null} [options.goalShape] on a zone target, the ring Ring hunt is set to: picked out steadily, where a call pulses
 * @param {object[]} [options.downShapes] on a zone target, things already knocked down, drawn as gone
 */
export function targetOverlaySvg({ hits = [], label, target = TEN_RING_TARGET, goalRing = null, callShape = null, goalShape = null, downShapes = [] }) {
  if (target.kind === 'zones') return zoneOverlaySvg({ hits, label, target, callShape, goalShape, downShapes });
  const rings = [];
  for (let i = target.ringCount; i >= 2; i--) {
    const minor = i % 2 === 1 ? ' target__ring--minor' : '';
    rings.push(`<circle class="target__ring${minor}" r="${(i / target.ringCount) * R}"/>`);
  }
  const bull = `<circle class="target__bull${goalRing ? ' target__bull--plain' : ''}" r="${R / target.ringCount}"/>`;
  const cross = `<path class="target__cross" d="M${-R} 0H${R}M0 ${-R}V${R}"/>`;
  const goal = goalRing ? `<path class="target__goal" fill-rule="evenodd" d="${ringBandPath(goalRing, target)}"/>` : '';

  return `<svg class="target" viewBox="-106 -106 212 212" role="img" aria-label="${label}">${goal}${cross}${rings.join('')}${bull}${hitMarks(hits, R)}</svg>`;
}

/** Hit markers. `scale` turns a hit's target coordinates into the drawing's units. */
function hitMarks(hits, scale) {
  return hits
    .map((hit, i) => {
      const cx = (hit.x * scale).toFixed(1);
      const cy = (hit.y * scale).toFixed(1);
      const halo = i === hits.length - 1 ? `<circle class="target__hit-halo" cx="${cx}" cy="${cy}" r="7.5"/>` : '';
      if (hit.miss) return `${halo}<circle class="target__miss" cx="${cx}" cy="${cy}" r="3.6"/>`;
      const mark = hit.onGoal
        ? `<rect class="target__hit target__hit--goal" x="${(hit.x * scale - 3.6).toFixed(1)}" y="${(hit.y * scale - 3.6).toFixed(1)}" width="7.2" height="7.2" transform="rotate(45 ${cx} ${cy})"/>`
        : `<circle class="target__hit" cx="${cx}" cy="${cy}" r="4"/>`;
      return `${halo}${mark}`;
    })
    .join('');
}

/** A target made of zones, drawn in its frame in millimetres, with hit markers. */
function zoneOverlaySvg({ hits, label, target, callShape, goalShape, downShapes }) {
  const goal = goalShape ? `<path class="target__goal" fill-rule="evenodd" d="${shapePath(goalShape)}"/>` : '';
  // Something knocked down is dimmed and given a dashed outline, so "gone" does not rest on colour.
  const down = downShapes.map((shape) => `<path class="target__down" d="${shapePath(shape)}"/>`).join('');
  const w = target.widthMm;
  const h = target.heightMm;
  const frame = `<rect class="target__frame" x="${-w / 2 + 2}" y="${-h / 2 + 2}" width="${w - 4}" height="${h - 4}" rx="2"/>`;
  return `<svg class="target target--tall" viewBox="${-w / 2 - 2} ${-h / 2 - 2} ${w + 4} ${h + 4}" role="img" aria-label="${label}">${frame}${zoneArtSvg(target, SCREEN_PALETTE)}${down}${goal}${callShape ? `<path class="target__call" fill-rule="evenodd" d="${shapePath(callShape)}"/>` : ''}${hitMarks(hits, target.unitMm)}</svg>`;
}

/**
 * Legend explaining the marker shapes used by targetOverlaySvg.
 * @param {{ goalRing?: number | null, goalLabel?: string | null, misses?: boolean }} [options] goalLabel: words for
 *   the diamond, when it is not a ring. misses: whether to say what the open ring is
 */
export function targetLegend({ goalRing = null, goalLabel = null, misses = false } = {}) {
  const words = goalLabel ?? (goalRing ? `On ring ${goalRing}` : null);
  const goal = words
    ? `<li><svg viewBox="-9 -9 18 18" aria-hidden="true"><rect class="target__hit target__hit--goal" x="-3.6" y="-3.6" width="7.2" height="7.2" transform="rotate(45)"/></svg>${words}</li>`
    : '';
  return `
  <ul class="legend" aria-label="Marker legend">
    ${goal}
    <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><circle class="target__hit" r="4"/></svg>${words ? 'Other hit' : 'Hit'}</li>
    ${misses ? '<li><svg viewBox="-9 -9 18 18" aria-hidden="true"><circle class="target__miss" r="3.6"/></svg>Miss</li>' : ''}
    <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><circle class="target__hit-halo" r="7.5"/><circle class="target__hit" r="4"/></svg>Latest shot</li>
  </ul>`;
}

/** The legend for a target with no goal ring. */
export const targetLegendHtml = targetLegend();
