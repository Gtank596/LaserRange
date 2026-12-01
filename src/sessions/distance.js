// How far the person shooting is from the target, in yards.
//
// The app does not measure this and cannot: the phone watches the target from
// wherever it has been propped, which says nothing about where the person
// stands. It is what was chosen on the session screen, and it is saved with the
// session as it was chosen. Nothing in detection or scoring uses it.
//
// What it is for: a session at 3 yards and one at 10 are not the same feat. So
// the distance is part of what a session was, beside its target and its game:
// bests and progress are kept for each distance by itself (records.js,
// progress.js), and History can be filtered by it.
//
// It is asked for before a session can start, and remembered on the device, so
// after the first time it only needs changing when the person moves.

/** The distances offered: every yard up to 15, then the usual longer ones. */
export const DISTANCE_CHOICES = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 25, 30, 40, 50]);

/** Longest distance taken as real, in yards. */
const MAX_YARDS = 300;

/** Any value in, a distance in yards out, or null when it is not one. */
export function cleanDistance(value) {
  const yards = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof yards === 'number' && Number.isFinite(yards) && yards > 0 && yards <= MAX_YARDS ? Math.round(yards * 10) / 10 : null;
}

/** "7 yd", or nothing for a session that has no distance. */
export const formatDistance = (yards) => (cleanDistance(yards) === null ? '' : `${cleanDistance(yards)} yd`);

/** The distance a session was shot from, or null: sessions saved before 2026-11-30, and simulated ones, have none. */
export const sessionDistance = (session) => cleanDistance(session?.distanceYd);

// --- remembering it on this device ---

const KEY = 'laserrange.distance.v1';

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The distance chosen last time on this device, or null if none has been. */
export function loadDistance(storage = defaultStorage()) {
  try {
    return cleanDistance(JSON.parse(storage?.getItem(KEY) ?? 'null'));
  } catch {
    return null;
  }
}

/** Returns false when it is not a distance or the browser would not store it. */
export function saveDistance(yards, storage = defaultStorage()) {
  const value = cleanDistance(yards);
  if (value === null || !storage) return false;
  try {
    storage.setItem(KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
