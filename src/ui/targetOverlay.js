import { TEN_RING_TARGET } from '../calibration/scoring.js';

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
 * Hits are amber discs with a dark outline; the most recent one also gets a
 * halo ring, so "latest" is carried by shape as well as position.
 * In a game with a goal ring, that ring's band is filled and the centre is
 * drawn plain, and a hit on the goal ring is a diamond instead of a disc, so
 * "on your ring" is carried by shape too.
 * @param {object} options
 * @param {{ x: number, y: number, onGoal?: boolean }[]} [options.hits]
 * @param {string} options.label
 * @param {import('../calibration/scoring.js').TargetGeometry} [options.target]
 * @param {number | null} [options.goalRing] the ring to aim for, when the game has one
 */
export function targetOverlaySvg({ hits = [], label, target = TEN_RING_TARGET, goalRing = null }) {
  const rings = [];
  for (let i = target.ringCount; i >= 2; i--) {
    const minor = i % 2 === 1 ? ' target__ring--minor' : '';
    rings.push(`<circle class="target__ring${minor}" r="${(i / target.ringCount) * R}"/>`);
  }
  const bull = `<circle class="target__bull${goalRing ? ' target__bull--plain' : ''}" r="${R / target.ringCount}"/>`;
  const cross = `<path class="target__cross" d="M${-R} 0H${R}M0 ${-R}V${R}"/>`;
  const goal = goalRing ? `<path class="target__goal" fill-rule="evenodd" d="${ringBandPath(goalRing, target)}"/>` : '';

  const marks = hits
    .map((hit, i) => {
      const cx = (hit.x * R).toFixed(1);
      const cy = (hit.y * R).toFixed(1);
      const halo = i === hits.length - 1 ? `<circle class="target__hit-halo" cx="${cx}" cy="${cy}" r="7.5"/>` : '';
      const mark = hit.onGoal
        ? `<rect class="target__hit target__hit--goal" x="${(hit.x * R - 3.6).toFixed(1)}" y="${(hit.y * R - 3.6).toFixed(1)}" width="7.2" height="7.2" transform="rotate(45 ${cx} ${cy})"/>`
        : `<circle class="target__hit" cx="${cx}" cy="${cy}" r="4"/>`;
      return `${halo}${mark}`;
    })
    .join('');

  return `<svg class="target" viewBox="-106 -106 212 212" role="img" aria-label="${label}">${goal}${cross}${rings.join('')}${bull}${marks}</svg>`;
}

/**
 * Legend explaining the marker shapes used by targetOverlaySvg.
 * @param {{ goalRing?: number | null }} [options]
 */
export function targetLegend({ goalRing = null } = {}) {
  const goal = goalRing
    ? `<li><svg viewBox="-9 -9 18 18" aria-hidden="true"><rect class="target__hit target__hit--goal" x="-3.6" y="-3.6" width="7.2" height="7.2" transform="rotate(45)"/></svg>On ring ${goalRing}</li>`
    : '';
  return `
  <ul class="legend" aria-label="Marker legend">
    ${goal}
    <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><circle class="target__hit" r="4"/></svg>${goalRing ? 'Other hit' : 'Hit'}</li>
    <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><circle class="target__hit-halo" r="7.5"/><circle class="target__hit" r="4"/></svg>Latest hit</li>
  </ul>`;
}

/** The legend for a target with no goal ring. */
export const targetLegendHtml = targetLegend();
