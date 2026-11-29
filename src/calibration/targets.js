import { ZONE_TARGETS } from '../targets/zoneTargets.js';
import { PRINT_PALETTE, zoneArtSvg } from '../targets/zones.js';

// Printed target definitions.
//
// A target is a printed frame (a bold black border) with something to aim at
// inside it. The frame's four outer corners are what the app lines up on; the
// known sizes then turn picture positions into scores and millimetres.
//
// Two kinds:
//   rings  scoring rings centred in a square frame (the first target)
//   zones  named shapes, each worth some points, in a tall frame
//          (targets/zoneTargets.js)
//
// Target coordinates, used for every saved hit: (0, 0) is the middle of the
// frame, +x right, +y down, and one unit is `unitMm` millimetres on a sheet
// printed at full size. For the ring target one unit is the outer ring's
// radius, so a distance of 1 is the edge of the lowest-scoring ring.

/**
 * @typedef {object} TargetDefinition
 * @property {string} id
 * @property {string} name
 * @property {'rings' | 'zones'} kind
 * @property {string} blurb             one line for the target picker
 * @property {number} widthMm           the frame, measured to the border's outer edge
 * @property {number} heightMm
 * @property {number} frameMm           thickness of the black border, which runs just inside the frame's edge
 * @property {number} unitMm            millimetres per unit of target coordinates
 * @property {number} [squareMm]        rings: side of the square frame (the same as widthMm)
 * @property {number} [outerRingRadiusMm] rings: radius of the outermost scoring ring
 * @property {number} [ringCount]       rings: number of rings, scoring ringCount at the centre down to 1
 * @property {object[]} [zones]         zones: front to back (see targets/zoneTargets.js)
 * @property {number} [maxPoints]       zones: the most one hit can score
 */

/** @type {Record<string, TargetDefinition>} */
export const TARGETS = {
  'lr-10': {
    id: 'lr-10',
    name: 'Rings',
    kind: 'rings',
    blurb: 'Ten rings. The one for Bullseye and Ring hunt.',
    widthMm: 180,
    heightMm: 180,
    squareMm: 180,
    frameMm: 5,
    unitMm: 80,
    outerRingRadiusMm: 80,
    ringCount: 10,
  },
  ...ZONE_TARGETS,
};

export const DEFAULT_TARGET_ID = 'lr-10';
export const TARGET_IDS = Object.keys(TARGETS);

/** @returns {TargetDefinition} the target with this id, or the ring target for an unknown or missing one */
export function getTarget(id = DEFAULT_TARGET_ID) {
  return TARGETS[id] ?? TARGETS[DEFAULT_TARGET_ID];
}

/** Ring target only: outer ring radius as a share of half the square's side (0-1). */
export function ringShare(target) {
  return target.outerRingRadiusMm / (target.squareMm / 2);
}

/** Border thickness as a share of the frame's width: what the frame finder looks for along the two upright sides. */
export function frameShare(target) {
  return target.frameMm / target.widthMm;
}

/** Border thickness as a share of the frame's height (the top and bottom sides). */
export function frameShareTall(target) {
  return target.frameMm / target.heightMm;
}

/** The frame's height over its width: 1 for the square ring target, about 1.33 for the tall ones. */
export function frameAspect(target) {
  return target.heightMm / target.widthMm;
}

/** What the frame finder needs to know about a target. */
export function finderOptions(target) {
  return { frameShare: frameShare(target), frameShareTall: frameShareTall(target), aspect: frameAspect(target) };
}

// --- remembering the chosen target on this device ---

const KEY = 'laserrange.target.v1';

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The target chosen last time on this device, or the ring target. */
export function loadTargetId(storage = defaultStorage()) {
  try {
    const id = storage?.getItem(KEY);
    return id && TARGETS[id] ? id : DEFAULT_TARGET_ID;
  } catch {
    return DEFAULT_TARGET_ID;
  }
}

export function saveTargetId(id, storage = defaultStorage()) {
  try {
    if (!storage || !TARGETS[id]) return false;
    storage.setItem(KEY, id);
    return true;
  } catch {
    return false;
  }
}

// --- the printed sheet ---

/** White space around the frame on the printed sheet, mm. The page's own margin adds more. */
const SHEET_MARGIN_MM = 1.5;
/** Length of the ruler-check bar on the sheet at 100%, mm. */
export const SHEET_BAR_MM = 50;

/**
 * Size of the printed sheet's drawing in millimetres. It is kept barely larger
 * than the frame itself: a drawing that does not fit inside the printer's
 * margins gets shrunk by the browser or the printer, and then nothing on it
 * is the size it says.
 * @param {TargetDefinition} target
 */
export function sheetSizeMm(target = getTarget()) {
  return { width: target.widthMm + SHEET_MARGIN_MM * 2, height: target.heightMm + SHEET_MARGIN_MM * 2 };
}

function ringArt(target) {
  const step = target.outerRingRadiusMm / target.ringCount;
  const rings = [];
  const labels = [];
  for (let k = target.ringCount; k >= 1; k--) {
    const r = k * step;
    rings.push(`<circle r="${r}" fill="none" stroke="#333" stroke-width="${k % 2 === 0 ? 0.5 : 0.3}"/>`);
    const score = target.ringCount - k + 1;
    if (score < target.ringCount) {
      labels.push(`<text x="${r - step / 2}" y="1.2" text-anchor="middle">${score}</text>`);
      labels.push(`<text x="0" y="${-r + step / 2 + 1.2}" text-anchor="middle">${score}</text>`);
    }
  }
  const R = target.outerRingRadiusMm;
  return `<path d="M${-R} 0H${R}M0 ${-R}V${R}" stroke="#999" stroke-width="0.2"/>${rings.join('')}<g font-family="Arial, Helvetica, sans-serif" font-size="3.4" fill="#555">${labels.join('')}</g>`;
}

/**
 * The target as an SVG sized in real millimetres, for printing at 100%.
 * Light on white so a red dot stays visible everywhere on it.
 * The frame is a bold black border: its outer corners are the four corners
 * the app lines up on, and the border is what the app looks for when it finds
 * the target by itself (calibration/findSquare.js). The check bar sits inside
 * the border, in the bottom-left corner clear of the picture. It carries no
 * caption: the print screen says what it is for, and the sheet stays plain.
 * @param {TargetDefinition} target
 */
export function printableTargetSvg(target = getTarget()) {
  const m = SHEET_MARGIN_MM;
  const { width, height } = sheetSizeMm(target);
  const t = target.frameMm;
  const barX = m + t + 3;
  const barY = m + target.heightMm - t - 3.5;
  const art = target.kind === 'zones' ? zoneArtSvg(target, PRINT_PALETTE) : ringArt(target);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="print-target" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}" role="img" aria-label="${target.name} target, ${target.widthMm} by ${target.heightMm} millimetres">
    <rect width="${width}" height="${height}" fill="#fff"/>
    <rect x="${m + t / 2}" y="${m + t / 2}" width="${target.widthMm - t}" height="${target.heightMm - t}" fill="none" stroke="#000" stroke-width="${t}"/>
    <g transform="translate(${m + target.widthMm / 2} ${m + target.heightMm / 2})">${art}</g>
    <path d="M${barX} ${barY}h${SHEET_BAR_MM}M${barX} ${barY - 1.2}v2.4M${barX + SHEET_BAR_MM} ${barY - 1.2}v2.4" stroke="#000" stroke-width="0.4" fill="none"/>
  </svg>`;
}
