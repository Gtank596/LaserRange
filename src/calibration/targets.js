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
 * @property {number[]} marks           which inner corners carry a black square, as 1 or 0: top-left, top-right,
 *                                      bottom-right, bottom-left. This is how the app tells one sheet from another.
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
    // No corner marks: it is the only square sheet, so its shape is enough.
    marks: [0, 0, 0, 0],
  },
  ...ZONE_TARGETS,
};

export const DEFAULT_TARGET_ID = 'lr-10';
export const TARGET_IDS = Object.keys(TARGETS);

/** Targets that have been renamed: a session or a setting saved under the old id still finds its target. */
const RENAMED = { practical: 'octagon' };

/** @returns {TargetDefinition} the target with this id, or the ring target for an unknown or missing one */
export function getTarget(id = DEFAULT_TARGET_ID) {
  return TARGETS[id] ?? TARGETS[RENAMED[id]] ?? TARGETS[DEFAULT_TARGET_ID];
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

// --- telling one sheet from another ---
//
// Every sheet of one shape looks the same to the frame finder. So each sheet
// carries black squares in some of its four inner corners, tucked against the
// border, and the app reads which corners have one once it has found the frame.
//
// Rules for choosing a sheet's marks (checked by a unit test):
// - A sheet that shares its shape with another has an even number of marked
//   corners: two, or all four. Any two such patterns differ in at least two
//   corners, so one corner read wrongly gives a pattern that belongs to no
//   sheet, never to the wrong one. That allows seven marked sheets of one
//   shape (six ways of marking two corners, and one of marking four); the tall
//   sheets now use all seven.
// - No marks at all means "not marked": the ring sheet (the only square one),
//   or a sheet printed before marks existed.
//
// The marks sit inside the border's corners because nothing else uses that
// space: the frame finder checks for white paper only along the middle 80% of
// each side, and every target keeps its picture 13 mm clear of the edge.

/** Side of a corner mark, mm. It runs from the border's inner edge inwards. */
export const MARK_MM = 8;

/**
 * Where each corner mark's centre is, as a share of the frame's width and
 * height (0-1 across, 0-1 down): top-left, top-right, bottom-right, bottom-left.
 */
export function markCentres(target) {
  const u = (target.frameMm + MARK_MM / 2) / target.widthMm;
  const v = (target.frameMm + MARK_MM / 2) / target.heightMm;
  return [
    { u, v },
    { u: 1 - u, v },
    { u: 1 - u, v: 1 - v },
    { u, v: 1 - v },
  ];
}

/** What the mark reader needs to know about a target's sheet (see findSquare.js readCornerMarks). */
export function markOptions(target) {
  return {
    centres: markCentres(target),
    // Half of a mark's size, as shares of the frame: samples are taken inside this.
    reachU: MARK_MM / 2 / target.widthMm,
    reachV: MARK_MM / 2 / target.heightMm,
    frameShare: frameShare(target),
    frameShareTall: frameShareTall(target),
  };
}

/** The distinct frame shapes among the targets, each with the targets that use it. */
export function frameShapes() {
  const shapes = [];
  for (const target of Object.values(TARGETS)) {
    const aspect = frameAspect(target);
    const shape = shapes.find((item) => Math.abs(item.aspect - aspect) < 0.01);
    if (shape) shape.targets.push(target);
    else shapes.push({ aspect, targets: [target] });
  }
  return shapes;
}

/** The frame shape a measured height-over-width is nearest to. */
export function nearestShape(aspect) {
  return frameShapes().reduce((best, shape) => (Math.abs(Math.log(aspect / shape.aspect)) < Math.abs(Math.log(aspect / best.aspect)) ? shape : best));
}

/**
 * Which target a sheet is, from its shape and its corner marks.
 * @param {number} aspect the frame's height over its width, as measured in the picture
 * @param {number[] | null} marks the four corners as read (1 or 0), or null if they could not be read
 * @param {string} chosenId the target chosen in the app, used for a sheet that carries no marks
 * @returns {{ id: string, by: 'marks' | 'shape' | 'chosen' } | { id: null }}
 *   by 'marks': the corner marks say so. 'shape': it is the only sheet of this shape.
 *   'chosen': the sheet is not marked, and the chosen target is this shape, so the choice is trusted.
 *   id null: an unmarked sheet of a shape the chosen target does not have. The app cannot tell which it is.
 */
export function identifyTarget(aspect, marks, chosenId) {
  const shape = nearestShape(aspect);
  const code = marks ? marks.join('') : '';
  const marked = shape.targets.find((target) => target.marks.includes(1) && target.marks.join('') === code);
  if (marked) return { id: marked.id, by: 'marks' };
  if (shape.targets.length === 1) return { id: shape.targets[0].id, by: 'shape' };
  if (shape.targets.some((target) => target.id === chosenId)) return { id: chosenId, by: 'chosen' };
  return { id: null };
}

/**
 * Among the sheets seen in one picture, the one for the target chosen in the
 * app. Several sheets can be up at once; only the chosen one is used.
 * @param {{ aspect: number, marks: number[] | null, area: number }[]} sheets each frame found, with its marks as read
 * @param {string} chosenId
 * @returns {{ sheet: object, by: 'marks' | 'shape' | 'chosen' } | { sheet: null, reason: 'absent' | 'unmarked', seen: string[] }}
 *   by: how the sheet was known to be the chosen target (see identifyTarget).
 *   reason 'absent': other sheets were seen, but not this one. 'unmarked': more than one sheet without
 *   marks could be it, so the app cannot tell which. seen: ids of the other targets recognised.
 */
export function pickSheet(sheets, chosenId) {
  const read = sheets.map((sheet) => ({ sheet, ...identifyTarget(sheet.aspect, sheet.marks, chosenId) }));
  const biggest = (list) => list.reduce((best, item) => (item.sheet.area > best.sheet.area ? item : best));
  // A sheet known by its marks or its shape beats one that is only assumed to be it.
  const sure = read.filter((item) => item.id === chosenId && item.by !== 'chosen');
  if (sure.length) {
    const pick = biggest(sure);
    return { sheet: pick.sheet, by: pick.by };
  }
  const assumed = read.filter((item) => item.id === chosenId && item.by === 'chosen');
  if (assumed.length === 1) return { sheet: assumed[0].sheet, by: 'chosen' };
  const seen = [...new Set(read.filter((item) => item.id && item.id !== chosenId).map((item) => item.id))];
  return { sheet: null, reason: assumed.length > 1 ? 'unmarked' : 'absent', seen };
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
      // Beside the cross lines, not on them: just above the level line, just right of the upright one.
      labels.push(`<text x="${r - step / 2}" y="-1.3" text-anchor="middle">${score}</text>`);
      labels.push(`<text x="2.9" y="${-r + step / 2 + 1.2}" text-anchor="middle">${score}</text>`);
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
 * the border, near the bottom-left corner clear of the picture. It carries no
 * caption: the print screen says what it is for, and the sheet stays plain.
 * Black squares in some inner corners say which sheet it is (see "telling one
 * sheet from another" above).
 * @param {TargetDefinition} target
 */
export function printableTargetSvg(target = getTarget()) {
  const m = SHEET_MARGIN_MM;
  const { width, height } = sheetSizeMm(target);
  const t = target.frameMm;
  // The check bar starts clear of the bottom-left corner, where a mark may be.
  const barX = m + t + MARK_MM + 4;
  const barY = m + target.heightMm - t - 3.5;
  // Corner marks: black squares against the inside of the border.
  const markAt = [
    [m + t, m + t],
    [m + target.widthMm - t - MARK_MM, m + t],
    [m + target.widthMm - t - MARK_MM, m + target.heightMm - t - MARK_MM],
    [m + t, m + target.heightMm - t - MARK_MM],
  ];
  const marks = target.marks.map((on, i) => (on ? `<rect x="${markAt[i][0]}" y="${markAt[i][1]}" width="${MARK_MM}" height="${MARK_MM}" fill="#000"/>` : '')).join('');
  const art = target.kind === 'zones' ? zoneArtSvg(target, PRINT_PALETTE) : ringArt(target);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="print-target" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}" role="img" aria-label="${target.name} target, ${target.widthMm} by ${target.heightMm} millimetres">
    <rect width="${width}" height="${height}" fill="#fff"/>
    <rect x="${m + t / 2}" y="${m + t / 2}" width="${target.widthMm - t}" height="${target.heightMm - t}" fill="none" stroke="#000" stroke-width="${t}"/>
    ${marks}
    <g transform="translate(${m + target.widthMm / 2} ${m + target.heightMm / 2})">${art}</g>
    <path d="M${barX} ${barY}h${SHEET_BAR_MM}M${barX} ${barY - 1.2}v2.4M${barX + SHEET_BAR_MM} ${barY - 1.2}v2.4" stroke="#000" stroke-width="0.4" fill="none"/>
  </svg>`;
}
