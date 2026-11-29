// How big the target sheet actually came out of the printer.
//
// The sheet carries a bar that is 50 mm long when printed at 100%. Printers
// and print dialogs shrink a page a few percent, in ways a web page cannot see
// or prevent. Scores never depend on this: they come from where a hit falls
// inside the printed frame, whatever its size. Only figures in millimetres
// (group size) are multiplied by the print scale.
//
// The app takes the bar as 1 7/8 in (47.6 mm), which is 95.2% of full size.
// That is what Gabriel measured on every sheet he printed on plain Letter
// paper, the first one included, measured again (2026-11-29). It is one
// printer and one kind of paper: an ASSUMPTION for any other. So the print
// screen has a choice of other lengths, tucked away, and a chosen one is kept
// in localStorage. Each scored session keeps the scale it was run with, and
// whether that was the usual one or a chosen one.

export const CHECK_BAR_MM = 50;
export const MM_PER_INCH = 25.4;
/** What the bar is taken to measure when nothing else has been chosen: 1 7/8 in, to the nearest 0.1 mm. */
export const USUAL_BAR_MM = 47.6;
/** A measurement outside this range is taken as a slip of the finger, not a print scale. */
export const BAR_RANGE_MM = Object.freeze({ min: 25, max: 100 });

const KEY = 'laserrange.print.v1';
const deviceStorage = () => (typeof localStorage === 'undefined' ? null : localStorage);

/** Accepts "47.5" or "47,5". Returns null when it is not a usable measurement. */
export function parseBarMm(text) {
  const value = typeof text === 'number' ? text : Number(String(text).trim().replace(',', '.'));
  if (!Number.isFinite(value) || value < BAR_RANGE_MM.min || value > BAR_RANGE_MM.max) return null;
  return Math.round(value * 10) / 10;
}

/** 49.2125 -> "1 15/16": the nearest sixteenth, the way an inch ruler is read. */
export function inchFraction(mm) {
  const parts = Math.round((mm / MM_PER_INCH) * 16);
  const whole = Math.floor(parts / 16);
  let top = parts % 16;
  let bottom = 16;
  while (top && top % 2 === 0) {
    top /= 2;
    bottom /= 2;
  }
  return [whole || '', top ? `${top}/${bottom}` : ''].filter(Boolean).join(' ') || '0';
}

/**
 * The lengths the bar can be set to: every sixteenth of an inch from 1 5/8 to
 * 2 1/8, and full size (50 mm, which falls between two sixteenths).
 * @returns {{ mm: number, label: string, usual: boolean }[]} shortest first
 */
export function barChoices() {
  const choices = [];
  for (let sixteenths = 26; sixteenths <= 34; sixteenths++) {
    const mm = Math.round(((sixteenths / 16) * MM_PER_INCH) * 10) / 10;
    choices.push({ mm, label: `${inchFraction(mm)} in (${mm} mm)${mm === USUAL_BAR_MM ? ', the usual' : ''}`, usual: mm === USUAL_BAR_MM });
  }
  choices.push({ mm: CHECK_BAR_MM, label: `${CHECK_BAR_MM} mm, full size (just under 2 in)`, usual: false });
  return choices.sort((a, b) => a.mm - b.mm);
}

/** 47.5 -> 0.95. Anything unusable -> 1 (printed at full size, as far as the app knows). */
export function printScaleFromBar(barMm) {
  const value = parseBarMm(barMm);
  // Four decimal places: finer than any ruler, and it keeps 47.6 / 50 from being saved as 0.9520000000000001.
  return value === null ? 1 : Math.round((value / CHECK_BAR_MM) * 10000) / 10000;
}

/** A usable print scale from a saved session, or 1. */
export function safePrintScale(scale) {
  return Number.isFinite(scale) && scale >= BAR_RANGE_MM.min / CHECK_BAR_MM && scale <= BAR_RANGE_MM.max / CHECK_BAR_MM ? scale : 1;
}

/** @returns {number | null} the length chosen for the bar in mm, or null if none was (the usual one applies) */
export function loadBarMm(storage = deviceStorage()) {
  try {
    const value = JSON.parse(storage?.getItem(KEY) ?? 'null');
    return value ? parseBarMm(value.barMm) : null;
  } catch {
    return null;
  }
}

/**
 * @param {number | string} barMm the bar's length in mm
 * @returns {boolean} false if the length is unusable or the browser refused to store it
 */
export function saveBarMm(barMm, storage = deviceStorage(), now = new Date()) {
  const value = parseBarMm(barMm);
  if (value === null || !storage) return false;
  try {
    storage.setItem(KEY, JSON.stringify({ barMm: value, savedAt: now.toISOString() }));
    return true;
  } catch {
    return false;
  }
}

export function clearBarMm(storage = deviceStorage()) {
  try {
    storage?.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}

/** Whether the bar is at its usual length: nothing else chosen, or the usual length chosen outright. */
export function barIsUsual(storage = deviceStorage()) {
  const chosen = loadBarMm(storage);
  return chosen === null || chosen === USUAL_BAR_MM;
}

/** The print scale to use for a new session: from the length chosen for the bar, or from the usual one. */
export function loadPrintScale(storage = deviceStorage()) {
  return printScaleFromBar(loadBarMm(storage) ?? USUAL_BAR_MM);
}
